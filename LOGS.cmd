@echo off
REM Capture l'etat + les logs des conteneurs dans diag.log (lisible par l'assistant).
cd /d "%~dp0"

echo ===== docker compose ps ===== > diag.log
docker compose ps >> diag.log 2>&1

echo. >> diag.log
echo ===== BACKEND logs (20m) ===== >> diag.log
docker compose logs --since 20m --no-color backend >> diag.log 2>&1

echo. >> diag.log
echo ===== AI-SERVICE logs (20m) ===== >> diag.log
docker compose logs --since 20m --no-color ai-service >> diag.log 2>&1

echo. >> diag.log
echo ===== FIN ===== >> diag.log

echo.
echo diag.log ecrit dans %cd%
echo Repondez "ok" a l'assistant pour qu'il le lise.
pause
