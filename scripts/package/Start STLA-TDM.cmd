@echo off
rem Starts STLA-TDM and opens it in the default browser. The window shows the service's messages; close it to stop the program.
cd /d "%~dp0"
StlaTdm.Api.exe
if errorlevel 1 (
  echo.
  echo STLA-TDM did not start normally. The message above says why.
  pause
)
