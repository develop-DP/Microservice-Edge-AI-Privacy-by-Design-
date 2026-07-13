# Plan rapport PFE — LoyaltySwitch Edge-AI (squelette)

## 1. Introduction
- Contexte fidélité multicanale / edge
- Problématique : latence cloud + conformité PII
- Objectifs : SLM local, Zero-PII, micro-incitations

## 2. État de l’art (résumé)
- Edge AI / SLM (GGUF)
- RAG culturel
- Observabilité (Prometheus / OTEL)
- IAM (OAuth2 / Keycloak)

## 3. Architecture
- Diagramme : frontend → gateway → backend / ai-service
- Zero-PII (UUID, placeholders, guardrails Java + Python)
- Profils Compose : `auth`, `gateway`, `observability`, `qdrant`

## 4. Conception & réalisation
- Membre A : UI React (Incitation / Chat / Benchmark / JWT)
- Membre B : Spring Boot, Postgres, Redis, JWT prod, JaCoCo
- Membre C : FastAPI, stub/GGUF, RAG, streaming SSE

## 5. Expérimentations
- Scénario démo (voir `scenario-demo.md`)
- Mesures CPU / latence (voir `checklist-mesures-cpu.md`)
- Mode stub vs GGUF

## 6. Résultats & discussion
- Couverture tests / limites (streaming découpé, embeddings hash)
- Trade-offs privacy vs richesse contextuelle

## 7. Conclusion & perspectives
- TLS, PKCE strict, embeddings BGE prod, token-stream GGUF natif

## Annexes livrables
- Suivi sprints : `docs/sprints.md`
- Slides : `docs/soutenance-slides-outline.md`
- Mesures : `docs/checklist-mesures-cpu.md`
