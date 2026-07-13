@echo off
REM One-shot: unblock CurrentUser PowerShell policy then run full pipeline.
REM Double-click this file OR run from Command Prompt.
reg add "HKCU\Software\Microsoft\PowerShell\1\ShellIds\Microsoft.PowerShell" /v ExecutionPolicy /t REG_SZ /d RemoteSigned /f >nul 2>&1
cd /d "%~dp0.."
call "%~dp0run-pipeline.cmd"
pause
