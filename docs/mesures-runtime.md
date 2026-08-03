# Mesures runtime Edge-AI

> Template — **aucune latence inventee**. Relancer `CAPTURE-MESURES.cmd` quand `:8000` et `:8080` repondent.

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

## Comment capturer

1. Demarrer la stack : `DEV-NODOCKER.cmd` ou `DEV-HOST.cmd` ou `DEMO-REAL.cmd`
2. Attendre `curl http://127.0.0.1:8000/health` et `curl http://127.0.0.1:8080/actuator/health`
3. Relancer : `CAPTURE-MESURES.cmd` (ou `CAPTURE-MESURES.cmd 10 2`)
4. Le fichier `docs/mesures-runtime.md` sera ecrase avec les chiffres reels
