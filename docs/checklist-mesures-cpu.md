# Checklist mesures CPU (Edge-AI)

Objectif jury : présenter des **latences mesurées**, jamais inventées.

## Discours (ne pas mélanger)

| Parcours | Ce que vous mesurez | Attendu typique Surface |
|----------|---------------------|-------------------------|
| Incentive `fastMode=true` | Few-shot + SI, **sans GGUF** | **&lt; 5 s** (`processingTimeMs`) |
| Incentive qualité / Chat | GGUF CPU 7B | minutes (après warm-up 30–45 min) |
| LoRA | Qualité SMS (fichier GGUF exporté) | **pas** un levier de latence |
| Benchmark UI &lt;200 ms | Mock / chemin IT | ne pas le vendre comme GGUF |

Runbook boot : [`runbook-jury.md`](./runbook-jury.md). Smoke fast : `scripts\VERIFY-FAST-INCENTIVE.cmd`.

## Prérequis

- Stack up : AI `:8000`, backend `:8080`
- Mode attendu documenté : stub vs GGUF (`stub_mode`, `model_loaded`, `inference_busy` dans `/health`)
- RAG revendiqué honnêtement : `rag_backend=lexicon-local` **ou** `qdrant` (`DEV-HOST.cmd` vs `DEV-HOST.cmd qdrant`)

## Capture automatique

```bat
CAPTURE-MESURES.cmd
REM ou
CAPTURE-MESURES.cmd 10 2
```

Équivalent Bash : `./scripts/capture-mesures.sh`.

Produit / met à jour [`mesures-runtime.md`](./mesures-runtime.md).

**Note** : le benchmark API utilise désormais `fastMode=true` (chemin IT / few-shot).  
La latence GGUF se mesure via **une** incentive qualité ou Chat, pas via `/benchmark`.

## Capture manuelle (si script bloqué)

```bat
curl -s http://127.0.0.1:8000/health
curl -s -X POST http://127.0.0.1:8080/api/v1/incentive -H "Content-Type: application/json" -d "{\"userUuid\":\"550e8400-e29b-41d4-a716-446655440000\",\"sourceSector\":\"RETAIL\",\"targetSector\":\"HEALTH\",\"availablePoints\":500,\"languageCode\":\"fr\",\"region\":\"CM\",\"channels\":[\"PUSH\"],\"fastMode\":true,\"skipRag\":true}"
curl -s -X POST "http://127.0.0.1:8080/api/v1/benchmark?n=5&concurrency=2"
```

Reporter `processingTimeMs`, `avgLatencyMs`, `p95LatencyMs`, `piiLeakCount`, `rag_backend`, `propensityModel`, `warmup_inference_ms` dans `mesures-runtime.md`.

## UI

- Jury : **`http://127.0.0.1:5173`**
- Console → **Benchmark** (`/benchmark`)
- Une génération ops avec **mode rapide** (few-shot) ; une seule preuve Chat/GGUF préparée
