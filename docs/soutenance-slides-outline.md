# Outline slides soutenance — LoyaltySwitch Edge-AI

Squelette 8–10 slides (à enrichir avec captures runtime).

| # | Titre | Contenu clé |
|---|--------|-------------|
| 1 | Titre | LoyaltySwitch Edge-AI — Privacy-by-Design · équipe A/B/C |
| 2 | Problématique | Latence cloud + PII fidélité → SLM local Zero-PII |
| 3 | Architecture | frontend → gateway → backend / ai-service · Postgres · Redis · Qdrant |
| 4 | Pilier B Zero-PII | UUID, `[CIVILITE]` / `[SOLDE_POINTS]` / `[NOM_SECTEUR]`, guardrails Java+Python |
| 5 | Pipeline B | Incentive → RAG culturel → SLM → Score SI(t) → réponse |
| 6 | AI C | Stub vs GGUF · RAG lexique/Qdrant · SSE chat |
| 7 | Démo live | Scénario `docs/scenario-demo.md` (Incitation → Chat → Benchmark) |
| 8 | Preuves | Benchmark &lt;200 ms (mock) · `piiLeakCount=0` · Grafana (optionnel) |
| 9 | Limites | GGUF CPU, embeddings hash MVP, TLS/PKCE non prod |
| 10 | Perspectives | Token-stream natif, BGE embeddings, hardening IAM |

**Assets à coller après run** : captures UI, `docker stats`, tableau `checklist-mesures-cpu.md`.
