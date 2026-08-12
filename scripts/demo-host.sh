#!/usr/bin/env bash
# DEV-HOST (hybride) — infra Docker + AI/Backend/Frontend sur l'hôte.
#
# Usage:
#   ./scripts/demo-host.sh                 # PG+Redis + AI/BE/FE (JWT off)
#   ./scripts/demo-host.sh qdrant          # + Qdrant RAG
#   ./scripts/demo-host.sh full            # + Keycloak/JWT + Gateway :8088 + Observability
#                                          #   (+ Qdrant). Alias: soutenance
#   ./scripts/demo-host.sh smoke           # smoke si stack déjà up
#   ./scripts/demo-host.sh stop            # arrête process hôte + infra DEV-HOST
#   ./scripts/demo-host.sh nodocker        # fallback H2 (pas de Docker)
#
# Env utiles :
#   STUB_MODE_FORCE=true|false
#   SKIP_FRONTEND=1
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

COMPOSE_BASE=(docker compose -f docker-compose.yml)
COMPOSE_FULL=(docker compose -f docker-compose.yml -f docker-compose.dev-host.yml)

die() { echo "ERREUR : $*" >&2; exit 1; }
have_docker() { command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; }

docker_can_run_containers() {
  # Daemon OK ≠ overlayfs utilisable (VM cloud / rootless restreint)
  have_docker || return 1
  # test minimal : create+rm alpine/hello-world trop lourd ; inspect storage
  if docker info 2>/dev/null | grep -qi 'Storage Driver: overlay'; then
    # tentative non destructive : list containers (ne prouve pas le mount)
    return 0
  fi
  return 0
}

explain_docker_overlay_failure() {
  cat >&2 <<'EOF'
ERREUR Docker : le daemon répond mais les conteneurs échouent souvent avec
  overlayfs mount: invalid argument / whiteout operation not permitted
Sur une VM cloud agent, Docker Desktop Windows de l'utilisateur N'EST PAS
ce daemon. Contournements :
  1) Sur votre PC Windows (Docker Desktop vert) :
       STOP-HOST.cmd
       DEV-HOST.cmd qdrant
       REM ou : DEV-HOST.cmd full
  2) Ici sans conteneurs :
       ./scripts/demo-host.sh nodocker qdrant
EOF
}

have_gguf() {
  [[ -f ai-service/models/Qwen2.5-7B-Instruct-Q4_K_M.gguf ]] \
    || [[ -f ai-service/models/loyalty-lora-Q4_K_M.gguf ]]
}

wait_http() {
  local url="$1" label="$2" n="${3:-45}"
  local code=000
  for i in $(seq 1 "$n"); do
    code=$(curl -s -m 2 -o /dev/null -w "%{http_code}" "$url" 2>/dev/null || echo 000)
    if [[ "$code" == "200" || "$code" == "302" ]]; then
      echo "OK  $label (HTTP $code, try=$i)"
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
  # Orphelins (PID file perdu) occupant les ports DEV-HOST
  free_port() {
    local port="$1"
    local pids
    pids=$(ss -lptn "sport = :$port" 2>/dev/null | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | sort -u)
    if [[ -z "${pids:-}" ]]; then
      pids=$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)
    fi
    for p in $pids; do
      echo "free :$port pid=$p"
      kill "$p" 2>/dev/null || true
      sleep 1
      kill -9 "$p" 2>/dev/null || true
    done
  }
  free_port "$AI_PORT"
  free_port "$BACKEND_PORT"
  free_port "$FE_PORT"
}

port_listening() {
  local port="$1"
  ss -ltn "sport = :$port" 2>/dev/null | grep -q ":$port" \
    || netstat -ltn 2>/dev/null | grep -q ":$port " \
    || return 1
}

