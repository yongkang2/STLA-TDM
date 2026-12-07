@echo off
rem Double-click to build the current source, update the desktop app, and start it.
set "INSTALLER=%~dp0install-desktop.ps1"
if not exist "%INSTALLER%" set "INSTALLER=%~dp0scripts\install-desktop.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%INSTALLER%"
if errorlevel 1 (
    echo STLA-TDM could not be updated. See %TEMP%\STLA-TDM-install.log and .log.err.
    pause
    exit /b 1
)
