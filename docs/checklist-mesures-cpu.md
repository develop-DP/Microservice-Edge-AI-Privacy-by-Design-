# Checklist mesures CPU / latence (PFE)

À remplir pendant les runs de démo (stub **et** GGUF si disponible).

## Environnement
- [ ] Machine : CPU / RAM / OS notés
- [ ] `AI_BUILD_TARGET` = stub | gguf
- [ ] `MODEL_N_THREADS` =
- [ ] Profils Compose actifs =

## Métriques à collecter

| Mesure | Outil | Stub | GGUF |
|--------|-------|------|------|
| Latence p50 `/api/v1/incentive` | Benchmark UI ou curl | | |
| Latence p95 | idem | | |
| Throughput (req/s) | Benchmark | | |
| CPU % conteneur `loyalty_ai` | `docker stats` | | |
| CPU % `loyalty_backend` | `docker stats` | | |
| RAM AI (MiB) | `docker stats` | | |
| `inference_ms` chat | UI Chat / JSON | | |
| `stub_mode` | `GET /health` | | |

## Commandes utiles
```bash
docker stats --no-stream
curl -s http://localhost:8000/health
curl -s -X POST http://localhost:8080/api/v1/benchmark?n=50&concurrency=4
```

## Notes
- Comparer **même prompt / secteur** entre stub et GGUF.
- Noter si Qdrant (`--profile qdrant`) change la latence RAG.
