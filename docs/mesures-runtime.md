# Mesures runtime Edge-AI

> Chiffres **capturés automatiquement** — ne pas inventer de latences.
> Jury : fast = few-shot (<5 s) ; GGUF = preuve edge (peut être long CPU) ; LoRA = bonus qualité **seulement si artefact présent**.

- Date capture : `2026-08-12T11:29:04+00:00`
- AI HTTP : 200 · Backend HTTP : 200
- Mode : `stub_mode=False` · `model_loaded=True` · `rag_backend=qdrant`
- Qdrant : `qdrant_connected=True` · embeddings `hash-ngram-384` dim=384
- Warm-up GGUF : `warmup_inference_ms=4296`
- Model path : `./models/Qwen2.5-7B-Instruct-Q4_K_M.gguf`

## Métriques

| Metrique | Valeur |
|----------|--------|
| 1x incentive fastMode processingTimeMs | 15 |
| 1x incentive qualité processingTimeMs | 45957 |
| propensityModel (fast) | xgb-v1 |
| incentiveScore / ruleScore / mlScore (fast) | 0.8899603950977326 / 0.9000000000000001 / 0.8665346503257751 |
| detectedTone / activeEventType (fast) | FESTIVE / DIASPORA_RETURN |
| benchmark n / concurrency | 5 / 2 |
| benchmark avgLatencyMs | 10.4 |
| benchmark p95LatencyMs | 16.0 |
| benchmark p99LatencyMs | 16.0 |
| throughputRps | 172.41379310344826 |
| piiLeakCount | 0 |
| rag_backend | qdrant |
| rag retrieved_count (sample) | 3 |
| warmup_inference_ms | 4296 |
| inference_busy / busy_ms | True / 4773 |

## Extraits (Zero-PII)

- Template fast : `[CIVILITE], bon retour — [SOLDE_POINTS] points pour les retrouvailles chez [NOM_SECTEUR].`
- Template qualité : `[CIVILITE], bon retour — [SOLDE_POINTS] points pour vos achats chez [NOM_SECTEUR] des activités économiques camer`

## Discours oral (à retenir)

1. **Mode rapide** = parcours métier jury (<5 s) : SI hybride + few-shot, sans attendre le SLM.
2. **Mode qualité / Chat** = **une** preuve GGUF edge offline (latence CPU attendue).
3. **Qdrant** = RAG vectoriel ethno (`cultural_lexicon`) avec embeddings hash-ngram-384 offline (PbD, pas d’API cloud).
4. **LoRA** = option Colab pour style SMS ; **non revendiqué** si `loyalty-lora-*.gguf` absent.
5. **Auth/gateway/obs** = `DEV-HOST.cmd full` (Docker Desktop requis).

## Comment re-capturer

```bash
./scripts/capture-mesures.sh
./scripts/capture-mesures.sh 10 2
# Windows : CAPTURE-MESURES.cmd
```
