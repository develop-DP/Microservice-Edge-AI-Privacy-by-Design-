#!/usr/bin/env bash
# Dev hybride : services natifs. Docker optionnel (postgres/redis) sauf mode nodocker.
# Usage :
#   ./scripts/dev-local.sh              # infra Docker + 3 services
#   ./scripts/dev-local.sh stub         # idem, AI stub
#   ./scripts/dev-local.sh nodocker     # SANS Docker (H2 + cache mémoire + AI stub)
#   ./scripts/dev-local.sh infra|ai|backend|frontend
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

CMD="${1:-all}"
STUB=0
NODOCKER=0
if [[ "$CMD" == "stub" ]]; then
  STUB=1
  CMD="all"
fi
if [[ "$CMD" == "nodocker" || "$CMD" == "offline" ]]; then
  NODOCKER=1
  STUB=1
  CMD="all"
fi
if [[ "${DEV_STUB:-}" == "1" ]]; then
  STUB=1
fi
if [[ "${DEV_NODOCKER:-}" == "1" ]]; then
  NODOCKER=1
  STUB=1
fi

NPM=npm
command -v npm.cmd >/dev/null 2>&1 && NPM=npm.cmd

die() { echo "ERREUR : $*" >&2; exit 1; }

need() { command -v "$1" >/dev/null 2>&1 || die "'$1' introuvable dans PATH"; }

# Attend qu'un endpoint HTTP réponde (évite les ECONNREFUSED Vite au cold start).
# Usage: wait_http URL NOM [timeout_s] [pid]
wait_http() {
  local url="$1" name="$2" timeout="${3:-240}" pid="${4:-}"
  local elapsed=0
  need curl
  echo "[wait] $name — $url (max ${timeout}s) ..."
  while (( elapsed < timeout )); do
    if [[ -n "$pid" ]] && ! kill -0 "$pid" 2>/dev/null; then
      die "$name s'est arrêté avant d'être prêt ($url)"
    fi
    if curl -sf -m 2 "$url" >/dev/null 2>&1; then
      echo "[OK] $name prêt (${elapsed}s)"
      return 0
    fi
    sleep 2
    elapsed=$((elapsed + 2))
  done
  die "$name pas prêt après ${timeout}s — vérifie les logs ($url)"
}

infra() {
  need docker
  docker info >/dev/null 2>&1 || die "Docker Desktop n'est pas démarré (ou utilise : ./scripts/dev-local.sh nodocker)"
  [[ -f .env ]] || cp .env.example .env
  echo "[infra] postgres + redis ..."
  docker compose up -d postgres redis
  echo "[OK] postgres :5432  redis :6379"
}

run_ai() {
  need python
  cd "$ROOT/ai-service"
  [[ -f .env ]] || cp .env.example .env
  if [[ "$STUB" == "1" ]]; then
    if ! grep -q '^STUB_MODE_FORCE=true' .env 2>/dev/null; then
      echo 'STUB_MODE_FORCE=true' >> .env
      echo "[OK] STUB_MODE_FORCE=true"
    fi
  fi
  if [[ ! -x .venv/bin/python && ! -x .venv/Scripts/python.exe ]]; then
    echo "[ai] création venv ..."
    python -m venv .venv
  fi
  if [[ -f .venv/bin/activate ]]; then
    PY=.venv/bin/python
  else
    PY=.venv/Scripts/python.exe
  fi
  "$PY" -m pip install -q -r requirements.txt
  echo "[ai] http://localhost:8000/docs"
  exec "$PY" -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
}

run_backend() {
  need mvn
  need java
  cd "$ROOT/backend-service"
  export AI_SERVICE_URL="${AI_SERVICE_URL:-http://localhost:8000}"

  if [[ "$NODOCKER" == "1" ]]; then
    echo "[backend] profils=dev,nodocker (H2 + cache mémoire — pas Docker)"
    exec mvn -q spring-boot:run -Dspring-boot.run.profiles=dev,nodocker
  fi

  export SPRING_DATASOURCE_URL="${SPRING_DATASOURCE_URL:-jdbc:postgresql://localhost:5432/loyaltyswitch}"
  export SPRING_DATASOURCE_USERNAME="${SPRING_DATASOURCE_USERNAME:-loyalty_user}"
  export SPRING_DATASOURCE_PASSWORD="${SPRING_DATASOURCE_PASSWORD:-loyalty_pass}"
  export REDIS_HOST="${REDIS_HOST:-localhost}"
  export REDIS_PORT="${REDIS_PORT:-6379}"
  echo "[backend] http://localhost:8080/swagger-ui.html"
  exec mvn -q spring-boot:run -Dspring-boot.run.profiles=dev
}

run_frontend() {
  need "$NPM"
  cd "$ROOT/frontend"
  if [[ ! -d node_modules ]]; then
    echo "[frontend] $NPM install ..."
    "$NPM" install --no-audit --no-fund
  fi
  echo "[frontend] http://localhost:5173"
  exec "$NPM" run dev
}

run_all() {
  if [[ "$NODOCKER" == "1" ]]; then
    echo "[mode] SANS Docker — H2 + cache mémoire + AI stub"
  else
    infra
  fi
  echo
  echo "Démarrage AI → backend → frontend (Ctrl+C arrête tout)"
  echo "  L'UI Vite ne démarre qu'après AI:8000 et backend:8080 (évite ECONNREFUSED)."
  echo

  export DEV_STUB="$STUB"
  export DEV_NODOCKER="$NODOCKER"

  DEV_STUB="$STUB" DEV_NODOCKER="$NODOCKER" bash "$ROOT/scripts/dev-local.sh" ai &
  PID_AI=$!
  wait_http "http://127.0.0.1:8000/health" "AI" 180 "$PID_AI"

  DEV_NODOCKER="$NODOCKER" bash "$ROOT/scripts/dev-local.sh" backend &
  PID_BE=$!
  # Spring/Maven cold start (JPA + Flyway) peut prendre 1–3 min
  wait_http "http://127.0.0.1:8080/actuator/health" "Backend" 300 "$PID_BE"

  bash "$ROOT/scripts/dev-local.sh" frontend &
  PID_FE=$!
  wait_http "http://127.0.0.1:5173/" "Frontend" 120 "$PID_FE"

  echo
  echo "[OK] Stack prête — ouvre http://localhost:5173"
  echo "  Backend   http://localhost:8080/swagger-ui.html"
  echo "  AI        http://localhost:8000/docs"
  echo "  login     demo / demo"
  echo

  cleanup() {
    echo
    echo "Arrêt des services locaux ..."
    kill "$PID_AI" "$PID_BE" "$PID_FE" 2>/dev/null || true
    wait 2>/dev/null || true
  }
  trap cleanup EXIT INT TERM
  wait
}

usage() {
  cat <<EOF
Usage: ./scripts/dev-local.sh [all|stub|nodocker|infra|ai|backend|frontend]

  all       postgres/redis (Docker) + 3 services
  stub      comme all, AI sans GGUF
  nodocker  SANS Docker — H2 + cache mémoire + AI stub (recommandé si Docker lent)
  infra     postgres + redis seuls
  ai|backend|frontend
EOF
}

case "$CMD" in
  all)       run_all ;;
  infra)     infra ;;
  ai)        run_ai ;;
  backend)   run_backend ;;
  frontend)  run_frontend ;;
  -h|--help|help) usage ;;
  *) die "commande inconnue: $CMD (voir --help)" ;;
esac
