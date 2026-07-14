@echo off
REM Alias clair : validation tests uniquement (pas docker compose).
REM Equivalent de RELANCER-VALIDATE.cmd
setlocal EnableExtensions
cd /d "%~dp0"
call "%~dp0RELANCER-VALIDATE.cmd"
exit /b %ERRORLEVEL%
