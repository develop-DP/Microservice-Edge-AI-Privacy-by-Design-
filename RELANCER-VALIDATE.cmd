@echo off
REM Double-clic OK — validation seule (pas Docker).
REM Ecrit un statut clair dans scripts\_pipeline-logs\validate-status.txt
setlocal EnableExtensions
cd /d "%~dp0"

set LOGDIR=%~dp0scripts\_pipeline-logs
if not exist "%LOGDIR%" mkdir "%LOGDIR%"
set STATUS=%LOGDIR%\validate-status.txt
set LOG=%LOGDIR%\validate.log

echo.
echo ========================================
echo   edgeIA — RELANCER-VALIDATE
echo ========================================
echo.
echo Repo   : %CD%
echo Log    : %LOG%
echo Status : %STATUS%
echo.
echo Lancement validate-all (peut prendre plusieurs minutes)...
echo.

> "%STATUS%" echo STARTED %DATE% %TIME%
> "%LOG%" echo ========== VALIDATE START %DATE% %TIME% ==========

call "%~dp0scripts\validate-all.cmd" >> "%LOG%" 2>&1
set RC=%ERRORLEVEL%

echo.
>> "%LOG%" echo ========== VALIDATE END exit=%RC% %DATE% %TIME% ==========

if "%RC%"=="0" (
  > "%STATUS%" echo OK %DATE% %TIME%
  echo OK — ALL CHECKS PASSED
  echo Detail : %LOG%
) else (
  > "%STATUS%" echo FAIL exit=%RC% %DATE% %TIME%
  echo ECHEC — code=%RC%
  echo Relire : %LOG%
  echo.
  echo Astuces :
  echo   - set SKIP_VERIFY=1 puis relancer si Maven verify est trop long
  echo   - Docker separe : DEMO-STACK.cmd ou START-STACK.cmd
)
echo.
pause
exit /b %RC%
