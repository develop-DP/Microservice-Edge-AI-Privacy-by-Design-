# ⚠️ DÉPRÉCIÉ — ne pas utiliser

```
████████████████████████████████████████████████████████
█  SOURCE DE VÉRITÉ BACKEND = ../backend-service/      █
████████████████████████████████████████████████████████
```

## Que faire ?

| Besoin | Chemin |
|--------|--------|
| Code Java / Maven / tests | **`backend-service/`** |
| Docker Compose | **`docker-compose.yml`** à la racine (build `./backend-service`) |
| CI | **`.github/workflows/ci.yml`** → `working-directory: backend-service` |

## Pourquoi ce dossier existe encore ?

Miroir historique de l'extrait *edgeia* (`edgeAI/edgeAI/`). Conservé pour l'historique git — **pas** pour le développement.

- Ne pas y committer de features
- Ne pas lancer `mvn` / `docker compose` depuis ici
- Voir [`NOTICE`](NOTICE) et [`backend-service/README.md`](../backend-service/README.md)

## Redirection rapide

```bash
cd ../backend-service
mvn spring-boot:run -Dspring-boot.run.profiles=dev
```
