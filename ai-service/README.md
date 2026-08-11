# AI Service — piste plateforme

FastAPI : **GGUF** (optionnel), **RAG**, **guardrails Zero-PII**, chat OpenAI-like.

## Endpoints

| Méthode | Chemin | Note |
|---------|--------|------|
| `POST` | `/generate` | Contrat backend Java |
| `POST` | `/rag/query` | Contrat backend Java (lexique local par défaut) |
| `GET` | `/v1/chat/completions` | Capacités + `stub_mode` |
| `POST` | `/v1/chat/completions` | Chat + RAG + guardrails |
| `GET` | `/health` | Santé explicite |
| `GET` | `/metrics` | Prometheus |

## Stub vs GGUF

| Condition | Comportement |
|-----------|--------------|
| Pas de `.gguf` / lib absente | **Stub Zero-PII** — `stub_mode: true` |
| Image `stub` + `.gguf` monté | Stub (llama-cpp non installé) |
| Image `gguf` + `.gguf` monté | Inférence réelle — `model_loaded: true` |

### Docker

```bash
# Inférence GGUF réelle (défaut .env.example racine : AI_BUILD_TARGET=gguf)
AI_BUILD_TARGET=gguf docker compose up --build ai-service

# Image légère sans llama-cpp
AI_BUILD_TARGET=stub docker compose up --build ai-service
```

Health attendu avec GGUF : `stub_mode=false`, `model_loaded=true`, `n_threads`, `warmup_inference_ms`.

### Brancher un modèle (recommandé)

```bash
pip install -U "huggingface_hub[cli]"
huggingface-cli download bartowski/Qwen2.5-7B-Instruct-GGUF \
  Qwen2.5-7B-Instruct-Q4_K_M.gguf \
  --local-dir ./models

# Local hors Docker
pip install -r requirements-full.txt
# MODEL_PATH=./models/Qwen2.5-7B-Instruct-Q4_K_M.gguf
# MODEL_N_THREADS=0   # auto
```

Fine-tune LoRA → GGUF : voir [`training/README.md`](training/README.md).

Voir aussi [`models/README.md`](models/README.md).

## RAG

- **Source de vérité** : `data/cultural_lexicon.json` (unique dans le monorepo)
- Défaut : lexique JSON local (`rag_backend=lexicon-local`, `LEXICON_PATH`)
- Optionnel : Qdrant (`docker compose --profile qdrant up -d` + `QDRANT_ENABLED=true` + image `gguf`)

## Lancer (dev)

```bash
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
pytest -q
```
