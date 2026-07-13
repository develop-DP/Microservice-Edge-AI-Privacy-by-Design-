# Gateway / reverse-proxy

Service Compose `gateway` (profil **`gateway`**) — nginx sur le port **8088** (hôte) → **80** (conteneur).

## Rôle

Point d’entrée unique pour une démo « prod-like » :

| Chemin | Cible |
|--------|--------|
| `/` | frontend |
| `/api/` | backend `:8080` |
| `/v1/` | ai-service `:8000` (SSE buffering off) |
| `/actuator/`, `/swagger-ui/`, `/api-docs` | backend |

Keycloak (profil `auth`) reste sur **http://localhost:8180** pour que le claim `iss` des JWT corresponde à `JWT_ISSUER_URI`.

## Lancement

```bash
docker compose --profile gateway up -d --build
# → http://localhost:8088
```

Avec auth + observability :

```bash
docker compose --profile gateway --profile auth --profile observability up -d --build
```

## Limites

- TLS non configuré (HTTP local uniquement).
- Keycloak reste aussi exposé sur `:8180` pour le flux token navigateur (`iss` = `localhost:8180`).
