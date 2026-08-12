# ── Build (JDK Alpine + Maven apk — évite l'image maven ~158MB) ───────────────
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /build

RUN apk add --no-cache maven

COPY pom.xml .
COPY src ./src
RUN mvn -B -DskipTests package \
 && cp target/edgeAI-1.0.0.jar /build/app.jar

# ── Runtime ──────────────────────────────────────────────────────────────────
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache curl \
 && addgroup -S loyalty \
 && adduser -S loyalty -G loyalty

USER loyalty
COPY --from=builder /build/app.jar app.jar

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --retries=8 --start-period=60s \
  CMD curl -fsS http://localhost:8080/actuator/health || exit 1

ENTRYPOINT ["java", \
  "-XX:+UseContainerSupport", \
  "-XX:MaxRAMPercentage=75.0", \
  "-Djava.security.egd=file:/dev/./urandom", \
  "-jar", "app.jar"]
