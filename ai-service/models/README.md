# Placez ici votre fichier modèle GGUF (non versionné — trop lourd).
#
# Fichier recommandé (bartowski, Q4_K_M) :
#   Qwen2.5-7B-Instruct-Q4_K_M.gguf
#   Taille approx. : 4–5 Go
#
# Téléchargement Windows (double-clic) :
#   scripts\download-gguf.cmd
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
# Variable d'environnement :
#   MODEL_PATH=/models/Qwen2.5-7B-Instruct-Q4_K_M.gguf
#
# Image Docker — AI_BUILD_TARGET :
#   stub (défaut) — sans llama-cpp → stub Zero-PII même si le .gguf est monté
#   gguf          — AI_BUILD_TARGET=gguf docker compose up --build ai-service
#                   (ou set AI_BUILD_TARGET=gguf puis DEMO-STACK.cmd)
#
# Vérifier : GET http://localhost:8000/health → stub_mode / model_loaded
#
# Sans GGUF : la démo stub reste valide pour Zero-PII / pipeline (voir docs/demo-runbook.md).
