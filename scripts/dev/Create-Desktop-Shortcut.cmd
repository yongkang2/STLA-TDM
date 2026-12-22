@echo off
setlocal
set "STLA_TDM_SHORTCUT_ROOT=%~dp0..\.."
powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference = 'Stop'; $root = [IO.Path]::GetFullPath($env:STLA_TDM_SHORTCUT_ROOT); $shell = New-Object -ComObject WScript.Shell; $name = 'STLA-TDM ' + [char]0x5F00 + [char]0x53D1 + [char]0x7248 + '.lnk'; $link = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) $name)); $link.TargetPath = Join-Path $root 'Start.cmd'; $link.WorkingDirectory = $root; $link.IconLocation = (Join-Path $root 'server\STLA-TDM.ico') + ',0'; $link.Description = 'Open the STLA-TDM development preview'; $link.Save()"
if errorlevel 1 (
    echo Could not create the STLA-TDM development shortcut.
    pause
    exit /b 1
)
echo STLA-TDM development shortcut created.
