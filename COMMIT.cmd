@echo off
REM Commit racine — lancer dans cmd.exe depuis edgeIA (hors Cursor si GPO AllSigned)
cd /d "%~dp0"

echo === Status ===
git status
echo.

echo === Staging (sans secrets / target / node_modules) ===
git add frontend/
git add backend-service/src/
git add backend-service/pom.xml
git add ai-service/
git add docs/
git add scripts/
git add DEMO-REAL.cmd DOWNLOAD-GGUF.cmd COMMIT.cmd SUITE.cmd DEV-LOCAL.cmd GENERATE-LIVRABLES.cmd
git add .env.example
git add README.md
git add docker-compose.yml
git add .gitignore
REM Ne PAS ajouter .env, target/, node_modules/, *.gguf, jacoco.exec

git status
echo.

git commit -m "feat: console Edge-AI 8 modules, CRUD culturel, guardrails et demo GGUF/Qdrant"

if errorlevel 1 (
  echo ECHEC commit — verifiez le message / hooks
  pause
  exit /b 1
)

echo.
git status
echo.
echo OK. Push si besoin : git push -u origin HEAD
pause
