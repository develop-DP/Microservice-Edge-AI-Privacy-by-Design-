# Module d'import EdgeAI (`training.import_module`)

Ingestion **offline / batch** des documents fournis vers des artefacts EdgeAI
**Zero-PII** : chunks RAG, JSONL d'entraînement (compatibles
`training/build_dataset.py`), registre de datasets, profils clients en buckets
grossiers, et fixtures guardrails.

> **Hors chemin critique.** Ce module ne tourne jamais pendant une inférence :
> aucune incidence sur la latence (~3.7 s CPU GGUF, par conception). Il se lance
> à la demande via CLI / `.cmd`.

---

## 1. Sources attendues

L'importeur cherche les fichiers **d'abord dans `ai-service/imports/incoming/`**
(dossier de dépôt), puis dans `--input-dir` (défaut `%USERPROFILE%\Downloads`).
La reconnaissance des fichiers est **floue** (par mots-clés du nom).

| Clé          | Fichier attendu (exemple)                    | Type | Produit                                   |
|--------------|----------------------------------------------|------|-------------------------------------------|
| `rag`        | `base_connaissances_RAG.zip`                 | zip  | `rag/imported_rag_chunks.json`            |
| `language`   | `real_language_datasets_pipeline.zip`        | zip  | `training/imported_language.jsonl` (+val) + `rag/imported_language_chunks.json` |
| `catalogue`  | `catalogue_datasets_reels.xlsx`              | xlsx | `catalogue/datasets_registry.json`        |
| `clients`    | `clients_synthetiques_multisecteurs.xlsx`    | xlsx | `clients/clients_zeropii.jsonl`           |
| `guardrails` | `jeux_test_guardrails.xlsx`                  | xlsx | `guardrails/guardrail_cases.json`         |

Tout est écrit sous `ai-service/imports/outputs/` + un `import_summary.json`
global. Ces sorties, comme les binaires déposés, sont **hors git** (`.gitignore`).

---

## 2. Commandes

Depuis `cmd.exe` (jamais PowerShell — policy AllSigned), à la racine `ai-service` :

```bat
REM 1) Dépendances (offline batch, CPU) — openpyxl requis, pandas/pyarrow utiles
python -m pip install openpyxl pandas pyarrow

REM 2) Dry-run : affiche la structure détectée SANS rien écrire
IMPORT-DATASETS-INSPECT.cmd
REM   ou : python -m training.import_module --inspect

REM 3) Import complet
IMPORT-DATASETS.cmd
REM   ou : python -m training.import_module

REM Variantes
python -m training.import_module --only clients,guardrails
python -m training.import_module --input-dir "%USERPROFILE%\Downloads"
python -m training.import_module --strict-pii          REM rédige aussi "Nom Prénom" (RAG)
python -m training.import_module --ingest-qdrant       REM upsert chunks RAG dans Qdrant (si dispo)
```

Options CLI : `--input-dir`, `--incoming-dir`, `--out-dir`, `--inspect`,
`--only`, `--max-rows`, `--strict-pii`, `--ingest-qdrant`, `--quiet`.

Tests (fixtures xlsx/zip générées à la volée, aucun binaire requis) :

```bat
python -m pip install pytest openpyxl
python -m pytest -q tests\test_import_module.py
```

---

## 3. Schémas auto-détectés (hypothèses)

Les vrais fichiers n'ont **pas pu être inspectés** (binaires + shell bloqué au
dev). Le module **auto-détecte** les colonnes par correspondance floue
(minuscules, sans accents, synonymes FR/EN — voir `config.COLUMN_SYNONYMS`).
Hypothèses par fichier :

- **clients** — colonnes attendues (toutes optionnelles) : `sexe/sex/genre`,
  `age/tranche` (âge exact **ou** libellé `26-35` / `50+`), `secteur/sector`,
  `points/solde`, `id/uuid`, `langue`, `segment`, `recence`, `engagement`,
  `canal`. Colonnes `nom/prénom`, `téléphone`, `email` = **PII, jamais
  exportées** (seulement détectées/comptées).
