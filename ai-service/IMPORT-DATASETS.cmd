@echo off
REM Import offline des documents (RAG / langues / catalogue / clients / guardrails)
REM A lancer depuis cmd.exe (contourne la policy PowerShell AllSigned).
REM Usage : IMPORT-DATASETS.cmd            (import complet)
REM         IMPORT-DATASETS.cmd --inspect  (dry-run : structure detectee)
REM         IMPORT-DATASETS.cmd --only clients,guardrails
REM         IMPORT-DATASETS.cmd --input-dir "%USERPROFILE%\Downloads"
setlocal EnableExtensions
cd /d "%~dp0"

REM Interpreteur : venv d'entrainement si present, sinon python global
set "PY=python"
if exist "training\.venv-train\Scripts\python.exe" set "PY=training\.venv-train\Scripts\python.exe"

echo === Dependances import (openpyxl / pandas / pyarrow) ===
"%PY%" -m pip install --disable-pip-version-check --quiet openpyxl pandas pyarrow
if errorlevel 1 (
  echo AVERTISSEMENT : installation des dependances echouee.
  echo Reessayez : "%PY%" -m pip install openpyxl pandas pyarrow
)

echo.
echo === Module d'import ===
echo Depot prioritaire : imports\incoming\   ^| secours : %%USERPROFILE%%\Downloads
"%PY%" -m training.import_module %*
set "RC=%ERRORLEVEL%"

echo.
if "%RC%"=="0" (
  echo Termine. Artefacts : imports\outputs\  ^(resume : import_summary.json^)
) else (
  echo ECHEC ^(code %RC%^). Verifiez que les fichiers sont dans imports\incoming\ ou Downloads.
)
echo.
pause
endlocal
