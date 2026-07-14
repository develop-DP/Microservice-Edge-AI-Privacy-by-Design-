@echo off
REM Cleanup legacy mirrors (si presents) — a lancer hors Cursor si ExecutionPolicy bloque.
REM Usage: double-clic ou :  cmd.exe /c scripts\cleanup-legacy.cmd
REM IMPORTANT: n'utilise pas de commentaires # (interpretes comme commandes en .cmd)

setlocal EnableExtensions
set ROOT=%~dp0..
echo Cleaning under %ROOT%
if exist "%ROOT%\edgeAI\" (
  echo Removing %ROOT%\edgeAI
  rmdir /s /q "%ROOT%\edgeAI"
) else (
  echo No root edgeAI\ folder
)
if exist "%ROOT%\backend\" (
  echo Removing %ROOT%\backend
  rmdir /s /q "%ROOT%\backend"
) else (
  echo No root backend\ folder
)
echo Done.
dir /b /ad "%ROOT%"
exit /b 0
