@echo off
cd /d "%~dp0"
echo === Install deps (pytest + runtime) ===
python -m pip install -r requirements.txt
if errorlevel 1 exit /b 1
echo.
echo === Propensity tests ===
python -m pytest -q tests\test_propensity.py
exit /b %ERRORLEVEL%
