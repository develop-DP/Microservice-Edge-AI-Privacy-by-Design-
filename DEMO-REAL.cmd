@echo off
REM Demo reelle GGUF + Qdrant (JWT off) — a lancer depuis cmd.exe
REM Usage :
REM   DEMO-REAL.cmd           build frontend+backend si absent, puis stack Docker
REM   DEMO-REAL.cmd nobuild   skip npm/mvn (dist/ et target/ deja presents)
setlocal EnableExtensions
cd /d "%~dp0"

set "SKIP_HOST_BUILD=0"
if /i "%~1"=="nobuild" set "SKIP_HOST_BUILD=1"

where docker >nul 2>&1 || (
  echo ERREUR : docker introuvable — demarrez Docker Desktop
  exit /b 1
)

echo === Verification Docker Desktop ===
docker info >nul 2>&1 || (
  echo ERREUR : Docker Desktop n'est pas demarre ou ne repond pas
  echo   Ouvrez Docker Desktop, attendez le statut "Running", puis relancez.
  exit /b 1
)
echo Docker OK.

if not exist ".env" (
  echo Creation de .env depuis .env.example
  copy /Y ".env.example" ".env" >nul
)

set "GGUF=ai-service\models\Qwen2.5-7B-Instruct-Q4_K_M.gguf"
set "LORA=ai-service\models\loyalty-lora-Q4_K_M.gguf"

if exist "%GGUF%" goto have_model
if exist "%LORA%" goto have_model

echo === Telechargement GGUF ~4-5 Go ===
call "%~dp0DOWNLOAD-GGUF.cmd"
if errorlevel 1 (
  echo Tentative via Git Bash...
  where bash >nul 2>&1 && bash "./scripts/download-gguf.sh"
)
if not exist "%GGUF%" if not exist "%LORA%" (
  echo ERREUR : GGUF toujours absent — lancez DOWNLOAD-GGUF.cmd
  exit /b 1
)

:have_model
echo === Stack real : GGUF + Qdrant ===
echo Modele : present
echo Target : AI_BUILD_TARGET=gguf  ^(compile llama-cpp sur Debian ~15-25 min au 1er build^)
echo Profil : qdrant
echo.

for /f "tokens=3" %%A in ('dir /-c C:\ ^| find "bytes free"') do set "FREE_BYTES=%%A"
if defined FREE_BYTES (
  echo Espace libre C: : %FREE_BYTES% octets
  echo   Conseil : viser au moins ~20-25 Go libres pour le build Docker GGUF.
  echo.
)

set AI_BUILD_TARGET=gguf
set QDRANT_ENABLED=true
set STUB_MODE_FORCE=false
set ALLOW_STUB_FALLBACK=false
set SPRING_PROFILES_ACTIVE=dev
set VITE_AUTH_ENABLED=false

REM ── Artefacts prebuilt (Dockerfile.prebuilt) ───────────────────────────────
REM FREE-DISK.cmd supprime frontend\dist et backend-service\target — les regenerer ici.
set "NEED_FE=0"
set "NEED_BE=0"
if not exist "frontend\dist\index.html" set "NEED_FE=1"
if not exist "backend-service\target\edgeAI-1.0.0.jar" set "NEED_BE=1"

if "%SKIP_HOST_BUILD%"=="1" (
  if "%NEED_FE%"=="1" (
    echo ERREUR : frontend\dist\ absent — lancez DEMO-REAL.cmd sans nobuild
    exit /b 1
  )
  if "%NEED_BE%"=="1" (
    echo ERREUR : backend-service\target\edgeAI-1.0.0.jar absent — lancez DEMO-REAL.cmd sans nobuild
    exit /b 1
  )
  goto docker_up
)

if "%NEED_FE%"=="1" (
  echo === [1/2] Build frontend ^(npm run build^) — requis pour Docker prebuilt ===
  cd frontend
  if not exist "node_modules" (
    echo       node_modules absent — npm ci...
    call npm.cmd ci --no-audit --no-fund
    if errorlevel 1 (
      echo ECHEC npm ci
      cd .. & exit /b 1
    )
  )
  call npm.cmd run build
  if errorlevel 1 (
    echo ECHEC vite build
    cd .. & exit /b 1
  )
  cd ..
  echo OK frontend\dist\
) else (
  echo [skip] frontend\dist\ deja present
)

if "%NEED_BE%"=="1" (
  echo === [2/2] Build backend ^(mvn package^) — requis pour Docker prebuilt ===
  cd backend-service
  call mvn.cmd -B -q -DskipTests package
  if errorlevel 1 (
    echo ECHEC mvn package
    cd .. & exit /b 1
  )
  cd ..
  echo OK backend-service\target\edgeAI-1.0.0.jar
) else (
  echo [skip] backend JAR deja present
)
echo.

:docker_up
echo === Lancement : build ai-service ^(sans cache^) puis stack ===
echo ^(1er build gguf : compilation llama-cpp ~15-25 min — ne pas interrompre^)
echo.
docker compose --progress plain --profile qdrant build --no-cache ai-service
if errorlevel 1 goto docker_fail
docker compose --progress plain --profile qdrant up -d --build
if errorlevel 1 goto docker_fail
goto docker_ok

:docker_fail
echo.
echo ERREUR : docker compose a echoue.
echo   - dist/ ou target/ manquant ? Relancez DEMO-REAL.cmd ^(sans nobuild^)
echo   - Timeout pip / compile ? Relancez DEMO-REAL.cmd nobuild
echo   - musl/glibc wheel ? docker compose build --no-cache ai-service
echo   - Build ai-service seul : docker compose build --no-cache ai-service
exit /b 1

:docker_ok
echo.
echo === Conteneurs ===
docker compose --profile qdrant ps

echo.
echo Attendez le chargement GGUF en memoire ^(plusieurs minutes apres le build^), puis :
echo   curl -s http://localhost:8000/health
echo Attendu : stub_mode=false , model_loaded=true , qdrant_connected=true , rag_backend=qdrant
echo UI : http://localhost:5173
echo Benchmark : http://localhost:5173/benchmark  ou
echo   curl -s -X POST "http://localhost:8080/api/v1/benchmark?n=20&concurrency=2"
echo.
echo === Parcours jury vectoriel ===
echo   1. curl -s http://localhost:8000/health   ^(rag_backend=qdrant^)
echo   2. CHECK-RAG.cmd
echo   3. CAPTURE-MESURES.cmd   ^(chiffres reels dans docs\mesures-runtime.md^)
echo   4. UI OpsStatusRail : pastille « Qdrant » ^(sinon Lexique local — ne pas revendiquer Qdrant^)
echo   NE PAS ouvrir frontend\Front-End devant le jury ^(RegTech hors scope Edge-AI^).
endlocal
