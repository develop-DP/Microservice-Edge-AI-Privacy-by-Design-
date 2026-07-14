@echo off
REM Telecharge le GGUF documente (Qwen2.5-7B Q4_K_M) dans ai-service\models
REM ~4–5 Go — necessite disque + reseau. Ne pas lancer depuis l'agent Cursor.
setlocal EnableExtensions
cd /d "%~dp0.."

set MODEL_DIR=%CD%\ai-service\models
set MODEL_FILE=Qwen2.5-7B-Instruct-Q4_K_M.gguf
set REPO=bartowski/Qwen2.5-7B-Instruct-GGUF
set TARGET=%MODEL_DIR%\%MODEL_FILE%

echo.
echo ========================================
echo   edgeIA — download GGUF
echo ========================================
echo.
echo Destination : %TARGET%
echo Repo HF     : %REPO%
echo Fichier     : %MODEL_FILE%
echo Taille approx. : 4–5 Go
echo.

if exist "%TARGET%" (
  echo Fichier deja present — rien a telecharger.
  dir "%TARGET%"
  echo.
  echo Ensuite : set AI_BUILD_TARGET=gguf puis DEMO-STACK.cmd ou DEMO-SOUTENANCE.cmd
  pause
  exit /b 0
)

if not exist "%MODEL_DIR%" mkdir "%MODEL_DIR%"

where python >nul 2>&1
if errorlevel 1 (
  echo.
  echo ECHEC : python introuvable dans PATH.
  echo.
  goto :MANUAL
)

echo Installation / maj huggingface_hub...
python -m pip install -U "huggingface_hub[cli]"
if errorlevel 1 (
  echo pip install a echoue.
  goto :MANUAL
)

echo Telechargement ^(peut durer longtemps^)...
python -c "from huggingface_hub import hf_hub_download; hf_hub_download(repo_id=r'%REPO%', filename=r'%MODEL_FILE%', local_dir=r'%MODEL_DIR%')"
set RC=%ERRORLEVEL%

if not "%RC%"=="0" (
  where huggingface-cli >nul 2>&1
  if not errorlevel 1 (
    echo Fallback huggingface-cli...
    huggingface-cli download %REPO% %MODEL_FILE% --local-dir "%MODEL_DIR%"
    set RC=%ERRORLEVEL%
  )
)

echo.
if exist "%TARGET%" (
  echo OK — modele present :
  dir "%TARGET%"
  echo.
  echo Checksum : verifier sur la page HF du repo ^(SHA256^) apres telechargement.
  echo Doc     : ai-service\models\README.md
  echo Build   : set AI_BUILD_TARGET=gguf
  echo Health  : curl -s http://localhost:8000/health  ^(stub_mode=false attendu^)
  pause
  exit /b 0
)

echo Telechargement incomplet ^(code=%RC%^).
goto :MANUAL

:MANUAL
echo.
echo === Etapes manuelles ===
echo 1. pip install -U "huggingface_hub[cli]"
echo 2. huggingface-cli download %REPO% %MODEL_FILE% --local-dir ai-service\models
echo 3. Verifier la taille du fichier ~4–5 Go et le SHA256 sur Hugging Face
echo 4. set AI_BUILD_TARGET=gguf
echo 5. Double-clic DEMO-STACK.cmd ^(ou DEMO-SOUTENANCE.cmd^)
echo.
echo Sans GGUF, la demo stub reste valide ^(stub_mode=true^) — voir docs\demo-runbook.md
echo.
pause
exit /b 1
