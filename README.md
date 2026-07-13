# LoyaltySwitch — Edge-AI (Privacy-by-Design)

Monorepo production-ready : micro-incitations de fidélité multicanales via SLM local, **Zero-PII**.

## Architecture

```
┌─────────────┐     /api/v1/*      ┌──────────────────┐   /generate
│  frontend   │ ─────────────────► │ backend-service  │ ─────────────► ┌────────────┐
│  React :5173│     /v1/*          │ Java 21 :8080    │   /rag/query   │ ai-service │
│  (Membre A) │ ─────────────────► │ (Membre B)       │ ◄───────────── │ FastAPI    │
└─────────────┘                    └────────┬─────────┘                │ :8000 (C)  │
                                            │                          └─────┬──────┘
                                     Postgres│Redis                          │
                                                                             │ GGUF local
                                                                             │ ou stub Zero-PII
```

## Structure (source de vérité)

| Chemin | Rôle | Responsable |
|--------|------|-------------|
| **`backend-service/`** | Spring Boot Java 21 — API, pipeline, Zero-PII | **B** |
| **`ai-service/`** | FastAPI — GGUF, RAG, guardrails, `/v1/chat/completions` | **C** |
| **`frontend/`** | React — Incitation, Chat AI, Benchmark | **A** |
| `docs/` | Guides & checklists | Équipe |
| `docker-compose.yml` | Stack complète | Équipe |
| `.github/workflows/ci.yml` | CI Java + Python + Node | Équipe |

`edgeAI/` et `backend/` sont **dépréciés** (voir `edgeAI/NOTICE`) — Compose/CI pointent **uniquement** vers `backend-service/`.

## Démarrage

```bash
cp .env.example .env
docker compose up --build
```

| URL | Service |
|-----|---------|
| http://localhost:5173 | Frontend |
| http://localhost:8080/swagger-ui.html | Backend OpenAPI |
| http://localhost:8080/actuator/health | Santé backend |
| http://localhost:8000/docs | AI OpenAPI |
| http://localhost:8000/health | Santé AI (`stub_mode` explicite) |

Profils optionnels :

```bash
docker compose --profile observability up -d   # Prometheus + Grafana
docker compose --profile qdrant up -d          # Qdrant (RAG vectoriel)
AI_BUILD_TARGET=gguf docker compose up --build ai-service   # llama-cpp-python
```

**Auth locale** : profil Spring `dev` = JWT non branché (Keycloak hors compose). Voir [docs/membre-b.md](docs/membre-b.md).

## Dev local

```bash
docker compose up -d postgres redis

# Terminal 1 — AI (stub si pas de .gguf / pas de llama-cpp)
cd ai-service && pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Terminal 2 — Backend
cd backend-service
mvn spring-boot:run -Dspring-boot.run.profiles=dev

# Terminal 3 — Frontend
cd frontend && npm install && npm run dev
```

## Rôles

| Membre | Livrable |
|--------|----------|
| **A** | UI React, proxy `/api` + `/v1` |
| **B** | Backend Zero-PII, JWT/prod, Postgres/Redis, fallback SLM |
| **C** | Inférence GGUF, RAG, guardrails Python, chat completions |

## Modèle GGUF

Sans `.gguf` (ou sans image `gguf`), le service répond en **mode stub Zero-PII**.  
Fichier recommandé : `Qwen2.5-7B-Instruct-Q4_K_M.gguf` (bartowski) — voir [`ai-service/models/README.md`](ai-service/models/README.md).

## Documentation

- [Rôles](docs/roles.md) · [Membre A](docs/membre-a.md) · [Membre B](docs/membre-b.md) · [Membre C](docs/membre-c.md)
- [Checklist](docs/CHECKLIST.md)
