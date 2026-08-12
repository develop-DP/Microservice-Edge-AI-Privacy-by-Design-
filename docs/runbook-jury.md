# Runbook jury EdgeIA (Surface CPU)

Objectif : démo **fluide** (incitations mode rapide) + **une** preuve GGUF préparée — jamais du chat interactif concurrent.

## Ordre de boot

1. Docker Desktop démarré  
2. `DEV-HOST.cmd` / `./scripts/demo-host.sh`  
   - Quotidien : JWT off  
   - `qdrant` : + RAG vectoriel  
   - **`full` / `soutenance`** : + Keycloak/JWT + Gateway `:8088` + Prometheus/Grafana/OTEL (+ Qdrant)  
3. Attendre `generation_ready=true` sur `http://127.0.0.1:8000/health` (GGUF)  
   - Warm-up CPU : **jusqu’à 30–45 min** la première fois ; stub = immédiat  
4. UI jury : **`http://127.0.0.1:5173`** (ou gateway **`http://127.0.0.1:8088`** en mode full)

Sans Docker : `./scripts/demo-host.sh nodocker` (H2 + AI stub — pas d’auth/gateway/obs).

### RAG : Qdrant vs lexicon

| Commande | `rag_backend` attendu | Discours oral |
|----------|----------------------|---------------|
| `DEV-HOST.cmd` / `./scripts/demo-host.sh` | `lexicon-local` | Lexique ethno local, pas Qdrant |
| `DEV-HOST.cmd qdrant` / `./scripts/demo-host.sh qdrant` | `qdrant` | Vectoriel Qdrant |
| `DEV-HOST.cmd full` | `qdrant` + JWT + gateway + obs | Stack complète hybride |

Ne pas revendiquer Qdrant sans le profil `qdrant`.

## Parcours démo recommandé

1. **Incentives → Mode rapide ON** — few-shot instantané, **sans GGUF** (~1–5 s)  
   - Smoke : `./scripts/demo-smoke.sh`  
2. Montrer score SI hybride (`propensityModel`, rule/ml) + Zero-PII  
3. **Une seule** génération qualité ou Chat après warm-up (preuve edge offline)  
4. Ne pas lancer Chat + incentive qualité + smoke GGUF en parallèle → **503 SLM occupé**

Règle d’or : **une requête GGUF à la fois** (`inference_busy` / `busy_ms` sur `/health`).

## Discours PFE (fast / GGUF / LoRA)

| Couche | Rôle | Latence |
|--------|------|---------|
| **Mode rapide** | Few-shot + SI (règles + XGB/logreg) | 1–5 s (souvent &lt;100 ms) |
| **Mode qualité / Chat** | SLM GGUF local Zero-PII | dizaines de s → minutes sur CPU 7B |
| **LoRA** | Fine-tune Colab → export GGUF **optionnel** | Qualité SMS — **ne pas revendiquer si fichier absent** |
| Benchmark UI | Chemin **fastMode** (IT) | ne pas le vendre comme GGUF |

### RAG (discours honnête)

- `rag_backend=qdrant` + `embedding_backend=hash-ngram-384` = index vectoriel ethno **offline** (PbD).
- Ce n’est **pas** BGE-M3 cloud ; BGE reste option `requirements-full` si dim 768/1024.

## Mesures (obligatoire avant jury)

```bat
STOP-HOST.cmd
DEV-HOST.cmd qdrant
REM attendre generation_ready=true
CAPTURE-MESURES.cmd
```

Voir [`mesures-runtime.md`](./mesures-runtime.md) · [`checklist-mesures-cpu.md`](./checklist-mesures-cpu.md).

## Recovery Postgres / Flyway

Si le backend échoue au démarrage (`Read timed out`, Hikari `total=0`) :

```bat
docker compose restart postgres
timeout /t 8
docker exec loyalty_postgres pg_isready -U loyalty_user -d loyaltyswitch
REM puis relancer la fenêtre EdgeIA-Backend
```

Éviter GGUF + `mvn spring-boot:run` + smoke lourds simultanés sur Surface.

## Checklist santé avant entrée salle

```bat
curl -s http://127.0.0.1:8000/health
curl -s http://127.0.0.1:8080/actuator/health
bash scripts/demo-smoke.sh
```

Attendu AI : `stub_mode=false`, `model_loaded=true`, `generation_ready=true`, `inference_busy=false`.
