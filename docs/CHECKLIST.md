# Checklist monorepo — LoyaltySwitch Edge-AI

> Dernière mise à jour : **2026-07-13** — audit sprints + stream Chat UI.  
> Tableau détaillé : **[docs/sprints.md](sprints.md)**.  
> Relancer `cmd.exe /c scripts\validate-all.cmd` ou `LANCER-PIPELINE.cmd` pour cocher les gates runtime.

## Verdict sprints

| Sprint | Statut |
|--------|--------|
| S0 Fondations monorepo | FAIT |
| S1 Backend B Zero-PII | FAIT |
| S2 AI C (hors fichier GGUF) | PARTIEL (stub OK) |
| S3 Frontend A + SSE UI | FAIT |
| S4 Intégration auth/gateway/OTEL/qdrant | FAIT |
| S5 Qualité / validation locale | PARTIEL (GPO) |
| S6 Démo / mesures / slides | PARTIEL (squelettes OK) |

## Structure

- [x] `backend-service/` = source unique Java 21
- [x] `ai-service/` FastAPI
- [x] `frontend/` React
- [x] `docs/` + README + livrables académiques (outline rapport + slides + scénario + sprints)
- [x] `docker-compose.yml` + `.env.example` + `infra/`
- [ ] Cleanup `edgeAI/` / `backend/` racine — lancer `scripts\cleanup-legacy.cmd` si dossiers résiduels
- [x] Lexique culturel unique : `ai-service/data/cultural_lexicon.json`

## Membre B

- [x] Zero-PII (UUID, placeholders, GuardrailService — email aligné Python)
- [x] Postgres + Flyway + Redis
- [x] `AI_SERVICE_URL` + JWT prod (`JWT_ISSUER_URI` + `JWT_JWK_SET_URI`)
- [x] Dockerfile + healthcheck curl
- [x] CI Maven + JaCoCo gate 70 % (voir `docs/jacoco.md`)
- [ ] `mvn -B -DskipTests compile` — **non exécuté** (agent shell bloqué)
- [ ] `mvn -B verify` — **non exécuté**

## Membre C

- [x] `/generate`, `/rag/query`, `/v1/chat/completions`
- [x] Streaming SSE si `stream=true` (+ événement `edgeia.meta`)
- [x] Guardrails + RAG lexique + index Qdrant (profil)
- [x] Stub GGUF documenté (`stub_mode`)
- [x] Docker multi-target `stub` / `gguf`
- [x] `/metrics` Prometheus
- [ ] Fichier `.gguf` local prêt — **pas de `.gguf` final** (voir `ai-service/models/README.md`)
- [ ] `pytest -q` — **non exécuté** (agent shell bloqué)

## Membre A

- [x] Incitation / Chat / Benchmark
- [x] UX teal responsive
- [x] Proxy + nginx Docker (+ SSE buffering off sur `/v1/`)
- [x] Auth JWT UI (Keycloak, `VITE_AUTH_ENABLED`)
- [x] Chat UI consomme SSE (`createChatCompletionStream` + toggle Streaming)
- [x] Tests Vitest smoke (`auth`, `uuid`, `sse`)
- [ ] `npm test` — **non exécuté** dans cette session (agent shell bloqué)

## Intégration

- [x] Compose : postgres, redis, ai-service, backend, frontend
- [x] Observability (Prometheus, Grafana, **OTEL collector**)
- [x] Keycloak profil `auth` + realm importable (`demo` / `demo`)
- [x] Gateway profil `gateway` (nginx :8088)
- [x] Qdrant profil `qdrant` + seed embeddings

## Validation runtime (session 2026-07-13+)

| Gate | Statut | Preuve |
|------|--------|--------|
| Shell agent `cmd /c …` | **BLOQUÉ** | Wrapper Cursor `.ps1` rejeté AllSigned / GPO — `docs/shell-windows.md` |
| Cleanup `edgeAI/` `backend/` | **FAIT** (git D) | Dossiers legacy absents ; `scripts\cleanup-legacy.cmd` si résidu |
| Frontend quality pass | **CODE OK** | SSE DRY, constants partagées, UI panels + motion |
| Backend quality pass | **CODE OK** | RAG `@Cacheable` via proxy, Guardrail Pattern cache, bench empty-safe |
| AI quality pass | **CODE OK** | dead `_COLLECTION` retiré ; SSE + `edgeia.meta` inchangés |
| Frontend `npm test` | **À FAIRE** | run via `validate-all.cmd` / CMD hors agent |
| AI `pytest` | **À FAIRE** | idem |
| Backend `mvn compile/verify` | **À FAIRE** | idem |
| Pipeline Docker | **À FAIRE** | `LANCER-PIPELINE.cmd` (pas de `scripts\_pipeline-logs/` encore) |
| Commit + push | **À FAIRE** | double-clic `COMMIT-PUSH.cmd` (agent Shell mort) |

## Suite utilisateur (manuel)

1. **CMD** : double-clic `LANCER-PIPELINE.cmd` (ou `scripts\START-PIPELINE.cmd`)
2. **GGUF** : finaliser le download (`ai-service/models/README.md`) puis `AI_BUILD_TARGET=gguf`
3. **Démo** : profils `auth` + `gateway` + `observability` + `qdrant` + login `demo`/`demo`
4. **Mesures CPU** : remplir `docs/checklist-mesures-cpu.md`
5. **IT / GPO** : RemoteSigned — sinon l’**agent Shell Cursor reste mort**
