@echo off
REM ============================================================================
REM  EdgeIA / LoyaltySwitch — lanceur Windows (cmd.exe)
REM ============================================================================
REM  Depuis la racine du projet :
REM
REM    DEV-HOST.cmd              quotidien (JWT off)
REM    DEV-HOST.cmd qdrant       + RAG Qdrant
REM    DEV-HOST.cmd full         + Keycloak/JWT + Gateway + Observability
REM    DEV-HOST.cmd soutenance   alias de full
REM    DEV-HOST.cmd stop
REM
REM  NE PAS utiliser sous cmd.exe :
REM    ./scripts/demo-host.sh     (syntaxe Unix / Git Bash)
REM    .\scripts\demo-host        (extension manquante)
REM
REM  Prerequisites : Git Bash (Git for Windows) ou WSL.
REM ============================================================================
setlocal EnableExtensions
cd /d "%~dp0"

set "ARG=%~1"
if "%ARG%"=="" set "ARG=up"

where bash >nul 2>&1
if not errorlevel 1 (
  bash scripts/demo-host.sh %ARG%
  exit /b %ERRORLEVEL%
)

where wsl >nul 2>&1
if not errorlevel 1 (
  wsl -e bash scripts/demo-host.sh %ARG%
  exit /b %ERRORLEVEL%
)

echo.
echo ERREUR : bash ou WSL introuvable.
echo.
echo Sur Windows cmd.exe, depuis la racine du projet :
echo   DEV-HOST.cmd qdrant
echo   DEV-HOST.cmd full
echo   DEV-HOST.cmd stop
echo.
echo Installez Git for Windows (Git Bash) ou activez WSL, puis reessayez.
echo Sous Git Bash / WSL uniquement :
echo   ./scripts/demo-host.sh qdrant
echo.
exit /b 1
