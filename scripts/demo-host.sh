#!/usr/bin/env bash
# DEV-HOST (hybride) — Postgres/Redis (+ Qdrant opt.) en Docker ; AI + Backend (+ FE) sur l'hôte.
# Remplace / complète DEV-HOST.cmd Windows.
#
# Usage:
#   ./scripts/demo-host.sh              # PG+Redis Docker, AI stub/GGUF host, BE host
#   ./scripts/demo-host.sh qdrant       # + profil Qdrant
#   ./scripts/demo-host.sh smoke        # smoke si stack déjà up
#   ./scripts/demo-host.sh stop         # arrête process hôte + compose infra
#   ./scripts/demo-host.sh nodocker     # fallback H2 (pas de Docker) → demo-host-nodocker.sh
#
# Env utiles :
#   STUB_MODE_FORCE=true|false   (défaut: true si pas de GGUF)
#   SKIP_FRONTEND=1              ne démarre pas Vite
#   AI_PORT=8000 BACKEND_PORT=8080 FE_PORT=5173
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PID_DIR="${TMPDIR:-/tmp}/edgeia-dev-host"
mkdir -p "$PID_DIR"
MODE="${1:-up}"
AI_PORT="${AI_PORT:-8000}"
BACKEND_PORT="${BACKEND_PORT:-8080}"
FE_PORT="${FE_PORT:-5173}"

die() { echo "ERREUR : $*" >&2; exit 1; }
have_docker() { command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; }
have_gguf() {
  [[ -f ai-service/models/Qwen2.5-7B-Instruct-Q4_K_M.gguf ]] \
    || [[ -f ai-service/models/loyalty-lora-Q4_K_M.gguf ]]
}

wait_http() {
  local url="$1" label="$2" n="${3:-45}"
  local code=000
  for i in $(seq 1 "$n"); do
    code=$(curl -s -m 2 -o /dev/null -w "%{http_code}" "$url" 2>/dev/null || echo 000)
    if [[ "$code" == "200" ]]; then
      echo "OK  $label (HTTP 200, try=$i)"
      return 0
    fi
    sleep 2
  done
  echo "FAIL $label (last HTTP $code) — logs: $PID_DIR/"
  return 1
}

stop_host_procs() {
  for name in ai backend frontend; do
    if [[ -f "$PID_DIR/$name.pid" ]]; then
      pid=$(cat "$PID_DIR/$name.pid" || true)
      if [[ -n "${pid:-}" ]] && kill -0 "$pid" 2>/dev/null; then
        echo "stop $name pid=$pid"
        kill "$pid" 2>/dev/null || true
        sleep 1
        kill -9 "$pid" 2>/dev/null || true
      fi
      rm -f "$PID_DIR/$name.pid"
    fi
  done
}

stop_all() {
  stop_host_procs
  if have_docker; then
    echo "=== docker compose stop infra ==="
    # Ne stoppe que l'infra DEV-HOST (pas toute une stack soutenance éventuelle)
    docker compose stop postgres redis 2>/dev/null || true
    docker compose --profile qdrant stop qdrant 2>/dev/null || true
  fi
  echo "stopped"
}

start_infra() {
  local with_qdrant="${1:-0}"
  [[ -f .env ]] || cp .env.example .env
  if ! have_docker; then
    echo "Docker indisponible → bascule automatique nodocker (H2)"
    exec "$ROOT/scripts/demo-host-nodocker.sh" up
  fi
  echo "=== Docker infra (postgres + redis${with_qdrant:+ + qdrant}) ==="
  if [[ "$with_qdrant" == "1" ]]; then
    export QDRANT_ENABLED=true
    docker compose --profile qdrant up -d postgres redis qdrant
  else
    docker compose up -d postgres redis
  fi
  # wait postgres
  for i in $(seq 1 30); do
    if docker exec loyalty_postgres pg_isready -U loyalty_user -d loyaltyswitch >/dev/null 2>&1; then
      echo "OK  postgres ready"
      break
    fi
    sleep 2
  done
}

start_ai() {
  if curl -s -m 2 -o /dev/null -w "%{http_code}" "http://127.0.0.1:${AI_PORT}/health" 2>/dev/null | grep -q 200; then
    echo "AI déjà UP :${AI_PORT}"
    return 0
  fi
  command -v python3 >/dev/null || die "python3 requis — ai-service/SETUP-PY312.md"
  python3 -c "import fastapi,uvicorn" 2>/dev/null || die "pip install -r ai-service/requirements.txt"

  local stub=true
  if [[ "${STUB_MODE_FORCE:-}" == "false" ]] && have_gguf; then
    stub=false
  elif have_gguf && [[ "${STUB_MODE_FORCE:-}" != "true" ]]; then
    # GGUF présent : tenter réel si llama_cpp importable
    if python3 -c "import llama_cpp" 2>/dev/null; then
      stub=false
    else
      echo "AVERTISSEMENT : GGUF présent mais llama_cpp absent → stub (pip install -r ai-service/requirements-gguf-host.txt)"
      stub=true
    fi
  fi

  echo "=== start AI host :${AI_PORT} (stub=$stub) ==="
  (
    cd "$ROOT/ai-service"
    export ALLOW_STUB_FALLBACK=true
    if [[ "$stub" == "true" ]]; then
      export STUB_MODE_FORCE=true
      export QDRANT_ENABLED="${QDRANT_ENABLED:-false}"
    else
      export STUB_MODE_FORCE=false
      export QDRANT_ENABLED="${QDRANT_ENABLED:-false}"
    fi
    nohup python3 -m uvicorn app.main:app --host 127.0.0.1 --port "$AI_PORT" \
      >"$PID_DIR/ai.log" 2>&1 &
    echo $! >"$PID_DIR/ai.pid"
  )
  wait_http "http://127.0.0.1:${AI_PORT}/health" "ai /health" 40
}

