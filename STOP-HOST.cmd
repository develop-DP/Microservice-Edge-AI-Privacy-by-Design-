@echo off
REM Arret DEV-HOST (process hote + Qdrant hote + infra Docker)
REM Usage : STOP-HOST.cmd
setlocal EnableExtensions
cd /d "%~dp0"

where bash >nul 2>&1
if not errorlevel 1 (
  bash scripts/demo-host.sh stop
  goto :free_ports
)

where wsl >nul 2>&1
if not errorlevel 1 (
  wsl -e bash scripts/demo-host.sh stop
  goto :free_ports
)

echo bash/WSL introuvable — tentative liberation ports Windows...

:free_ports
REM Liberer ports courants si un vieux python/java reste orphelin
for %%P in (8000 8080 5173 6333) do (
  for /f "tokens=5" %%A in ('netstat -ano ^| findstr ":%%P " ^| findstr LISTENING 2^>nul') do (
    echo kill PID %%A sur port %%P
    taskkill /F /PID %%A >nul 2>&1
  )
)
echo stopped
exit /b 0
