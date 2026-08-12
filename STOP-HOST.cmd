@echo off
REM Arret DEV-HOST (process hote + infra Docker postgres/redis)
setlocal EnableExtensions
cd /d "%~dp0"
if exist scripts\demo-host.sh (
  where bash >nul 2>&1 && bash scripts/demo-host.sh stop && exit /b %ERRORLEVEL%
  where wsl >nul 2>&1 && wsl -e bash scripts/demo-host.sh stop && exit /b %ERRORLEVEL%
)
echo Lancez : bash scripts/demo-host.sh stop
exit /b 1
