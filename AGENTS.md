# AGENTS.md

## Cursor Cloud specific instructions

LoyaltySwitch is a 3-service monorepo. In this cloud VM everything runs **natively on the
host (no Docker installed)**: backend on `:8080`, AI service on `:8000`, frontend on `:5173`.

### Services & how to run them (dev mode)

- **frontend/** — React 19 + Vite. `npm run dev` (binds `127.0.0.1:5173` only, IPv4 for HMR).
  Vite proxies `/api`→`:8080` and `/v1` `/rag` `/health`→`:8000`. Login is `demo` / `demo`
  (demo session mode; JWT is off in the `dev` profile). Standard scripts live in
  `frontend/package.json` (`lint`, `typecheck`, `test`, `build`) and mirror `.github/workflows/ci.yml`.
- **ai-service/** — FastAPI. Run from `ai-service/` with the venv:
  `STUB_MODE_FORCE=true .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`.
  Runs in **stub mode** because no GGUF model is downloaded (`/health` shows `stub_mode:true`,
  `model_loaded:false`). The full incentive flow still works in stub mode; the GGUF model is only
  needed for real SLM inference quality. RAG defaults to the local lexicon (no Qdrant needed).
- **backend-service/** — Spring Boot (Java 21). Run from `backend-service/` with
  `mvn spring-boot:run -Dspring-boot.run.profiles=dev` (system Maven is installed; the tracked
  `./mvnw` wrapper is not marked executable in git, so prefer `mvn`). The `dev` profile disables
  JWT auth. It needs **Postgres + Redis** (see below).

### Postgres + Redis (backend dependencies)

Installed natively (not Docker) and **not auto-started** (no systemd in this VM). Start them before the backend:

```bash
sudo pg_ctlcluster 16 main start
sudo redis-server --daemonize yes
```

DB is `loyaltyswitch`, user `loyalty_user`, password `loyalty_pass` on `:5432` (Redis on `:6379`),
matching the defaults in `application.properties`. Flyway auto-applies migrations on first boot.

### Gotcha: do NOT use the `nodocker` (H2) profile

`-Dspring-boot.run.profiles=dev,nodocker` **fails to start**. A Flyway migration uses a Postgres
partial index (`CREATE INDEX ... WHERE start_date >= '2026-01-01'`) that H2 rejects with a syntax
error. Always run the backend against real Postgres (the `dev` profile above), not H2.

### Tests / lint / build

- Full pipeline (installs + tests all 3 services): `./scripts/validate.sh`
  (`SKIP_DOCKER=1 ./scripts/validate.sh` for unit tests only).
- Backend integration tests (`*IT`, `EdgeAiApplicationTests`) use Testcontainers and **need Docker**,
  which is not installed here — skip them: `mvn test -Dtest='!*IT,!EdgeAiApplicationTests'`.

### Quick end-to-end check (no UI)

```bash
curl -s http://127.0.0.1:8080/actuator/health   # backend (db + redis UP)
curl -s http://127.0.0.1:8000/health            # ai-service (stub_mode:true)
curl -s -X POST http://127.0.0.1:8080/api/v1/incentive -H 'Content-Type: application/json' \
  -d '{"userUuid":"11111111-2222-3333-4444-555555555555","sourceSector":"RETAIL","targetSector":"TELCO","availablePoints":250,"languageCode":"fr","channels":["SMS"],"fastMode":true}'
```
