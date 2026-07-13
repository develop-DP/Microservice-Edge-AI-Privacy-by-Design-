# Placez ici votre fichier modèle GGUF (non versionné — trop lourd).
#
# Fichier recommandé (bartowski, Q4_K_M) :
#   Qwen2.5-7B-Instruct-Q4_K_M.gguf
#
# Téléchargement (Hugging Face CLI) — à lancer sur votre machine :
#
#   pip install -U "huggingface_hub[cli]"
#   huggingface-cli download bartowski/Qwen2.5-7B-Instruct-GGUF \
#     Qwen2.5-7B-Instruct-Q4_K_M.gguf \
#     --local-dir ./ai-service/models
#
# Montage Docker (déjà dans docker-compose.yml) :
#   ./ai-service/models → /models:ro
#
# Variable d'environnement :
#   MODEL_PATH=/models/Qwen2.5-7B-Instruct-Q4_K_M.gguf
#
# Image Docker :
#   stub (défaut) — sans llama-cpp → stub Zero-PII même si le .gguf est monté
#   gguf          — AI_BUILD_TARGET=gguf docker compose up --build ai-service
#
# Vérifier : GET http://localhost:8000/health → stub_mode / model_loaded
