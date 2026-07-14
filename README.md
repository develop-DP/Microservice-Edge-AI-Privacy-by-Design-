# LoyaltySwitch — Edge-AI (Privacy-by-Design)

Monorepo production-ready : micro-incitations de fidélité multicanales via SLM local, **Zero-PII**.

## Architecture

```
┌─────────────┐     /api/v1/*      ┌──────────────────┐   /generate
│  frontend   │ ─────────────────► │ backend-service  │ ─────────────► ┌────────────┐
│  React :5173│     /v1/*          │ Java 21 :8080    │   /rag/query   │ ai-service │
│  (Membre A) │ ─────────────────► │ (Membre B)       │ ◄───────────── │ FastAPI    │
└─────────────┘                    └────────┬─────────┘                │ :8000 (C)  │
       ▲                                    │                          └─────┬──────┘
       │ gateway :8088               Postgres│Redis                          │
       │ (profil)                            │                     GGUF / stub │ Qdrant
```

## Structure (source de vérité)

| Chemin | Rôle | Responsable |
|--------|------|-------------|
| **`backend-service/`** | Spring Boot Java 21 — API, pipeline, Zero-PII | **B** |
| **`ai-service/`** | FastAPI — GGUF, RAG, guardrails, SSE chat | **C** |
| **`frontend/`** | React — Incitation, Chat AI, Benchmark, auth JWT | **A** |
| `infra/` | Keycloak realm, gateway nginx, OTEL collector | Équipe |
| `docs/` | Guides, checklist, livrables académiques | Équipe |
| `docker-compose.yml` | Stack + profils | Équipe |

## Démarrage

**Recommandé** (réseau lent / BuildKit EOF / GPO PowerShell) :

```bat
copy .env.example .env
cmd /c scripts\docker-up-safe.cmd
```

Sous PowerShell (GPO AllSigned), n’utilise pas `npm` (appelle `npm.ps1`) — utilise :

```bat
npm.cmd run typecheck
npm.cmd run build
```

Évite `docker compose up --build` en parallèle : préfère **`scripts\docker-up-safe.cmd`**
(pré-pull, builds **un service à la fois**, frontend via `npm.cmd` hôte + `Dockerfile.prebuilt`).

Variante simple (peut échouer sur réseau lent) :

```bash
cp .env.example .env
docker compose up --build
```

| URL | Service |
|-----|---------|
| http://localhost:5173 | Frontend |
| http://localhost:8080/swagger-ui.html | Backend OpenAPI |
| http://localhost:8000/docs | AI OpenAPI |
| http://localhost:8088 | Gateway (profil `gateway`) |
| http://localhost:8180 | Keycloak (profil `auth`) |

### Profils Compose

```bash
# Observability : Prometheus :9090 · Grafana :3000 · OTEL :4317/4318
docker compose --profile observability up -d

# Qdrant RAG vectoriel (activer aussi QDRANT_ENABLED=true)
QDRANT_ENABLED=true docker compose --profile qdrant up -d --build

# Auth bout-en-bout Keycloak + JWT backend
SPRING_PROFILES_ACTIVE=prod VITE_AUTH_ENABLED=true \
  docker compose --profile auth up --build

# Gateway reverse-proxy
docker compose --profile gateway up -d

# Stack « soutenance »
QDRANT_ENABLED=true SPRING_PROFILES_ACTIVE=prod VITE_AUTH_ENABLED=true \
  docker compose --profile auth --profile gateway --profile observability --profile qdrant up --build
```

**Auth** : `dev` = pas de JWT. `prod` + profil `auth` = Keycloak realm `loyaltyswitch`, user `demo` / `demo`.  
Voir [docs/membre-b.md](docs/membre-b.md) · [docs/gateway.md](docs/gateway.md) · [docs/rag-qdrant.md](docs/rag-qdrant.md).

## Dev local

```bash
docker compose up -d postgres redis

cd ai-service && pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

cd backend-service
mvn spring-boot:run -Dspring-boot.run.profiles=dev

cd frontend && npm install && npm run dev
```

## Validation rapide

```bash
curl -s http://localhost:8080/actuator/health
curl -s http://localhost:8000/health
curl -s -X POST http://localhost:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d "{\"messages\":[{\"role\":\"user\",\"content\":\"ping\"}],\"stream\":true}"
# → text/event-stream + data: [DONE]

cd backend-service && mvn -B verify          # JaCoCo ≥ 70 %
cd frontend && npm test                     # Vitest smoke
cd ai-service && pytest -q
```

## Scripts Windows (double-clic)

| Script | Rôle |
|--------|------|
| `RELANCER-VALIDATE.cmd` | Tests seuls (npm / pytest / mvn) → `scripts\_pipeline-logs\` |
| `DEMO-STACK.cmd` | `docker compose up -d --build` (core) |
| `DEMO-SOUTENANCE.cmd` | + profils auth, gateway, observability, qdrant |
| `scripts\download-gguf.cmd` | Télécharge le GGUF (~4–5 Go) |
| `COMMIT-PUSH.cmd` | Commit + push (aide si remote 404) |

Runbook : [docs/demo-runbook.md](docs/demo-runbook.md).

## Documentation

- [Rôles](docs/roles.md) · [A](docs/membre-a.md) · [B](docs/membre-b.md) · [C](docs/membre-c.md)
- [**Sprints**](docs/sprints.md) · [Checklist](docs/CHECKLIST.md) · [Scénario démo](docs/scenario-demo.md)
- [Runbook démo](docs/demo-runbook.md) · [Brouillon rapport](docs/rapport-pfe-draft.md) · [Notes orateur](docs/soutenance-speaker-notes.md)
- [Mesures CPU](docs/checklist-mesures-cpu.md) · [JaCoCo](docs/jacoco.md) · [Shell Windows](docs/shell-windows.md)
