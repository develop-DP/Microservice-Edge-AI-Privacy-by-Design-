# Guide Membre B — Backend (`backend-service/`)

## Périmètre

- Spring Boot 3.5 / Java **21** dans **`backend-service/`**
- Pipeline : Controller → RAG → SLM (AI service) → Guardrails → Response
- Conformité **Pilier B** : Zero-PII (UUID, placeholders `[CIVILITE]` / `[SOLDE_POINTS]` / `[NOM_SECTEUR]`)

## Variables clés

| Variable | Rôle | Défaut compose |
|----------|------|----------------|
| `SPRING_DATASOURCE_*` | PostgreSQL | `loyalty_user` / `loyaltyswitch` |
| `REDIS_HOST` / `REDIS_PORT` | Cache RAG | `redis:6379` |
| `AI_SERVICE_URL` | FastAPI | `http://ai-service:8000` |
| `JWT_ISSUER_URI` | Claim `iss` (navigateur) | `http://localhost:8180/realms/loyaltyswitch` |
| `JWT_JWK_SET_URI` | JWKS Docker | `http://keycloak:8080/.../certs` |
| `SPRING_PROFILES_ACTIVE` | Profil | `dev` |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Traces | `http://otel-collector:4318` |

## Auth (dev vs prod)

| Profil | Comportement |
|--------|--------------|
| `dev` / `test` | JWT off — `permitAll` |
| prod (`!dev & !test`) | OAuth2 Resource Server JWT |

Keycloak (profil Compose **`auth`**) :

```bash
SPRING_PROFILES_ACTIVE=prod VITE_AUTH_ENABLED=true \
  docker compose --profile auth up --build
```

Realm importé : `infra/keycloak/realm-loyaltyswitch.json` — client `loyalty-frontend`, user `demo`/`demo`.

## Commandes

```bash
cd backend-service
mvn -B -DskipTests compile
mvn -B verify   # tests + JaCoCo ≥ 70 % — voir docs/jacoco.md
mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

## Validation

1. `GET /actuator/health` → UP  
2. `POST /api/v1/incentive` → template sans PII  
3. `mvn verify` vert (JaCoCo ≥ 70 %)  
4. En prod : 401 sans Bearer, 200 avec token Keycloak