start_backend() {
  if curl -s -m 2 -o /dev/null -w "%{http_code}" "http://127.0.0.1:${BACKEND_PORT}/actuator/health" 2>/dev/null | grep -q 200; then
    echo "Backend déjà UP :${BACKEND_PORT}"
    return 0
  fi
  local jar="$ROOT/backend-service/target/edgeAI-1.0.0.jar"
  if [[ ! -f "$jar" ]]; then
    echo "=== package backend ==="
    (cd "$ROOT/backend-service" && sh mvnw -q -DskipITs -DskipTests package)
  fi
  [[ -f "$jar" ]] || die "jar backend introuvable"

  echo "=== start backend host :${BACKEND_PORT} (profile=dev, PG localhost) ==="
  (
    cd "$ROOT/backend-service"
    export SPRING_DATASOURCE_URL="${SPRING_DATASOURCE_URL:-jdbc:postgresql://localhost:5432/loyaltyswitch?sslmode=disable}"
    export SPRING_DATASOURCE_USERNAME="${SPRING_DATASOURCE_USERNAME:-loyalty_user}"
    export SPRING_DATASOURCE_PASSWORD="${SPRING_DATASOURCE_PASSWORD:-loyalty_pass}"
    export REDIS_HOST="${REDIS_HOST:-localhost}"
    export AI_SERVICE_URL="${AI_SERVICE_URL:-http://127.0.0.1:${AI_PORT}}"
    nohup java -jar "$jar" --spring.profiles.active=dev \
      --server.port="$BACKEND_PORT" \
      >"$PID_DIR/backend.log" 2>&1 &
    echo $! >"$PID_DIR/backend.pid"
  )
  wait_http "http://127.0.0.1:${BACKEND_PORT}/actuator/health" "backend /actuator/health" 60
}

start_frontend() {
  [[ "${SKIP_FRONTEND:-0}" == "1" ]] && { echo "SKIP frontend"; return 0; }
  if curl -s -m 2 -o /dev/null -w "%{http_code}" "http://127.0.0.1:${FE_PORT}/" 2>/dev/null | grep -qE '200|304'; then
    echo "Frontend déjà UP :${FE_PORT}"
    return 0
  fi
  command -v npm >/dev/null || { echo "SKIP frontend (npm absent)"; return 0; }
  echo "=== start frontend :${FE_PORT} ==="
  (
    cd "$ROOT/frontend"
    [[ -d node_modules ]] || npm ci
    export VITE_API_BASE_URL="${VITE_API_BASE_URL:-http://127.0.0.1:${BACKEND_PORT}}"
    nohup npm run dev -- --host 127.0.0.1 --port "$FE_PORT" \
      >"$PID_DIR/frontend.log" 2>&1 &
    echo $! >"$PID_DIR/frontend.pid"
  )
  # Vite peut répondre 200 un peu plus tard
  wait_http "http://127.0.0.1:${FE_PORT}/" "frontend" 30 || echo "WARN frontend pas encore prêt — voir $PID_DIR/frontend.log"
}

print_urls() {
  echo
  echo "=== DEV-HOST prêt ==="
  echo "UI       http://127.0.0.1:${FE_PORT}"
  echo "Backend  http://127.0.0.1:${BACKEND_PORT}/actuator/health"
  echo "AI       http://127.0.0.1:${AI_PORT}/health"
  echo "Logs     $PID_DIR/*.log"
  echo "Smoke    ./scripts/demo-smoke.sh"
  echo "Stop     ./scripts/demo-host.sh stop   (ou STOP-HOST.cmd)"
}

run_up() {
  local qdrant=0
  [[ "${1:-}" == "qdrant" ]] && qdrant=1
  start_infra "$qdrant"
  if [[ "$qdrant" == "1" ]]; then
    export QDRANT_ENABLED=true
  else
    export QDRANT_ENABLED=false
  fi
  start_ai
  start_backend
  start_frontend
  print_urls
  "$ROOT/scripts/demo-smoke.sh" "http://127.0.0.1:${BACKEND_PORT}" || true
}

case "$MODE" in
  stop) stop_all ;;
  smoke)
    wait_http "http://127.0.0.1:${BACKEND_PORT}/actuator/health" "backend" 5 \
      || die "Backend down — ./scripts/demo-host.sh"
    "$ROOT/scripts/demo-smoke.sh" "http://127.0.0.1:${BACKEND_PORT}"
    ;;
  nodocker)
    echo "Fallback sans Docker → demo-host-nodocker.sh"
    exec "$ROOT/scripts/demo-host-nodocker.sh" up
    ;;
  qdrant)
    run_up qdrant
    ;;
  up|""|host)
    run_up
    ;;
  *)
    die "usage: $0 [up|qdrant|smoke|stop|nodocker]"
    ;;
esac
