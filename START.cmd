@echo off
:: ════════════════════════════════════════════════════════════════════════════
:: START.cmd — LoyaltySwitch Edge-AI
::
:: Ce script fait trois choses dans l'ordre :
::   1. Build du frontend  (npm run build  → dist/)
::   2. Build du backend   (mvn package    → target/edgeAI-1.0.0.jar)
::   3. docker compose up  (images prebuilt — pas de build C++ / Maven dans Docker)
::
:: Usage :
::   START.cmd            démarrage normal
::   START.cmd nobuild    skip npm+mvn (artefacts déjà à jour)
::   START.cmd qdrant     + RAG vectoriel Qdrant
::   START.cmd logs       tail des logs après démarrage
::
:: L'image Docker de l'ai-service est TOUJOURS le target "stub" (léger, ~30s).
:: llama-cpp-python NE doit PAS être compilé dans Docker sur cette machine.
:: Le GGUF est monté en volume depuis ai-service/models/ — le service
:: détecte automatiquement sa présence et active l'inférence réelle si
:: llama-cpp est installé dans le venv local (pip install llama-cpp-python).
:: ════════════════════════════════════════════════════════════════════════════
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title LoyaltySwitch Edge-AI

docker info >nul 2>&1
if errorlevel 1 (
    echo [ERREUR] Docker Desktop n'est pas démarré.
    pause & exit /b 1
)
echo [OK] Docker opérationnel.

if not exist ".env" copy /Y ".env.example" ".env" >nul

:: ── Arguments ────────────────────────────────────────────────────────────────
set "PROFILE_ARG="
set "SKIP_BUILD=0"
set "SHOW_LOGS=0"

:args
if "%~1"=="" goto endargs
if /i "%~1"=="nobuild"  set "SKIP_BUILD=1"
if /i "%~1"=="qdrant"   set "PROFILE_ARG=--profile qdrant"
if /i "%~1"=="logs"     set "SHOW_LOGS=1"
shift & goto args
:endargs

if "%SKIP_BUILD%"=="1" goto compose

:: ── 1. Frontend ──────────────────────────────────────────────────────────────
echo.
echo [1/2] Build frontend (npm run build)...
cd frontend
if not exist "node_modules" (
    echo       node_modules absent — npm ci...
    call npm.cmd ci --no-audit --no-fund --silent
    if errorlevel 1 (
        echo [ERREUR] npm ci echoue.
        cd .. & pause & exit /b 1
    )
)
call npm.cmd run build --silent
if errorlevel 1 (
    echo [ERREUR] vite build echoue.
    cd .. & pause & exit /b 1
)
echo [OK] frontend/dist/ pret.
cd ..

:: ── 2. Backend ───────────────────────────────────────────────────────────────
echo.
echo [2/2] Build backend (mvn package)...
cd backend-service
call mvn.cmd -B -q -DskipTests package
if errorlevel 1 (
    echo [ERREUR] mvn package echoue.
    cd .. & pause & exit /b 1
)
echo [OK] target/edgeAI-1.0.0.jar pret.
cd ..

:: ── 3. Docker Compose ────────────────────────────────────────────────────────
:compose
echo.
echo Arret des anciens conteneurs...
docker compose down --remove-orphans --timeout 10 >nul 2>&1

echo Build des images locales (frontend + backend prebuilt, ai-service stub)...
docker compose build frontend backend ai-service
if errorlevel 1 (
    echo [ERREUR] docker compose build echoue.
    docker compose logs --tail 30
    pause & exit /b 1
)

echo Demarrage de la stack...
docker compose %PROFILE_ARG% up -d
if errorlevel 1 (
    echo [ERREUR] docker compose up echoue.
    docker compose logs --tail 30
    pause & exit /b 1
)

:: ── Résumé ────────────────────────────────────────────────────────────────────
echo.
echo ================================================
echo   STACK DEMARREE
echo ================================================
echo.
echo   UI       : http://localhost:5173
echo   API docs : http://localhost:8080/swagger-ui.html
echo   AI       : http://localhost:8000/health
echo   AI docs  : http://localhost:8000/docs
echo.
echo   docker compose ps         -- etat des conteneurs
echo   docker compose logs -f    -- logs temps reel
echo   STOP.cmd                  -- arreter proprement
echo.

if "%SHOW_LOGS%"=="1" docker compose logs -f

endlocal
