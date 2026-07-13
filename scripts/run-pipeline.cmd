@echo off
REM Full pipeline runner — writes logs under scripts\_pipeline-logs\
REM Usage from Command Prompt:  scripts\run-pipeline.cmd
setlocal EnableExtensions
set ROOT=%~dp0..
cd /d "%ROOT%"
set LOGDIR=%~dp0_pipeline-logs
if not exist "%LOGDIR%" mkdir "%LOGDIR%"
set LOG=%LOGDIR%\pipeline.log
echo ========== PIPELINE START %DATE% %TIME% ========== > "%LOG%"

echo [1/5] validate-all.cmd ...
call "%~dp0validate-all.cmd" >> "%LOG%" 2>&1
set VAL=%ERRORLEVEL%
echo VALIDATE_EXIT=%VAL%>> "%LOG%"
echo VALIDATE_EXIT=%VAL%

if not "%VAL%"=="0" (
  echo VALIDATION FAILED — see %LOG%
  echo STATUS=validate_failed> "%LOGDIR%\status.txt"
  exit /b 1
)

echo [2/5] docker compose up --build (detached) ...
docker compose up --build -d >> "%LOG%" 2>&1
set DC=%ERRORLEVEL%
echo DOCKER_BASE_EXIT=%DC%>> "%LOG%"
echo DOCKER_BASE_EXIT=%DC%

echo [3/5] waiting for :5173 ...
set /a N=0
:wait5173
curl -fsS -o NUL http://localhost:5173 2>NUL
if not errorlevel 1 goto ready5173
set /a N+=1
if %N% GEQ 60 (
  echo FRONTEND_TIMEOUT>> "%LOG%"
  echo STATUS=frontend_timeout> "%LOGDIR%\status.txt"
  exit /b 2
)
timeout /t 5 /nobreak >NUL
goto wait5173
:ready5173
echo FRONTEND_OK>> "%LOG%"

echo [4/5] curl 3 pages ...
curl -fsS -o "%LOGDIR%\page-incentive.html" http://localhost:5173/ >> "%LOG%" 2>&1
curl -fsS -o "%LOGDIR%\page-chat.html" http://localhost:5173/chat >> "%LOG%" 2>&1
curl -fsS -o "%LOGDIR%\page-benchmark.html" http://localhost:5173/benchmark >> "%LOG%" 2>&1

echo [5/5] observability profile ...
docker compose --profile observability up -d >> "%LOG%" 2>&1
set OBS=%ERRORLEVEL%
echo DOCKER_OBS_EXIT=%OBS%>> "%LOG%"
echo DOCKER_OBS_EXIT=%OBS%

docker compose ps >> "%LOG%" 2>&1
echo STATUS=ok> "%LOGDIR%\status.txt"
echo ALL DONE — log: %LOG%
exit /b 0
