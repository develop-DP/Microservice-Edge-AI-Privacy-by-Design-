# Runbook — LoyaltySwitch Edge-AI

Guide de lancement et de smoke test. Pas de théorie.

Pour la **soutenance Surface CPU** (boot, une GGUF à la fois, recovery Postgres) :  
→ **[`runbook-jury.md`](./runbook-jury.md)** · smoke fast : `scripts\VERIFY-FAST-INCENTIVE.cmd` · UI : `http://127.0.0.1:5173`

---

## 1. Prérequis

- Docker Desktop démarré (icône verte dans le systray)
- Ouvrir un **Invite de commandes** (`cmd.exe`) — ne pas utiliser PowerShell (politique GPO AllSigned)

```bat
cd /d C:\Users\surface\OneDrive\Desktop\edgeIA
copy .env.example .env
```

---

## 2. Lancer la stack

### Démo réelle GGUF + Qdrant (recommandé jury UI)

JWT **off** — le jury teste Incitation / Chat / RAG sans Keycloak.

```bat
DOWNLOAD-GGUF.cmd
DEMO-REAL.cmd
REM ou Git Bash : ./scripts/download-gguf.sh && ./scripts/demo.sh real
```

Attendu health : `stub_mode:false`, `model_loaded:true`, `qdrant_connected:true`, `rag_backend:qdrant`.

### Stack de base (démo rapide)

```bat
docker compose up --build
REM ou ./scripts/demo.sh
```

Services : `postgres` · `redis` · `ai-service` · `backend` · `frontend`

### Stack complète (soutenance auth + observabilité)

```bat
./scripts/demo.sh soutenance
REM équivalent : profils auth + gateway + observability + qdrant
```

GGUF par défaut si le fichier `.gguf` est présent (sinon stub + avertissement).

> Premier lancement : images Docker + éventuel GGUF (~4–5 Go).

---

## 3. URLs

| URL | Service |
|-----|---------|
| http://127.0.0.1:5173 | **Frontend UI (Recommandé IPv4 pour HMR)** |
| http://localhost:8080/swagger-ui.html | Backend OpenAPI |
| http://localhost:8080/actuator/health | Backend health |
| http://localhost:8000/docs | AI service OpenAPI |
| http://localhost:8000/health | AI health (`stub_mode`, `model_loaded`) |
| http://localhost:8088 | Gateway nginx (profil `gateway`) |
| http://localhost:8180 | Keycloak (profil `auth`) — admin/admin |
| http://localhost:3000 | Grafana (profil `observability`) — admin/admin |
| http://localhost:9090 | Prometheus |

---

## 4. Smoke checks

Attendre que tous les services soient `healthy` :

```bat
docker compose ps
```

Puis :

```bat
curl -s http://localhost:8080/actuator/health
curl -s http://localhost:8000/health
```

**Incitation Zero-PII** (profil `dev` = pas de JWT nécessaire) :

```bat
curl -s -X POST http://localhost:8080/api/v1/incentive ^
  -H "Content-Type: application/json" ^
  -d "{\"userUuid\":\"11111111-1111-1111-1111-111111111111\",\"sourceSector\":\"RETAIL\",\"targetSector\":\"HEALTH\",\"availablePoints\":1200,\"region\":\"CM\",\"languageCode\":\"fr\"}"
```

Attendu : template avec `[CIVILITE]` / `[SOLDE_POINTS]` / `[NOM_SECTEUR]` — aucun nom ou téléphone réel.

**Benchmark** :

```bat
curl -s -X POST "http://localhost:8080/api/v1/benchmark?n=20&concurrency=4"
```

Attendu : `piiLeakCount = 0`.

---

## 5. Scénario UI (12–15 min)

Prérequis : stack up (`./scripts/demo.sh real` / `DEMO-REAL.cmd`). Vérifier **Système** (`/status`) : GGUF / Qdrant.

### Parcours jury (plan démo réelle)

1. **Incitation** — SMS + Push → Générer → score, ton, livraisons  
2. **Chat AI** — réponse non-stub + `inference_ms`  
3. **RAG** — chunks (`retrieved_count` &gt; 0, backend Qdrant)  
4. **Benchmark** — n=50, c=5 → `piiLeakCount = 0`  
5. **Système** — pastilles GGUF vert + Qdrant connecté  

### Console complète (8 modules)

0. Connexion (`demo` / `demo`) → **Vue d’ensemble**  
1. **Règles** → presets → Incitation  
2. **Guardrails** — test PII  
3. **Contexte culturel** — CRUD  
4. **Journaux** — audit session  

---

## 6. Avec le modèle GGUF réel + Qdrant

Le `.env.example` met `AI_BUILD_TARGET=gguf` et `QDRANT_ENABLED=true`. Fichier attendu :

`ai-service\models\Qwen2.5-7B-Instruct-Q4_K_M.gguf` (~4–5 Go, gitignoré).

