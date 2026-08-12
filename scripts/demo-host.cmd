@echo off
REM Alias Windows pour scripts\demo-host.sh
REM Usage (cmd.exe) :
REM   scripts\demo-host.cmd qdrant
REM Preferable : DEV-HOST.cmd qdrant  (racine projet)
cd /d "%~dp0.."
call "%~dp0..\DEV-HOST.cmd" %*
