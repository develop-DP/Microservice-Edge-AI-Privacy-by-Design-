# Guide Membre C — AI Service

## Périmètre

`ai-service/` — FastAPI : GGUF (optionnel), RAG, guardrails Zero-PII, chat OpenAI-like + **SSE**.

| Endpoint | Consommateur |
|----------|--------------|
| `POST /generate` | Backend `SlmInferenceService` |
| `POST /rag/query` | Backend `RagContextService` |
| `GET /v1/chat/completions` | Liste modèle + statut stub |
| `POST /v1/chat/completions` | Frontend Chat (`stream=true` → SSE) |
| `GET /health` | Ops |
| `GET /metrics` | Prometheus |

## Streaming

`stream=true` renvoie `text/event-stream` (chunks OpenAI-like + événement `edgeia.meta` + `data: [DONE]`).  
MVP : génération complète puis découpe en deltas (pas de token-stream natif llama-cpp).
Le frontend Chat active le SSE par défaut (toggle « Streaming SSE »).

```bash
curl -N -X POST http://localhost:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"ping"}],"stream":true}'
```

## Mode stub

Sans `.gguf` / sans `llama-cpp` : `stub_mode: true`, templates Zero-PII.

## RAG

- Défaut : `lexicon-local` (`cultural_lexicon.json`)
- Qdrant : voir [rag-qdrant.md](rag-qdrant.md) — seed embeddings au boot si `QDRANT_ENABLED=true`

```bash
QDRANT_ENABLED=true docker compose --profile qdrant up -d --build
```

## Lancement

```bash
cd ai-service
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
pytest -q
```
