# Guide Membre B — Backend (`backend-service/`)

## Périmètre

- Spring Boot 3.5 / Java **21** dans **`backend-service/`**
- Pipeline : Controller → RAG → SLM (AI service) → Guardrails → Response
- Conformité **Pilier B** : Zero-PII (UUID, placeholders `[CIVILITE]` / `[SOLDE_POINTS]` / `[NOM_SECTEUR]`)

## Emplacement

```
backend-service/     ← source de vérité
edgeAI/              ← DÉPRÉCIÉ (miroir historique — voir edgeAI/NOTICE)
```

## Variables clés

| Variable | Rôle | Défaut compose |
|----------|------|----------------|
| `SPRING_DATASOURCE_*` | PostgreSQL | `loyalty_user` / `loyaltyswitch` |
| `REDIS_HOST` / `REDIS_PORT` | Cache RAG | `redis:6379` |
| `AI_SERVICE_URL` | FastAPI | `http://ai-service:8000` |
| `AI_SERVICE_TIMEOUT_MS` | Timeout connect/read RestClient | `30000` |
| `JWT_ISSUER_URI` | Keycloak (prod uniquement) | realm `loyaltyswitch` |
| `SPRING_PROFILES_ACTIVE` | Profil | `dev` |

## Auth (dev vs prod)

| Profil | Comportement |
|--------|--------------|
| `dev` / `test` | **JWT non branché** — `permitAll` (Keycloak absent du compose local) |
| prod (`!dev & !test`) | OAuth2 Resource Server JWT via `JWT_ISSUER_URI` |

Keycloak n'est **pas** démarré par `docker compose` en local — brancher un IdP externe en prod.

## Commandes

```bash
cd backend-service
mvn -B -DskipTests compile
mvn -B test
mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

## Validation

1. `GET /actuator/health` → UP  
2. `POST /api/v1/incentive` → template sans PII  
3. `mvn verify` vert (JaCoCo ≥ 70 %)  
4. Swagger en profil `dev`
