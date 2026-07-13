# Répartition des rôles — LoyaltySwitch Edge-AI

## Membre A — Frontend ✅
- `frontend/` — React + TypeScript (Vite)
- Pages : Incitation, Chat AI (`/v1/chat/completions` + **SSE**), Benchmark
- Auth JWT UI (Keycloak) + proxy Vite / nginx → backend `:8080` + ai-service `:8000`
- Guide : [membre-a.md](membre-a.md) · Suivi : [sprints.md](sprints.md)

## Membre B — Backend ✅
- **`backend-service/`** — Java 21 / Spring Boot 3.5 (source unique)
- API REST, Zero-PII, Flyway, Redis, JWT (prod), Actuator
- Fallback SLM si AI injoignable
- Guide : [membre-b.md](membre-b.md)

## Membre C — AI Service ✅
- `ai-service/` — FastAPI
- `POST /generate`, `POST /rag/query`, `GET|POST /v1/chat/completions`
- GGUF optionnel → **stub Zero-PII documenté** (pas de faux modèle « chargé »)
- Guide : [membre-c.md](membre-c.md)

## Intégration

```
Frontend ──/api/v1/*──► Backend (B) ──/generate + /rag/query──► AI (C)
Frontend ──/v1/*──────► AI (C)
```

Le périmètre Zero-PII du Membre B n'est pas altéré par A/C.
