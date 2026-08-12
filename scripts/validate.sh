#!/usr/bin/env bash
# Validation monorepo (tests seuls — pas Docker pour l'app).
# Usage : ./scripts/validate.sh
# Skip Maven verify long : SKIP_VERIFY=1 ./scripts/validate.sh
# Sans Docker (unitaires only) : SKIP_DOCKER=1 ./scripts/validate.sh
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOGDIR="$ROOT/scripts/_pipeline-logs"
mkdir -p "$LOGDIR"
STATUS="$LOGDIR/validate-status.txt"
LOG="$LOGDIR/validate.log"
FAIL=0

NPM=npm
command -v npm.cmd >/dev/null 2>&1 && NPM=npm.cmd

echo "STARTED $(date)" > "$STATUS"
: > "$LOG"

log() { echo "$*" | tee -a "$LOG"; }

log "========== VALIDATE START $(date) =========="

log "========== 1. Frontend — install + test =========="
cd "$ROOT/frontend"
if ! "$NPM" install --no-audit --no-fund 2>&1 | tee -a "$LOG"; then
  log "FAIL frontend npm install"; FAIL=1
elif ! "$NPM" test 2>&1 | tee -a "$LOG"; then
  log "FAIL frontend npm test"; FAIL=1
else
  log "OK frontend tests"
fi

log "========== 2. AI service — pip + pytest =========="
cd "$ROOT/ai-service"
if [[ ! -x .venv/bin/python && ! -x .venv/Scripts/python.exe ]]; then
  python -m venv .venv
fi
if [[ -x .venv/bin/python ]]; then PY=.venv/bin/python; else PY=.venv/Scripts/python.exe; fi
if ! "$PY" -m pip install -q -r requirements.txt 2>&1 | tee -a "$LOG"; then
  log "FAIL ai-service pip"; FAIL=1
elif ! "$PY" -m pytest -q 2>&1 | tee -a "$LOG"; then
  log "FAIL ai-service pytest"; FAIL=1
else
  log "OK ai-service tests"
fi

log "========== 3. Backend — mvn =========="
cd "$ROOT/backend-service"
if ! command -v mvn >/dev/null 2>&1; then
  log "FAIL mvn introuvable"; FAIL=1
elif ! mvn -B -DskipTests compile 2>&1 | tee -a "$LOG"; then
  log "FAIL backend compile"; FAIL=1
else
  log "OK backend compile"
  if [[ "${SKIP_VERIFY:-}" == "1" || "${SKIP_DOCKER:-}" == "1" ]]; then
    # IT / EdgeAiApplicationTests = Testcontainers → Docker requis
    log "Tests unitaires (sans Testcontainers / Docker) ..."
    if ! mvn -B test -Dtest='!*IT,!EdgeAiApplicationTests' 2>&1 | tee -a "$LOG"; then
      log "FAIL backend unit tests"; FAIL=1
    else
      log "OK backend unit tests (IT Docker skippés)"
    fi
  elif ! mvn -B verify 2>&1 | tee -a "$LOG"; then
    log "FAIL backend verify"; FAIL=1
  else
    log "OK backend verify"
  fi
fi

log "========== RESUME =========="
if [[ "$FAIL" -eq 0 ]]; then
  log "ALL CHECKS PASSED"
  echo "OK $(date)" > "$STATUS"
else
  log "SOME CHECKS FAILED — détail : $LOG"
  echo "FAIL $(date)" > "$STATUS"
fi
log "========== VALIDATE END exit=$FAIL $(date) =========="
exit "$FAIL"
