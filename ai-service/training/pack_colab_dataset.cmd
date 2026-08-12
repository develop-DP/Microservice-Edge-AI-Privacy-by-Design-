@echo off
REM Prepare zip of ChatML datasets for Google Colab upload
setlocal EnableExtensions
cd /d "%~dp0"

set "PY="
if defined PYTHON set "PY=%PYTHON%"
if not defined PY if exist "..\.venv\Scripts\python.exe" set "PY=..\.venv\Scripts\python.exe"
if not defined PY if exist "..\..\venv312\Scripts\python.exe" set "PY=..\..\venv312\Scripts\python.exe"
if not defined PY (
  where py >nul 2>&1 && for /f "delims=" %%P in ('py -3.12 -c "import sys; print(sys.executable)" 2^>nul') do set "PY=%%P"
)
if not defined PY set "PY=python"

if not exist "dataset\loyalty_sms_zeropii.jsonl" (
  echo Dataset manquant — build_dataset.py...
  "%PY%" build_dataset.py --no-parquet
  if errorlevel 1 exit /b 1
)

set "OUT=%~dp0colab_dataset_edgeia.zip"
if exist "%OUT%" del /f /q "%OUT%"

powershell -NoProfile -Command ^
  "Compress-Archive -Path 'dataset\loyalty_sms_zeropii.jsonl','dataset\loyalty_sms_zeropii_val.jsonl' -DestinationPath '%OUT%' -Force"
if errorlevel 1 (
  echo Fallback tar...
  tar -a -cf "%OUT%" -C dataset loyalty_sms_zeropii.jsonl loyalty_sms_zeropii_val.jsonl
)

if not exist "%OUT%" (
  echo ECHEC zip
  exit /b 1
)

echo OK — %OUT%
echo Uploadez ce zip dans Colab ^(notebook EdgeIA_QLoRA_Colab.ipynb^)
endlocal
exit /b 0
