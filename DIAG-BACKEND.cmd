@echo off
REM ============================================================================
REM  LoyaltySwitch Edge-AI - Diagnostic & verification backend (500 endpoints)
REM  Double-cliquer ce fichier (cmd.exe) : contourne la GPO AllSigned qui bloque
REM  le shell PowerShell integre de Cursor (voir docs/shell-windows.md).
REM
REM  Ce script :
REM    1. capture l'etat + les logs backend AVANT (recherche d'exceptions OTel),
REM    2. recree le conteneur backend avec la nouvelle env (MANAGEMENT_TRACING_ENABLED),
REM    3. re-teste les 3 endpoints + /actuator/health APRES,
REM    4. ecrit tout dans backend-fix-report.txt (a partager si besoin).
REM ============================================================================
setlocal
cd /d "%~dp0"
set OUT=backend-fix-report.txt

echo LoyaltySwitch - rapport diagnostic/verification backend > "%OUT%"
echo Date: %DATE% %TIME% >> "%OUT%"
echo. >> "%OUT%"

echo [1/6] docker compose ps
echo ===== [1/6] docker compose ps ===== >> "%OUT%"
docker compose ps >> "%OUT%" 2>&1
echo. >> "%OUT%"

echo [2/6] Logs backend AVANT recreation (chercher NoSuchMethodError / NoClassDefFoundError / otel)
echo ===== [2/6] Logs backend AVANT recreation ===== >> "%OUT%"
docker logs --since 20m loyalty_backend >> "%OUT%" 2>&1
echo. >> "%OUT%"

echo [3/6] Recreation backend avec la nouvelle env (applique docker-compose.yml modifie)
echo ===== [3/6] docker compose up -d --no-deps --no-build backend ===== >> "%OUT%"
docker compose up -d --no-deps --no-build backend >> "%OUT%" 2>&1
echo. >> "%OUT%"

echo     Attente demarrage backend (jusqu'a ~60s)...
set /a tries=0
:waithealth
set /a tries+=1
timeout /t 5 /nobreak > nul
for /f "delims=" %%H in ('curl -s -o nul -w "%%{http_code}" http://localhost:8080/actuator/health 2^>nul') do set CODE=%%H
if "%CODE%"=="200" goto healthok
if %tries% GEQ 12 goto healthko
echo     ... tentative %tries%/12 (http=%CODE%)
goto waithealth
:healthok
echo     Backend UP (actuator/health=200)
goto aftwait
:healthko
echo     Backend PAS encore UP apres 60s (dernier http=%CODE%) - voir logs
:aftwait

echo [4/6] Logs backend APRES recreation
echo ===== [4/6] Logs backend APRES recreation ===== >> "%OUT%"
docker logs --since 2m loyalty_backend >> "%OUT%" 2>&1
echo. >> "%OUT%"

echo [5/6] Sante actuator
echo ===== [5/6] GET /actuator/health ===== >> "%OUT%"
curl -i -s http://localhost:8080/actuator/health >> "%OUT%" 2>&1
echo. >> "%OUT%"

echo [6/6] Endpoints applicatifs (direct backend, bypass nginx)
echo ===== [6/6] Endpoints applicatifs ===== >> "%OUT%"
echo --- GET /api/v1/config/scoring --- >> "%OUT%"
curl -i -s http://localhost:8080/api/v1/config/scoring >> "%OUT%" 2>&1
echo. >> "%OUT%"
echo --- GET /api/v1/cultural-events?activeOnly=true^&region=CM --- >> "%OUT%"
curl -i -s "http://localhost:8080/api/v1/cultural-events?activeOnly=true&region=CM" >> "%OUT%" 2>&1
echo. >> "%OUT%"
echo --- POST /api/v1/incentive --- >> "%OUT%"
curl -i -s -X POST http://localhost:8080/api/v1/incentive -H "Content-Type: application/json" -d "{\"userUuid\":\"123e4567-e89b-12d3-a456-426614174000\",\"sourceSector\":\"RETAIL\",\"targetSector\":\"RETAIL\",\"availablePoints\":120,\"languageCode\":\"fr\",\"region\":\"CM\"}" >> "%OUT%" 2>&1
echo. >> "%OUT%"
echo --- via nginx (loyalty_frontend :5173) GET /api/v1/config/scoring --- >> "%OUT%"
curl -i -s http://localhost:5173/api/v1/config/scoring >> "%OUT%" 2>&1
echo. >> "%OUT%"

echo [7/7] AI-service (Membre C) - explique le reset sur /health (nginx -^> ai-service:8000/health)
echo ===== [7/7] AI-service health (cause du reset /health) ===== >> "%OUT%"
echo --- docker logs ai-service (30 dernieres lignes) --- >> "%OUT%"
docker logs --tail 30 loyalty_ai >> "%OUT%" 2>&1
echo. >> "%OUT%"
echo --- direct GET http://localhost:8000/health --- >> "%OUT%"
curl -i -s http://localhost:8000/health >> "%OUT%" 2>&1
echo. >> "%OUT%"
echo --- via nginx GET http://localhost:5173/health --- >> "%OUT%"
curl -i -s http://localhost:5173/health >> "%OUT%" 2>&1
echo. >> "%OUT%"

echo.
echo ==========================================================================
echo  Termine. Rapport complet : %CD%\%OUT%
echo  (Ouvrir le fichier ou le partager pour analyse.)
echo ==========================================================================
echo.
pause
endlocal