Si absent :

```bat
DOWNLOAD-GGUF.cmd
DEMO-REAL.cmd
REM Git Bash : ./scripts/download-gguf.sh && ./scripts/demo.sh real
```

Stack complète auth + observability :

```bat
./scripts/demo.sh soutenance
```

Vérifier :

```bat
curl -s http://localhost:8000/health
```

Attendu : `"stub_mode": false`, `"model_loaded": true`, `"qdrant_connected": true`, `"rag_backend": "qdrant"`, éventuellement `"warmup_inference_ms"`.

Après fine-tune LoRA (voir `ai-service/training/`) :

```bat
set MODEL_PATH=/models/loyalty-lora-Q4_K_M.gguf
set MODEL_NAME=loyalty-lora-gguf
docker compose --profile qdrant up -d --build ai-service
```

**Latence Pilier A (&lt;200 ms)** : validée en tests avec SLM mocké. Avec vrai 7B CPU, noter la mesure réelle dans `docs/checklist-mesures-cpu.md` (souvent &gt;200 ms) — ce n’est pas un échec Zero-PII.

---

## 7. Critères de validation soutenance

| Check | Attendu |
|-------|---------|
| `/status` (UI) ou `GET /health` | GGUF vert, Qdrant connecté, `rag_backend: qdrant` |
| Incitation multi-canaux | Template + livraisons (`SENT` / `SKIPPED`) |
| Chat | Réponse non-stub (`stub_mode` false dans méta), `inference_ms` |
| RAG | Chunks via similarité Qdrant (`retrieved_count` &gt; 0) |
| Benchmark n=50 c=5 | `piiLeakCount = 0` (latence GGUF CPU peut dépasser 200 ms — documenter) |

---

## 8. Tests

```bat
REM Frontend
cd /d C:\Users\surface\OneDrive\Desktop\edgeIA\frontend
npm test

REM AI service
cd /d C:\Users\surface\OneDrive\Desktop\edgeIA\ai-service
.venv\Scripts\python -m pytest -q

REM Backend (compile uniquement)
cd /d C:\Users\surface\OneDrive\Desktop\edgeIA\backend-service
mvn -B -DskipTests compile

REM Backend (compile + tests + JaCoCo >= 70%)
mvn -B verify
```

Ou tout d'un coup :

```bat
cd /d C:\Users\surface\OneDrive\Desktop\edgeIA
./scripts/validate.sh
```

---

## 9. Dépannage

| Symptôme | Action |
|----------|--------|
| Port déjà utilisé | `docker compose down` puis relancer |
| `ai-service stub_mode: true` | Pas de `.gguf` ou `AI_BUILD_TARGET=stub` — `DOWNLOAD-GGUF.cmd` + `DEMO-REAL.cmd` |
| Health `model_loaded: false` avec fichier présent | Image encore `stub` (pas de llama-cpp) — rebuild `AI_BUILD_TARGET=gguf` |
| `qdrant_connected: false` | Profil `qdrant` non démarré ou `QDRANT_ENABLED=false` — `./scripts/demo.sh real` |
| Backend `unhealthy` au démarrage | Normal — attendre ~90 s (`start_period`) ; vérifier avec `docker logs loyalty_backend` |
| Auth 401 sur `/api/v1/incentive` | Vérifier `SPRING_PROFILES_ACTIVE=dev` dans `.env` |
| Docker daemon crashé (EOF) | Redémarrer Docker Desktop (icône systray → Restart) |

---

## 10. Protocole Jury-Safe (Démo à faible risque)

> [!RECOMMENDATION]
> 1. **Pré-chauffer la veille / avant le passage** : Laisser `scripts\dev-host-ai.cmd` tourner jusqu'à ce que `/health` renvoie `model_loaded: true` et un `warmup_inference_ms` mesuré. Ne jamais démarrer à froid devant le jury.
> 2. **Navigation conseillée** :
>    - **Dashboard** : Vérifier le statut vert.
>    - **Incitations** : Laisser **Mode rapide ON** (réponse instantanée ~1–3s via templates few-shot).
>    - **RAG Explorer** : Démonstration des chunks/lexique sans sollicitation SLM.
>    - **Chat AI** : Une seule requête (SSE, RAG off, max_tokens ≤ 80) pour prouver le modèle 7B réel. Prévenir le jury : *"L'inférence SLM 7B sur CPU prend ~1–6 min."*
>    - **Éviter** la concurrence simultanée Chat + Génération Qualité (Single-Flight Lock 503 `SLM occupé`).
> 3. **Cible 200 ms** : Expliquer que la cible visualisée < 200 ms s'applique au **Pilier A en mode rapide / mock**, et que les requêtes SLM GGUF 7B sur CPU dépassent sciemment cette latence en raison des contraintes matérielles edge.

