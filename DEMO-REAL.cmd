@echo off
REM Demo reelle GGUF + Qdrant (JWT off) — a lancer depuis cmd.exe
REM Usage : DEMO-REAL.cmd   depuis la racine edgeIA
setlocal EnableExtensions
cd /d "%~dp0"

where docker >nul 2>&1 || (
  echo ERREUR : docker introuvable — demarrez Docker Desktop
  exit /b 1
)
docker info >nul 2>&1 || (
  echo ERREUR : Docker Desktop n'est pas demarre
  exit /b 1
)

if not exist ".env" copy /Y ".env.example" ".env" >nul

set "GGUF=ai-service\models\Qwen2.5-7B-Instruct-Q4_K_M.gguf"
set "LORA=ai-service\models\loyalty-lora-Q4_K_M.gguf"

if exist "%GGUF%" goto have_model
if exist "%LORA%" goto have_model

echo === Telechargement GGUF ~4-5 Go ===
call "%~dp0DOWNLOAD-GGUF.cmd"
if errorlevel 1 (
  echo Tentative via Git Bash...
  where bash >nul 2>&1 && bash "./scripts/download-gguf.sh"
)
if not exist "%GGUF%" if not exist "%LORA%" (
  echo ERREUR : GGUF toujours absent — lancez DOWNLOAD-GGUF.cmd
  exit /b 1
)

:have_model
echo === Stack real : GGUF + Qdrant ===
set AI_BUILD_TARGET=gguf
set QDRANT_ENABLED=true
set STUB_MODE_FORCE=false
set SPRING_PROFILES_ACTIVE=dev
set VITE_AUTH_ENABLED=false

where bash >nul 2>&1 && (
  bash "./scripts/demo.sh" real
) || (
  docker compose --profile qdrant up -d --build
)

echo.
echo Attendez le chargement GGUF (plusieurs minutes), puis :
echo   curl -s http://localhost:8000/health
echo Attendu : stub_mode=false , model_loaded=true , qdrant_connected=true , rag_backend=qdrant
echo UI : http://localhost:5173
endlocal
