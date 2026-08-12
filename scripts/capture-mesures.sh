#!/usr/bin/env bash
# Capture mesures runtime réelles → docs/mesures-runtime.md
# Usage:
#   ./scripts/capture-mesures.sh           # n=5 concurrency=2
#   ./scripts/capture-mesures.sh 10 2
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/docs/mesures-runtime.md"
N="${1:-5}"
CONC="${2:-2}"
AI="${AI_URL:-http://127.0.0.1:8000}"
BE="${BACKEND_URL:-http://127.0.0.1:8080}"

die() { echo "ERREUR : $*" >&2; exit 1; }

need() {
  local url="$1" label="$2"
  local code
  code=$(curl -s -m 5 -o /dev/null -w "%{http_code}" "$url" || echo 000)
  [[ "$code" == "200" ]] || die "$label down ($code) — lancez DEV-HOST.cmd qdrant"
}

need "$AI/health" "AI"
need "$BE/actuator/health" "Backend"

TS="$(date -Iseconds 2>/dev/null || date)"
HEALTH_JSON=$(curl -sS -m 10 "$AI/health")
python3 -c "import json,sys; json.loads(sys.argv[1])" "$HEALTH_JSON" || die "health JSON invalide"

INC_FAST=$(curl -sS -m 60 -X POST "$BE/api/v1/incentive" \
  -H 'Content-Type: application/json' \
  -d '{"userUuid":"550e8400-e29b-41d4-a716-446655440000","sourceSector":"RETAIL","targetSector":"RETAIL","availablePoints":500,"languageCode":"fr","region":"CM","channels":["SMS"],"fastMode":true,"skipRag":true}')

# Une preuve qualité (GGUF) — peut être lente ; timeout généreux
INC_QUAL=$(curl -sS -m 180 -X POST "$BE/api/v1/incentive" \
  -H 'Content-Type: application/json' \
  -d '{"userUuid":"550e8400-e29b-41d4-a716-446655440001","sourceSector":"RETAIL","targetSector":"RETAIL","availablePoints":500,"languageCode":"fr","region":"CM","channels":["SMS"],"fastMode":false,"skipRag":false}' || echo '{}')

BENCH=$(curl -sS -m 120 -X POST "$BE/api/v1/benchmark?n=${N}&concurrency=${CONC}" || echo '{}')

RAG=$(curl -sS -m 30 -X POST "$AI/rag/query" \
  -H 'Content-Type: application/json' \
  -d '{"query":"ramadan offre fidelite","sector":"RETAIL","language_code":"fr","top_k":3}' || echo '{}')

python3 - "$OUT" "$TS" "$HEALTH_JSON" "$INC_FAST" "$INC_QUAL" "$BENCH" "$RAG" "$N" "$CONC" <<'PY'
import json, sys
from pathlib import Path

out, ts, health_s, fast_s, qual_s, bench_s, rag_s, n, conc = sys.argv[1:10]
health = json.loads(health_s)
fast = json.loads(fast_s) if fast_s.strip() else {}
qual = json.loads(qual_s) if qual_s.strip() else {}
bench = json.loads(bench_s) if bench_s.strip() else {}
rag = json.loads(rag_s) if rag_s.strip() else {}

def g(d, *keys, default="—"):
    cur = d
    for k in keys:
        if not isinstance(cur, dict) or k not in cur:
            return default
        cur = cur[k]
    return cur if cur is not None else default

lines = [
    "# Mesures runtime Edge-AI",
    "",
    "> Chiffres **capturés automatiquement** — ne pas inventer de latences.",
    "> Jury : fast = few-shot (<5 s) ; GGUF = preuve edge (peut être long CPU) ; LoRA = bonus qualité **seulement si artefact présent**.",
    "",
    f"- Date capture : `{ts}`",
    f"- AI HTTP : 200 · Backend HTTP : 200",
    f"- Mode : `stub_mode={g(health,'stub_mode')}` · `model_loaded={g(health,'model_loaded')}` · `rag_backend={g(health,'rag_backend')}`",
    f"- Qdrant : `qdrant_connected={g(health,'qdrant_connected')}` · embeddings `{g(health,'embedding_backend')}` dim={g(health,'embedding_dim')}",
    f"- Warm-up GGUF : `warmup_inference_ms={g(health,'warmup_inference_ms')}`",
    f"- Model path : `{g(health,'model_path')}`",
    "",
    "## Métriques",
    "",
    "| Metrique | Valeur |",
    "|----------|--------|",
    f"| 1x incentive fastMode processingTimeMs | {g(fast,'processingTimeMs')} |",
    f"| 1x incentive qualité processingTimeMs | {g(qual,'processingTimeMs')} |",
    f"| propensityModel (fast) | {g(fast,'propensityModel')} |",
    f"| incentiveScore / ruleScore / mlScore (fast) | {g(fast,'incentiveScore')} / {g(fast,'ruleScore')} / {g(fast,'mlScore')} |",
    f"| detectedTone / activeEventType (fast) | {g(fast,'detectedTone')} / {g(fast,'activeEventType')} |",
    f"| benchmark n / concurrency | {n} / {conc} |",
    f"| benchmark avgLatencyMs | {g(bench,'avgLatencyMs')} |",
    f"| benchmark p95LatencyMs | {g(bench,'p95LatencyMs')} |",
    f"| benchmark p99LatencyMs | {g(bench,'p99LatencyMs')} |",
    f"| throughputRps | {g(bench,'throughputRps')} |",
    f"| piiLeakCount | {g(bench,'piiLeakCount')} |",
    f"| rag_backend | {g(health,'rag_backend')} |",
    f"| rag retrieved_count (sample) | {g(rag,'retrieved_count')} |",
    f"| warmup_inference_ms | {g(health,'warmup_inference_ms')} |",
    f"| inference_busy / busy_ms | {g(health,'inference_busy')} / {g(health,'busy_ms')} |",
    "",
    "## Extraits (Zero-PII)",
    "",
    f"- Template fast : `{g(fast,'messageTemplate')}`",
    f"- Template qualité : `{g(qual,'messageTemplate')}`",
    "",
    "## Discours oral (à retenir)",
    "",
    "1. **Mode rapide** = parcours métier jury (<5 s) : SI hybride + few-shot, sans attendre le SLM.",
    "2. **Mode qualité / Chat** = **une** preuve GGUF edge offline (latence CPU attendue).",
    "3. **Qdrant** = RAG vectoriel ethno (`cultural_lexicon`) avec embeddings hash-ngram-384 offline (PbD, pas d’API cloud).",
    "4. **LoRA** = option Colab pour style SMS ; **non revendiqué** si `loyalty-lora-*.gguf` absent.",
    "5. **Auth/gateway/obs** = `DEV-HOST.cmd full` (Docker Desktop requis).",
    "",
    "## Comment re-capturer",
    "",
    "```bash",
    "./scripts/capture-mesures.sh",
    "./scripts/capture-mesures.sh 10 2",
    "# Windows : CAPTURE-MESURES.cmd",
    "```",
    "",
]
Path(out).write_text("\n".join(lines), encoding="utf-8")
print(f"OK → {out}")
print(f"fast_ms={g(fast,'processingTimeMs')} qual_ms={g(qual,'processingTimeMs')} "
      f"avg={g(bench,'avgLatencyMs')} pii={g(bench,'piiLeakCount')} rag={g(health,'rag_backend')}")
PY
