@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\dev\run-source.ps1" %*
if errorlevel 1 (
    if "%~1"=="" pause
    exit /b 1
)
