@echo off
REM Smoke incentive mode rapide (few-shot, sans GGUF) — attendu < 5s
REM Relancer le backend apres compile pour prendre le chemin few-shot.
setlocal EnableExtensions
cd /d "%~dp0.."

echo === Backend health ===
curl.exe -s -m 5 -o NUL -w "HTTP %%{http_code}\n" http://127.0.0.1:8080/actuator/health 2>nul
if errorlevel 1 (
  echo Backend down — relancez EdgeIA-Backend puis reessayez
  exit /b 1
)

echo === POST /api/v1/incentive fastMode=true ===
set "OUT=%TEMP%\edgeia-fast-incentive.json"
curl.exe -s -m 30 -o "%OUT%" -w "HTTP_CODE:%%{http_code} TIME_S:%%{time_total}\n" ^
  -X POST http://127.0.0.1:8080/api/v1/incentive ^
  -H "Content-Type: application/json" ^
  -d "{\"userUuid\":\"550e8400-e29b-41d4-a716-446655440000\",\"sourceSector\":\"RETAIL\",\"targetSector\":\"HEALTH\",\"availablePoints\":600,\"languageCode\":\"camfranglais\",\"region\":\"CM\",\"channels\":[\"PUSH\"],\"fastMode\":true,\"skipRag\":true}"

echo.
type "%OUT%" 2>nul
echo.
echo Attendu : HTTP 200, processingTimeMs ^< 5000, messageTemplate Zero-PII
echo Si TIME_S ^> 30 ou 503 : backend pas recompile / GGUF encore sur le chemin
echo Voir docs\runbook-jury.md
endlocal
exit /b 0