- **guardrails** — `message/texte/input` (obligatoire, sinon 1re colonne),
  `verdict/attendu/expected` (tokens `pass/ok/safe` → attendu-accepté ;
  `block/refuse/pii/vulgaire/ko` → attendu-bloqué), `raison`, `langue`.
- **catalogue** — `nom_dataset/titre`, `description`, `source/url`,
  `licence`, `langue`, `secteur`, `lignes/rows`. Colonnes inconnues → `extra`.
- **rag** (zip) — membres texte `.txt/.md/.csv/.json/.jsonl`. Secteur/langue
  devinés depuis le chemin (`.../retail/fr/...`) puis heuristique. `.parquet`
  dans le zip → ignoré côté RAG (voir `language`).
- **language** (zip) — membres texte **et** `.parquet` (extraits en tmp puis
  passés à `build_dataset.examples_from_parquet`). Langue devinée depuis le
  chemin puis heuristique `build_dataset._guess_lang_from_text`.

Si une colonne clé manque, l'importeur **continue** avec un repli sensé et
émet un **warning** (visible dans le résumé et en `--inspect`).

---

## 4. Respect des contraintes du projet

| Contrainte        | Comment le module la respecte |
|-------------------|-------------------------------|
| **Zero-PII**      | `pii.py` détecte la PII via le **motif unique** de `app.services.guardrails` (CNI 9 chiffres, `Nom Prénom`, `+237`, email) + téléphones locaux/espacés. Les colonnes `nom/téléphone/email` ne sont **jamais** exportées ; l'âge/sexe brut est mappé en buckets `AgeBucket`/`Sex` (miroir 1:1 des enums Java) ; clients ré-anonymisés en UUID ; PII résiduelle comptée/rédigée. |
| **Guardrails**    | Les cas de test sont **rejoués** via `guardrails.validate` ; verdict réel vs attendu → fixture `guardrail_cases.json` (matched/mismatched). Tous les textes ingérés (RAG, catalogue) sont scrubés. |
| **Langue/style**  | Normalisation via `language_style.normalize_lang` + filtre `is_corpus_snippet_safe` / `contains_vulgarity`. Le JSONL réutilise les helpers ChatML de `build_dataset` (placeholders `[CIVILITE]/[SOLDE_POINTS]/[NOM_SECTEUR]`, guidelines fr/en/camfranglais/pidgin). |
| **RAG**           | Chunks au format interne `{text, sector, kind, language}` (identique à `glossary_rag_chunks`), consommables par `app.services.rag` ; ingestion Qdrant **optionnelle** et **batch** (`--ingest-qdrant`, ids ≥ 1 000 000 pour ne pas écraser le lexique). |
| **Offline / edge**| 100 % batch, hors requête. Lecture xlsx en `read_only` (openpyxl), parquet paresseux, aucune dépendance ajoutée au service d'inférence (deps dans `requirements-train.txt`). |
| **Multi-secteur** | `pii.map_sector` mappe les libellés vers les 7 `Sector` (RETAIL, HEALTH, TRANSPORT, BANKING, TELCO, EDUCATION, HOSPITALITY). |

---

## 5. Structure du package

```
training/import_module/
  __main__.py         CLI (python -m training.import_module)
  pipeline.py         orchestrateur : discover / inspect / run
  config.py           chemins, specs de sources, synonymes de colonnes
  detect.py           normalisation + matching flou + découverte de fichiers
  readers.py          lecture zip (stdlib) + xlsx (openpyxl paresseux)
  pii.py              détection/rédaction PII + mapping buckets (Sex/Age/Sector)
  rag_ingest.py       zip base de connaissances → chunks RAG
  language_ingest.py  zip langues → JSONL entraînement + chunks RAG (via build_dataset)
  catalogue.py        xlsx catalogue → registre JSON
  clients.py          xlsx clients → profils Zero-PII bucketisés
  guardrail_cases.py  xlsx guardrails → fixtures rejouées
```
