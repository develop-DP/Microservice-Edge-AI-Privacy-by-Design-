# Sources linguistiques EdgeIA (camfranglais / pidgin / FR)

Documents locaux pour enrichir le lexique RAG, les prompts et le dataset LoRA.

| Fichier | Rôle |
|---------|------|
| `Camfranglais — Wikipédia.htm` | Dictionnaire FR → camfranglais + expressions |
| `shsconf_cmlf2016_03003.pdf` | CMLF 2016 — camfranglais vs pidgin vs français |
| `9.pdf` | Piebop — propriétés du camfranglais (mboa) |
| `train-00000-of-00001.parquet` | Corpus HF (schéma variable) pour style oral |
| `extract_glossary.py` | Extraction glossaire SMS-safe → `../data/camfranglais_glossary.json` |

## Feature store ethno-économique (data/)

| Fichier | Rôle |
|---------|------|
| `../data/cameroon_stats.json` | Snapshot ECAM5 / Findex / SMIG / tontines / loyalty (RAG `kind=stats`) |
| `../data/ethno_calendar.json` | Événements calendaires + lexique + hints SI(t) (RAG `kind=ethno`) |
| `../data/fewshot_incentives.json` | Few-shots runtime (sector × langue × événement) |
| `../data/cultural_lexicon.json` | Lexique secteurs + `calendar_modifiers` alignés ethno |

**Décision tontine :** `TONTINE` = jour de **cotisation** (liquidité contrainte, ton discret).  
Ne pas confondre avec `PAYDAY` / payout. Ordre SI(t) : `PAYDAY` ≈ `FESTIVAL` > `MARKET_DAY` > `TONTINE` > `FUNERAL`.

## Commandes

```bat
cd /d ai-service\langues
python extract_glossary.py

cd /d ai-service\training
python build_dataset.py --parquet ..\langues\train-00000-of-00001.parquet
REM Inclut aussi dataset\synthetic_cameroon_incentives.jsonl (sauf --no-synth)
```

Le glossaire curaté versionné est dans `ai-service/data/camfranglais_glossary.json`.
Les termes sexuels / drogue / insultes sont exclus (voir `app/services/language_style.py`).
