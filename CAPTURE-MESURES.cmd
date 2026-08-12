@echo off
REM Capture mesures runtime → docs\mesures-runtime.md
REM Usage : CAPTURE-MESURES.cmd
REM         CAPTURE-MESURES.cmd 10 2
setlocal EnableExtensions
cd /d "%~dp0"

set "N=%~1"
set "C=%~2"
if "%N%"=="" set "N=5"
if "%C%"=="" set "C=2"

where bash >nul 2>&1
if not errorlevel 1 (
  bash scripts/capture-mesures.sh %N% %C%
  exit /b %ERRORLEVEL%
)
where wsl >nul 2>&1
if not errorlevel 1 (
  wsl -e bash scripts/capture-mesures.sh %N% %C%
  exit /b %ERRORLEVEL%
)
echo ERREUR : bash/WSL requis. Ou : bash scripts/capture-mesures.sh
exit /b 1
