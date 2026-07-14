# Checklist monorepo — LoyaltySwitch Edge-AI

> Dernière mise à jour : **2026-07-13** (session scripts démo + livrables).  
> Tableau détaillé : **[docs/sprints.md](sprints.md)**.  
> **Ne pas cocher FAIT runtime sans preuve locale** (`RELANCER-VALIDATE.cmd` / logs).

## Verdict sprints

| Sprint | Statut |
|--------|--------|
| S0 Fondations monorepo | FAIT |
| S1 Backend B Zero-PII | FAIT (code + tests unitaires) |
| S2 AI C (hors fichier GGUF) | PARTIEL (stub OK ; `.gguf` absent) |
| S3 Frontend A + SSE UI | FAIT (code + Vitest présents) |
| S4 Intégration auth/gateway/OTEL/qdrant | FAIT (code Compose) |
| S5 Qualité / validation locale | PARTIEL — pipeline.log a montré échecs **avant** correctifs ; **re-run** `RELANCER-VALIDATE.cmd` requis |
| S6 Démo / mesures / slides | PARTIEL — runbook + brouillon rapport + notes orateur **écrits** ; mesures CPU **vides** |

## Estimation CDC (honnête)

| Avant session | Après livrables code/docs/scripts |
|---------------|-----------------------------------|
| ~20–25 % strict | **~35–40 %** si on compte docs/scripts + correctifs PII/Testcontainers **dans le repo** |
| | **~45–50 %** seulement après `RELANCER-VALIDATE` vert + `DEMO-STACK` healthy sur la machine |
| | **~60 %+** avec GGUF + mesures remplies + push GitHub OK |

Sans preuve runtime utilisateur, rester sur **~35–40 %**.

## Structure

- [x] `backend-service/` = source unique Java 21
- [x] `ai-service/` FastAPI
- [x] `frontend/` React
- [x] `docs/` + README + livrables (brouillon rapport, notes orateur, runbook)
- [x] `docker-compose.yml` + `.env.example` + `infra/`
- [x] Scripts racine : `RELANCER-VALIDATE.cmd`, `VALIDATE-ONLY.cmd`, `DEMO-STACK.cmd`, `DEMO-SOUTENANCE.cmd`, `START-STACK.cmd`, `COMMIT-PUSH.cmd`
- [ ] Cleanup `edgeAI/` / `backend/` racine — `scripts\cleanup-legacy.cmd` si résidu
- [x] Lexique culturel unique : `ai-service/data/cultural_lexicon.json`

## Membre B

- [x] Zero-PII (UUID, placeholders, GuardrailService — regex +237 alignée Python)
- [x] `TestcontainersConfiguration` **public** (fix IT packages)
- [x] Postgres + Flyway + Redis
- [x] `AI_SERVICE_URL` + JWT prod
- [x] Dockerfile + healthcheck curl
- [x] CI Maven + JaCoCo gate 70 %
- [ ] `mvn -B verify` vert **prouvé** sur cette machine — **À FAIRE** via `RELANCER-VALIDATE.cmd`

## Membre C

- [x] `/generate`, `/rag/query`, `/v1/chat/completions` + SSE
- [x] Guardrails + RAG + Qdrant (profil)
- [x] Stub GGUF documenté + script `scripts\download-gguf.cmd`
- [x] Docker multi-target `stub` / `gguf` (`AI_BUILD_TARGET`)
- [ ] Fichier `.gguf` local — **utilisateur** (~4–5 Go)
- [ ] `pytest -q` vert **prouvé** — **À FAIRE** (correctif phone regex dans le code ; re-run)

## Membre A

- [x] Incitation / Chat / Benchmark + SSE UI
- [x] UX teal + proxy nginx SSE
- [x] Auth JWT UI Keycloak
- [x] Tests Vitest smoke
- [ ] `npm test` vert **prouvé** — pipeline.log a réussi frontend une fois ; re-run recommandé

## Intégration

- [x] Compose core + healthchecks
- [x] Observability / Keycloak / gateway / Qdrant (profils)
- [x] Runbook démo : `docs/demo-runbook.md`

## Validation runtime

| Gate | Statut | Preuve |
|------|--------|--------|
| Shell agent Cursor | **BLOQUÉ** | GPO AllSigned — `docs/shell-windows.md` |
| Correctifs PII + Testcontainers public | **CODE OK** | sources + tests ; **re-run validate** |
| Frontend `npm test` | **VU OK** dans `scripts/_pipeline-logs/pipeline.log` (run antérieur) | re-confirmer |
| AI `pytest` | **ÉCHEC** dans pipeline.log (phone) → **fixé dans le code** | `RELANCER-VALIDATE.cmd` |
| Backend `mvn verify` | **ÉCHEC** Testcontainers non-public → **fixé dans le code** | idem |
| Docker démo | **À FAIRE** | `DEMO-STACK.cmd` |
| GGUF | **À FAIRE** | `scripts\download-gguf.cmd` |
| Commit + push | **À FAIRE** | `COMMIT-PUSH.cmd` (remote = `develop-DP/Microservice-Edge-AI-Privacy-by-Design-`) |

## Suite utilisateur (ordre)

1. **`RELANCER-VALIDATE.cmd`** — viser ALL CHECKS PASSED  
2. **`DEMO-STACK.cmd`** — UI http://localhost:5173 + smoke `docs/demo-runbook.md`  
3. *(opt.)* **`scripts\download-gguf.cmd`** puis `AI_BUILD_TARGET=gguf`  
4. *(soutenance)* **`DEMO-SOUTENANCE.cmd`**  
5. Remplir **`docs/checklist-mesures-cpu.md`**  
6. **`COMMIT-PUSH.cmd`** — créer le dépôt GitHub si « repository not found »
