@echo off
REM Validation monorepo — a lancer dans Command Prompt (pas PowerShell / pas agent Cursor).
REM Usage:  cmd.exe /c scripts\validate-all.cmd
REM Racine double-clic : RELANCER-VALIDATE.cmd / VALIDATE-ONLY.cmd (log + status)
REM Pas de docker ici — utiliser DEMO-STACK.cmd / START-STACK.cmd
REM Skip verify Maven long : set SKIP_VERIFY=1

setlocal EnableExtensions
set ROOT=%~dp0..
cd /d "%ROOT%"
set FAIL=0

echo ========== 1. Shell + listing racine ==========
echo ok
dir /b
echo.

echo ========== 2. Cleanup miroirs legacy ==========
call "%~dp0cleanup-legacy.cmd"
if errorlevel 1 set FAIL=1
echo.

echo ========== 3. Frontend — npm install + npm test ==========
cd /d "%ROOT%\frontend"
call npm install
if errorlevel 1 (
  echo FAIL frontend npm install
  set FAIL=1
) else (
  call npm test
  if errorlevel 1 (
    echo FAIL frontend npm test
    set FAIL=1
  ) else (
    echo OK frontend tests
  )
)
echo.

echo ========== 4. AI service — pip + pytest ==========
cd /d "%ROOT%\ai-service"
if not exist ".venv\Scripts\python.exe" (
  python -m venv .venv
)
call ".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
  echo FAIL ai-service pip install
  set FAIL=1
) else (
  call ".venv\Scripts\python.exe" -m pytest -q
  if errorlevel 1 (
    echo FAIL ai-service pytest
    set FAIL=1
  ) else (
    echo OK ai-service tests
  )
)
echo.

echo ========== 5. Backend — mvn compile ==========
cd /d "%ROOT%\backend-service"
where mvn >nul 2>&1
if errorlevel 1 (
  echo SKIP mvn — Maven introuvable dans PATH
  set FAIL=1
) else (
  call mvn -B -DskipTests compile
  if errorlevel 1 (
    echo FAIL backend compile
    set FAIL=1
  ) else (
    echo OK backend compile
    echo.
    echo ========== 5b. Backend — mvn verify (optionnel, long) ==========
    if /I "%SKIP_VERIFY%"=="1" (
      echo SKIP verify — SKIP_VERIFY=1
    ) else (
      call mvn -B verify
      if errorlevel 1 (
        echo FAIL backend verify
        set FAIL=1
      ) else (
        echo OK backend verify
      )
    )
  )
)
echo.

cd /d "%ROOT%"
echo ========== RESUME ==========
if "%FAIL%"=="0" (
  echo ALL CHECKS PASSED
  exit /b 0
) else (
  echo SOME CHECKS FAILED — relire la sortie ci-dessus
  exit /b 1
)
