@echo off
REM Raccourci depuis scripts\ — redirige vers le lanceur racine.
cd /d "%~dp0.."
call "%~dp0..\LANCER-PIPELINE.cmd"
exit /b %ERRORLEVEL%
