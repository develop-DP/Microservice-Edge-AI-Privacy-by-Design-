# Sprints PFE — LoyaltySwitch Edge-AI

> **Source de vérité** reconstituée le **2026-07-13**.  
> Aucun fichier `*sprint*` n’existait dans le repo avant cette date ; le découpage ci-dessous agrège :
> - piliers CDC A/B/C/D (tests `IncentiveControllerIT`, `ScoreEngineTest`, `GuardrailServiceTest`)
> - rôles binôme console / plateforme ([docs/roles.md](roles.md))
> - backlog d’écarts PFE (auth, gateway, OTEL, Qdrant, SSE, Vitest, JaCoCo, livrables) — session [écarts PFE](71c0e476-d084-4177-86c1-808065880f58)
> - `docs/CHECKLIST.md` + scénario démo / rapport outline

**Légende statut** : `FAIT` = livré dans le code · `PARTIEL` = code prêt, preuve runtime / asset manquant · `BLOQUÉ` = action manuelle utilisateur.

---

## Vue d’ensemble

| ID | Objectif | Statut | Preuve principale |
|----|----------|--------|-------------------|
| **S0** | Monorepo + Compose + docs | **FAIT** | `README.md`, `docker-compose.yml`, `docs/` |
| **S1** | Backend — Zero-PII, pipeline, Postgres/Flyway/Redis | **FAIT** | `backend-service/` + tests Pilier B/C/D |
| **S2** | AI — GGUF/stub, RAG, guardrails, `/generate` `/rag` `/v1/chat` | **PARTIEL** | Code + optimisations OK ; **preuve** health GGUF sur machine utilisateur |
| **S3** | Frontend — Incitation / Chat / Benchmark + auth UI | **FAIT** | `frontend/src/pages/*`, `auth/` |
| **S4** | Intégration — observabilité, gateway, Keycloak, Qdrant | **FAIT** | profils Compose `auth` `gateway` `observability` `qdrant` |
| **S5** | Qualité — CI, JaCoCo ≥70 %, Vitest, pytest, SSE bout-en-bout UI | **PARTIEL** | Correctifs PII/Testcontainers dans le code ; **re-run `./scripts/validate.sh`** (GPO agent) |
| **S6** | Soutenance — scénario, mesures CPU, rapport/slides | **PARTIEL** | Runbook + brouillon rapport + notes orateur OK ; **mesures + GGUF + Docker manuel** |

---

## S0 — Fondations monorepo

| Livrable | Statut | Preuve |
|----------|--------|--------|
| `backend-service/` source Java unique | FAIT | package `com.loyaltyswitch.edgeAI` |
| `ai-service/` FastAPI | FAIT | `ai-service/app/main.py` |
| `frontend/` React Vite | FAIT | `frontend/package.json` |
| `docker-compose.yml` + `.env.example` | FAIT | racine |
| Lexique culturel unique | FAIT | `ai-service/data/cultural_lexicon.json` |
| Cleanup miroirs `edgeAI/` / `backend/` | FAIT | dossiers legacy retirés |

## S1 — Backend

| Livrable | Statut | Preuve |
|----------|--------|--------|
| Pipeline Incentive → RAG → SLM → Guardrails | FAIT | `IncentiveOrchestrator.java` |
| Zero-PII (UUID, placeholders, guardrails) | FAIT | `GuardrailService` + tests |
| Pilier A latence &lt;200 ms (mock SLM) | FAIT | `IncentiveControllerIT` |
| Pilier C multi-secteurs + SI(t) | FAIT | `ScoreEngineTest` |
| Pilier D contexte culturel | FAIT | seeds Flyway + ScoreEngine |
| JWT prod (`JWT_ISSUER_URI` / JWKS) | FAIT | `SecurityConfig.java` |
| JaCoCo gate 0.70 | FAIT (config) | `pom.xml`, `docs/jacoco.md` |

## S2 — AI service

| Livrable | Statut | Preuve |
|----------|--------|--------|
| `POST /generate`, `POST /rag/query` | FAIT | routers |
| `GET\|POST /v1/chat/completions` | FAIT | `chat.py` |
| Stub Zero-PII documenté | FAIT | `inference.py`, `models/README.md` |
| Streaming SSE `stream=true` + `edgeia.meta` | FAIT | `chat.py`, `test_chat.py` |
| RAG lexique + Qdrant optionnel | FAIT | `rag.py`, `docs/rag-qdrant.md` |
| Docker targets `stub` / `gguf` | FAIT | `ai-service/Dockerfile` |
| Optimisation inference (ChatML, warm-up, threads auto) | FAIT | `inference.py`, `/health` |
| Pipeline LoRA (dataset + train + export **doc**) | **PARTIEL** | Scripts OK ; **pas** d’artefact `loyalty-lora-*.gguf` |
| Fichier `.gguf` local + health `stub_mode:false` | **PARTIEL** | utilisateur (gitignoré) ; défaut compose = `gguf` |

