@echo off
cd /d "%~dp0"
python -m pip install -r requirements.txt
python -m pytest -q
exit /b %ERRORLEVEL%