assert_ports_free_or_die() {
  local busy=0
  for port in "$AI_PORT" "$BACKEND_PORT" "$FE_PORT"; do
    if port_listening "$port"; then
      # Si health répond déjà OK, on laisse start_* court-circuiter
      continue
    fi
  done
  if port_listening "$AI_PORT" \
    && ! curl -sf -m 2 "http://127.0.0.1:${AI_PORT}/health" >/dev/null 2>&1; then
    echo "Port ${AI_PORT} deja en LISTENING (service non-EdgeIA ou planté)" >&2
    busy=1
  fi
  if [[ "$busy" == "1" ]]; then
    die "port deja utilise — arrete l'ancienne stack :
  ./scripts/demo-host.sh stop
  STOP-HOST.cmd   (Windows)
Puis : ./scripts/demo-host.sh qdrant"
  fi
}

stop_all() {
  stop_host_procs
  "$ROOT/scripts/ensure-host-qdrant.sh" stop 2>/dev/null || true
  if have_docker; then
    echo "=== docker compose stop DEV-HOST infra ==="
    "${COMPOSE_FULL[@]}" --profile qdrant --profile auth --profile gateway --profile observability \
      stop postgres redis qdrant keycloak gateway otel-collector prometheus grafana 2>/dev/null || true
    "${COMPOSE_BASE[@]}" stop postgres redis 2>/dev/null || true
  fi
  echo "stopped"
}

# Qdrant Docker si possible, sinon binaire hôte (tools/qdrant).
ensure_qdrant() {
  export QDRANT_ENABLED=true
  export QDRANT_HOST="${QDRANT_HOST:-localhost}"
  export QDRANT_PORT="${QDRANT_PORT:-6333}"
  if have_docker; then
    echo "=== Docker Qdrant ==="
    if "${COMPOSE_BASE[@]}" --profile qdrant up -d qdrant 2>/dev/null; then
      local i
      for i in $(seq 1 25); do
        if curl -sf -m 2 http://127.0.0.1:6333/readyz >/dev/null 2>&1; then
          echo "OK  qdrant docker :6333"
          export QDRANT_HOST=localhost
          return 0
        fi
        sleep 2
      done
      echo "WARN Qdrant Docker pas prêt → binaire hôte"
    else
      echo "WARN Qdrant Docker indisponible → binaire hôte"
    fi
  fi
  "$ROOT/scripts/ensure-host-qdrant.sh" up
  export QDRANT_HOST=localhost
}

start_infra_base() {
  local with_qdrant="${1:-0}"
  [[ -f .env ]] || cp .env.example .env
  if ! have_docker; then
    echo "Docker indisponible → bascule automatique nodocker (H2)"
    if [[ "$with_qdrant" == "1" ]]; then
      exec "$ROOT/scripts/demo-host-nodocker.sh" qdrant
    fi
    exec "$ROOT/scripts/demo-host-nodocker.sh" up
  fi
  echo "=== Docker infra (postgres + redis) ==="
  if ! "${COMPOSE_BASE[@]}" up -d postgres redis 2>/dev/null; then
    echo "WARN Docker compose échoué → nodocker"
    explain_docker_overlay_failure || true
    if [[ "$with_qdrant" == "1" ]]; then
      exec "$ROOT/scripts/demo-host-nodocker.sh" qdrant
    fi
    exec "$ROOT/scripts/demo-host-nodocker.sh" up
  fi
  local pg_ok=0
  for i in $(seq 1 30); do
    if docker exec loyalty_postgres pg_isready -U loyalty_user -d loyaltyswitch >/dev/null 2>&1; then
      echo "OK  postgres ready"
      pg_ok=1
      break
    fi
    sleep 2
  done
  if [[ "$pg_ok" != "1" ]]; then
    echo "WARN postgres Docker pas prêt → nodocker"
    if [[ "$with_qdrant" == "1" ]]; then
      exec "$ROOT/scripts/demo-host-nodocker.sh" qdrant
    fi
    exec "$ROOT/scripts/demo-host-nodocker.sh" up
  fi
  if [[ "$with_qdrant" == "1" ]]; then
    ensure_qdrant
  fi
}

