@echo off
REM Stack soutenance complete : core + auth + gateway + observability + qdrant.
REM JWT prod + auth UI Keycloak (demo/demo). Stub AI sauf si AI_BUILD_TARGET=gguf.
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo ========================================
echo   edgeIA — DEMO-SOUTENANCE (profils)
echo ========================================
echo.
echo Repo : %CD%
echo.
echo Pre-requis : Docker Desktop demarre + ~4 Go RAM libre.
echo Profils    : auth, gateway, observability, qdrant
echo.

if not exist ".env" (
  if exist ".env.example" (
    echo Copie .env.example -^> .env
    copy /Y ".env.example" ".env" >nul
  )
)

REM Force env soutenance pour cette session (sans ecraser .env)
set QDRANT_ENABLED=true
set SPRING_PROFILES_ACTIVE=prod
set VITE_AUTH_ENABLED=true
if not defined AI_BUILD_TARGET set AI_BUILD_TARGET=stub

echo AI_BUILD_TARGET=%AI_BUILD_TARGET%
echo QDRANT_ENABLED=%QDRANT_ENABLED%
echo SPRING_PROFILES_ACTIVE=%SPRING_PROFILES_ACTIVE%
echo VITE_AUTH_ENABLED=%VITE_AUTH_ENABLED%
echo.
echo docker compose --profile auth --profile gateway --profile observability --profile qdrant up -d --build ...
docker compose --profile auth --profile gateway --profile observability --profile qdrant up -d --build
set RC=%ERRORLEVEL%

echo.
if "%RC%"=="0" (
  echo OK — URLs :
  echo   UI          http://localhost:5173
  echo   Gateway     http://localhost:8088
  echo   Keycloak    http://localhost:8180  (admin/admin — user demo/demo)
  echo   Grafana     http://localhost:3000  (admin / voir .env)
  echo   Prometheus  http://localhost:9090
  echo   Qdrant      http://localhost:6333
  echo.
  echo Runbook : docs\demo-runbook.md
) else (
  echo ECHEC — code=%RC%
  echo docker compose ps
)
echo.
pause
exit /b %RC%
