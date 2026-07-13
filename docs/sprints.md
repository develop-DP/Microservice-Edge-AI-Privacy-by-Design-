# Sprints PFE — LoyaltySwitch Edge-AI

> **Source de vérité** reconstituée le **2026-07-13**.  
> Aucun fichier `*sprint*` n’existait dans le repo avant cette date ; le découpage ci-dessous agrège :
> - piliers CDC A/B/C/D (tests `IncentiveControllerIT`, `ScoreEngineTest`, `GuardrailServiceTest`)
> - rôles membres A / B / C (`docs/roles.md`)
> - backlog d’écarts PFE (auth, gateway, OTEL, Qdrant, SSE, Vitest, JaCoCo, livrables) — session [écarts PFE](71c0e476-d084-4177-86c1-808065880f58)
> - `docs/CHECKLIST.md` + scénario démo / rapport outline

**Légende statut** : `FAIT` = livré dans le code · `PARTIEL` = code prêt, preuve runtime / asset manquant · `BLOQUÉ` = action manuelle utilisateur.

---

## Vue d’ensemble

| ID | Objectif | Statut | Preuve principale |
|----|----------|--------|-------------------|
| **S0** | Monorepo A/B/C + Compose + docs | **FAIT** | `README.md`, `docker-compose.yml`, `docs/` |
| **S1** | Backend B — Zero-PII, pipeline, Postgres/Flyway/Redis | **FAIT** | `backend-service/` + tests Pilier B/C/D |
| **S2** | AI C — GGUF/stub, RAG, guardrails, `/generate` `/rag` `/v1/chat` | **PARTIEL** | Code OK ; **fichier `.gguf` absent** |
| **S3** | Frontend A — Incitation / Chat / Benchmark + auth UI | **FAIT** | `frontend/src/pages/*`, `auth/` |
| **S4** | Intégration — observabilité, gateway, Keycloak, Qdrant | **FAIT** | profils Compose `auth` `gateway` `observability` `qdrant` |
| **S5** | Qualité — CI, JaCoCo ≥70 %, Vitest, pytest, SSE bout-en-bout UI | **PARTIEL** | Config + tests présents ; **runs locaux non exécutés** (GPO) |
| **S6** | Soutenance — scénario, mesures CPU, rapport/slides | **PARTIEL** | Squelettes docs OK ; **mesures + GGUF + Docker manuel** |

---

## S0 — Fondations monorepo

| Livrable | Statut | Preuve |
|----------|--------|--------|
| `backend-service/` source Java unique | FAIT | package `com.loyaltyswitch.edgeAI` |
| `ai-service/` FastAPI | FAIT | `ai-service/app/main.py` |
| `frontend/` React Vite | FAIT | `frontend/package.json` |
| `docker-compose.yml` + `.env.example` | FAIT | racine |
| Lexique culturel unique | FAIT | `ai-service/data/cultural_lexicon.json` |
| Cleanup miroirs `edgeAI/` / `backend/` | PARTIEL | dossiers vides / git deleted ; `scripts/cleanup-legacy.cmd` |

## S1 — Membre B (backend)

| Livrable | Statut | Preuve |
|----------|--------|--------|
| Pipeline Incentive → RAG → SLM → Guardrails | FAIT | `IncentiveOrchestrator.java` |
| Zero-PII (UUID, placeholders, guardrails) | FAIT | `GuardrailService` + tests |
| Pilier A latence &lt;200 ms (mock SLM) | FAIT | `IncentiveControllerIT` |
| Pilier C multi-secteurs + SI(t) | FAIT | `ScoreEngineTest` |
| Pilier D contexte culturel | FAIT | seeds Flyway + ScoreEngine |
| JWT prod (`JWT_ISSUER_URI` / JWKS) | FAIT | `SecurityConfig.java` |
| JaCoCo gate 0.70 | FAIT (config) | `pom.xml`, `docs/jacoco.md` |

## S2 — Membre C (AI)

| Livrable | Statut | Preuve |
|----------|--------|--------|
| `POST /generate`, `POST /rag/query` | FAIT | routers |
| `GET\|POST /v1/chat/completions` | FAIT | `chat.py` |
| Stub Zero-PII documenté | FAIT | `inference.py`, `models/README.md` |
| Streaming SSE `stream=true` + `edgeia.meta` | FAIT | `chat.py`, `test_chat.py` |
| RAG lexique + Qdrant optionnel | FAIT | `rag.py`, `docs/rag-qdrant.md` |
| Docker targets `stub` / `gguf` | FAIT | `ai-service/Dockerfile` |
| Fichier `.gguf` local | **BLOQUÉ** | téléchargement HF ~5 Go — utilisateur |

## S3 — Membre A (frontend)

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
| `scripts/validate-all.cmd` | FAIT | `scripts/` |
| Exécution locale `mvn verify` / `npm test` / `pytest` | **BLOQUÉ** | Shell agent Cursor = GPO AllSigned |
| Pipeline Docker démarré | **BLOQUÉ** | `scripts/_pipeline-logs/` absent → lancer `LANCER-PIPELINE.cmd` |

## S6 — Livrables académiques & démo

| Livrable | Statut | Preuve |
|----------|--------|--------|
| Scénario démo 10–12 min | FAIT | `docs/scenario-demo.md` |
| Outline rapport PFE | FAIT | `docs/rapport-outline.md` |
| Outline slides soutenance | FAIT | `docs/soutenance-slides-outline.md` |
| Checklist mesures CPU | PARTIEL | `docs/checklist-mesures-cpu.md` **à remplir** |
| Captures / preuves latence GGUF | **BLOQUÉ** | nécessite stack + modèle |

---

## Verdict

**Les sprints de code (S0–S4 + majorité S5/S6 docs) sont faits.**  
Reste **hors agent** : GGUF, Docker/validation manuelle, GPO, mesures CPU.

Prochaine action utilisateur : double-clic `LANCER-PIPELINE.cmd` (ou CMD : `scripts\START-PIPELINE.cmd`).