start_infra_full() {
  [[ -f .env ]] || cp .env.example .env
  if ! have_docker; then
    die "Mode full nécessite Docker (Keycloak/Gateway/OTEL). Sans Docker : ./scripts/demo-host.sh nodocker"
  fi
  export QDRANT_ENABLED=true
  echo "=== Docker infra FULL (PG+Redis+Qdrant+Keycloak+Gateway+Observability) ==="
  "${COMPOSE_FULL[@]}" \
    --profile qdrant --profile auth --profile gateway --profile observability \
    up -d postgres redis qdrant keycloak gateway otel-collector prometheus grafana

  for i in $(seq 1 40); do
    if docker exec loyalty_postgres pg_isready -U loyalty_user -d loyaltyswitch >/dev/null 2>&1; then
      echo "OK  postgres ready"
      break
    fi
    sleep 2
  done

  # Keycloak import realm — peut prendre 30–90 s
  echo "Attente Keycloak :8180 …"
  wait_http "http://127.0.0.1:8180/realms/loyaltyswitch" "keycloak realm" 60 \
    || echo "WARN Keycloak pas encore prêt — JWT pourra échouer temporairement"

  wait_http "http://127.0.0.1:9090/-/ready" "prometheus" 30 || true
  wait_http "http://127.0.0.1:3000/api/health" "grafana" 30 || true
  # gateway :8088 — 502 tant que BE/FE hôte pas up ; on vérifie après
}

start_ai() {
  local want_real=false
  if have_gguf && python3 -c "import llama_cpp" 2>/dev/null; then
    if [[ "${STUB_MODE_FORCE:-}" != "true" ]]; then
      want_real=true
    fi
  fi

  # Si AI déjà up mais stub alors qu'on peut faire du GGUF réel → relancer
  if curl -s -m 2 -o /tmp/edgeia-ai-health.json -w "%{http_code}" \
      "http://127.0.0.1:${AI_PORT}/health" 2>/dev/null | grep -q 200; then
    local already_stub already_loaded
    already_stub=$(python3 -c "import json;print(json.load(open('/tmp/edgeia-ai-health.json')).get('stub_mode'))" 2>/dev/null || echo true)
    already_loaded=$(python3 -c "import json;print(json.load(open('/tmp/edgeia-ai-health.json')).get('model_loaded'))" 2>/dev/null || echo false)
    if [[ "$want_real" == "true" && ( "$already_stub" == "True" || "$already_loaded" == "False" ) ]]; then
      echo "AI stub/GGUF non chargé → restart pour inférence réelle"
      free_port() {
        local port="$1"
        local pids
        pids=$(ss -lptn "sport = :$port" 2>/dev/null | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | sort -u)
        [[ -z "${pids:-}" ]] && pids=$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)
        for p in $pids; do kill "$p" 2>/dev/null || true; sleep 1; kill -9 "$p" 2>/dev/null || true; done
      }
      free_port "$AI_PORT"
      rm -f "$PID_DIR/ai.pid"
    else
      echo "AI déjà UP :${AI_PORT} (stub_mode=$already_stub model_loaded=$already_loaded)"
      return 0
    fi
  fi
  command -v python3 >/dev/null || die "python3 requis — ai-service/SETUP-PY312.md"
  python3 -c "import fastapi,uvicorn" 2>/dev/null || die "pip install -r ai-service/requirements.txt"

  local stub=true
  if [[ "${STUB_MODE_FORCE:-}" == "false" ]] && have_gguf; then
    stub=false
  elif have_gguf && [[ "${STUB_MODE_FORCE:-}" != "true" ]]; then
    if python3 -c "import llama_cpp" 2>/dev/null; then
      stub=false
    else
      echo "AVERTISSEMENT : GGUF présent mais llama_cpp absent → stub"
      stub=true
    fi
  fi

  # Qdrant exige STUB_MODE_FORCE=false (voir rag.qdrant_wanted). Sans GGUF :
  # ALLOW_STUB_FALLBACK garde la génération en stub tout en indexant Qdrant.
  local qdrant_on=false
  [[ "${QDRANT_ENABLED:-false}" == "true" ]] && qdrant_on=true

  echo "=== start AI host :${AI_PORT} (stub=$stub qdrant=$qdrant_on) ==="
  (
    cd "$ROOT/ai-service"
    export QDRANT_ENABLED="${QDRANT_ENABLED:-false}"
    export QDRANT_HOST="${QDRANT_HOST:-localhost}"
    export QDRANT_PORT="${QDRANT_PORT:-6333}"
    export MODEL_PATH="${MODEL_PATH:-./models/Qwen2.5-7B-Instruct-Q4_K_M.gguf}"
    if [[ "$stub" == "false" ]]; then
      export STUB_MODE_FORCE=false
      export ALLOW_STUB_FALLBACK=false
    elif [[ "$qdrant_on" == "true" ]]; then
      # RAG Qdrant + génération stub (pas de GGUF)
      export STUB_MODE_FORCE=false
      export ALLOW_STUB_FALLBACK=true
    else
      export STUB_MODE_FORCE=true
      export ALLOW_STUB_FALLBACK=true
    fi
    # OTEL optionnel vers collector Docker
    export OTEL_EXPORTER_OTLP_ENDPOINT="${OTEL_EXPORTER_OTLP_ENDPOINT:-http://127.0.0.1:4318}"
    nohup python3 -m uvicorn app.main:app --host 127.0.0.1 --port "$AI_PORT" \
      >"$PID_DIR/ai.log" 2>&1 &
    echo $! >"$PID_DIR/ai.pid"
  )
  # Chargement GGUF peut prendre plusieurs minutes
  local wait_n=40
  [[ "$stub" == "false" ]] && wait_n=180
  wait_http "http://127.0.0.1:${AI_PORT}/health" "ai /health" "$wait_n"
}

