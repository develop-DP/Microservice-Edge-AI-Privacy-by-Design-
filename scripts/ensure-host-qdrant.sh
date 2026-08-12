#!/usr/bin/env bash
# Démarre Qdrant sur l'hôte (sans Docker) — binaire musl sous tools/qdrant/.
# Usage:
#   ./scripts/ensure-host-qdrant.sh          # ensure up :6333
#   ./scripts/ensure-host-qdrant.sh stop     # stop PID enregistré
#   ./scripts/ensure-host-qdrant.sh status
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
QDIR="${QDRANT_HOST_DIR:-$ROOT/tools/qdrant}"
STORAGE="${QDRANT_STORAGE_PATH:-$ROOT/storage/qdrant}"
PID_DIR="${TMPDIR:-/tmp}/edgeia-dev-host"
BIN="$QDIR/qdrant"
CONF="$QDIR/config.yaml"
PID_FILE="$PID_DIR/qdrant.pid"
LOG="$PID_DIR/qdrant.log"
# Release stable musl (pas de libc dynamique)
QDRANT_VERSION="${QDRANT_VERSION:-v1.12.1}"
URL_DEFAULT="https://github.com/qdrant/qdrant/releases/download/${QDRANT_VERSION}/qdrant-${QDRANT_VERSION}-x86_64-unknown-linux-musl.tar.gz"

die() { echo "ERREUR : $*" >&2; exit 1; }

ready() {
  curl -sf -m 2 "http://127.0.0.1:6333/readyz" >/dev/null 2>&1
}

download_bin() {
  mkdir -p "$QDIR"
  if [[ -x "$BIN" ]]; then
    return 0
  fi
  command -v curl >/dev/null || die "curl requis pour télécharger Qdrant"
  local url="${QDRANT_DOWNLOAD_URL:-$URL_DEFAULT}"
  local tmp
  tmp="$(mktemp -d)"
  echo "=== download Qdrant ${QDRANT_VERSION} → $QDIR ==="
  curl -fsSL "$url" -o "$tmp/qdrant.tgz"
  tar -xzf "$tmp/qdrant.tgz" -C "$tmp"
  # archive contient ./qdrant à la racine
  local found
  found="$(find "$tmp" -type f -name qdrant | head -1)"
  [[ -n "$found" ]] || die "binaire qdrant introuvable dans l'archive"
  mv "$found" "$BIN"
  chmod +x "$BIN"
  rm -rf "$tmp"
}

write_config() {
  mkdir -p "$STORAGE" "$QDIR"
  cat >"$CONF" <<EOF
log_level: INFO
storage:
  storage_path: ${STORAGE}
service:
  host: 0.0.0.0
  http_port: 6333
  grpc_port: 6334
EOF
}

start() {
  mkdir -p "$PID_DIR" "$STORAGE"
  if ready; then
    echo "Qdrant déjà UP :6333"
    return 0
  fi
  download_bin
  write_config
  echo "=== start Qdrant host :6333 ==="
  (
    cd "$QDIR"
    nohup ./qdrant --config-path ./config.yaml >"$LOG" 2>&1 &
    echo $! >"$PID_FILE"
  )
  local i
  for i in $(seq 1 30); do
    if ready; then
      echo "OK  qdrant /readyz (try=$i)"
      return 0
    fi
    sleep 1
  done
  echo "FAIL qdrant — logs: $LOG" >&2
  tail -40 "$LOG" >&2 || true
  return 1
}

stop() {
  if [[ -f "$PID_FILE" ]]; then
    local pid
    pid=$(cat "$PID_FILE" || true)
    if [[ -n "${pid:-}" ]] && kill -0 "$pid" 2>/dev/null; then
      echo "stop qdrant pid=$pid"
      kill "$pid" 2>/dev/null || true
      sleep 1
      kill -9 "$pid" 2>/dev/null || true
    fi
    rm -f "$PID_FILE"
  fi
  # fallback : processus lancé hors PID file (même storage)
  if ready; then
    pkill -f "$BIN" 2>/dev/null || true
    sleep 1
  fi
  echo "qdrant stopped"
}

status() {
  if ready; then
    echo "UP  http://127.0.0.1:6333"
    curl -sS -m 2 http://127.0.0.1:6333/ | head -c 200; echo
    return 0
  fi
  echo "DOWN"
  return 1
}

case "${1:-up}" in
  up|start|"") start ;;
  stop) stop ;;
  status) status ;;
  *) die "usage: $0 [up|stop|status]" ;;
esac
