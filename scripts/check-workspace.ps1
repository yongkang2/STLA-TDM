<#
.SYNOPSIS
  Builds and checks the real workspace in Chromium with a disposable local profile/share.
  Run through npm run test:browser in web. Business sample-data generators are not part of this tool.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$web = Join-Path $repo 'web'
$dotnet = (Get-Command dotnet -ErrorAction SilentlyContinue).Source
$localSdk = Join-Path $env:LOCALAPPDATA 'Microsoft\dotnet\dotnet.exe'
if (-not $dotnet -or -not (& $dotnet --list-sdks)) {
    if (-not (Test-Path -LiteralPath $localSdk)) { throw 'The .NET 10 SDK is required.' }
    $dotnet = $localSdk
}
$runner = Join-Path $web 'node_modules\.bin\playwright.cmd'
if (-not (Test-Path -LiteralPath $runner)) { throw 'Run npm ci in web first.' }

$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$run = Join-Path $tempRoot ('stla-tdm-browser-' + [guid]::NewGuid().ToString('N'))
$profile = Join-Path $run 'profile'
$share = Join-Path $run 'share'
New-Item -ItemType Directory -Path $profile, $share -Force | Out-Null
$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$listener.Start()
$port = $listener.LocalEndpoint.Port
$listener.Stop()
$base = "http://127.0.0.1:$port"
$process = $null
$oldBase = $env:STLA_TDM_BROWSER_URL
$oldShare = $env:STLA_TDM_BROWSER_SHARE
$oldDataDir = $env:STLA_TDM_DATA_DIR
try {
    Push-Location $web
    try {
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
        & $dotnet build (Join-Path $repo 'server\StlaTdm.Api.csproj') --no-restore --output (Join-Path $run 'app') -p:UseAppHost=false --verbosity quiet
        if ($LASTEXITCODE -ne 0) { throw 'Isolated backend build failed; see the build output.' }
    }
    finally { Pop-Location }
    # An inherited application profile override must never bind these tests to real data.
    $env:STLA_TDM_DATA_DIR = $null
    $env:STLA_TDM_BROWSER_URL = $base
    $env:STLA_TDM_BROWSER_SHARE = $share
    $start = @{
        FilePath = $dotnet
        ArgumentList = @(
            ('"' + (Join-Path $run 'app\StlaTdm.Api.dll') + '"'),
            ('"--Storage:ProfileDir=' + $profile + '"'),
            "--Kestrel:Endpoints:Http:Url=$base",
            '--Launch:OpenBrowser=false',
            '--Launch:CreateDesktopShortcut=false'
        )
        WorkingDirectory = Join-Path $repo 'server'
        WindowStyle = 'Hidden'
        PassThru = $true
        RedirectStandardOutput = Join-Path $run 'server.log'
        RedirectStandardError = Join-Path $run 'server.err.log'
    }
    $process = Start-Process @start
    $ready = $false
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        $process.Refresh()
        if ($process.HasExited) { throw 'The isolated service exited; see test-results service logs.' }
        try {
            $health = Invoke-RestMethod "$base/api/health" -TimeoutSec 2
            if ($health.product -ne 'STLA-TDM') { throw 'Unexpected service on test port.' }
            $owner = Get-NetTCPConnection -State Listen -LocalPort $port -LocalAddress 127.0.0.1
            if ($owner.OwningProcess -ne $process.Id) { throw 'The test service does not own the selected port.' }
            $ready = $true
            break
        }
        catch { Start-Sleep -Milliseconds 500 }
    }
    if (-not $ready) { throw 'The isolated service did not become ready.' }
    Push-Location $web
    try {
        & $runner test
        if ($LASTEXITCODE -ne 0) { throw 'Workspace browser regression failed.' }
    }
    finally { Pop-Location }
}
finally {
    if ($process) {
        $process.Refresh()
        if (-not $process.HasExited) { Stop-Process -Id $process.Id -Force }
        $process.WaitForExit(10000) | Out-Null
    }
    $logs = Join-Path $web 'test-results\service'
    New-Item -ItemType Directory -Path $logs -Force | Out-Null
    Get-ChildItem -LiteralPath $run -Filter '*.log' | Copy-Item -Destination $logs -Force
    $env:STLA_TDM_BROWSER_URL = $oldBase
    $env:STLA_TDM_BROWSER_SHARE = $oldShare
    $env:STLA_TDM_DATA_DIR = $oldDataDir
    $target = [IO.Path]::GetFullPath($run)
    if ([IO.Path]::GetDirectoryName($target) -ne $tempRoot -or
        [IO.Path]::GetFileName($target) -notmatch '^stla-tdm-browser-[0-9a-f]{32}$') { throw 'Unsafe browser cleanup target.' }
    Remove-Item -LiteralPath $target -Recurse -Force
}
