# Guide Membre A — Frontend

## Périmètre

`frontend/` — Vite + React + TypeScript.

| Route | API |
|-------|-----|
| `/` | `POST /api/v1/incentive` |
| `/chat` | `GET\|POST /v1/chat/completions` |
| `/benchmark` | `POST /api/v1/benchmark` |

## Lancement

```bash
cd frontend
npm install
npm run dev
```

→ http://localhost:5173  

Proxy : `/api` → `:8080`, `/v1` → `:8000`.

## Design

Palette **teal forêt** sur fond papier (pas de thème violet générique).  
Responsive ≤ 820px (header / grilles).

## Checklist

- [x] Pages Incitation / Chat / Benchmark
- [x] Client API typé + Dockerfile nginx
- [ ] Auth JWT UI (prod)
