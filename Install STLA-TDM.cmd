@echo off
rem Double-click to put STLA-TDM on the desktop. The window hides at once; a message box reports the result.
set "INSTALLER=%~dp0install-desktop.ps1"
if not exist "%INSTALLER%" set "INSTALLER=%~dp0scripts\install-desktop.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%INSTALLER%"