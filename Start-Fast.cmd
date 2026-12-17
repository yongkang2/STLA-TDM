@echo off
call "%~dp0Start.cmd" -Fast %*
if errorlevel 1 (
    if "%~1"=="" pause
    exit /b 1
)
