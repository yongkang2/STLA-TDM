@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\dev\run-source.ps1" -Stop %*
set "STOP_RESULT=%ERRORLEVEL%"
if "%~1"=="" pause
exit /b %STOP_RESULT%
