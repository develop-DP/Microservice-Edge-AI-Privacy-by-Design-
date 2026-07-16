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
| **`frontend/`** | React — console 8 modules (Auth → Audit), JWT / session démo | **A** |
| `infra/` | Keycloak realm, gateway nginx, OTEL collector | Équipe |
| `docs/` | Guides, checklist, livrables académiques | Équipe |
| `docker-compose.yml` | Stack + profils | Équipe |

## Démarrage

### Dev local (recommandé au quotidien)

Docker uniquement pour **Postgres + Redis** ; AI / backend / frontend tournent en natif (beaucoup plus rapide qu’un `compose up --build` complet).

Git Bash / WSL / macOS / Linux :

**Windows (cmd.exe)** — double-clic ou :

```bat
DEV-LOCAL.cmd
```

(sans argument = `nodocker` : H2 + AI stub, sans Docker)

Pour un mode explicite :

```bat
DEV-LOCAL.cmd stub
DEV-LOCAL.cmd all
```

**Git Bash / WSL / Linux** :

```bash
chmod +x scripts/*.sh   # une fois
./scripts/dev-local.sh nodocker   # SANS Docker (H2 + AI stub) — recommandé
./scripts/dev-local.sh            # postgres/redis Docker + services natifs
./scripts/dev-local.sh stub       # comme ci-dessus, AI sans GGUF
./scripts/dev-local.sh ai         # ou backend | frontend | infra
```

Puis ouvre http://localhost:5173 — **Connexion** (`demo` / `demo`) → tableau de bord.

**Tests sans Docker :**

```bash
SKIP_DOCKER=1 ./scripts/validate.sh
```

```bat
REM depuis cmd, si Git Bash installé :
"C:\Program Files\Git\bin\bash.exe" -lc "cd /c/Users/surface/OneDrive/Desktop/edgeIA && SKIP_DOCKER=1 ./scripts/validate.sh"
```

Prérequis hôte : **Java 21**, **Maven**, **Python 3**, **Node.js**, **Git Bash** (pour les `.sh`). Docker seulement si tu n’utilises pas `nodocker`.

| URL | Service |
|-----|---------|
| http://localhost:5173 | Frontend |
| http://localhost:8080/swagger-ui.html | Backend OpenAPI |
| http://localhost:8000/docs | AI OpenAPI |
| http://localhost:8088 | Gateway (profil `gateway`) |
| http://localhost:8180 | Keycloak (profil `auth`) |

### Stack Docker complète

```bash
cp .env.example .env   # si besoin
./scripts/demo.sh              # core
./scripts/demo.sh real         # GGUF + Qdrant (JWT off) — démo UI soutenance
./scripts/demo.sh soutenance   # + auth, gateway, observability, qdrant
# Windows cmd :
DEMO-REAL.cmd
```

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
Voir [docs/membre-b.md](docs/membre-b.md) · [docs/gateway.md](docs/gateway.md) · [docs/rag-qdrant.md](docs/rag-qdrant.md).

## Validation rapide

```bash
./scripts/validate.sh
# ou SKIP_VERIFY=1 ./scripts/validate.sh

curl -s http://localhost:8080/actuator/health
curl -s http://localhost:8000/health
```

## Scripts

Un besoin = une commande. La logique vit dans `scripts/*.sh` ; les `.cmd` racine sont des lanceurs Windows (double-clic / GPO).

| Besoin | Commande |
|--------|----------|
| **Tester au quotidien** (sans Docker) | `DEV-LOCAL.cmd` ou `./scripts/dev-local.sh nodocker` |
| Dev hybride (Postgres/Redis Docker) | `DEV-LOCAL.cmd all` ou `./scripts/dev-local.sh` |
| Démo GGUF + Qdrant | `DEMO-REAL.cmd` ou `./scripts/demo.sh real` |
| Télécharger le modèle seul | `DOWNLOAD-GGUF.cmd` ou `./scripts/download-gguf.sh` |
| Soutenance tout-en-un | `SUITE.cmd` (build + DEMO-REAL + health + commit) |
| Cahiers Word (livrables) | `GENERATE-LIVRABLES.cmd` |
| Tests | `./scripts/validate.sh` (`SKIP_DOCKER=1` pour unitaires) |
| Commit assisté | `COMMIT.cmd` |
| Pointer LoRA GGUF | `./scripts/use-lora-gguf.sh` |

Stack Docker complète (Git Bash) : `./scripts/demo.sh` · `real` · `soutenance`.

Runbook : [docs/demo-runbook.md](docs/demo-runbook.md).

## Documentation

- [Rôles](docs/roles.md) · [**Sprints**](docs/sprints.md) · [Checklist](docs/CHECKLIST.md)
- [Runbook démo](docs/demo-runbook.md) · [Validate / démo](docs/validate-demo-guide.md) · [Mesures CPU](docs/checklist-mesures-cpu.md)
- [RAG Qdrant](docs/rag-qdrant.md) · [Training LoRA](ai-service/training/README.md) · [Export GGUF](ai-service/training/export_gguf.md)
