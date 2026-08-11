# Checklist monorepo — LoyaltySwitch Edge-AI

> Dernière mise à jour : **2026-08-11** (NACAM Rév.1 + départements Classeur1 + fiabilité timeouts/lock GGUF).  
> Tableau détaillé : **[docs/sprints.md](sprints.md)**.  
> Runbook soutenance : **[docs/runbook-jury.md](runbook-jury.md)**.  
> Scénario oral 5–8 min : **[docs/scenario-demo.md](scenario-demo.md)** (Kouang · Ndinga).  
> Validation rapide : **[docs/validate-demo-guide.md](validate-demo-guide.md)**.  
> Rôles binôme : **[docs/roles.md](roles.md)**.  
> **Ne pas cocher FAIT runtime sans preuve locale** (`./scripts/validate.sh` / logs).

## Verdict sprints

| Sprint | Statut |
|--------|--------|
| S0 Fondations monorepo | FAIT |
| S1 Backend Zero-PII | FAIT (code + tests unitaires) |
| S2 AI (hors preuve runtime GGUF) | **CODE FAIT** — ChatML, warm-up, threads auto, `AI_BUILD_TARGET=gguf` défaut ; health enrichi |
| S3 Frontend + SSE UI | FAIT (code + Vitest présents) |
| S4 Intégration auth/gateway/OTEL/qdrant | FAIT (code Compose) |
| S5 Qualité / validation locale | PARTIEL — **re-run** `./scripts/validate.sh` requis (GPO agent) |
| S6 Démo / mesures / slides | PARTIEL — runbook + mesures template OK ; **chiffres** à remplir |
| Training LoRA (bonus) | **Scripts OK / artefact non livré** — pas de `loyalty-lora-*.gguf` ; propensity + GGUF base + few-shot/RAG = faits |

## Estimation CDC (honnête)

| État | % |
|------|---|
| Code + training pipeline dans le repo | **~45–50 %** |
| + validate vert + demo healthy + health `stub_mode:false` | **~60–65 %** |
| + mesures CPU remplies + GGUF LoRA branché | **~70 %+** |

Sans preuve runtime utilisateur, rester sur **~45–50 %**.

## Structure

- [x] `backend-service/` = source unique Java 21
- [x] `ai-service/` FastAPI
- [x] `frontend/` React
- [x] `docs/` + README + runbooks (démo, jury) + mesures
- [x] `docker-compose.yml` + `.env.example` + `infra/`
- [x] Scripts : `scripts/validate.sh`, `demo.sh`, `download-gguf.sh`, helpers `dev-host-*.cmd`, …
- [x] Lexique culturel unique : `ai-service/data/cultural_lexicon.json`
- [x] Pipeline LoRA : `ai-service/training/`
- [x] Catalogue NACAM Rév.1 : `docs/research/nacam-sectors.json` → API `/api/v1/nacam`, prompt, RAG, UI `/nacam` (non mappé = `null`)
- [x] Départements Cameroun (Classeur1) : `docs/research/cameroon-departments.json` → RAG chunks `kind=region`
- [x] Fiabilité : timeouts 90s/5s (`aiRestClientQuick`), lock GGUF (`inference_busy` sur `/health`), recovery Postgres (`DEV-HOST.cmd`)

## Backend (piste plateforme)

- [x] Zero-PII + Testcontainers public + JaCoCo gate
- [x] `SlmInferenceService` `max_tokens=100` (latence SMS)
- [ ] `mvn -B verify` vert **prouvé** — `./scripts/validate.sh`

## AI service (piste plateforme)

- [x] `/generate`, `/rag/query`, `/v1/chat/completions` + SSE
- [x] Guardrails + RAG + Qdrant (profil)
- [x] Inférence optimisée : ChatML Qwen, warm-up, `n_threads` auto, `n_batch`, mmap
- [x] Health : `n_threads`, `warmup_inference_ms`
- [x] `.env.example` aligné **7B** ; racine `AI_BUILD_TARGET=gguf`
- [x] Training **scripts** : dataset JSONL + `train_lora.py` + `export_gguf.md`
- [x] Propensity SI (logreg + XGB) + few-shot ethno + GGUF **base** Qwen
- [ ] LoRA / `loyalty-lora-*.gguf` **non livré** (Colab GPU — hors chemin critique)
- [x] Fichier `.gguf` base local + health `stub_mode:false` **prouvé** (warm-up mesuré ~1550s / 25.8 min)
- [ ] `pytest -q` vert **prouvé**

## Frontend (piste console)

- [x] Console : Auth, Dashboard, Incitation, Chat SSE, RAG, NACAM, Guardrails, Contexte culturel, Benchmark, Système, Audit
- [ ] `npm test` vert **prouvé**
- [ ] `npm run build` vert **prouvé**

## Validation runtime

| Gate | Statut | Action |
|------|--------|--------|
| Shell agent Cursor | **BLOQUÉ** GPO | cmd.exe — [runbook-jury.md](runbook-jury.md) |
| `./scripts/validate.sh` | **À FAIRE** | utilisateur |
| `./scripts/demo.sh` + GGUF | **À FAIRE** | `AI_BUILD_TARGET=gguf` |
| Mesures CPU | Template OK | [checklist-mesures-cpu.md](checklist-mesures-cpu.md) |
| LoRA train + export | Scripts OK — **artefact GGUF LoRA non livré** | GPU/Colab — `ai-service/training/` |

## Suite utilisateur (ordre) — **cmd.exe** hors Cursor (GPO)

1. **`DEV-HOST.cmd`** (hybride recommandé) ou `DEMO-REAL.cmd` (stack Docker complète)
2. Smoke fast : `scripts\VERIFY-FAST-INCENTIVE.cmd`
3. `curl -s http://127.0.0.1:8000/health` → `stub_mode:false`, `inference_busy:false` (+ `qdrant_connected:true` si profil qdrant)
4. UI **http://127.0.0.1:5173** — login **`demo` / `demo`** — parcours console ([demo-runbook](demo-runbook.md))
5. Smoke 4 langues — [checklist-mesures-cpu.md](checklist-mesures-cpu.md)
6. *(GPU)* LoRA → `MODEL_PATH=.../loyalty-lora-Q4_K_M.gguf`
7. *(soutenance complète)* `./scripts/demo.sh soutenance`
8. `git push` si demandé
