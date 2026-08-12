@echo off
REM ============================================================================
REM  EdgeIA / LoyaltySwitch — lanceur Windows (cmd.exe)
REM ============================================================================
REM  Depuis la racine du projet :
REM
REM    STOP-HOST.cmd             arrete AI/BE/FE (+ Qdrant hote)
REM    DEV-HOST.cmd              quotidien (JWT off)
REM    DEV-HOST.cmd qdrant       + RAG Qdrant
REM    DEV-HOST.cmd full         + Keycloak/JWT + Gateway + Observability (+ Qdrant)
REM    DEV-HOST.cmd restart qdrant   stop puis relance (ports libres)
REM    DEV-HOST.cmd stop
REM
REM  Un seul mode a la fois. Exemples INVALIDES :
REM    DEV-HOST.cmd qdrant full     ← "full" ignore ; utilisez seulement "full"
REM    ./scripts/demo-host.sh       ← syntaxe Unix / Git Bash uniquement
REM
REM  Si "Port 8000 deja en LISTENING" :
REM    STOP-HOST.cmd
REM    DEV-HOST.cmd qdrant
REM
REM  Prerequisites : Git Bash (Git for Windows) ou WSL.
REM ============================================================================
setlocal EnableExtensions
cd /d "%~dp0"

set "ARG=%~1"
set "ARG2=%~2"
if "%ARG%"=="" set "ARG=up"

REM restart <mode> → stop puis mode
if /i "%ARG%"=="restart" (
  echo === STOP puis relance %ARG2% ===
  call "%~dp0STOP-HOST.cmd"
  timeout /t 2 /nobreak >nul
  if "%ARG2%"=="" (set "ARG=up") else (set "ARG=%ARG2%")
  set "ARG2="
)

REM qdrant full → clarifier : full inclut deja Qdrant
if /i "%ARG%"=="qdrant" if /i not "%ARG2%"=="" (
  echo.
  echo AVERTISSEMENT : un seul argument attendu.
  echo   DEV-HOST.cmd qdrant     = stack + Qdrant RAG
  echo   DEV-HOST.cmd full       = stack + Qdrant + Keycloak/Gateway/Obs
  echo Ignoré : %ARG2% — lancement mode "%ARG%" uniquement.
  echo.
)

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
echo   STOP-HOST.cmd
echo   DEV-HOST.cmd qdrant
echo.
echo Installez Git for Windows (Git Bash) ou activez WSL, puis reessayez.
echo Sous Git Bash / WSL uniquement :
echo   ./scripts/demo-host.sh qdrant
echo.
exit /b 1
