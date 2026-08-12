# Training — LoRA / QLoRA EdgeIA (Zero-PII)

Pipeline **hors chemin critique CDC** : le produit tourne déjà avec le GGUF Qwen2.5-7B + RAG + **few-shot ethno**.
Ce dossier permet d’**adapter** le modèle aux SMS fidélité multilingues, puis de **réexporterer un GGUF**.

## État des livrables ML (honnête)

| Piste | Statut |
|-------|--------|
| Propensity SI (logreg + XGB) | **Fait** — artefacts dans `ai-service/models/` (+ copie logreg backend) |
| Few-shot ethno | **Fait** — source `ai-service/data/fewshot_incentives.json` ; sync backend via `sync_fewshot_to_backend.py` (suite train) |
| Dataset ChatML Zero-PII | **Fait** (volume encore limité) — `training/dataset/` |
| GGUF **base** Qwen2.5-7B Q4_K_M | **Fait** — runtime démo |
| QLoRA → `loyalty-lora-*.gguf` | **Non livré** — scripts + notebook OK ; Colab GPU requis |

Ne pas présenter le fine-tune LoRA comme livré tant que `ai-service/models/loyalty-lora-Q4_K_M.gguf` est absent.

## Prérequis

| Étape | Besoin |
|-------|--------|
| Dataset | Python 3.11+ (CPU OK) |
| QLoRA train | **GPU CUDA** (Colab T4/A100 ou machine locale) |
| Export GGUF | GPU/CPU + [llama.cpp](https://github.com/ggerganov/llama.cpp) |

Sur CPU seul : génère le dataset ; **n’essaie pas** `train_lora.py` (refus explicite).

## Suite complète (Surface CPU + Colab GPU)

| Objectif | Où | Commande |
|----------|-----|----------|
| Propension SI + few-shots | PC | `RUN-SUITE-A-TRAIN.cmd` |
| Adapter le 7B (QLoRA) | **Google Colab GPU** | Notebook [`EdgeIA_QLoRA_Colab.ipynb`](EdgeIA_QLoRA_Colab.ipynb) |
| Pack dataset pour Colab | PC | `pack_colab_dataset.cmd` → zip à uploader |
| Inférence GGUF (+ LoRA si présent) | PC | `DEV-HOST.cmd qdrant` |

### Colab — étapes

1. Sur le PC : `pack_colab_dataset.cmd` (ou `build_dataset.py` d’abord).
2. Ouvrir [`EdgeIA_QLoRA_Colab.ipynb`](EdgeIA_QLoRA_Colab.ipynb) dans Colab → **Runtime GPU (T4)**.
3. Uploader le zip (ou laisser le seed minimal du notebook).
4. Exécuter les cellules train → merge → GGUF Q4_K_M → download.
5. Copier `loyalty-lora-Q4_K_M.gguf` dans `ai-service/models/`.
6. Relancer `DEV-HOST.cmd qdrant` : le script **préfère le LoRA** s’il est présent.
7. Vérifier `GET /health` : `model_path` contient `loyalty-lora`, `model_loaded=true`.

Détails export : [export_gguf.md](export_gguf.md).

### Inférence GPU locale (optionnel, PC NVIDIA)

`MODEL_N_GPU_LAYERS` dans `ai-service/.env` (défaut `0` = CPU). Sur machine CUDA + wheel `llama-cpp-python` CUDA, monter à `20`–`35`. **Sans effet d’entraînement** ; le fine-tune reste Colab / machine CUDA + `train_lora.py`.

## Propension SI hybride (logreg + XGBoost)

Le **score SI(t)** combine formule ethno + modèle appris :

`SI = (1−α)·règles + α·ML` (`α=0.3` par défaut, `propensity.blend-alpha`).

- Inférence Java : coefficients `propensity_logreg.json` (edge, zéro native lib)
- Inférence AI : `POST /propensity/score` (XGBoost si `models/propensity_xgb.joblib`)
- **Pas** de fine-tune LLM online — le SLM reste few-shot / GGUF figé

Recherche / conformité Zero-PII : voir [`docs/research/`](../../docs/research/) (`variable_mapping_md_edgeia.md`, `model_card_edgeia.md`, `threat_model_zeropii.md`).

```bat
cd /d ai-service\training
REM Tout-en-un (synth 4000 + train logreg/XGB + fewshots) :
RUN-SUITE-A-TRAIN.cmd
REM Ou manuel :
python generate_propensity_synth.py --n 4000
python train_propensity.py --copy-backend
python generate_fewshot_matrix.py --apply
REM Feedback réel :
REM   GET http://localhost:8080/api/v1/outcomes/export > outcomes.jsonl
REM   python train_propensity.py --feedback outcomes.jsonl
REM Calibration ton A/B :
REM   GET http://localhost:8080/api/v1/outcomes/tone-stats
```

Labels feedback Zero-PII : `OPENED` | `REDEEMED` | `IGNORED` | `OPTED_OUT` via `POST /api/v1/outcomes`.
Les impressions stockent aussi `detected_tone` + `active_event_type` (export JSONL + colonnes).

### Feedback réel → retrain (hors synth)

1. Stack up (`DEMO-REAL.cmd`) — générer des incentives (enregistre `audit_hash` via Flyway V5).
2. Labeller via Swagger `POST /api/v1/outcomes` ou :

```bat
curl -s -X POST http://localhost:8080/api/v1/outcomes -H "Content-Type: application/json" -d "{\"userUuid\":\"550e8400-e29b-41d4-a716-446655440000\",\"label\":\"REDEEMED\"}"
```

3. Retrain avec export :

```bat
cd /d C:\Users\surface\OneDrive\Desktop\edgeIA
FEEDBACK-RETRAIN.cmd
```

Équivalent manuel : `GET /api/v1/outcomes/export` → `python train_propensity.py --feedback outcomes.jsonl`.

### XGBoost (optionnel)

```bat
cd /d ai-service\training
RUN-PROPENSITY-XGB.cmd
```

Produit `models/propensity_xgb.joblib` (servi par AI `POST /propensity/score` si présent). Sans XGB, le Java logreg reste le chemin edge.

### Smoke PbD

```bat
DEMO-REAL.cmd
REM attendre health GGUF
SMOKE-PBD.cmd
```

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
| `train_lora.py` | QLoRA PEFT sur `Qwen/Qwen2.5-7B-Instruct` (GPU local) |
| `EdgeIA_QLoRA_Colab.ipynb` | Même flux sur **Google Colab** (recommandé sans CUDA local) |
| `pack_colab_dataset.cmd` | Zip JSONL train/val pour upload Colab |
| `RUN-SUITE-A-TRAIN.cmd` | Propensity + few-shots (CPU) |
| `export_gguf.md` | Merge + quantize + branchement `MODEL_PATH` |
| `adapters/` | Sortie LoRA (**gitignorée**) |
| `import_module/` | Import offline des documents fournis (RAG / langues / catalogue / clients / guardrails) → artefacts Zero-PII. Voir [import_module/README.md](import_module/README.md) et `ai-service\IMPORT-DATASETS.cmd`. |

## Hyperparams (défaut PFE)

- LoRA r=16, alpha=32, dropout 0.05  
- seq 256, batch 1 × accum 8, lr 2e-4, 2 epochs  
- 4-bit NF4 (bitsandbytes)

## Règle Zero-PII

Chaque cible assistant doit contenir `[CIVILITE]`, `[SOLDE_POINTS]`, `[NOM_SECTEUR]` littéraux — jamais de vrais noms / téléphones.
