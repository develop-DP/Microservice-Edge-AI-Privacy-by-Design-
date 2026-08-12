#!/usr/bin/env bash
# Stack hôte sans Docker : AI (+ Qdrant optionnel) + backend (H2 nodocker) + smoke.
# Usage:
#   ./scripts/demo-host-nodocker.sh              # AI stub lexicon + BE + smoke
#   ./scripts/demo-host-nodocker.sh qdrant       # + Qdrant binaire hôte (RAG vectoriel)
#   ./scripts/demo-host-nodocker.sh smoke        # smoke seulement (services déjà up)
#   ./scripts/demo-host-nodocker.sh stop         # arrête les PID enregistrés
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PID_DIR="${TMPDIR:-/tmp}/edgeia-host"
mkdir -p "$PID_DIR"
MODE="${1:-up}"
WITH_QDRANT=0
[[ "$MODE" == "qdrant" ]] && WITH_QDRANT=1

die() { echo "ERREUR : $*" >&2; exit 1; }

stop_all() {
  "$ROOT/scripts/ensure-host-qdrant.sh" stop 2>/dev/null || true
  for name in ai backend; do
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

wait_http() {
  local url="$1" label="$2" n="${3:-40}"
  local code=000
  for i in $(seq 1 "$n"); do
    code=$(curl -s -m 2 -o /dev/null -w "%{http_code}" "$url" 2>/dev/null || echo 000)
    if [[ "$code" == "200" ]]; then
      echo "OK  $label (HTTP 200, try=$i)"
      return 0
    fi
    sleep 2
  done
  echo "FAIL $label (last HTTP $code)"
  return 1
}

start_ai() {
  command -v python3 >/dev/null || die "python3 requis (voir ai-service/SETUP-PY312.md)"
  python3 -c "import fastapi,uvicorn" 2>/dev/null || die "pip install -r ai-service/requirements.txt"
  if curl -s -m 2 -o /dev/null -w "%{http_code}" http://127.0.0.1:8000/health 2>/dev/null | grep -q 200; then
    echo "AI déjà UP :8000"
    return 0
  fi
  if [[ "$WITH_QDRANT" == "1" ]]; then
    echo "=== start AI :8000 (stub fallback + Qdrant RAG) ==="
    (
      cd "$ROOT/ai-service"
      # STUB_MODE_FORCE=false requis pour qdrant_wanted(); génération reste stub via ALLOW_STUB_FALLBACK
      export STUB_MODE_FORCE=false
      export ALLOW_STUB_FALLBACK=true
      export QDRANT_ENABLED=true
      export QDRANT_HOST=localhost
      export QDRANT_PORT=6333
      nohup python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8000 \
        >"$PID_DIR/ai.log" 2>&1 &
      echo $! >"$PID_DIR/ai.pid"
    )
  else
    echo "=== start AI stub :8000 (lexicon-local) ==="
    (
      cd "$ROOT/ai-service"
      export STUB_MODE_FORCE=true
      export ALLOW_STUB_FALLBACK=true
      export QDRANT_ENABLED=false
      nohup python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8000 \
        >"$PID_DIR/ai.log" 2>&1 &
      echo $! >"$PID_DIR/ai.pid"
    )
  fi
  wait_http "http://127.0.0.1:8000/health" "ai /health" 30
}

start_backend() {
  if curl -s -m 2 -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/actuator/health 2>/dev/null | grep -q 200; then
    echo "Backend déjà UP :8080"
    return 0
  fi
  local jar="$ROOT/backend-service/target/edgeAI-1.0.0.jar"
  if [[ ! -f "$jar" ]]; then
    echo "=== package backend ==="
    (cd "$ROOT/backend-service" && sh mvnw -q -DskipITs -DskipTests package)
  fi
  [[ -f "$jar" ]] || die "jar backend introuvable"
  echo "=== start backend nodocker :8080 ==="
  (
    cd "$ROOT/backend-service"
    nohup java -jar "$jar" --spring.profiles.active=dev,nodocker \
      >"$PID_DIR/backend.log" 2>&1 &
    echo $! >"$PID_DIR/backend.pid"
  )
  wait_http "http://127.0.0.1:8080/actuator/health" "backend /actuator/health" 45
}

print_urls() {
  echo
  echo "AI       http://127.0.0.1:8000/health"
  if [[ "$WITH_QDRANT" == "1" ]]; then
    echo "Qdrant   http://127.0.0.1:6333/dashboard  (host binary)"
  fi
  echo "Backend  http://127.0.0.1:8080/actuator/health"
  echo "Logs     $PID_DIR/*.log"
}

run_up() {
  if [[ "$WITH_QDRANT" == "1" ]]; then
    "$ROOT/scripts/ensure-host-qdrant.sh" up
  fi
  start_ai
  start_backend
  print_urls
  echo
  "$ROOT/scripts/demo-smoke.sh" http://127.0.0.1:8080
  echo
  if [[ "$WITH_QDRANT" == "1" ]]; then
    curl -sS http://127.0.0.1:8000/health | python3 -c 'import sys,json; d=json.load(sys.stdin); print("health:", {k:d.get(k) for k in ("stub_mode","qdrant_connected","rag_backend","generation_ready")})' || true
  else
    echo "Sans Docker + Qdrant RAG : ./scripts/demo-host-nodocker.sh qdrant"
  fi
}

case "$MODE" in
  stop)
    stop_all
    echo "stopped"
    ;;
  smoke)
    wait_http "http://127.0.0.1:8000/health" "ai" 5 || die "AI down — lancez sans arg ou 'up'|'qdrant'"
    wait_http "http://127.0.0.1:8080/actuator/health" "backend" 5 || die "Backend down"
    "$ROOT/scripts/demo-smoke.sh" http://127.0.0.1:8080
    ;;
  qdrant)
    WITH_QDRANT=1
    run_up
    ;;
  up|"")
    run_up
    ;;
  *)
    die "usage: $0 [up|qdrant|smoke|stop]"
    ;;
esac
