# Mesures runtime Edge-AI

> Template — **aucune latence inventée**. Relancer `CAPTURE-MESURES.cmd` quand `:8000` et `:8080` répondent.
> Jury : fast = few-shot (&lt;5 s) ; GGUF = preuve edge (minutes) ; LoRA = qualité SMS Colab **seulement si artefact présent**. Voir `runbook-jury.md` · `scenario-demo.md`.

**Dernière tentative automatisée (agent)** : stack AI/backend **down** — chiffres ci-dessous non mis à jour.  
**Action binôme** : `DEV-HOST.cmd` → attendre `generation_ready=true` → `CAPTURE-MESURES.cmd`.

- Date tentative : Fri 07/31/2026  4:54:20.85
- AI HTTP : 000 (attendu 200)
- Backend HTTP : 200 (attendu 200)

## Placeholders

| Metrique | Valeur |
|----------|-------|
| 1x incentive fastMode processingTimeMs | _a capturer_ |
| benchmark avgLatencyMs (n=5) | _a capturer_ |
| benchmark p95LatencyMs | _a capturer_ |
| benchmark p99LatencyMs | _a capturer_ |
| throughputRps | _a capturer_ |
| piiLeakCount | _a capturer_ |
| rag_backend | _a capturer depuis /health_ |
| propensityModel (reponse incentive) | _a capturer_ |
| warmup_inference_ms | _a capturer depuis /health_ |
| inference_busy / busy_ms | _a capturer_ |

## Comment capturer

1. Demarrer la stack : `DEV-HOST.cmd` (ou `qdrant`) — voir `docs/runbook-jury.md`
2. Attendre `curl http://127.0.0.1:8000/health` et `curl http://127.0.0.1:8080/actuator/health`
3. Smoke fast : `scripts\VERIFY-FAST-INCENTIVE.cmd`
4. Relancer : `CAPTURE-MESURES.cmd` (ou `CAPTURE-MESURES.cmd 10 2`)
5. Le fichier `docs/mesures-runtime.md` sera ecrase avec les chiffres reels
