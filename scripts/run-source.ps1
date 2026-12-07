[CmdletBinding()]
param([switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
# Use a separate browser host so the preview and installed app keep separate cookies.
$url = 'http://localhost:5181'
$profile = Join-Path $env:LOCALAPPDATA 'STLA-TDM-Source'
$dotnet = Join-Path $env:LOCALAPPDATA 'Microsoft\dotnet\dotnet.exe'
if (-not (Test-Path -LiteralPath $dotnet)) { $dotnet = 'dotnet.exe' }

$mutex = [Threading.Mutex]::new($false, 'Local\STLA-TDM-source')
try { $acquired = $mutex.WaitOne(0) }
catch [Threading.AbandonedMutexException] { $acquired = $true }
if (-not $acquired) {
    $mutex.Dispose()
    throw "Source preview is already starting or running. Close its console window before starting it again. Address: $url"
}

try {
    Push-Location (Join-Path $repo 'web')
    try {
        $sha256 = [Security.Cryptography.SHA256]::Create()
        try { $dependencyHash = [Convert]::ToBase64String($sha256.ComputeHash([IO.File]::ReadAllBytes((Join-Path $PWD 'package-lock.json')))) }
        finally { $sha256.Dispose() }
        $stamp = 'node_modules\.stla-tdm-source-lock'
        if (-not (Test-Path -LiteralPath $stamp) -or
            (Get-Content -LiteralPath $stamp -Raw).Trim() -ne $dependencyHash -or
            -not (Test-Path -LiteralPath 'node_modules\.bin\vite.cmd')) {
            npm.cmd ci --prefer-offline --no-audit
            if ($LASTEXITCODE -ne 0) { throw "npm ci failed with exit code $LASTEXITCODE." }
            Set-Content -LiteralPath $stamp -Value $dependencyHash -Encoding ASCII
        }
        npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw "Frontend build failed with exit code $LASTEXITCODE." }
    }
    finally { Pop-Location }

    # Keep developer data separate even if the shell has a deployed data-path override.
    Remove-Item Env:STLA_TDM_DATA_DIR -ErrorAction SilentlyContinue
    $openBrowser = (-not $NoBrowser).ToString().ToLowerInvariant()
    Write-Host "STLA-TDM source preview: $url"
    & $dotnet run --project (Join-Path $repo 'server') --no-launch-profile `
        --artifacts-path (Join-Path $repo 'artifacts\source') -p:UseAppHost=false -- `
        "--Kestrel:Endpoints:Http:Url=$url" "--Storage:ProfileDir=$profile" `
        "--Launch:OpenBrowser=$openBrowser" '--Launch:CreateDesktopShortcut=false'
    if ($LASTEXITCODE -ne 0) { throw "Source preview exited with code $LASTEXITCODE." }
}
finally {
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}
