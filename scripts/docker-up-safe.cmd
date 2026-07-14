@echo off
REM Sequential Docker up — avoids parallel BuildKit EOF + npm ETIMEDOUT in image
REM Uses npm.cmd (not npm.ps1) for AllSigned GPO compatibility
cd /d "%~dp0.."
set LOG=%CD%\debug-71c0e4.log
set COMPOSE_PARALLEL_LIMIT=1
set COMPOSE_HTTP_TIMEOUT=600
set DOCKER_CLIENT_TIMEOUT=600

del /q "%LOG%" 2>nul
echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H-npm","location":"start","message":"safe v3 start","data":{},"timestamp":0}>> "%LOG%"

echo === EdgeIA docker-up-safe v3 ===
echo Log: %LOG%
echo.

docker info >nul 2>&1
if errorlevel 1 (
  echo Docker Desktop KO — relancez-le puis reessayez.
  echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H1","location":"info","message":"docker down","data":{},"timestamp":0}>> "%LOG%"
  pause
  exit /b 1
)

if not exist .env copy /Y .env.example .env >nul

echo [1/5] Pre-pull images...
docker pull postgres:16-alpine
docker pull redis:7-alpine
docker pull nginx:1.27-alpine
docker pull python:3.12-slim
docker pull eclipse-temurin:21-jre-alpine
docker pull eclipse-temurin:21-jdk-alpine
docker pull node:22-alpine
echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H3","location":"prepull","message":"prepull done","data":{"ok":true},"timestamp":0}>> "%LOG%"

echo.
echo [2/5] Build backend SEUL...
docker compose build --parallel 1 backend
if errorlevel 1 (
  echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H4","location":"backend","message":"backend failed","data":{"ok":false},"timestamp":0}>> "%LOG%"
  echo FAIL backend
  pause
  exit /b 1
)
echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H4","location":"backend","message":"backend ok","data":{"ok":true},"timestamp":0}>> "%LOG%"

echo.
echo [3/5] Build ai-service SEUL...
docker compose build --parallel 1 ai-service
if errorlevel 1 (
  echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H4","location":"ai","message":"ai failed","data":{"ok":false},"timestamp":0}>> "%LOG%"
  echo FAIL ai-service
  pause
  exit /b 1
)
echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H4","location":"ai","message":"ai ok","data":{"ok":true},"timestamp":0}>> "%LOG%"

echo.
echo [4/5] Frontend — npm.cmd sur l'hote puis image nginx...
cd frontend
where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo npm.cmd introuvable — fallback docker build...
  cd ..
  docker compose build --parallel 1 frontend
  if errorlevel 1 (
    echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H-npm","location":"frontend","message":"frontend docker failed","data":{"ok":false},"timestamp":0}>> "%LOG%"
    pause
    exit /b 1
  )
) else (
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 (
    echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H-npm","location":"frontend-host","message":"npm ci failed","data":{"ok":false},"timestamp":0}>> "%LOG%"
    echo FAIL npm.cmd ci
    cd ..
    pause
    exit /b 1
  )
  call npm.cmd run build
  if errorlevel 1 (
    echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H-npm","location":"frontend-host","message":"npm build failed","data":{"ok":false},"timestamp":0}>> "%LOG%"
    echo FAIL npm.cmd run build
    cd ..
    pause
    exit /b 1
  )
  if not exist dist\index.html (
    echo FAIL: dist\index.html manquant apres build
    cd ..
    pause
    exit /b 1
  )
  docker build -f Dockerfile.prebuilt -t edgeia-frontend .
  if errorlevel 1 (
    echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H-npm","location":"frontend-prebuilt","message":"prebuilt failed","data":{"ok":false},"timestamp":0}>> "%LOG%"
    cd ..
    pause
    exit /b 1
  )
  cd ..
)
echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H-npm","location":"frontend","message":"frontend ok","data":{"ok":true},"timestamp":0}>> "%LOG%"

echo.
echo [5/5] docker compose up -d (sans --build)...
docker compose up -d
if errorlevel 1 (
  echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H1","location":"up","message":"up failed","data":{"ok":false},"timestamp":0}>> "%LOG%"
  echo FAIL compose up
  pause
  exit /b 1
)
echo {"sessionId":"71c0e4","runId":"docker-up-safe-v3","hypothesisId":"H4","location":"done","message":"compose up ok","data":{"ok":true},"timestamp":0}>> "%LOG%"

echo.
echo SUCCESS
echo Frontend http://localhost:5173
echo Backend  http://localhost:8080/actuator/health
echo AI       http://localhost:8000/health
docker compose ps
pause
exit /b 0
