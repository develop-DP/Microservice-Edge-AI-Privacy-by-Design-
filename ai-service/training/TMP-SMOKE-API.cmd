@echo off
REM Smoke API — chat + incitations (afficher a l'ecran)
setlocal EnableExtensions
cd /d "%~dp0"
set "OUT=%~dp0TMP-SMOKE-RESULTS"
if not exist "%OUT%" mkdir "%OUT%"

echo === [1] AI /health ===
curl.exe -s -w "\nHTTP_CODE:%%{http_code}\n" http://127.0.0.1:8000/health
curl.exe -s http://127.0.0.1:8000/health > "%OUT%\01-health.txt" 2>&1
echo.

echo === [2] AI /generate (peut prendre 1-3 min CPU) ===
curl.exe -s -m 180 -w "\nHTTP_CODE:%%{http_code}\n" -X POST http://127.0.0.1:8000/generate -H "Content-Type: application/json" -d "{\"prompt\":\"SMS fidelite Zero-PII\nLangue: fr\nSecteur:RETAIL\nPoints:600\",\"max_tokens\":28,\"temperature\":0.05}"
curl.exe -s -m 180 -X POST http://127.0.0.1:8000/generate -H "Content-Type: application/json" -d "{\"prompt\":\"SMS fidelite Zero-PII\nLangue: fr\nSecteur:RETAIL\nPoints:600\",\"max_tokens\":28,\"temperature\":0.05}" > "%OUT%\02-generate.txt" 2>&1
echo.

echo === [3] AI /propensity/score ===
curl.exe -s -m 30 -w "\nHTTP_CODE:%%{http_code}\n" -X POST http://127.0.0.1:8000/propensity/score -H "Content-Type: application/json" -d "{\"pointsNorm\":0.6,\"eventType\":\"PAYDAY\",\"languageCode\":\"fr\"}"
curl.exe -s -m 30 -X POST http://127.0.0.1:8000/propensity/score -H "Content-Type: application/json" -d "{\"pointsNorm\":0.6,\"eventType\":\"PAYDAY\",\"languageCode\":\"fr\"}" > "%OUT%\03-propensity.txt" 2>&1
echo.

echo === [4] Backend /api/v1/incentive fastMode (peut prendre plusieurs min) ===
curl.exe -s -m 300 -w "\nHTTP_CODE:%%{http_code}\n" -X POST http://127.0.0.1:8080/api/v1/incentive -H "Content-Type: application/json" -d "{\"userUuid\":\"550e8400-e29b-41d4-a716-446655440000\",\"sourceSector\":\"RETAIL\",\"targetSector\":\"HEALTH\",\"availablePoints\":600,\"languageCode\":\"camfranglais\",\"region\":\"CM\",\"channels\":[\"PUSH\"],\"fastMode\":true,\"skipRag\":true}"
curl.exe -s -m 300 -X POST http://127.0.0.1:8080/api/v1/incentive -H "Content-Type: application/json" -d "{\"userUuid\":\"550e8400-e29b-41d4-a716-446655440000\",\"sourceSector\":\"RETAIL\",\"targetSector\":\"HEALTH\",\"availablePoints\":600,\"languageCode\":\"camfranglais\",\"region\":\"CM\",\"channels\":[\"PUSH\"],\"fastMode\":true,\"skipRag\":true}" > "%OUT%\04-incentive.txt" 2>&1
echo.

echo === [5] AI /v1/chat/completions ===
curl.exe -s -m 300 -w "\nHTTP_CODE:%%{http_code}\n" -X POST http://127.0.0.1:8000/v1/chat/completions -H "Content-Type: application/json" -d "{\"model\":\"loyalty-local-gguf\",\"messages\":[{\"role\":\"user\",\"content\":\"Dis bonjour en une courte phrase Zero-PII pour un SMS fidelite.\"}],\"max_tokens\":40,\"temperature\":0.2}"
curl.exe -s -m 300 -X POST http://127.0.0.1:8000/v1/chat/completions -H "Content-Type: application/json" -d "{\"model\":\"loyalty-local-gguf\",\"messages\":[{\"role\":\"user\",\"content\":\"Dis bonjour en une courte phrase Zero-PII pour un SMS fidelite.\"}],\"max_tokens\":40,\"temperature\":0.2}" > "%OUT%\05-chat.txt" 2>&1
echo.

echo === Fin — copies aussi dans %OUT% ===
echo Relancez ce script si un port refuse la connexion (DEV-HOST doit tourner).
pause
endlocal
