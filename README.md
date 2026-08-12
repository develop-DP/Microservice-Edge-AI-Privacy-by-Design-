# LoyaltySwitch — Edge-AI (Privacy-by-Design)

Monorepo production-ready : micro-incitations de fidélité multicanales via SLM local, **Zero-PII**.

## Architecture

```
┌─────────────┐     /api/v1/*      ┌──────────────────┐   /generate
│  frontend   │ ─────────────────► │ backend-service  │ ─────────────► ┌────────────┐
│  React :5173│     /v1/*          │ Java 21 :8080    │   /rag/query   │ ai-service │
│  (console)  │ ─────────────────► │ (plateforme)     │ ◄───────────── │ FastAPI    │
└─────────────┘                    └────────┬─────────┘                │ :8000      │
       ▲                                    │                          └─────┬──────┘
       │ gateway :8088               Postgres│Redis                          │
       │ (profil)                            │                     GGUF / stub │ Qdrant
```

Binôme PFE : **Ndinga** (console / frontend) · **Kouang** (plateforme / backend + AI).  
Infra / docs / Compose : responsabilité partagée.

## Structure (source de vérité)

| Chemin | Rôle | Piste |
|--------|------|-------|
| **`backend-service/`** | Spring Boot Java 21 — API, pipeline, Zero-PII | Plateforme (Kouang) |
| **`ai-service/`** | FastAPI — GGUF, RAG, guardrails, SSE chat | Plateforme (Kouang) |
| **`frontend/`** | React — console (Auth → Audit, référence NACAM…), JWT / session démo | Console (Ndinga) |
| `infra/` | Keycloak realm, gateway nginx, OTEL collector | Partagé |
| `docs/` | Guides, checklist, livrables académiques | Partagé |
| `docker-compose.yml` | Stack + profils | Partagé |

> **Jury :** `./scripts/demo.sh real` (Docker) ou `./scripts/demo-host-nodocker.sh` (sans Docker) puis ouvrir `frontend/` sur http://127.0.0.1:5173.

## Démarrage

### Stack Docker (SLM intégré)

Copier `.env.example` vers `.env` puis ajuster les secrets avant tout usage hors local.
En production-like, **ne pas** laisser `CORS_ORIGINS=*`, et forcer `SPRING_PROFILES_ACTIVE=prod` + `VITE_AUTH_ENABLED=true`.

**Windows (cmd.exe)** — double-clic sur les `.cmd` machine-local s’ils existent, sinon Git Bash :

```bat
REM équivalent portable (recommandé) :
bash scripts\download-gguf.sh
bash scripts\demo.sh real
```

**Sans Docker (hôte, stub AI + H2) :**

```bash
./scripts/demo-host-nodocker.sh
```

**Hybride Docker DB + GGUF hôte** : scripts `.cmd` locaux (`DEV-HOST.cmd`) si présents sur la machine de démo ; sinon Postgres/Redis via `docker compose up -d postgres redis` + AI/BE/FE sur l’hôte (voir `ai-service/SETUP-PY312.md`).

**Git Bash / WSL / Linux** :

```bash
cp .env.example .env   # si besoin
./scripts/download-gguf.sh
./scripts/demo.sh real         # GGUF + Qdrant (JWT off)
./scripts/demo.sh soutenance   # + auth, gateway, observability, qdrant
```

Puis ouvre **http://127.0.0.1:5173** (privilégier `127.0.0.1` pour éviter les déconnexions HMR WebSocket sous Windows IPv6) — **Connexion** (`demo` / `demo`) → tableau de bord.

### Build images (par défaut)

`docker-compose.yml` utilise les Dockerfiles multi-stage (`backend-service/Dockerfile`, `frontend/Dockerfile`) pour fonctionner sur un clone neuf sans build manuel préalable.

Les Dockerfiles `*.prebuilt` restent disponibles pour les contextes réseau contraints. Si vous les utilisez volontairement :

```bash
cd backend-service && mvn -DskipTests package
cd ../frontend && npm ci && npm run build
```

**Tests sans Docker :**

```bash
SKIP_DOCKER=1 ./scripts/validate.sh
```

