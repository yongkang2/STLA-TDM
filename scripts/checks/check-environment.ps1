[CmdletBinding()]
param([switch]$ReportOnly)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$expectedNode = (Get-Content (Join-Path $repo '.node-version') -Raw).Trim()
$expectedSdk = (Get-Content (Join-Path $repo 'global.json') -Raw | ConvertFrom-Json).sdk.version
$node = Get-Command node.exe -ErrorAction SilentlyContinue
$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
$nodeVersion = if ($node) { (& $node.Source --version).Trim().TrimStart('v') } else { 'missing' }
$npmVersion = if ($npm) { (& $npm.Source --version).Trim() } else { 'missing' }
$dotnet = $null
$sdkVersion = 'missing'
$candidates = @(Get-Command dotnet.exe -All -ErrorAction SilentlyContinue | ForEach-Object { $_.Source }) + @( (Join-Path $env:LOCALAPPDATA 'Microsoft\dotnet\dotnet.exe'), (Join-Path $env:ProgramFiles 'dotnet\dotnet.exe'))
Push-Location $repo
try {
    foreach ($candidate in ($candidates | Where-Object { $_ } | Select-Object -Unique)) {
        if (-not (Test-Path -LiteralPath $candidate)) { continue }
        $oldPreference = $ErrorActionPreference
        try {
            $ErrorActionPreference = 'Continue'
            $version = & $candidate --version 2>$null
        } finally { $ErrorActionPreference = $oldPreference }
        if ($LASTEXITCODE -eq 0 -and $version -match '^10\.0\.4\d{2}$' -and [version]$version -ge [version]$expectedSdk) {
            $dotnet = $candidate
            $sdkVersion = $version
            break
        }
    }
}
finally { Pop-Location }
$deps = (Test-Path (Join-Path $repo 'web\node_modules\.bin\vite.cmd')) -and (Test-Path (Join-Path $repo 'web\node_modules\.bin\vitest.cmd'))
$result = [pscustomobject]@{
    NodeReady = ($nodeVersion -eq $expectedNode -and $npmVersion -ne 'missing')
    SdkReady = [bool]$dotnet
    DependenciesReady = $deps
    Dotnet = $dotnet
}
Write-Host "Node: $nodeVersion (required $expectedNode); npm: $npmVersion"
Write-Host ".NET SDK: $sdkVersion (required $expectedSdk or later patch in same feature band)"
Write-Host "Frontend dependency entry points: $deps (run npm ci for a clean lockfile install)"
foreach ($port in @(5180, 5181)) {
    try {
        $listeners = @([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object Port -eq $port)
        if ($listeners.Count) { Write-Host "Preview port ${port}: in use (informational; isolated tests use dynamic ports)" }
        else { Write-Host "Preview port ${port}: no listener reported" }
    } catch { Write-Host "Preview port ${port}: status unavailable ($($_.Exception.Message))" }
}
if ($ReportOnly) { return $result }
if (-not ($result.NodeReady -and $result.SdkReady -and $result.DependenciesReady)) { throw 'Development environment is incomplete.' }
