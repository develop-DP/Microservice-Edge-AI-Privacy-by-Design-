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

Binôme PFE — [`docs/roles.md`](docs/roles.md) : **Ndinga** (console / frontend) · **Kouang** (plateforme / backend + AI).  
Infra / docs / Compose : responsabilité partagée.

## Structure (source de vérité)

| Chemin | Rôle | Piste |
|--------|------|-------|
| **`backend-service/`** | Spring Boot Java 21 — API, pipeline, Zero-PII | Plateforme (Kouang) |
| **`ai-service/`** | FastAPI — GGUF, RAG, guardrails, SSE chat | Plateforme (Kouang) |
| **`frontend/`** | React — console (Auth → Audit, référence NACAM…), JWT / session démo | Console (Ndinga) |
| `frontend/Front-End/` | **Hors scope jury** — app RegTech séparée (ne pas ouvrir) | — |
| `infra/` | Keycloak realm, gateway nginx, OTEL collector | Partagé |
| `docs/` | Guides, checklist, livrables académiques | Partagé |
| `docker-compose.yml` | Stack + profils | Partagé |

> **Jury :** démarrer uniquement `frontend/` (`DEMO-REAL.cmd` / `DEV-HOST.cmd`).  
> Ne **pas** ouvrir `frontend/Front-End` (RegTech) — dossier nested hors démo EdgeIA ; voir [`frontend/Front-End/README-JURY.md`](frontend/Front-End/README-JURY.md).

## Démarrage

### Stack Docker (SLM intégré)

Copier `.env.example` vers `.env` puis ajuster les secrets avant tout usage hors local.
En production-like, **ne pas** laisser `CORS_ORIGINS=*`, et forcer `SPRING_PROFILES_ACTIVE=prod` + `VITE_AUTH_ENABLED=true`.

**Windows (cmd.exe)** — double-clic ou :

```bat
DOWNLOAD-GGUF.cmd
DEMO-REAL.cmd
```

**Hybride (recommandé si Docker = Postgres/Redis seulement, GGUF sur l’hôte, sans stub) :**

```bat
DOWNLOAD-GGUF.cmd
DEV-HOST.cmd
REM optionnel RAG vectoriel :
DEV-HOST.cmd qdrant
REM arret :
STOP-HOST.cmd
```

Ouvre 3 fenêtres : AI `:8000` (llama-cpp + GGUF), backend `:8080`, frontend `:5173`.  
Health attendu : `stub_mode=false`, `model_loaded=true`.  
Helpers : `scripts\dev-host-ai.cmd`, `dev-host-backend.cmd`, `dev-host-frontend.cmd`.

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

## Scripts

Les **lanceurs Windows** (`.cmd` à la racine : `DEMO-REAL.cmd`, `DEV-HOST.cmd`, `CAPTURE-MESURES.cmd`, etc.) sont **gitignorés** (machine-local). Ils restent sur le disque pour le double-clic ; la logique portable vit dans `scripts/*.sh` et le README.

Si un clone n’a pas les `.cmd` : copier depuis un poste déjà configuré, ou suivre les commandes Bash ci-dessous / `scripts/demo.sh`.

Pour retirer d’anciens `.cmd` déjà trackés de l’index (sans les supprimer du disque) :

```bat
scripts\untrack-ignored-launchers.cmd
```

Un besoin = une commande. La logique vit dans `scripts/*.sh` ; les `.cmd` racine sont des lanceurs Windows (double-clic / GPO).

| Besoin | Commande (local) |
|--------|------------------|
| **Stack GGUF + Qdrant** | `DEMO-REAL.cmd` ou `./scripts/demo.sh real` |
| **Sans Docker du tout** | `SETUP-LLAMA-HOST.cmd` puis `DEV-NODOCKER.cmd` (H2, pas PG/Redis) |
| **Hybride host GGUF** | `DEV-HOST.cmd` (auto Python 3.12 + xgboost ; Docker = PG+Redis) |
| **Mesures CPU réelles** | `CAPTURE-MESURES.cmd` → `docs/mesures-runtime.md` |
| **Diag RAG (lexique vs Qdrant)** | `CHECK-RAG.cmd` |
| **Webhook canaux démo** | `scripts\demo-channel-webhook.cmd` (+ `scripts/demo_channel_webhook.py` versionné) |
| **Python 3.12 + llama-cpp** | `SETUP-PY312-GGUF.cmd` |
| **Parcours P1→P3** | `RUN-P1-P3.cmd` |
| **Soutenance auth+otel+qdrant** | `DEMO-SOUTENANCE.cmd` |
| Télécharger le modèle seul | `DOWNLOAD-GGUF.cmd` ou `./scripts/download-gguf.sh` |
| Arrêter la stack | `STOP.cmd` / hybride `STOP-HOST.cmd` |
| Diagnostic backend | `DIAG-BACKEND.cmd` |
| Cahiers Word (livrables) | `GENERATE-LIVRABLES.cmd` |
| Tests | `./scripts/validate.sh` (`SKIP_DOCKER=1` pour unitaires) ou `RUN-UNIT-TESTS.cmd` |
| Entraînement LoRA | `ai-service/training/README.md` |
| Pointer LoRA GGUF | `./scripts/use-lora-gguf.sh` |

Stack Docker complète (Git Bash) : `./scripts/demo.sh` · `real` · `soutenance`.

Runbook : [docs/demo-runbook.md](docs/demo-runbook.md).

### Scripts index (.cmd)

