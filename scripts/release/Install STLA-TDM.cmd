@echo off
rem Install the executable from the release package.
set "INSTALLER=%~dp0install-desktop.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%INSTALLER%"
if errorlevel 1 (
    echo STLA-TDM could not be updated. See %TEMP%\STLA-TDM-install.log and .log.err.
    pause
    exit /b 1
)
