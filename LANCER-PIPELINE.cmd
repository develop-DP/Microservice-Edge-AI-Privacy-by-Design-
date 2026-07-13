@echo off
REM Double-clic : demarre le pipeline complet hors du shell agent Cursor.
REM Racine repo → fix ExecutionPolicy (CurrentUser) → START-PIPELINE.cmd
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo ========================================
echo   edgeIA — Lancement du pipeline
echo ========================================
echo.
echo Repo : %CD%
echo Logs : %CD%\scripts\_pipeline-logs\
echo.

if exist "%~dp0scripts\fix-execution-policy.cmd" (
  echo [0] fix-execution-policy (CurrentUser RemoteSigned)...
  REM Ne pas pause dans fix : on appelle le coeur PowerShell directement
  powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force; Get-ExecutionPolicy -List" 2>nul
  echo.
)

if not exist "%~dp0scripts\START-PIPELINE.cmd" (
  echo ERREUR : scripts\START-PIPELINE.cmd introuvable.
  echo STATUS=launcher_missing_start> "%~dp0scripts\_pipeline-logs\status.txt" 2>nul
  pause
  exit /b 1
)

echo [1] Demarrage START-PIPELINE.cmd ...
echo     (validate → docker up → pages → observability)
echo.
call "%~dp0scripts\START-PIPELINE.cmd"
set RC=%ERRORLEVEL%

echo.
echo ----------------------------------------
if exist "%~dp0scripts\_pipeline-logs\status.txt" (
  echo Statut pipeline :
  type "%~dp0scripts\_pipeline-logs\status.txt"
  echo.
  echo Details : scripts\_pipeline-logs\pipeline.log
) else (
  echo Pas encore de status.txt — le pipeline n a peut-etre pas demarre.
)

if "%RC%"=="0" (
  echo SUCCES — frontend attendu sur http://localhost:5173
) else (
  echo ECHEC code=%RC% — ouvrir scripts\_pipeline-logs\status.txt et pipeline.log
)
echo ----------------------------------------
pause
exit /b %RC%
