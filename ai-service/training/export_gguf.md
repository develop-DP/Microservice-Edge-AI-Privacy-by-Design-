# Export LoRA → GGUF (EdgeIA)

Après `python train_lora.py` **ou** le notebook Colab [`EdgeIA_QLoRA_Colab.ipynb`](EdgeIA_QLoRA_Colab.ipynb), les adapters sont dans `adapters/loyalty-qlora/` (local) ou `/content/adapters/loyalty-qlora` (Colab).
L’inférence prod reste **llama-cpp + GGUF** (pas PyTorch dans `ai-service`).

**Chemin recommandé sans GPU local :** Colab (notebook) → download `loyalty-lora-Q4_K_M.gguf` → `ai-service/models/` → `DEV-HOST.cmd` (préfère auto le LoRA).

## 1. Merger LoRA dans le modèle base (GPU / machine d’export)

```bash
cd ai-service/training
pip install -r requirements-train.txt

python - <<'PY'
from pathlib import Path
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer
import torch

base = "Qwen/Qwen2.5-7B-Instruct"
adapter = "adapters/loyalty-qlora"
out = Path("export/loyalty-lora-merged")
out.mkdir(parents=True, exist_ok=True)

tok = AutoTokenizer.from_pretrained(base, trust_remote_code=True)
model = AutoModelForCausalLM.from_pretrained(
    base, torch_dtype=torch.float16, device_map="auto", trust_remote_code=True
)
model = PeftModel.from_pretrained(model, adapter)
model = model.merge_and_unload()
model.save_pretrained(out)
tok.save_pretrained(out)
print("Merged →", out)
PY
```

## 2. Convertir en GGUF + quantizer Q4_K_M

Clone [llama.cpp](https://github.com/ggerganov/llama.cpp) et utilise ses scripts (versions évoluent) :

```bash
# Exemple typique (adapter les chemins / noms de scripts à ta version llama.cpp)
python convert_hf_to_gguf.py export/loyalty-lora-merged --outfile export/loyalty-lora-f16.gguf
./llama-quantize export/loyalty-lora-f16.gguf ../../models/loyalty-lora-Q4_K_M.gguf Q4_K_M
```

Fichier cible monorepo :

`ai-service/models/loyalty-lora-Q4_K_M.gguf`

## 3. Brancher dans EdgeIA

`.env` (ou variables Compose) :

```bat
set AI_BUILD_TARGET=gguf
set MODEL_PATH=/models/loyalty-lora-Q4_K_M.gguf
set MODEL_NAME=loyalty-lora-gguf
```

Local hors Docker / DEV-HOST :

```bat
REM Placez le GGUF dans ai-service\models\loyalty-lora-Q4_K_M.gguf
REM DEV-HOST.cmd et scripts\dev-host-ai.cmd preferent automatiquement le LoRA s'il existe.
DEV-HOST.cmd qdrant
```

Ou forcer dans `ai-service\.env` :

```bat
set MODEL_PATH=./models/loyalty-lora-Q4_K_M.gguf
set MODEL_NAME=loyalty-lora-gguf
```

Inférence GPU (PC NVIDIA uniquement, pas Surface) :

```bat
set MODEL_N_GPU_LAYERS=28
```

Defaut `0` = CPU. Voir commentaires dans `ai-service\.env.example`.

Puis :

```bat
./scripts/demo.sh
curl -s http://localhost:8000/health
```

Attendu : `stub_mode=false`, `model_loaded=true`, `model_path` pointe vers le LoRA GGUF.

## 4. Comparatif avant / après

Remplir la section « LoRA vs base » de `docs/checklist-mesures-cpu.md` :
4 langues × 3 secteurs, présence des placeholders, latence, qualité perçue.
