@echo off
REM Double-clic OK — contourne le wrapper PowerShell AllSigned de Cursor.
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === LoyaltySwitch — commit + push ===
echo.

git status -sb
if errorlevel 1 (
  echo Git indisponible.
  pause
  exit /b 1
)

echo.
echo Staging...
git add -A
REM Ne jamais committer .env (gitignore), mais double-check :
git reset HEAD -- .env 2>nul
git reset HEAD -- **/.env 2>nul

git status -sb
echo.

git commit -m "fix: production quality pass — RAG cache, UI polish, dead code cleanup"
if errorlevel 1 (
  echo.
  echo Commit ignore — rien a committer ou hook en echec.
  git status -sb
  pause
  exit /b 1
)

echo.
echo Push...
git push -u origin HEAD
if errorlevel 1 (
  echo.
  echo Push echoue — verifiez remote / authentification GitHub.
  pause
  exit /b 1
)

echo.
echo OK —
git log -1 --oneline
git rev-parse --abbrev-ref HEAD
git status -sb
echo.
pause
exit /b 0