| Script | Usage |
|--------|-------|
| `CAPTURE-MESURES.cmd` | Capture métriques runtime/CPU de soutenance |
| `CHECK-RAG.cmd` | Diagnostic RAG (lexique local vs Qdrant) |
| `DEMO-REAL.cmd` | Démo locale principale (GGUF réel) |
| `DEMO-SOUTENANCE.cmd` | Démo complète auth + observabilité + qdrant |
| `DEV-HOST.cmd` | Mode hybride (appelle SETUP-PY312, AI+BE+FE host, DB Docker) |
| `DEV-NODOCKER.cmd` | Exécution locale sans Docker (profil dev) |
| `DIAG-BACKEND.cmd` | Diagnostic backend |
| `DOWNLOAD-GGUF.cmd` | Téléchargement du modèle GGUF de base |
| `FEEDBACK-RETRAIN.cmd` | Export outcomes + retrain propensity |
| `GENERATE-LIVRABLES.cmd` | Génération livrables documentaires |
| `RUN-P1-P3.cmd` | Parcours démo P1 à P3 |
| `RUN-UNIT-TESTS.cmd` | Lancement tests unitaires |
| `SEED-OUTCOMES-FEEDBACK.cmd` | Seed des labels outcomes pour entraînement |
| `SETUP-LLAMA-HOST.cmd` | Setup llama-cpp host (legacy ; préférer SETUP-PY312) |
| `SETUP-PY312-GGUF.cmd` | Setup Python 3.12 + llama-cpp + xgboost (intégré à DEV-HOST) |
| `SMOKE-PBD.cmd` | Smoke test Privacy-by-Design |
| `STOP-HOST.cmd` | Arrêt mode hybride host |
| `STOP.cmd` | Arrêt stack de démo |
| `UNTRACK-LAUNCHERS.cmd` | Untrack scripts `.cmd` ignorés dans git |
| `scripts/dev-host-ai.cmd` | Terminal AI host (helper `DEV-HOST.cmd`) |
| `scripts/dev-host-backend.cmd` | Terminal backend host (helper `DEV-HOST.cmd`) |
| `scripts/dev-host-frontend.cmd` | Terminal frontend host (helper `DEV-HOST.cmd`) |
| `scripts/dev-nodocker-backend.cmd` | Backend helper pour mode no-docker |
| `scripts/VERIFY-FAST-INCENTIVE.cmd` | Smoke test incitation `fastMode` (&lt;5 s attendu) |
| `VERIFY-GENERATE.cmd` | Smoke test génération GGUF (une requête qualité) |
| `docs/research/parse_classeur1.py` | Régénère `cameroon-departments.json` depuis l'export Excel |
| `scripts/demo-channel-webhook.cmd` | Simulateur webhook multicanal local |
| `scripts/untrack-ignored-launchers.cmd` | Variante helper untrack launchers |
| `RUN-PROPENSITY-TRAIN.cmd` | Train logreg propensity (dossier training) |
| `RUN-PROPENSITY-XGB.cmd` | Train XGBoost propensity (optionnel) |
| `IMPORT-DATASETS.cmd` | Import datasets pour module import |
| `IMPORT-DATASETS-INSPECT.cmd` | Inspection imports avant/pendant pipeline |
| `RUN-PROPENSITY-TESTS.cmd` | Tests du module propensity AI |
| `EXTRACT-REGTECH-FRAMES.cmd` | Outil annexe frontend RegTech (hors jury) |

### Notes ML (sans entraînement obligatoire)

- `MODEL_PATH` par défaut cible le modèle existant `Qwen2.5-7B-Instruct-Q4_K_M.gguf`.
- Le chemin LoRA GGUF (`loyalty-lora-Q4_K_M.gguf`) est optionnel et seulement après export fine-tune.
- Le modèle propensity synthétique est documenté dans `ai-service/training/README.md` et les artefacts versionnés (`ai-service/models/propensity_metrics.json`, `ai-service/models/propensity_xgb.joblib`).
- Les répertoires `ai-service/imports/incoming` et `ai-service/imports/outputs` sont prévus pour des entrées/artefacts d'import (vides ou `.gitkeep` au repo).
- `SEED-OUTCOMES-FEEDBACK.cmd` prépare des labels outcomes ; `FEEDBACK-RETRAIN.cmd` exporte puis relance l'entraînement propensity.

## Documentation

- [**Rôles binôme**](docs/roles.md) (Kouang · Ndinga) · [**Scénario soutenance**](docs/scenario-demo.md) · [Outline slides](docs/soutenance-slides.md)
- [**Sprints**](docs/sprints.md) · [Checklist](docs/CHECKLIST.md)
- [Runbook jury](docs/runbook-jury.md) · [Runbook démo](docs/demo-runbook.md) · [Mesures CPU](docs/checklist-mesures-cpu.md) · [Mesures runtime](docs/mesures-runtime.md)
- [Multicanal](docs/multichannel-sectors.md) · [NACAM ↔ EdgeIA](docs/research/nacam-edgeia-analyse.md) · [Départements Cameroun (Classeur1)](docs/research/cameroon-departments.json) · [RAG Qdrant](docs/rag-qdrant.md) · [Training LoRA](ai-service/training/README.md) · [Export GGUF](ai-service/training/export_gguf.md)
- [API versioning policy](docs/api-versioning.md) · Cahiers Word : [docs/livrables/](docs/livrables/README.md)

### CORS / prod-like

En local, `CORS_ORIGINS=*` dans `.env` est acceptable. Pour une démo auth / soutenance « prod-like » : `SPRING_PROFILES_ACTIVE=prod`, `VITE_AUTH_ENABLED=true`, et **liste d’origines explicites** (pas `*`) — voir commentaires dans [`.env.example`](.env.example).
