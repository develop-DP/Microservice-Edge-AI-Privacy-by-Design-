@echo off
REM Alias leger : docker compose core uniquement (meme stack que DEMO-STACK, messages minimaux).
setlocal EnableExtensions
cd /d "%~dp0"

if not exist ".env" (
  if exist ".env.example" (
    copy /Y ".env.example" ".env" >nul
  )
)

docker compose up -d --build
exit /b %ERRORLEVEL%
