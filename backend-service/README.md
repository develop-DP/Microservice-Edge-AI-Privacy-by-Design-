# Backend Service — Membre B (canonical)

Spring Boot **Java 21** / Spring Boot 3.5 — orchestration Edge-AI Zero-PII.

```
backend-service/          ← source de vérité unique
├── src/main/java/...     API, config, domain, services
├── src/main/resources/   application*.properties, Flyway, lexique
├── src/test/             unit + IT (Testcontainers)
├── observability/        Prometheus / Grafana
├── Dockerfile            multi-stage Maven → JRE 21
└── pom.xml
```

> L'ancien chemin `edgeAI/edgeAI/` est **déprécié** (miroir historique).  
> Toute CI, Compose et doc pointe ici.

## Contrats AI (Membre C)

| Service Java | Endpoint |
|--------------|----------|
| `SlmInferenceService` | `POST {AI_SERVICE_URL}/generate` (timeout `AI_SERVICE_TIMEOUT_MS`) |
| `RagContextService` | `POST {AI_SERVICE_URL}/rag/query` (lexique local côté AI ; Qdrant optionnel) |

Fallback Zero-PII si l'AI service est injoignable — **ne pas modifier** les guardrails Java sans revue Membre B.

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

Voir [docs/membre-b.md](../docs/membre-b.md).
