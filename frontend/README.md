# Frontend — piste console

React + TypeScript (Vite) · console Edge-AI Zero-PII.

## Modules

| Route | Module |
|-------|--------|
| `/login` | Authentification (Keycloak ou session démo) |
| `/dashboard` | Tableau de bord KPI + santé services |
| `/incentives` | Règles SI(t), simulateur et génération |
| `/chat` | Chat AI SSE |
| `/rag` | Explorateur RAG |
| `/nacam` | Catalogue NACAM (référence soutenance — hors nav ; accès via Incitations / recherche) |
| `/settings` | Paramètres + guardrails |
| `/events` | Contexte culturel (CRUD) |
| `/benchmark` | Monitoring latence / PII |
| `/system` | Santé système |
| `/audit` | Journaux de session |

Sous PowerShell (GPO AllSigned), utilise **`npm.cmd`** (pas `npm`) :

```bat
npm.cmd install
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run dev
```

Proxy Vite : `/api` → `:8080`, `/actuator` → `:8080`, `/v1` → `:8000`, `/health` → `:8000`, `/rag` → `:8000`.

Docker : `./scripts/demo.sh real` ou `DEMO-REAL.cmd` à la racine.
