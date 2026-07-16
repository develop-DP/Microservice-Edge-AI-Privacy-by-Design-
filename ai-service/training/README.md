# Training — LoRA / QLoRA EdgeIA (Zero-PII)

Pipeline **hors chemin critique CDC** : le produit tourne déjà avec le GGUF Qwen2.5-7B + RAG.
Ce dossier permet d’**adapter** le modèle aux SMS fidélité multilingues, puis de **réexporterer un GGUF**.

## Prérequis

| Étape | Besoin |
|-------|--------|
| Dataset | Python 3.11+ (CPU OK) |
| QLoRA train | **GPU CUDA** (Colab T4/A100 ou machine locale) |
| Export GGUF | GPU/CPU + [llama.cpp](https://github.com/ggerganov/llama.cpp) |

Sur CPU seul : génère le dataset ; **n’essaie pas** `train_lora.py` (refus explicite).

## Commandes rapides

```bat
cd /d C:\Users\surface\OneDrive\Desktop\edgeIA\ai-service\training
python -m venv .venv-train
.venv-train\Scripts\python.exe -m pip install -r requirements-train.txt
.venv-train\Scripts\python.exe -m pip install pyarrow
REM Lexique + glossaire + corpus langues/*.parquet (si présent) :
.venv-train\Scripts\python.exe build_dataset.py
REM Sans parquet :
.venv-train\Scripts\python.exe build_dataset.py --no-parquet
REM Sur GPU uniquement :
.venv-train\Scripts\python.exe train_lora.py --epochs 2
```

Puis suivre [export_gguf.md](export_gguf.md).

## Contenu

| Fichier | Rôle |
|---------|------|
| `build_dataset.py` | Lexique + glossaire + parquet `langues/` → JSONL ChatML Zero-PII |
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
