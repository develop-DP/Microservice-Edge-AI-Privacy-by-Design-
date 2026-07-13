# Guide Membre A — Frontend

## Périmètre

`frontend/` — Vite + React + TypeScript.

| Route | API |
|-------|-----|
| `/` | `POST /api/v1/incentive` |
| `/chat` | `GET\|POST /v1/chat/completions` |
| `/benchmark` | `POST /api/v1/benchmark` |

## Auth JWT (prod)

- Variables : `VITE_AUTH_ENABLED=true`, `VITE_KEYCLOAK_*`
- Bannière login (Direct Access Grant) — user démo `demo` / `demo`
- Header `Authorization: Bearer` injecté via `src/api/client.ts`
- Keycloak : `docker compose --profile auth up` + backend `SPRING_PROFILES_ACTIVE=prod`

## Lancement

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest smoke
```

Proxy : `/api` → `:8080`, `/v1` → `:8000`.

## Design

Palette **teal forêt** sur fond papier. Responsive ≤ 820px.

## Checklist

- [x] Pages Incitation / Chat / Benchmark
- [x] Client API typé + Dockerfile nginx (SSE)
- [x] Auth JWT UI (Keycloak)
- [x] Chat UI streaming SSE (`stream=true`, toggle dans la page)
- [x] Tests Vitest smoke (`auth`, `uuid`, `sse`)
