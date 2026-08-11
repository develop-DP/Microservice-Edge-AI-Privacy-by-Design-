# Checklist monorepo — LoyaltySwitch Edge-AI

> Dernière mise à jour : **2026-07-14** (GGUF optimisé + pipeline LoRA).  
> Tableau détaillé : **[docs/sprints.md](sprints.md)**.  
> Guide utilisateur : **[docs/validate-demo-guide.md](validate-demo-guide.md)**.  
> **Ne pas cocher FAIT runtime sans preuve locale** (`./scripts/validate.sh` / logs).

## Verdict sprints

| Sprint | Statut |
|--------|--------|
| S0 Fondations monorepo | FAIT |
| S1 Backend B Zero-PII | FAIT (code + tests unitaires) |
| S2 AI C (hors preuve runtime GGUF) | **CODE FAIT** — ChatML, warm-up, threads auto, `AI_BUILD_TARGET=gguf` défaut ; health enrichi |
| S3 Frontend A + SSE UI | FAIT (code + Vitest présents) |
| S4 Intégration auth/gateway/OTEL/qdrant | FAIT (code Compose) |
| S5 Qualité / validation locale | PARTIEL — **re-run** `./scripts/validate.sh` requis (GPO agent) |
| S6 Démo / mesures / slides | PARTIEL — runbook + mesures template OK ; **chiffres** à remplir |
| Training LoRA (bonus) | **CODE FAIT** — `ai-service/training/` dataset + train + export doc |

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
- [x] `docs/` + README + runbook + mesures + validate guide
- [x] `docker-compose.yml` + `.env.example` + `infra/`
- [x] Scripts : `scripts/dev-local.sh`, `validate.sh`, `demo.sh`, …
- [x] Lexique culturel unique : `ai-service/data/cultural_lexicon.json`
- [x] Pipeline LoRA : `ai-service/training/`

## Membre B

- [x] Zero-PII + Testcontainers public + JaCoCo gate
- [x] `SlmInferenceService` `max_tokens=100` (latence SMS)
- [ ] `mvn -B verify` vert **prouvé** — `./scripts/validate.sh`

## Membre C

- [x] `/generate`, `/rag/query`, `/v1/chat/completions` + SSE
- [x] Guardrails + RAG + Qdrant (profil)
- [x] Inférence optimisée : ChatML Qwen, warm-up, `n_threads` auto, `n_batch`, mmap
- [x] Health : `n_threads`, `warmup_inference_ms`
- [x] `.env.example` aligné **7B** ; racine `AI_BUILD_TARGET=gguf`
- [x] Training : dataset JSONL + `train_lora.py` + `export_gguf.md`
- [x] Fichier `.gguf` local présent + health `stub_mode:false` **prouvé** (warm-up mesuré ~1550s / 25.8 min)
- [ ] `pytest -q` vert **prouvé**

## Membre A

- [x] Console 8 modules : Auth, Dashboard, Incitation, Règles, Chat SSE, RAG, Guardrails, Contexte culturel, Benchmark, Système, Audit
- [ ] `npm test` vert **prouvé**
- [ ] `npm run build` vert **prouvé**

## Validation runtime

| Gate | Statut | Action |
|------|--------|--------|
| Shell agent Cursor | **BLOQUÉ** GPO | cmd.exe — [validate-demo-guide.md](validate-demo-guide.md) |
| `./scripts/validate.sh` | **À FAIRE** | utilisateur |
| `./scripts/demo.sh` + GGUF | **À FAIRE** | `AI_BUILD_TARGET=gguf` |
| Mesures CPU | Template OK | [checklist-mesures-cpu.md](checklist-mesures-cpu.md) |
| LoRA train + export | Scripts OK | GPU/Colab — `ai-service/training/` |

## Suite utilisateur (ordre) — **cmd.exe** hors Cursor (GPO)

1. **`SUITE.cmd`** — build + GGUF + Qdrant + health + commit (tout-en-un)
2. Ou étape par étape : `DEMO-REAL.cmd` puis `COMMIT.cmd`
3. `curl -s http://127.0.0.1:8000/health` → `stub_mode:false`, `qdrant_connected:true`
4. UI **http://127.0.0.1:5173** — login **`demo` / `demo`** — parcours 8 modules ([demo-runbook](demo-runbook.md))
5. Smoke 4 langues — [checklist-mesures-cpu.md](checklist-mesures-cpu.md)
6. *(GPU)* LoRA → `MODEL_PATH=.../loyalty-lora-Q4_K_M.gguf`
7. *(soutenance complète)* `./scripts/demo.sh soutenance`
8. `git push` si demandé
