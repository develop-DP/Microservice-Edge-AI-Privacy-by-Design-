@echo off
REM Suite complete soutenance — cmd.exe UNIQUEMENT (pas PowerShell Cursor)
REM Usage : double-clic ou : SUITE.cmd
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo ========== edgeIA SUITE ==========
echo 1) Build frontend
echo 2) Download GGUF si besoin + stack Docker real
echo 3) Health check
echo 4) Commit git (optionnel)
echo ==================================
echo.

REM --- 1. Frontend build ---
echo === [1/4] Frontend build ===
cd frontend
call npm.cmd run build
if errorlevel 1 (
  echo ECHEC npm build — npm.cmd install puis reessayer
  cd ..
  pause
  exit /b 1
)
cd ..
echo OK build.
echo.

REM --- 2. Demo real ---
echo === [2/4] DEMO-REAL (GGUF + Qdrant) ===
call DEMO-REAL.cmd
if errorlevel 1 (
  echo AVERTISSEMENT : DEMO-REAL a echoue.
  echo Verifiez Docker Desktop + Git Bash pour download-gguf.sh
  echo.
)

REM --- 3. Health ---
echo === [3/4] Health (attendre le chargement modele si 1er demarrage) ===
echo Appuyez sur une touche quand Docker a fini de charger le GGUF...
pause >nul
curl -s http://localhost:8000/health
echo.
curl -s http://localhost:8080/actuator/health
echo.
echo.
echo UI : http://localhost:5173  login demo / demo
echo Attendu AI : stub_mode=false  model_loaded=true  qdrant_connected=true
echo.

REM --- 4. Commit ---
echo === [4/4] Commit git ? ===
choice /C YN /M "Lancer COMMIT.cmd maintenant"
if errorlevel 2 goto end
if errorlevel 1 call COMMIT.cmd

:end
echo.
echo Suite terminee.
endlocal
pause
