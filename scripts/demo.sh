#!/usr/bin/env bash
# Stack Docker démo (quand tu as besoin du compose complet — pas le quotidien).
# Usage :
#   ./scripts/demo.sh              # core (postgres, redis, ai, backend, frontend)
#   ./scripts/demo.sh real         # GGUF + Qdrant (JWT off) — démo soutenance UI
#   ./scripts/demo.sh soutenance   # + auth, gateway, observability, qdrant (gguf)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

MODE="${1:-core}"

die() { echo "ERREUR : $*" >&2; exit 1; }

has_gguf() {
  [[ -f ai-service/models/Qwen2.5-7B-Instruct-Q4_K_M.gguf ]] \
    || [[ -f ai-service/models/loyalty-lora-Q4_K_M.gguf ]]
}

warn_gguf() {
  if has_gguf; then
    echo "GGUF détecté — AI_BUILD_TARGET=gguf"
  else
    echo "AVERTISSEMENT : pas de .gguf → stub Zero-PII"
    echo "  ./scripts/download-gguf.sh  puis AI_BUILD_TARGET=gguf"
  fi
}

command -v docker >/dev/null 2>&1 || die "docker introuvable"
docker info >/dev/null 2>&1 || die "Docker Desktop n'est pas démarré"
[[ -f .env ]] || cp .env.example .env

case "$MODE" in
  core|"")
    echo "=== edgeIA demo — compose core ==="
    warn_gguf
    docker compose up -d --build
    echo
    echo "UI       http://localhost:5173"
    echo "Backend  http://localhost:8080/actuator/health"
    echo "AI       http://localhost:8000/health"
    ;;
  real|gguf-qdrant)
    echo "=== edgeIA demo — real (GGUF + Qdrant, JWT off) ==="
    warn_gguf
    export AI_BUILD_TARGET=gguf
    export QDRANT_ENABLED=true
    export STUB_MODE_FORCE=false
    export SPRING_PROFILES_ACTIVE=dev
    export VITE_AUTH_ENABLED=false
    if ! has_gguf; then
      echo "Conseil : lancez d'abord ./scripts/download-gguf.sh (~4–5 Go)"
    fi
    docker compose --profile qdrant up -d --build
    echo
    echo "UI       http://localhost:5173"
    echo "Backend  http://localhost:8080/actuator/health"
    echo "AI       http://localhost:8000/health  (stub_mode:false, qdrant_connected:true)"
    echo "Qdrant   http://localhost:6333"
    ;;
  soutenance|full)
    echo "=== edgeIA demo — soutenance (profils + GGUF) ==="
    warn_gguf
    export QDRANT_ENABLED=true
    export SPRING_PROFILES_ACTIVE=prod
    export VITE_AUTH_ENABLED=true
    export STUB_MODE_FORCE=false
    if has_gguf; then
      export AI_BUILD_TARGET="${AI_BUILD_TARGET:-gguf}"
    else
      export AI_BUILD_TARGET="${AI_BUILD_TARGET:-stub}"
      echo "AVERTISSEMENT : soutenance sans GGUF — téléchargez le modèle pour la preuve jury"
    fi
    docker compose \
      --profile auth --profile gateway \
      --profile observability --profile qdrant \
      up -d --build
    echo
    echo "UI         http://localhost:5173"
    echo "Gateway    http://localhost:8088"
    echo "Keycloak   http://localhost:8180  (admin/admin — demo/demo)"
    echo "Grafana    http://localhost:3000"
    echo "Prometheus http://localhost:9090"
    echo "Qdrant     http://localhost:6333"
    ;;
  -h|--help|help)
    echo "Usage: ./scripts/demo.sh [core|real|soutenance]"
    echo "  core        stack de base"
    echo "  real        GGUF + Qdrant, JWT off (recommandé UI soutenance)"
    echo "  soutenance  + auth, gateway, observability, qdrant"
    ;;
  *)
    die "mode inconnu: $MODE (core|real|soutenance)"
    ;;
esac

echo
echo "Runbook : docs/demo-runbook.md"
docker compose ps
