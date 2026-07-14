# Frontend — Membre A

React + TypeScript (Vite) · Incitation · Chat AI · Benchmark.

Sous PowerShell (GPO AllSigned), utilise **`npm.cmd`** (pas `npm`, qui lance `npm.ps1`) :

```bat
npm.cmd install
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run dev
```

Proxy dev : `/api` → backend `:8080`, `/v1` → ai-service `:8000`.  
Docker : `cmd /c scripts\docker-up-safe.cmd` à la racine.
