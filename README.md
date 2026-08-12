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

> **Jury :** `DEV-HOST.cmd` / `./scripts/demo-host.sh` (hybride Docker DB + AI/BE/FE hôte) puis UI `http://127.0.0.1:5173`.

## Démarrage

### Stack Docker (SLM intégré)

Copier `.env.example` vers `.env` puis ajuster les secrets avant tout usage hors local.
En production-like, **ne pas** laisser `CORS_ORIGINS=*`, et forcer `SPRING_PROFILES_ACTIVE=prod` + `VITE_AUTH_ENABLED=true`.

**Windows (cmd.exe) — recommandé : DEV-HOST (hybride) :**

```bat
DEV-HOST.cmd                 REM quotidien JWT off
DEV-HOST.cmd qdrant          REM + RAG vectoriel
DEV-HOST.cmd full            REM + Keycloak/JWT + Gateway :8088 + Prometheus/Grafana/OTEL
REM alias : DEV-HOST.cmd soutenance
STOP-HOST.cmd
```

Postgres/Redis (+ profils) en Docker ; AI + Backend + Frontend sur l’hôte.  
Équivalent Bash : `./scripts/demo-host.sh` · `qdrant` · `full` · `stop`.

Sous **cmd.exe Windows**, n’utilisez **pas** `./scripts/demo-host.sh` (syntaxe Unix).  
Commande correcte : `DEV-HOST.cmd qdrant` (Git Bash ou WSL requis). Alias : `scripts\demo-host.cmd qdrant`.

Si **Port 8000 deja en LISTENING** :
```bat
STOP-HOST.cmd
DEV-HOST.cmd qdrant
```
Ou : `DEV-HOST.cmd restart qdrant`.  
Ne pas combiner `qdrant full` — `full` inclut déjà Qdrant (`DEV-HOST.cmd full`).

IA réelle (GGUF) + Qdrant : téléchargez le modèle puis relancez :
```bat
DOWNLOAD-GGUF.cmd
STOP-HOST.cmd
DEV-HOST.cmd qdrant
```
Health attendu : `stub_mode:false`, `model_loaded:true`, `qdrant_connected:true`, `rag_backend:qdrant`.

URLs mode `full` : UI `:5173` · Gateway `:8088` · Keycloak `:8180` (demo/demo) · Prometheus `:9090` · Grafana `:3000`.

**Sans Docker (H2 stub) :**

```bash
./scripts/demo-host.sh nodocker          # H2 + AI stub lexicon-local
./scripts/demo-host.sh nodocker qdrant   # H2 + Qdrant binaire hôte (sans Docker)
# Si Docker Qdrant échoue, DEV-HOST.cmd qdrant bascule automatiquement sur
# scripts/ensure-host-qdrant.sh (tools/qdrant/).
```

**Git Bash / WSL / Linux — stack 100 % Docker :**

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
| **DEV-HOST (recommandé)** | `DEV-HOST.cmd` / `./scripts/demo-host.sh` · `qdrant` · `full` · `stop` |
| **Stack Docker complète** | `./scripts/demo.sh` · `real` · `soutenance` |
| **Sans Docker (H2)** | `./scripts/demo-host.sh nodocker` |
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
