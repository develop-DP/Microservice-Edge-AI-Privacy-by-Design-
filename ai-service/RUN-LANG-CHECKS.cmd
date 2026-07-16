@echo off
cd /d "%~dp0"
echo === pip install pytest pyarrow ===
python -m pip install pytest pyarrow
if errorlevel 1 exit /b 1
echo.
echo === pytest ===
python -m pytest -q tests\test_guardrails.py tests\test_language_style.py tests\test_training_dataset.py
echo.
echo === build_dataset ===
python training\build_dataset.py
echo.
pause
