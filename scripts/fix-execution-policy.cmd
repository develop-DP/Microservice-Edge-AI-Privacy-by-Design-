@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force; Get-ExecutionPolicy -List"
echo.
echo CurrentUser devrait etre RemoteSigned. Relancez un terminal Cursor puis testez: echo ok
pause