## S3 — Frontend

| Livrable | Statut | Preuve |
|----------|--------|--------|
| Pages Incitation / Chat / Benchmark | FAIT | `pages/*.tsx` |
| Proxy Vite + nginx SSE | FAIT | `vite.config.ts`, `nginx.conf` |
| Auth JWT UI Keycloak | FAIT | `auth/AuthBar.tsx` |
| Chat consomme SSE (`stream=true`) | FAIT | `api/client.ts`, `ChatPage.tsx`, `api/sse.ts` |
| Tests Vitest smoke | FAIT | `*.test.ts` |

## S4 — Intégration / prod-like

| Livrable | Statut | Preuve |
|----------|--------|--------|
| Keycloak profil `auth` + realm | FAIT | `infra/keycloak/realm-loyaltyswitch.json` |
| Gateway nginx `:8088` | FAIT | `infra/gateway/nginx.conf` |
| OTEL collector + Prometheus/Grafana | FAIT | `infra/otel/`, profil `observability` |
| Qdrant profil + seed | FAIT | compose + `rag.ensure_qdrant_index` |

## S5 — Qualité & validation

| Livrable | Statut | Preuve |
|----------|--------|--------|
| CI GitHub Actions (mvn / pytest / vitest) | FAIT | `.github/workflows/ci.yml` |
| `scripts/validate.sh` | FAIT | `scripts/` |
| Exécution locale `mvn verify` / `npm test` / `pytest` | **BLOQUÉ** | Shell agent = GPO ; utilisateur → `./scripts/validate.sh` |
| Correctifs validate (PII +237, Testcontainers public) | FAIT (code) | `guardrails.py` + `application.properties` + `TestcontainersConfiguration` |
| Pipeline Docker démarré | **BLOQUÉ** | `./scripts/demo.sh` (Docker Desktop requis) |

## S6 — Livrables académiques & démo

> Nettoyage 2026-08-11 : les brouillons rapport/slides (`scenario-demo.md`, `rapport-outline.md`, `rapport-pfe-draft.md`, `soutenance-*.md`, `validate-demo-guide.md`, `jacoco.md`) ne sont **plus dans le dépôt**. Les références actives sont ci-dessous.

| Livrable | Statut | Preuve |
|----------|--------|--------|
| Runbook démo (URLs + curl) | FAIT | `docs/demo-runbook.md` |
| Runbook jury (Surface CPU, une GGUF à la fois) | FAIT | `docs/runbook-jury.md` |
| Cahiers Word officiels (charges / analyse / conception) | FAIT | `docs/livrables/` + `GENERATE-LIVRABLES.cmd` |
| Checklist mesures CPU | PARTIEL | `docs/checklist-mesures-cpu.md` **template OK, chiffres à remplir** |
| Script download GGUF | FAIT | `scripts/download-gguf.sh` |
| Captures / preuves latence GGUF | **BLOQUÉ** | nécessite stack + modèle sur machine |

---

## Verdict

**Code S0–S4 + docs/scripts S6 enrichis.**  
Reste **hors agent** : validate vert prouvé, Docker Desktop, GGUF, mesures CPU, remote GitHub pushable.

Ordre : `./scripts/validate.sh` → `./scripts/demo.sh` → (`download-gguf` / `demo.sh soutenance`) → commit/push.

---

## Epic F — Psychologie et Profilage Progressif

| Livrable | Statut | Preuve |
|----------|--------|--------|
| US-F01 : Moduler le SI(t) selon liquidité et biais psychologiques | FAIT | `ScoreEngine.java` |
| US-F02 : Profilage progressif récompensé (Zero-PII) avec `abstractMetadata` | FAIT | `IncentiveRequest.java`, API |
| Intégration des biais comportementaux (Scarcity, Loss aversion) | FAIT | `fewshot_incentives.json`, `build_livrables.py` |

## Epic G — Fiabilité CPU + données Cameroun (2026-08)

| Livrable | Statut | Preuve |
|----------|--------|--------|
| Timeouts séparés GGUF 90s / propensity-RAG 5s (`aiRestClientQuick`) | FAIT | `AiServiceConfig.java`, `application.properties`, `.env.example` |
| Lock GGUF + statut `inference_busy` / `busy_ms` sur `/health` | FAIT | `inference.py`, `health.py`, bannière UI Chat |
| Boot robuste Postgres/Flyway + recovery | FAIT | `DEV-HOST.cmd`, `docs/runbook-jury.md` |
| Catalogue NACAM Rév.1 (18 sections, non mappé = `null`) | FAIT | `docs/research/nacam-sectors.json`, `/api/v1/nacam`, UI `/nacam`, RAG `kind=nacam` |
| Départements Cameroun — Classeur1 (59 dép. / 10 régions) | FAIT | `docs/research/cameroon-departments.json`, `parse_classeur1.py`, RAG `kind=region` |
