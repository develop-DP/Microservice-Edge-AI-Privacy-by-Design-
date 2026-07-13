# JaCoCo — couverture backend ≥ 70 %

## Configuration (déjà en place)

Dans `backend-service/pom.xml` :
- Plugin `jacoco-maven-plugin` `0.8.12`
- Goals : `prepare-agent`, `report` (phase `verify`), `check`
- Règle **BUNDLE / LINE / COVEREDRATIO / minimum 0.70**
- Exclusions : `EdgeAiApplication`, configs Spring (hors `GlobalExceptionHandler`), DTOs, modèles domain

La CI (`.github/workflows/ci.yml`) exécute `mvn -B verify` et publie l’artefact `jacoco-report`.

## Lancer localement

```bash
cd backend-service
mvn -B verify
# Rapport HTML :
#   backend-service/target/site/jacoco/index.html
```

## Si le shell Cursor est bloqué (ExecutionPolicy)

Exécuter dans un **Invite de commandes** (`cmd.exe`) :

```bat
cd /d C:\Users\surface\OneDrive\Desktop\edgeIA
scripts\validate-all.cmd
```

Ou le pipeline complet (validate + docker + pages + observability) :

```bat
scripts\START-PIPELINE.cmd
```
