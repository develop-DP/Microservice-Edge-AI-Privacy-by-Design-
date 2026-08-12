@echo off
REM Telecharge Qwen2.5-7B Q4_K_M (~4-5 Go) dans ai-service\models
REM Usage : DOWNLOAD-GGUF.cmd   (cmd.exe — pas PowerShell Cursor)
setlocal EnableExtensions
cd /d "%~dp0"

set "TARGET=ai-service\models\Qwen2.5-7B-Instruct-Q4_K_M.gguf"

if exist "%TARGET%" (
  echo Deja present : %TARGET%
  dir "%TARGET%"
  exit /b 0
)

where python >nul 2>&1 || (
  echo ERREUR : python introuvable
  echo Installez Python 3 puis : pip install -U "huggingface_hub[cli]"
  exit /b 1
)

if not exist "ai-service\models" mkdir "ai-service\models"

echo === Installation huggingface_hub ===
python -m pip install -U "huggingface_hub[cli]"
if errorlevel 1 exit /b 1

echo === Telechargement Qwen2.5-7B-Instruct-Q4_K_M.gguf (~4-5 Go) ===
python -c "from huggingface_hub import hf_hub_download; hf_hub_download(repo_id='bartowski/Qwen2.5-7B-Instruct-GGUF', filename='Qwen2.5-7B-Instruct-Q4_K_M.gguf', local_dir=r'ai-service/models')"
if errorlevel 1 (
  echo ECHEC telechargement
  exit /b 1
)

if exist "%TARGET%" (
  echo OK : %TARGET%
  dir "%TARGET%"
  echo Ensuite : DEMO-REAL.cmd
  exit /b 0
)

echo ERREUR : fichier absent apres download
exit /b 1
