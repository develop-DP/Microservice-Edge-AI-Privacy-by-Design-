#!/usr/bin/env bash
# Demo smoke EdgeIA — health + incentives ethno (fastMode).
# Usage: ./scripts/demo-smoke.sh [BASE_URL]
# Défaut BASE_URL=http://127.0.0.1:8080
set -euo pipefail

BASE="${1:-http://127.0.0.1:8080}"
API="${BASE}/api/v1"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "=== EdgeIA demo smoke ==="
echo "BASE=$BASE"
AI_BASE="${AI_BASE_URL:-http://127.0.0.1:8000}"
AUTH_HEADER=()

# JWT optionnel (DEV-HOST full / profil prod)
if [[ "${DEMO_SMOKE_AUTH:-0}" == "1" ]]; then
  echo "--- Keycloak token (demo/demo) ---"
  KC_URL="${VITE_KEYCLOAK_URL:-http://127.0.0.1:8180}"
  TOKEN=$(curl -s -m 15 -X POST \
    "${KC_URL}/realms/loyaltyswitch/protocol/openid-connect/token" \
    -H "Content-Type: application/x-www-form-urlencoded" \
    -d "grant_type=password&client_id=loyalty-frontend&username=demo&password=demo" \
    | python3 -c "import sys,json; print(json.load(sys.stdin).get('access_token',''))" 2>/dev/null || true)
  if [[ -n "$TOKEN" ]]; then
    AUTH_HEADER=(-H "Authorization: Bearer ${TOKEN}")
    echo "OK  token obtenu"
  else
    echo "WARN token Keycloak indisponible — requêtes sans JWT (401 possible)"
  fi
fi
echo

fail=0
check_http() {
  local name="$1" code="$2" expect="$3"
  if [[ "$code" == "$expect" ]]; then
    echo "OK  $name (HTTP $code)"
  else
    echo "FAIL $name (HTTP $code, attendu $expect)"
    fail=1
  fi
}

echo "--- health ---"
code=$(curl -s -m 8 -o /tmp/edgeia-health.json -w "%{http_code}" "${BASE}/actuator/health" || echo "000")
check_http "actuator/health" "$code" "200"
if [[ "$code" != "200" ]]; then
  echo "Backend down. Démarrez : ./scripts/demo-host.sh  ou  ./scripts/demo.sh"
  exit 1
fi
cat /tmp/edgeia-health.json
echo

echo "--- AI health (optionnel) ---"
ai_code=$(curl -s -m 5 -o /tmp/edgeia-ai-health.json -w "%{http_code}" "${AI_BASE}/health" || echo "000")
if [[ "$ai_code" == "200" ]]; then
  check_http "ai /health" "$ai_code" "200"
  python3 - <<'PY'
import json
d=json.load(open("/tmp/edgeia-ai-health.json",encoding="utf-8"))
print("  stub_mode=", d.get("stub_mode"), "model_loaded=", d.get("model_loaded"), "status=", d.get("status"))
PY
else
  echo "SKIP ai /health (HTTP $ai_code) — backend seul OK ; stack complète : ./scripts/demo-host.sh full"
fi
echo

post_incentive() {
  local label="$1" payload="$2"
  local out="/tmp/edgeia-inc-${label}.json"
  local meta
  meta=$(curl -s -m 45 -o "$out" -w "%{http_code} %{time_total}" \
    -X POST "${API}/incentive" \
    -H "Content-Type: application/json" \
    "${AUTH_HEADER[@]}" \
    -d "$payload" || echo "000 0")
  local http="${meta%% *}"
  local secs="${meta##* }"
  check_http "incentive/$label" "$http" "200"
  if [[ -f "$out" ]]; then
    python3 - "$out" "$label" "$secs" <<'PY'
import json, sys
path, label, secs = sys.argv[1], sys.argv[2], float(sys.argv[3])
d = json.load(open(path, encoding="utf-8"))
tpl = d.get("messageTemplate") or ""
score = d.get("incentiveScore")
ms = d.get("processingTimeMs")
model = d.get("propensityModel")
print(f"  score={score} ms={ms} model={model} wall={secs:.2f}s")
print(f"  template={tpl[:120]}{'…' if len(tpl)>120 else ''}")
ok = bool(tpl) and "[CIVILITE]" in tpl and score is not None
if not ok:
    print("FAIL payload incomplete")
    sys.exit(2)
if secs > 30:
    print("WARN latency élevée (>30s)")
PY
  fi
}

UUID="550e8400-e29b-41d4-a716-446655440000"

echo "--- incentives (fastMode) ---"
post_incentive "education-rentree" "$(cat <<EOF
{"userUuid":"$UUID","sourceSector":"BANKING","targetSector":"EDUCATION","availablePoints":420,
 "languageCode":"fr","region":"CM","channels":["PUSH"],"fastMode":true,"skipRag":true,
 "abstractMetadata":{"preferredLanguage":"fr","culturalArea":"CM","liquiditySelfReport":2}}
EOF
)"

post_incentive "hospitality-diaspora" "$(cat <<EOF
{"userUuid":"$UUID","sourceSector":"TELCO","targetSector":"HOSPITALITY","availablePoints":700,
 "languageCode":"camfranglais","region":"CM","channels":["WHATSAPP"],"fastMode":true,"skipRag":true,
 "abstractMetadata":{"preferredLanguage":"camfranglais","culturalArea":"COTE_ATLANTE","liquiditySelfReport":4}}
EOF
)"

post_incentive "retail-ramadan" "$(cat <<EOF
{"userUuid":"$UUID","sourceSector":"RETAIL","targetSector":"RETAIL","availablePoints":300,
 "languageCode":"fr","region":"CM","channels":["SMS"],"fastMode":true,"skipRag":true,
 "abstractMetadata":{"preferredLanguage":"fr","culturalArea":"SAHEL","liquiditySelfReport":3}}
EOF
)"

echo "--- scoring config (ethno keys) ---"
code=$(curl -s -m 8 -o /tmp/edgeia-scoring.json -w "%{http_code}" \
  "${AUTH_HEADER[@]}" "${API}/config/scoring" || echo "000")
check_http "config/scoring" "$code" "200"
if [[ "$code" == "200" ]]; then
  python3 - <<'PY'
import json
d=json.load(open("/tmp/edgeia-scoring.json",encoding="utf-8"))
cal=d.get("calendarFactors") or {}
liq=d.get("liquidityFactors") or {}
need=["BACK_TO_SCHOOL","HARVEST","RAMADAN","DIASPORA_RETURN"]
missing=[k for k in need if k not in cal or k not in liq]
if missing:
    print("FAIL missing factors:", missing)
    raise SystemExit(2)
print("OK  ethno factors présent:", ", ".join(need))
PY
fi

if [[ "$fail" -ne 0 ]]; then
  echo "=== DEMO SMOKE FAILED ==="
  exit 1
fi
echo "=== DEMO SMOKE OK ==="
echo "Artefacts: /tmp/edgeia-health.json /tmp/edgeia-inc-*.json /tmp/edgeia-scoring.json"
echo "Repo: $ROOT"
