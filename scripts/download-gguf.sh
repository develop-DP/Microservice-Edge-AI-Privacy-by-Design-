#!/usr/bin/env bash
# Télécharge le GGUF documenté (Qwen2.5-7B Q4_K_M) dans ai-service/models (~4–5 Go).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODEL_DIR="$ROOT/ai-service/models"
MODEL_FILE="Qwen2.5-7B-Instruct-Q4_K_M.gguf"
REPO="bartowski/Qwen2.5-7B-Instruct-GGUF"
TARGET="$MODEL_DIR/$MODEL_FILE"

echo "=== edgeIA — download GGUF ==="
echo "Destination : $TARGET"

if [[ -f "$TARGET" ]]; then
  echo "Déjà présent — rien à télécharger."
  ls -lh "$TARGET"
  echo "Ensuite : AI_BUILD_TARGET=gguf puis ./scripts/demo.sh"
  exit 0
fi

mkdir -p "$MODEL_DIR"
command -v python3 >/dev/null 2>&1 || command -v python >/dev/null 2>&1 || {
  echo "ERREUR : python3 introuvable"
  echo "Manuel : pip install -U 'huggingface_hub[cli]'"
  echo "  huggingface-cli download $REPO $MODEL_FILE --local-dir ai-service/models"
  exit 1
}

PY=python3
command -v python3 >/dev/null 2>&1 || PY=python
"$PY" -m pip install -U "huggingface_hub[cli]"
"$PY" -c "from huggingface_hub import hf_hub_download; hf_hub_download(repo_id='$REPO', filename='$MODEL_FILE', local_dir=r'$MODEL_DIR')"

if [[ -f "$TARGET" ]]; then
  echo "OK — modèle présent :"
  ls -lh "$TARGET"
  echo "Build : AI_BUILD_TARGET=gguf  |  Health : curl -s http://localhost:8000/health"
  exit 0
fi

echo "Échec téléchargement — voir ai-service/models/README.md"
exit 1
