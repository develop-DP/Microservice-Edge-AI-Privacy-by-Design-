# Export LoRA → GGUF (EdgeIA)

Après `python train_lora.py`, les adapters sont dans `adapters/loyalty-qlora/`.
L’inférence prod reste **llama-cpp + GGUF** (pas PyTorch dans `ai-service`).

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

Local hors Docker :

```bat
set MODEL_PATH=./models/loyalty-lora-Q4_K_M.gguf
set MODEL_NAME=loyalty-lora-gguf
```

Puis :

```bat
./scripts/demo.sh
curl -s http://localhost:8000/health
```

Attendu : `stub_mode=false`, `model_loaded=true`, `model_path` pointe vers le LoRA GGUF.

## 4. Comparatif avant / après

Remplir la section « LoRA vs base » de `docs/checklist-mesures-cpu.md` :
4 langues × 3 secteurs, présence des placeholders, latence, qualité perçue.
