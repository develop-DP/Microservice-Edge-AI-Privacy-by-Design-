@echo off
REM Lanceur Windows (cmd) → scripts\dev-local.sh via Git Bash
REM Sans argument : nodocker (H2 + AI stub) — recommandé au quotidien
REM Autres : DEV-LOCAL.cmd stub | all | ai | backend | frontend | infra
REM L'UI (5173) démarre seulement après AI (/health) et backend (/actuator/health).
REM Attends le message "[OK] Stack prête" avant d'ouvrir le navigateur.
setlocal EnableExtensions
cd /d "%~dp0"

set "BASH="
if exist "%ProgramFiles%\Git\bin\bash.exe" set "BASH=%ProgramFiles%\Git\bin\bash.exe"
if not defined BASH if exist "%LocalAppData%\Programs\Git\bin\bash.exe" set "BASH=%LocalAppData%\Programs\Git\bin\bash.exe"
if not defined BASH where bash.exe >nul 2>&1 && for /f "delims=" %%i in ('where bash.exe') do (
  set "BASH=%%i"
  goto :have_bash
)

:have_bash
if not defined BASH (
  echo ERREUR : Git Bash introuvable.
  echo Installe Git for Windows, puis relance :
  echo   DEV-LOCAL.cmd
  echo.
  echo Ou ouvre "Git Bash" et tape :
  echo   ./scripts/dev-local.sh nodocker
  pause
  exit /b 1
)

set "ARGS=%*"
if "%~1"=="" set "ARGS=nodocker"

echo [OK] %BASH%
echo [mode] %ARGS%
"%BASH%" "%~dp0scripts\dev-local.sh" %ARGS%
set RC=%ERRORLEVEL%
if not "%RC%"=="0" pause
exit /b %RC%