start_backend() {
  local profile="${1:-dev}"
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

  echo "=== start backend host :${BACKEND_PORT} (profile=$profile) ==="
  (
    cd "$ROOT/backend-service"
    export SPRING_DATASOURCE_URL="${SPRING_DATASOURCE_URL:-jdbc:postgresql://localhost:5432/loyaltyswitch?sslmode=disable}"
    export SPRING_DATASOURCE_USERNAME="${SPRING_DATASOURCE_USERNAME:-loyalty_user}"
    export SPRING_DATASOURCE_PASSWORD="${SPRING_DATASOURCE_PASSWORD:-loyalty_pass}"
    export REDIS_HOST="${REDIS_HOST:-localhost}"
    export AI_SERVICE_URL="${AI_SERVICE_URL:-http://127.0.0.1:${AI_PORT}}"
    # JWT depuis l'hôte → Keycloak publié sur localhost:8180
    export JWT_ISSUER_URI="${JWT_ISSUER_URI:-http://localhost:8180/realms/loyaltyswitch}"
    export JWT_JWK_SET_URI="${JWT_JWK_SET_URI:-http://localhost:8180/realms/loyaltyswitch/protocol/openid-connect/certs}"
    export OTEL_EXPORTER_OTLP_ENDPOINT="${OTEL_EXPORTER_OTLP_ENDPOINT:-http://127.0.0.1:4318}"
    if [[ "$profile" == "prod" ]]; then
      export OTEL_TRACING_ENABLED="${OTEL_TRACING_ENABLED:-true}"
    fi
    nohup java -jar "$jar" --spring.profiles.active="$profile" \
      --server.port="$BACKEND_PORT" \
      >"$PID_DIR/backend.log" 2>&1 &
    echo $! >"$PID_DIR/backend.pid"
  )
  wait_http "http://127.0.0.1:${BACKEND_PORT}/actuator/health" "backend /actuator/health" 60
}

