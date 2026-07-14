# Runbook — LoyaltySwitch Edge-AI

Guide de lancement et de smoke test. Pas de théorie.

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

### Stack de base (démo rapide)

```bat
docker compose up --build
```

Services démarrés : `postgres` · `redis` · `ai-service` (stub) · `backend` · `frontend`

### Stack complète (soutenance)

```bat
docker compose --profile auth --profile observability --profile gateway up --build
```

Ajoute : `keycloak` · `prometheus` · `grafana` · `otel-collector` · `gateway`

> Premier lancement : téléchargement des images (~1–2 Go). Les suivants utilisent le cache Docker.

---

## 3. URLs

| URL | Service |
|-----|---------|
| http://localhost:5173 | **Frontend UI** |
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

## 5. Scénario UI (10 min)

1. http://localhost:5173 → page **Incitation** → générer avec UUID auto
2. Page **Chat AI** → envoyer un prompt → voir le template généré
3. Page **Benchmark** → n=50, concurrence=5 → vérifier `piiLeakCount = 0` et latence avg < 200 ms

---

## 6. Avec le modèle GGUF réel (optionnel)

```bat
scripts\download-gguf.cmd
```

Télécharge ~4–5 Go dans `ai-service/models/`. Ensuite :

```bat
set AI_BUILD_TARGET=gguf
docker compose up --build ai-service
```

Vérifier : `curl -s http://localhost:8000/health` → `stub_mode: false`

---

## 7. Tests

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
scripts\validate-all.cmd
```

---

## 8. Dépannage

| Symptôme | Action |
|----------|--------|
| Port déjà utilisé | `docker compose down` puis relancer |
| `ai-service stub_mode: true` | Normal sans GGUF — lancer `scripts\download-gguf.cmd` pour le modèle réel |
| Backend `unhealthy` au démarrage | Normal — attendre ~90 s (`start_period`) ; vérifier avec `docker logs loyalty_backend` |
| Auth 401 sur `/api/v1/incentive` | Vérifier `SPRING_PROFILES_ACTIVE=dev` dans `.env` |
| Docker daemon crashé (EOF) | Redémarrer Docker Desktop (icône systray → Restart) |
