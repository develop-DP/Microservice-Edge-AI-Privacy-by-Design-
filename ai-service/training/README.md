# Training — LoRA / QLoRA EdgeIA (Zero-PII)

Pipeline **hors chemin critique CDC** : le produit tourne déjà avec le GGUF Qwen2.5-7B + RAG + **few-shot ethno**.
Ce dossier permet d’**adapter** le modèle aux SMS fidélité multilingues, puis de **réexporterer un GGUF**.

## Prérequis

| Étape | Besoin |
|-------|--------|
| Dataset | Python 3.11+ (CPU OK) |
| QLoRA train | **GPU CUDA** (Colab T4/A100 ou machine locale) |
| Export GGUF | GPU/CPU + [llama.cpp](https://github.com/ggerganov/llama.cpp) |

Sur CPU seul : génère le dataset ; **n’essaie pas** `train_lora.py` (refus explicite).

## Propension SI hybride (logreg + XGBoost)

Le **score SI(t)** combine formule ethno + modèle appris :

`SI = (1−α)·règles + α·ML` (`α=0.3` par défaut, `propensity.blend-alpha`).

- Inférence Java : coefficients `propensity_logreg.json` (edge, zéro native lib)
- Inférence AI : `POST /propensity/score` (XGBoost si `models/propensity_xgb.joblib`)
- **Pas** de fine-tune LLM online — le SLM reste few-shot / GGUF figé

Recherche / conformité Zero-PII : voir [`docs/research/`](../../docs/research/) (`variable_mapping_md_edgeia.md`, `model_card_edgeia.md`, `threat_model_zeropii.md`).

```bat
cd /d ai-service\training
python generate_propensity_synth.py
python train_propensity.py
REM Copie auto vers backend-service/.../propensity_logreg.json
REM Feedback réel :
REM   GET http://localhost:8080/api/v1/outcomes/export > outcomes.jsonl
REM   python train_propensity.py --feedback outcomes.jsonl
```

Labels feedback Zero-PII : `OPENED` | `REDEEMED` | `IGNORED` | `OPTED_OUT` via `POST /api/v1/outcomes`.

## Flux recommandé (ethno → few-shot → LoRA optionnel)

1. Artefacts `data/cameroon_stats.json` + `data/ethno_calendar.json` (RAG runtime)
2. Seed synthétique `dataset/synthetic_cameroon_incentives.jsonl` (+ prompt `prompts/synth_cameroon_incentives.txt`)
3. Few-shots runtime : `data/fewshot_incentives.json` (injectés dans prompts Java/Python)
4. `build_dataset.py` fusionne lexique + glossaire + parquet + **synth** → JSONL ChatML
5. *(Optionnel GPU)* `train_lora.py` → adapters → `export_gguf.md` → `MODEL_PATH`

Enrichissement SLM sans GPU : **few-shot + RAG ethno** suffisent pour un 7B Q4_K_M.

## Décision SI(t) / tontine

`TONTINE` = cotisation (liquidité **contrainte**). Score inférieur au jour de marché.
`FESTIVAL` (Noël, Tabaski…) ajouté. Sources : ECAM5, Findex, estimations tontines — snapshot dans `data/cameroon_stats.json`.

## Commandes rapides

```bat
cd /d C:\Users\surface\OneDrive\Desktop\edgeIA\ai-service\training
python -m venv .venv-train
.venv-train\Scripts\python.exe -m pip install -r requirements-train.txt
.venv-train\Scripts\python.exe -m pip install pyarrow
REM Lexique + glossaire + corpus + seed synth :
.venv-train\Scripts\python.exe build_dataset.py
REM Sans parquet / sans synth :
.venv-train\Scripts\python.exe build_dataset.py --no-parquet --no-synth
REM Enrichir le seed via API locale (si GGUF up) :
.venv-train\Scripts\python.exe generate_synth_seed.py --append
REM Sur GPU uniquement :
.venv-train\Scripts\python.exe train_lora.py --epochs 2
```

Puis suivre [export_gguf.md](export_gguf.md).

## Contenu

| Fichier | Rôle |
|---------|------|
| `build_dataset.py` | Lexique + glossaire + parquet + synth → JSONL ChatML Zero-PII |
| `prompts/synth_cameroon_incentives.txt` | Prompt générateur synthétique (stats CM) |
| `dataset/synthetic_cameroon_incentives.jsonl` | Seed curaté 24 exemples ethno |
| `generate_synth_seed.py` | Optionnel : appelle `/generate` pour enrichir le seed |
| `../data/camfranglais_glossary.json` | Glossaire SMS-safe (Wikipédia filtré) |
| `../langues/` | Sources linguistiques (wiki, PDF, parquet) |
| `dataset/loyalty_sms_zeropii.jsonl` | Train (versionné) |
| `dataset/loyalty_sms_zeropii_val.jsonl` | Validation |
| `train_lora.py` | QLoRA PEFT sur `Qwen/Qwen2.5-7B-Instruct` |
| `export_gguf.md` | Merge + quantize + branchement `MODEL_PATH` |
| `adapters/` | Sortie LoRA (**gitignorée**) |
| `import_module/` | Import offline des documents fournis (RAG / langues / catalogue / clients / guardrails) → artefacts Zero-PII. Voir [import_module/README.md](import_module/README.md) et `ai-service\IMPORT-DATASETS.cmd`. |

## Hyperparams (défaut PFE)

- LoRA r=16, alpha=32, dropout 0.05  
- seq 256, batch 1 × accum 8, lr 2e-4, 2 epochs  
- 4-bit NF4 (bitsandbytes)

## Règle Zero-PII

Chaque cible assistant doit contenir `[CIVILITE]`, `[SOLDE_POINTS]`, `[NOM_SECTEUR]` littéraux — jamais de vrais noms / téléphones.
