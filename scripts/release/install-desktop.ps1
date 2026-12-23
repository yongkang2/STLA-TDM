<#
.SYNOPSIS
  Puts STLA-TDM on the desktop: copies STLA-TDM.exe to a permanent per-user folder and creates the STLA-TDM desktop shortcut.

.DESCRIPTION
  Started by "Install STLA-TDM.cmd" without a console window. In a release ZIP it installs the STLA-TDM.exe next to it.
  In the repository it first builds the executable from the current source with scripts\release\publish.ps1 (.NET 10 SDK and
  Node.js 24 required). Progress shows as a tray icon; the result shows as a message box. The build log is written to
  %TEMP%\STLA-TDM-install.log.

.PARAMETER InstallDir
  Permanent folder for the executable. Default %LOCALAPPDATA%\Programs\STLA-TDM.

.PARAMETER Quiet
  No tray icon or message boxes, and do not start the program; errors are thrown instead.
#>
[CmdletBinding()]
param(
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\STLA-TDM'),
    [switch]$Quiet
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

$title = 'STLA-TDM'
$log = Join-Path ([IO.Path]::GetTempPath()) 'STLA-TDM-install.log'
$tray = $null

function Show-Message([string]$text, [string]$icon = 'Information', [string]$buttons = 'OK') {
    if ($Quiet) { return 'OK' }
    return [string][Windows.Forms.MessageBox]::Show($text, $title, $buttons, $icon)
}

function Find-Package {
    $packaged = Join-Path $PSScriptRoot 'STLA-TDM.exe'
    if (Test-Path -LiteralPath $packaged) { return $packaged }

    $publish = Join-Path $PSScriptRoot 'publish.ps1'
    if (-not (Test-Path -LiteralPath $publish)) { throw "STLA-TDM.exe was not found next to this installer: $PSScriptRoot" }

    $dotnetCandidates = @()
    $localDotnet = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Microsoft\dotnet\dotnet.exe'
    if (Test-Path -LiteralPath $localDotnet) { $dotnetCandidates += $localDotnet }
    $dotnetCandidates += @(where.exe dotnet 2>$null)
    $dotnetExe = $null
    foreach ($candidate in ($dotnetCandidates | Select-Object -Unique)) {
        if (-not (Test-Path -LiteralPath $candidate)) { continue }
        $sdks = @(& $candidate --list-sdks 2>$null)
        if ($LASTEXITCODE -eq 0 -and @($sdks | Where-Object { $_ -match '^\s*10\.' }).Count -gt 0) {
            $dotnetExe = $candidate
            break
        }
    }
    if (-not $dotnetExe) {
        throw "The .NET 10 SDK was not found. Install the .NET 10 SDK (not just the runtime), then run this file again.`n找不到 .NET 10 SDK。请安装 .NET 10 SDK（仅运行时不够），再重新双击此文件。"
    }
    $env:PATH = "$(Split-Path -Parent $dotnetExe);$env:PATH"
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        throw "Node.js 24 and npm were not found. Install Node.js 24, then run this file again.`n找不到 Node.js 24 和 npm。请安装 Node.js 24，再重新双击此文件。"
    }
    $nodeVersion = (& node.exe --version 2>$null).Trim()
    if ($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^v24\.') {
        throw "Node.js 24 is required; found '$nodeVersion'.`n需要 Node.js 24；当前检测到 '$nodeVersion'。"
    }
    if (-not $Quiet) {
        $script:tray = New-Object Windows.Forms.NotifyIcon
        $iconPath = Join-Path $PSScriptRoot '..\..\server\STLA-TDM.ico'
        if (Test-Path -LiteralPath $iconPath) {
            $script:tray.Icon = New-Object Drawing.Icon -ArgumentList $iconPath
        }
        else {
            $script:tray.Icon = [Drawing.SystemIcons]::Application
        }
        $script:tray.Text = 'STLA-TDM: building / 正在生成'
        $script:tray.Visible = $true
        $script:tray.ShowBalloonTip(10000, $title, "Building STLA-TDM from source. This takes a few minutes.`n正在从源码生成 STLA-TDM，需要几分钟。", 'Info')
    }
    $process = Start-Process -FilePath (Get-Process -Id $PID).Path -PassThru -WindowStyle Hidden `
        -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$publish`"") `
        -RedirectStandardOutput $log -RedirectStandardError "$log.err"
    $null = $process.Handle
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) { throw "The build failed with exit code $($process.ExitCode). See the log files." }
    $built = Join-Path $PSScriptRoot '..\..\artifacts\release\STLA-TDM.exe'
    if (-not (Test-Path -LiteralPath $built)) { throw "The build did not produce artifacts\release\STLA-TDM.exe." }
    return (Resolve-Path -LiteralPath $built).Path
}

function Stop-Running([string]$target) {
    # Stop any STLA-TDM executable running in the current Windows session so the upgraded copy can acquire the profile lock.
    $sessionId = (Get-Process -Id $PID).SessionId
    $running = @(Get-Process -ErrorAction SilentlyContinue |
        Where-Object {
            $_.SessionId -eq $sessionId -and
            $_.ProcessName -like 'STLA-TDM*'
        })
    if ($running.Count -eq 0) { return $true }
    if ($Quiet) { throw "STLA-TDM is running (PID: $(($running.Id) -join ', '))." }
    $answer = Show-Message ("STLA-TDM is running. Finish any uploads or downloads, then choose OK to close it and continue.`n" +
        "STLA-TDM 正在运行。请先完成上传或下载，然后点击「确定」关闭它并继续安装。") 'Warning' 'OKCancel'
    if ($answer -ne 'OK') { return $false }
    foreach ($process in $running) {
        if (-not $process.HasExited) {
            Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
            $process.WaitForExit(15000) | Out-Null
        }
    }
    return $true
}

$mutex = New-Object Threading.Mutex($false, 'Local\STLA-TDM-install')
if (-not $mutex.WaitOne(0)) {
    Show-Message "The STLA-TDM installer is already running.`nSTLA-TDM 安装程序已在运行。" | Out-Null
    exit 1
}
try {
    $source = Find-Package
    if ($tray) { $tray.Visible = $false }
    New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
    $InstallDir = (Resolve-Path -LiteralPath $InstallDir).Path
    $target = Join-Path $InstallDir 'STLA-TDM.exe'
    if (-not (Stop-Running $target)) { exit 1 }
    if ($source -ne $target) { Copy-Item -LiteralPath $source -Destination $target -Force }
    Unblock-File -LiteralPath $target

    # Same name as the shortcut the program maintains itself, so starting it never adds a second icon.
    $desktop = [Environment]::GetFolderPath('DesktopDirectory')
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut((Join-Path $desktop 'STLA-TDM.lnk'))
    $shortcut.TargetPath = $target
    $shortcut.WorkingDirectory = $InstallDir
    $shortcut.IconLocation = "$target,0"
    $shortcut.Description = 'STLA-TDM'
    $shortcut.Save()

    if (-not $Quiet) {
        Show-Message "The current source passed its startup check and is ready on your desktop. Starting it now.`n当前源码已通过启动检查并更新到桌面，现在启动程序。" | Out-Null
        Start-Process -FilePath $target -WorkingDirectory $InstallDir
    }
}
catch {
    if ($Quiet) { throw }
    Show-Message ("Could not put STLA-TDM on the desktop / 无法将 STLA-TDM 添加到桌面:`n$($_.Exception.Message)`n`nLog / 日志: $log, $log.err") 'Error' | Out-Null
    exit 1
}
finally {
    if ($tray) { $tray.Dispose() }
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}
