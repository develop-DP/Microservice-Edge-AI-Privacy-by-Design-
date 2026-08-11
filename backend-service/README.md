# Backend Service — piste plateforme (canonical)

Spring Boot **Java 21** / Spring Boot 3.5 — orchestration Edge-AI Zero-PII.

```
backend-service/          ← source de vérité unique
├── src/main/java/...     API, config, domain, services
├── src/main/resources/   application*.properties, Flyway, nacam-sectors.json
├── src/test/             unit + IT (Testcontainers)
├── observability/        Prometheus / Grafana
├── Dockerfile            multi-stage Maven → JRE 21
└── pom.xml
```

> Lexique culturel RAG : **`../ai-service/data/cultural_lexicon.json`** (pas de copie ici).

## Contrats AI

| Service Java | Endpoint |
|--------------|----------|
| `SlmInferenceService` | `POST {AI_SERVICE_URL}/generate` (timeout `AI_SERVICE_TIMEOUT_MS`) |
| `RagContextService` | `POST {AI_SERVICE_URL}/rag/query` (lexique local côté AI ; Qdrant optionnel) |

Fallback Zero-PII si l'AI service est injoignable — **ne pas modifier** les guardrails Java sans revue plateforme.

Catalogue NACAM (`GET /api/v1/nacam/**`) : données INS statiques, **public** (permitAll) même en profil JWT — voir le [threat model](../docs/research/threat_model_zeropii.md).

## Commandes

```bash
cd backend-service
mvn -DskipTests compile
mvn test
mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

Docker (depuis la racine) :

```bash
docker compose up --build backend
```
