# Guide Membre C — AI Service

## Périmètre

`ai-service/` — FastAPI : GGUF (optionnel), RAG, guardrails Zero-PII, chat OpenAI-like.

| Endpoint | Consommateur |
|----------|--------------|
| `POST /generate` | Backend `SlmInferenceService` |
| `POST /rag/query` | Backend `RagContextService` (lexique local par défaut) |
| `GET /v1/chat/completions` | Liste modèle + **statut stub** |
| `POST /v1/chat/completions` | Frontend Chat |
| `GET /health` | Ops (`stub_mode`, `model_loaded`, `rag_backend`) |
| `GET /metrics` | Prometheus |

## Mode stub (honnête)

Si le fichier `MODEL_PATH` est absent / invalide, ou si `llama-cpp-python` n'est pas installé (image Docker `stub`) :

- `/health` → `stub_mode: true`, `model_loaded: false`
- Les réponses chat exposent `stub_mode: true`
- Les templates restent Zero-PII (placeholders)

## Brancher un .gguf

Fichier recommandé : **`Qwen2.5-7B-Instruct-Q4_K_M.gguf`** (bartowski).

```bash
pip install -U "huggingface_hub[cli]"
huggingface-cli download bartowski/Qwen2.5-7B-Instruct-GGUF \
  Qwen2.5-7B-Instruct-Q4_K_M.gguf \
  --local-dir ./ai-service/models

# Docker avec llama-cpp
AI_BUILD_TARGET=gguf docker compose up --build ai-service
```

1. Placer le fichier dans `ai-service/models/`
2. Image `gguf` ou `pip install -r requirements-full.txt`
3. `STUB_MODE_FORCE=false` et `MODEL_PATH` correct
4. Vérifier `/health` → `stub_mode: false`, `model_loaded: true`

## RAG

- Défaut : `lexicon-local` (JSON embarqué)
- Optionnel : `docker compose --profile qdrant up -d` + `QDRANT_ENABLED=true` + dépendances `requirements-full`

## Lancement

```bash
cd ai-service
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
pytest -q
```
