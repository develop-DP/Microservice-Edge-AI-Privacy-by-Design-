# LoyaltySwitch — Edge-AI Microservice (Privacy-by-Design)

Microservice Spring Boot 3.5 / Java 21 générant des micro-incitations de fidélité multicanales
via un SLM local (Mistral 7B Q4), sans aucune donnée personnelle exposée.

## Démarrage rapide

### Prérequis
- Docker Desktop ≥ 24
- 8 Go RAM minimum (pour Ollama + Mistral 7B Q4)

### Lancer la stack complète
```bash
docker compose up --build
```
Le premier démarrage télécharge le modèle (~4 Go). Attendre que `loyalty_edgeai` soit `healthy`.

### Endpoints disponibles
| Méthode | URL | Description |
|---------|-----|-------------|
| POST | `/api/v1/incentive` | Générer un template d'incitation |
| POST | `/api/v1/benchmark?n=100&concurrency=10` | Rapport latence / RAM / PII |
| GET  | `/swagger-ui.html` | Documentation OpenAPI |
| GET  | `/actuator/health` | Santé du service |
| GET  | `/actuator/prometheus` | Métriques Prometheus |

### Exemple de requête
```bash
curl -X POST http://localhost:8080/api/v1/incentive \
  -H "Content-Type: application/json" \
  -d '{
    "userUuid": "550e8400-e29b-41d4-a716-446655440000",
    "sourceSector": "RETAIL",
    "targetSector": "TRANSPORT",
    "availablePoints": 250,
    "languageCode": "camfranglais",
    "region": "CM"
  }'
```

### Exemple de réponse
```json
{
  "messageTemplate": "Weh [CIVILITE]! Tes [SOLDE_POINTS] points couvrent ton billet chez [NOM_SECTEUR]. E don do!",
  "incentiveScore": 0.72,
  "detectedTone": "NEUTRAL",
  "activeEventType": null,
  "processingTimeMs": 143
}
```

## Architecture du pipeline (5 étapes)
```
POST /api/v1/incentive
        │
        ▼
[1] IncentiveController      ← validation @Valid, Zero-PII (UUID only)
        │
        ▼
[2] RagContextService        ← lexique Camfranglais/Pidgin + ton calendaire
        │
        ▼
[3] SlmInferenceService      ← Ollama local (Mistral 7B Q4) — zéro cloud
        │
        ▼
[4] GuardrailService         ← regex PII + termes médicaux + variables template
        │
        ▼
[5] IncentiveResponse        ← template sécurisé + score SI(t)
```

## Score SI(t)
```
SI(t) = f(Points_Disponibles × 0.4) + (Facteur_Calendrier × 0.3) + (Facteur_Liquidité × 0.3)
        × Boost_Linguistique (×1.1 pour Camfranglais/Pidgin)
```

## Lancer les tests
```bash
./mvnw test
```
Nécessite Docker (Testcontainers lance PostgreSQL automatiquement).