Prérequis hôte : **Docker Desktop**, **Git Bash** (optionnel pour les `.sh`).

| URL | Service |
|-----|---------|
| http://127.0.0.1:5173 | Frontend (IPv4 recommandé pour HMR) |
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

# Stack « soutenance » (équivalent ./scripts/demo.sh soutenance)
QDRANT_ENABLED=true SPRING_PROFILES_ACTIVE=prod VITE_AUTH_ENABLED=true \
  docker compose --profile auth --profile gateway --profile observability --profile qdrant up --build
```

**Auth** : `dev` = pas de JWT. `prod` + profil `auth` = Keycloak realm `loyaltyswitch`, user `demo` / `demo`.  
Voir [docs/rag-qdrant.md](docs/rag-qdrant.md) · [infra/](infra/) (realm Keycloak, gateway nginx).

## Validation rapide

```bash
./scripts/validate.sh
# ou SKIP_VERIFY=1 ./scripts/validate.sh

curl -s http://localhost:8080/actuator/health
curl -s http://localhost:8000/health
```

Tests d'intégration légers (dépendances externes) :

```bash
docker compose -f docker-compose.test.yml up -d
```

## Scripts (essentiel versionné)

Source de vérité portable : **`scripts/*.sh`**. Les `.cmd` Windows (double-clic) sont **gitignorés** / machine-local.

| Besoin | Commande |
|--------|----------|
| **Stack Docker** | `./scripts/demo.sh` · `real` · `soutenance` |
| **Sans Docker (AI stub + BE H2)** | `./scripts/demo-host-nodocker.sh` |
| **Smoke ethno + PbD** | `./scripts/demo-smoke.sh` |
| **Tests** | `./scripts/validate.sh` (`SKIP_DOCKER=1` unitaires) |
| **Python 3.12** | [`ai-service/SETUP-PY312.md`](ai-service/SETUP-PY312.md) |
| **Télécharger GGUF** | `./scripts/download-gguf.sh` |
| **Pointer LoRA GGUF** | `./scripts/use-lora-gguf.sh` |
| **Webhook canaux** | `python scripts/demo_channel_webhook.py` |
| **Untrack anciens `.cmd`** | `./scripts/untrack-ignored-launchers.sh` |
| **Propensity / LoRA** | [`ai-service/training/README.md`](ai-service/training/README.md) |

Runbook : [docs/demo-runbook.md](docs/demo-runbook.md) · [docs/runbook-jury.md](docs/runbook-jury.md).

### Notes ML

- `MODEL_PATH` par défaut : `Qwen2.5-7B-Instruct-Q4_K_M.gguf` (optionnel LoRA `loyalty-lora-Q4_K_M.gguf`).
- Propensity : `ai-service/models/propensity_logreg.json` (`logreg-trained-v3`) + metrics versionnées.
- Imports : `ai-service/imports/incoming` / `outputs` (`.gitkeep`).

## Documentation

- [**Sprints**](docs/sprints.md) · [Checklist](docs/CHECKLIST.md)
- [Runbook jury](docs/runbook-jury.md) · [Runbook démo](docs/demo-runbook.md) · [Mesures CPU](docs/checklist-mesures-cpu.md) · [Mesures runtime](docs/mesures-runtime.md)
- [Multicanal](docs/multichannel-sectors.md) · [NACAM ↔ EdgeIA](docs/research/nacam-edgeia-analyse.md) · [Départements Cameroun (Classeur1)](docs/research/cameroon-departments.json) · [RAG Qdrant](docs/rag-qdrant.md) · [Training LoRA](ai-service/training/README.md) · [Export GGUF](ai-service/training/export_gguf.md)
- Cahiers Word (livrables académiques) : générés en local (dossier machine-local `docs/livrables/`, non versionné)

### CORS / prod-like

En local, `CORS_ORIGINS=*` dans `.env` est acceptable. Pour une démo auth / soutenance « prod-like » : `SPRING_PROFILES_ACTIVE=prod`, `VITE_AUTH_ENABLED=true`, et **liste d’origines explicites** (pas `*`) — voir commentaires dans [`.env.example`](.env.example).
