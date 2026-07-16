@echo off
REM Dry-run du module d'import : imprime la structure detectee (zip/xlsx),
REM les feuilles, entetes et colonnes auto-detectees. N'ECRIT AUCUN artefact.
REM A lancer depuis cmd.exe (double-clic OK).
setlocal EnableExtensions
cd /d "%~dp0"

set "PY=python"
if exist "training\.venv-train\Scripts\python.exe" set "PY=training\.venv-train\Scripts\python.exe"

echo === Dependances import (openpyxl / pandas) ===
"%PY%" -m pip install --disable-pip-version-check --quiet openpyxl pandas
echo.
echo === Inspection (dry-run) ===
"%PY%" -m training.import_module --inspect %*
echo.
pause
endlocal