start_frontend() {
  local auth_enabled="${1:-false}"
  [[ "${SKIP_FRONTEND:-0}" == "1" ]] && { echo "SKIP frontend"; return 0; }
  if curl -s -m 2 -o /dev/null -w "%{http_code}" "http://127.0.0.1:${FE_PORT}/" 2>/dev/null | grep -qE '200|304'; then
    echo "Frontend déjà UP :${FE_PORT}"
    return 0
  fi
  command -v npm >/dev/null || { echo "SKIP frontend (npm absent)"; return 0; }
  echo "=== start frontend :${FE_PORT} (VITE_AUTH_ENABLED=$auth_enabled) ==="
  (
    cd "$ROOT/frontend"
    [[ -d node_modules ]] || npm ci
    export VITE_API_BASE_URL="${VITE_API_BASE_URL:-http://127.0.0.1:${BACKEND_PORT}}"
    export VITE_AUTH_ENABLED="$auth_enabled"
    export VITE_KEYCLOAK_URL="${VITE_KEYCLOAK_URL:-http://localhost:8180}"
    export VITE_KEYCLOAK_REALM="${VITE_KEYCLOAK_REALM:-loyaltyswitch}"
    export VITE_KEYCLOAK_CLIENT_ID="${VITE_KEYCLOAK_CLIENT_ID:-loyalty-frontend}"
    nohup npm run dev -- --host 127.0.0.1 --port "$FE_PORT" \
      >"$PID_DIR/frontend.log" 2>&1 &
    echo $! >"$PID_DIR/frontend.pid"
  )
  wait_http "http://127.0.0.1:${FE_PORT}/" "frontend" 30 \
    || echo "WARN frontend pas encore prêt — voir $PID_DIR/frontend.log"
}

print_urls() {
  local full="${1:-0}"
  echo
  echo "=== DEV-HOST prêt ==="
  echo "UI       http://127.0.0.1:${FE_PORT}"
  echo "Backend  http://127.0.0.1:${BACKEND_PORT}/actuator/health"
  echo "AI       http://127.0.0.1:${AI_PORT}/health"
  if [[ "${QDRANT_ENABLED:-false}" == "true" ]]; then
    echo "Qdrant   http://127.0.0.1:6333/dashboard"
  fi
  if [[ "$full" == "1" ]]; then
    echo "Gateway  http://127.0.0.1:8088"
    echo "Keycloak http://127.0.0.1:8180  (realm loyaltyswitch — demo/demo)"
    echo "Prom     http://127.0.0.1:9090"
    echo "Grafana  http://127.0.0.1:3000  (admin / GF_SECURITY_ADMIN_PASSWORD)"
    echo "OTEL     http://127.0.0.1:4318  (OTLP HTTP)"
  fi
  echo "Logs     $PID_DIR/*.log"
  echo "Smoke    ./scripts/demo-smoke.sh"
  echo "Stop     ./scripts/demo-host.sh stop   (ou STOP-HOST.cmd)"
}

run_up() {
  local qdrant=0
  [[ "${1:-}" == "qdrant" ]] && qdrant=1
  start_infra_base "$qdrant"
  if [[ "$qdrant" == "1" ]]; then
    export QDRANT_ENABLED=true
  else
    export QDRANT_ENABLED=false
  fi
  start_ai
  start_backend dev
  start_frontend false
  print_urls 0
  "$ROOT/scripts/demo-smoke.sh" "http://127.0.0.1:${BACKEND_PORT}" || true
}

run_full() {
  export QDRANT_ENABLED=true
  start_infra_full
  # Si le conteneur Qdrant n'écoute pas (overlayfs / profil), bascule binaire hôte
  if ! curl -sf -m 2 http://127.0.0.1:6333/readyz >/dev/null 2>&1; then
    echo "WARN Qdrant Docker absent → ensure-host-qdrant"
    ensure_qdrant
  fi
  start_ai
  # JWT on — profil prod (pas de SecurityConfig @Profile("dev"))
  start_backend prod
  start_frontend true
  # Gateway voit maintenant les ports hôte
  sleep 2
  wait_http "http://127.0.0.1:8088/actuator/health" "gateway→backend" 20 \
    || echo "WARN gateway :8088 — vérifier nginx.dev-host.conf / host.docker.internal"
  print_urls 1
  # Smoke avec token Keycloak si possible
  export DEMO_SMOKE_AUTH=1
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
    exec "$ROOT/scripts/demo-host-nodocker.sh" "${2:-up}"
    ;;
  qdrant)
    run_up qdrant
    ;;
  full|soutenance)
    run_full
    ;;
  up|""|host)
    run_up
    ;;
  *)
    die "usage: $0 [up|qdrant|full|soutenance|smoke|stop|nodocker [up|qdrant]]"
    ;;
esac
