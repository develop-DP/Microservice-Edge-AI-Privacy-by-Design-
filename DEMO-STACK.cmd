@echo off
REM Stack demo legere : postgres, redis, ai-service (stub), backend, frontend.
REM Pas de profils auth/gateway/observability/qdrant — voir DEMO-SOUTENANCE.cmd
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo ========================================
echo   edgeIA — DEMO-STACK (compose core)
echo ========================================
echo.
echo Repo : %CD%
echo.
echo Pre-requis : Docker Desktop demarre.
echo Mapping UI : http://localhost:5173  (conteneur :80)
echo.
if not exist ".env" (
  if exist ".env.example" (
    echo Copie .env.example -^> .env
    copy /Y ".env.example" ".env" >nul
  )
)

echo docker compose up -d --build ...
docker compose up -d --build
set RC=%ERRORLEVEL%

echo.
if "%RC%"=="0" (
  echo OK — smoke checks :
  echo   curl -s http://localhost:8080/actuator/health
  echo   curl -s http://localhost:8000/health
  echo   open  http://localhost:5173
  echo.
  echo Runbook : docs\demo-runbook.md
) else (
  echo ECHEC docker compose — code=%RC%
  echo Verifier Docker Desktop / logs : docker compose ps
)
echo.
pause
exit /b %RC%
