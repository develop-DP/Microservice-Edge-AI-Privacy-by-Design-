# Placez ici votre fichier modèle GGUF (non versionné — trop lourd).
#
# Fichier recommandé (bartowski, Q4_K_M) :
#   Qwen2.5-7B-Instruct-Q4_K_M.gguf
#   Taille approx. : 4–5 Go
#
# Après fine-tune LoRA (voir ../training/) :
#   loyalty-lora-Q4_K_M.gguf
#   MODEL_PATH=/models/loyalty-lora-Q4_K_M.gguf
#   MODEL_NAME=loyalty-lora-gguf
#
# Téléchargement Windows (cmd.exe, hors Cursor si GPO) :
#   DOWNLOAD-GGUF.cmd
#   DEMO-REAL.cmd          # download si besoin + stack GGUF + Qdrant
#
# Ou Git Bash :
#   ./scripts/download-gguf.sh
#   ./scripts/demo.sh real
#
# Ou Hugging Face CLI :
#
#   pip install -U "huggingface_hub[cli]"
#   huggingface-cli download bartowski/Qwen2.5-7B-Instruct-GGUF \
#     Qwen2.5-7B-Instruct-Q4_K_M.gguf \
#     --local-dir ./ai-service/models
#
# Checksum : après download, comparer le SHA256 affiché sur la page Hugging Face
# du fichier (repo bartowski/Qwen2.5-7B-Instruct-GGUF) — ne pas inventer de hash ici.
#
# Montage Docker (déjà dans docker-compose.yml) :
#   ./ai-service/models → /models:ro
#
# Variables d'environnement :
#   MODEL_PATH=/models/Qwen2.5-7B-Instruct-Q4_K_M.gguf
#   MODEL_N_THREADS=0   (0 = auto min(CPU, 8))
#   MODEL_N_BATCH=512
#   MODEL_WARMUP=true
#
# Image Docker — AI_BUILD_TARGET :
#   stub (léger) — sans llama-cpp → stub Zero-PII même si le .gguf est monté
#   gguf          — AI_BUILD_TARGET=gguf (défaut .env.example) puis ./scripts/demo.sh real
#
# Vérifier : GET http://localhost:8000/health
#   → stub_mode=false, model_loaded=true, qdrant_connected=true, rag_backend=qdrant
#
# Sans GGUF : la démo stub reste valide pour Zero-PII / pipeline (voir docs/demo-runbook.md).
