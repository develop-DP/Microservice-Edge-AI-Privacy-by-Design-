# Checklist mesures CPU (Edge-AI)

Objectif jury : présenter des **latences mesurées**, jamais inventées.

## Prérequis

- Stack up : AI `:8000`, backend `:8080`
- Mode attendu documenté : stub vs GGUF (`stub_mode`, `model_loaded` dans `/health`)
- RAG revendiqué honnêtement : `rag_backend=lexicon-local` **ou** `qdrant`

## Capture automatique

```bat
CAPTURE-MESURES.cmd
REM ou
CAPTURE-MESURES.cmd 10 2
```

Produit / met à jour [`mesures-runtime.md`](./mesures-runtime.md).

## Capture manuelle (si script bloqué)

```bat
curl -s http://127.0.0.1:8000/health
curl -s -X POST http://127.0.0.1:8080/api/v1/incentive -H "Content-Type: application/json" -d "{\"userUuid\":\"550e8400-e29b-41d4-a716-446655440000\",\"sourceSector\":\"RETAIL\",\"targetSector\":\"HEALTH\",\"availablePoints\":500,\"languageCode\":\"fr\",\"region\":\"CM\",\"channels\":[\"PUSH\"],\"fastMode\":true,\"skipRag\":true}"
curl -s -X POST "http://127.0.0.1:8080/api/v1/benchmark?n=5&concurrency=2"
```

Reporter `processingTimeMs`, `avgLatencyMs`, `p95LatencyMs`, `piiLeakCount` dans `mesures-runtime.md`.

## UI

- Console → **Benchmark** (`/benchmark`)
- Une génération ops avec mode rapide
