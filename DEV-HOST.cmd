@echo off
REM DEV-HOST — hybride : infra Docker, AI/BE/FE sur l'hote.
REM Canonical : scripts\demo-host.sh
REM
REM   DEV-HOST.cmd              quotidien (JWT off)
REM   DEV-HOST.cmd qdrant       + RAG Qdrant
REM   DEV-HOST.cmd full         + Keycloak/JWT + Gateway :8088 + Observability
REM   DEV-HOST.cmd soutenance   alias de full
REM   DEV-HOST.cmd stop
setlocal EnableExtensions
cd /d "%~dp0"

set "ARG=%~1"
if "%ARG%"=="" set "ARG=up"

where bash >nul 2>&1 (
  bash scripts/demo-host.sh %ARG%
  exit /b %ERRORLEVEL%
)

where wsl >nul 2>&1 (
  wsl -e bash scripts/demo-host.sh %ARG%
  exit /b %ERRORLEVEL%
)

echo ERREUR : bash/WSL introuvable. Installez Git Bash ou utilisez :
echo   ./scripts/demo-host.sh
exit /b 1
