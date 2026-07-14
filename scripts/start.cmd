@echo off
REM LoyaltySwitch Edge-AI — lancement complet (builds sur l'hote)
REM Utiliser dans cmd.exe — PowerShell bloque npm/mvn sous GPO AllSigned
REM Usage : cmd /c scripts\start.cmd   OU double-clic

setlocal EnableExtensions
cd /d "%~dp0.."

echo.
echo ==========================================
echo   LoyaltySwitch Edge-AI — Lancement
echo ==========================================
echo.

REM ── 0. Docker up ? ─────────────────────────────────────────────────────
docker info >nul 2>&1
if errorlevel 1 (
  echo ERREUR : Docker Desktop n'est pas demarre.
  echo Demarre Docker Desktop ^(icone systray^) puis relance ce script.
  pause & exit /b 1
)
echo [OK] Docker actif

REM ── 0b. .env ────────────────────────────────────────────────────────────
if not exist .env (
  copy /Y .env.example .env >nul
  echo [OK] .env cree
) else (
  echo [OK] .env present
)

REM ═══════════════════════════════════════════════════════════════════════
REM  BUILDS SUR L'HOTE (contourne DNS/reseau instable dans Docker)
REM ═══════════════════════════════════════════════════════════════════════

REM ── 1. Backend : mvn package ────────────────────────────────────────────
echo.
echo [1/5] Build backend ^(Maven hote^)...
cd backend-service

where mvn >nul 2>&1
if errorlevel 1 (
  echo ERREUR : mvn introuvable dans PATH.
  echo Installe Maven ou ajoute-le au PATH puis relance.
  cd .. & pause & exit /b 1
)

call mvn -B -DskipTests package -q
if errorlevel 1 (
  echo ERREUR mvn package — voir sortie ci-dessus.
  cd .. & pause & exit /b 1
)
if not exist target\edgeAI-1.0.0.jar (
  echo ERREUR : target\edgeAI-1.0.0.jar introuvable apres mvn package.
  cd .. & pause & exit /b 1
)
cd ..
echo [OK] backend-service/target/edgeAI-1.0.0.jar genere

REM ── 2. Backend : build image Docker (JRE + JAR prebuilt) ────────────────
echo.
echo [2/5] Build image Docker backend...
docker build -f backend-service/Dockerfile.prebuilt -t edgeia-backend:latest backend-service
if errorlevel 1 (
  echo ERREUR docker build backend
  pause & exit /b 1
)
echo [OK] Image edgeia-backend:latest prete

REM ── 3. Frontend : npm build ─────────────────────────────────────────────
echo.
echo [3/5] Build frontend ^(Node hote^)...
cd frontend

where npm >nul 2>&1
if errorlevel 1 (
  echo ERREUR : npm introuvable dans PATH.
  cd .. & pause & exit /b 1
)

cmd /c npm ci --no-audit --no-fund
if errorlevel 1 (
  echo ERREUR npm ci
  cd .. & pause & exit /b 1
)
cmd /c npm run build
if errorlevel 1 (
  echo ERREUR npm run build
  cd .. & pause & exit /b 1
)
cd ..
echo [OK] frontend/dist/ genere

REM ── 4. Frontend : build image Docker (nginx + dist prebuilt) ────────────
echo.
echo [4/5] Build image Docker frontend...
docker build -f frontend/Dockerfile.prebuilt -t edgeia-frontend:latest frontend
if errorlevel 1 (
  echo ERREUR docker build frontend
  pause & exit /b 1
)
echo [OK] Image edgeia-frontend:latest prete

REM ── 5. AI service + infra : docker compose up ───────────────────────────
echo.
echo [5/5] Build ai-service + demarrage stack...
docker compose build ai-service
if errorlevel 1 (
  echo ERREUR docker compose build ai-service
  pause & exit /b 1
)

docker compose up -d
if errorlevel 1 (
  echo ERREUR docker compose up
  pause & exit /b 1
)

echo.
echo ==========================================
echo   Stack demarree avec succes ^!
echo ==========================================
echo   Frontend   : http://localhost:5173
echo   Backend    : http://localhost:8080/swagger-ui.html
echo   AI service : http://localhost:8000/docs
echo   Health     : http://localhost:8080/actuator/health
echo ==========================================
echo.
docker compose ps
echo.
pause
