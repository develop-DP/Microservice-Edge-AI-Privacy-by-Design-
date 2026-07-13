# Checklist monorepo — LoyaltySwitch Edge-AI

## Structure

- [x] `backend-service/` = source unique Java 21
- [x] `ai-service/` FastAPI
- [x] `frontend/` React
- [x] `docs/` + README racine
- [x] `docker-compose.yml` + `.env.example`
- [x] `edgeAI/` / `backend/` marqués dépréciés (`NOTICE` + README)

## Membre B

- [x] Zero-PII (UUID, placeholders, GuardrailService — email aligné Python)
- [x] Postgres + Flyway + Redis
- [x] `AI_SERVICE_URL` + `AI_SERVICE_TIMEOUT_MS` branchés sur RestClient
- [x] Dockerfile + healthcheck curl
- [x] CI Maven dans `.github/workflows/ci.yml`

## Membre C

- [x] `/generate`, `/rag/query`, `/v1/chat/completions`
- [x] Guardrails + RAG lexique
- [x] Stub GGUF documenté (`stub_mode`)
- [x] Docker multi-target `stub` / `gguf` (`AI_BUILD_TARGET`)
- [x] `/metrics` Prometheus
- [ ] Fichier `.gguf` local (machine — voir `ai-service/models/README.md`)
- [x] Qdrant optionnel (profil compose `qdrant`)

## Membre A

- [x] Incitation / Chat / Benchmark
- [x] UX teal responsive
- [x] Proxy + nginx Docker
- [ ] JWT UI prod
- [ ] Tests frontend smoke (Vitest) — reporté

## Intégration

- [x] Compose : postgres, redis, ai-service, backend, frontend
- [x] Observability en profil (backend + ai-service scrapés)
- [ ] Keycloak dans compose — **volontairement non inclus** ; auth JWT non branchée en `dev` (doc membre-b)
- [ ] Gateway / reverse-proxy prod
