# Checklist monorepo — LoyaltySwitch Edge-AI

> Dernière mise à jour : **2026-08-12** (mesures runtime capturées + GGUF+Qdrant prouvés + embeddings hash-ngram-384).  
> Tableau détaillé : **[docs/sprints.md](sprints.md)**.  
> Runbook soutenance : **[docs/runbook-jury.md](runbook-jury.md)**.  
> Mesures : **[docs/mesures-runtime.md](mesures-runtime.md)** · `CAPTURE-MESURES.cmd` / `./scripts/capture-mesures.sh`.  
> **Ne pas cocher FAIT runtime sans preuve** (health / mesures / smoke).

## Verdict sprints

| Sprint | Statut |
|--------|--------|
| S0 Fondations monorepo | FAIT |
| S1 Backend Zero-PII | FAIT (code + tests unitaires) |
| S2 AI | **FAIT runtime** — `stub_mode:false`, `model_loaded:true`, warm-up mesuré |
| S3 Frontend + SSE UI | FAIT (code + Vitest présents) |
| S4 Intégration auth/gateway/OTEL/qdrant | FAIT code Compose + **Qdrant runtime prouvé** ; auth/obs = `DEV-HOST full` (Docker Desktop) |
| S5 Qualité / validation locale | PARTIEL — unitaires OK ; IT Testcontainers / `validate.sh` selon machine |
| S6 Démo / mesures / slides | **FAIT mesures** capturées ; slides / rapport Word hors agent |
| Training LoRA (bonus) | **Scripts OK / artefact non livré** — **ne pas revendiquer** sans `loyalty-lora-*.gguf` |

## Estimation CDC (honnête)

| État | % |
|------|---|
| Code + training pipeline dans le repo | **~50 %** |
| + health GGUF + Qdrant + mesures remplies | **~65–70 %** |
| + Docker full (Keycloak/gateway/OTEL) + validate vert machine jury | **~75 %+** |
| + LoRA GGUF branché | bonus qualité SMS (pas latence) |

## Preuves runtime (2026-08-12)

| Gate | Statut |
|------|--------|
| `stub_mode:false` / `model_loaded:true` | **OK** (Qwen2.5-7B Q4) |
| `qdrant_connected:true` / `rag_backend:qdrant` | **OK** |
| embeddings `hash-ngram-384` | **OK** (edge offline PbD) |
| Incentive fastMode | **~15–20 ms** |
| Incentive qualité GGUF | **~30–46 s** (CPU) |
| Benchmark fast (n=5) | avg ~10–124 ms · **piiLeakCount=0** |
| LoRA | **non livré** (assumable oralement) |
| Keycloak / gateway / Grafana | via `DEV-HOST.cmd full` (Docker) |

## Structure

- [x] `backend-service/` · `ai-service/` · `frontend/`
- [x] DEV-HOST / STOP-HOST / CAPTURE-MESURES / download-gguf
- [x] Lexique culturel + few-shot ethno + propensity logreg/XGB
- [x] RAG Qdrant hash-ngram-384 + health embedding_* 
- [x] Guardrails Zero-PII + polish SMS artefacts GGUF
- [ ] LoRA `loyalty-lora-*.gguf` (bonus Colab)
- [ ] Preuve Docker full sur machine jury (Surface + Docker Desktop)
