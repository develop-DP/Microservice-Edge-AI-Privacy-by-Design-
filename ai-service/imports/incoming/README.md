# Dossier de dépôt des documents à importer (drop folder)

Déposez ici les fichiers sources fournis par l'utilisateur, puis lancez
l'importeur (voir `ai-service/training/import_module/README.md` ou le
lanceur `ai-service\IMPORT-DATASETS.cmd`).

L'importeur cherche les fichiers **d'abord dans ce dossier**, puis dans
`--input-dir` (par défaut `%USERPROFILE%\Downloads`). Vous pouvez donc
soit copier les fichiers ici, soit les laisser dans `Downloads`.

## Fichiers attendus (détection par mots-clés du nom, tolérante)

| Fichier fourni                              | Type  | Rôle EdgeAI                                   |
|---------------------------------------------|-------|-----------------------------------------------|
| `base_connaissances_RAG.zip`                | zip   | Corpus de connaissances → chunks RAG          |
| `real_language_datasets_pipeline.zip`       | zip   | Datasets langues (fr/camfranglais/pidgin) → JSONL entraînement + chunks RAG style |
| `catalogue_datasets_reels.xlsx`             | xlsx  | Registre des datasets (sources, licences)     |
| `clients_synthetiques_multisecteurs.xlsx`   | xlsx  | Profils clients synthétiques → buckets Zero-PII |
| `jeux_test_guardrails.xlsx`                 | xlsx  | Cas de test guardrails → fixtures             |

La détection est **floue** : `Catalogue Datasets.xlsx`, `clients.xlsx`,
`guardrail-tests.xlsx`, etc. sont reconnus par mots-clés (`rag`, `langue`/
`language`, `catalogue`, `client`, `guardrail`).

## Zero-PII

Les fichiers déposés ici (binaires `.zip` / `.xlsx`) sont **ignorés par git**
(voir `.gitignore`) : ils peuvent contenir des données brutes. Seuls les
artefacts **scrubés** produits dans `imports/outputs/` sont exploitables, et
eux aussi restent hors git par défaut. Ne committez jamais de PII brute.
