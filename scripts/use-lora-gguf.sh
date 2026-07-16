#!/usr/bin/env bash
# Pointe .env vers le GGUF fine-tune LoRA (après training/export_gguf.md).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LORA="$ROOT/ai-service/models/loyalty-lora-Q4_K_M.gguf"
ENV_FILE="$ROOT/.env"

echo "=== edgeIA — activer GGUF LoRA ==="

[[ -f "$LORA" ]] || {
  echo "ERREUR : introuvable : $LORA"
  echo "Suivre : ai-service/training/export_gguf.md"
  exit 1
}

[[ -f "$ENV_FILE" ]] || cp "$ROOT/.env.example" "$ENV_FILE"

tmp="$(mktemp)"
grep -v -E '^(MODEL_PATH|MODEL_NAME|AI_BUILD_TARGET)=' "$ENV_FILE" > "$tmp" || true
{
  cat "$tmp"
  echo "MODEL_PATH=/models/loyalty-lora-Q4_K_M.gguf"
  echo "MODEL_NAME=loyalty-lora-gguf"
  echo "AI_BUILD_TARGET=gguf"
} > "$ENV_FILE"
rm -f "$tmp"

echo "OK — .env mis à jour (loyalty-lora-gguf)."
echo "Relancer : docker compose up -d --build ai-service"
echo "  ou      : ./scripts/dev-local.sh ai"
