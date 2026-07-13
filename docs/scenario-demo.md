# Scénario de démonstration (10–12 min)

## Prérequis
```bash
cp .env.example .env
docker compose up --build -d
# optionnel démo complète :
# docker compose --profile auth --profile gateway --profile observability --profile qdrant up -d --build
```

## Déroulé

| # | Action | Preuve attendue |
|---|--------|-----------------|
| 1 | Ouvrir http://localhost:5173 | UI LoyaltySwitch |
| 2 | Page **Incitation** — générer un SMS | Placeholders `[CIVILITE]` / `[SOLDE_POINTS]` / `[NOM_SECTEUR]` — **aucune PII** |
| 3 | Page **Chat AI** — message retail (SSE on) | Réponse qui s’affiche progressivement + méta RAG / guardrail |
| 4 | `curl -N` stream (voir validation) | SSE `data:` + `edgeia.meta` + `[DONE]` (pas de HTTP 400) |
| 5 | Page **Benchmark** (n=20) | Latences + `piiLeakCount = 0` |
| 6 | *(optionnel)* Auth : profil `auth` + `SPRING_PROFILES_ACTIVE=prod` | Login `demo`/`demo` → JWT sur `/api` |
| 7 | *(optionnel)* Grafana `:3000` | Dashboard Prometheus |

## Message clé jury
> Inférence locale + guardrails → micro-incitations **sans données personnelles** ; cloud IdP uniquement pour l’auth technique.
