[CmdletBinding()]
param([switch]$InstallDependencies)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$web = Join-Path $repo 'web'
$checks = [Collections.Generic.List[object]]::new()
function Check([string]$Name, [bool]$Ready, [scriptblock]$Action, [string]$Reason = 'Prerequisite failed') {
    $status = 'SKIPPED'
    $detail = $Reason
    if ($Ready) {
        try {
            & $Action | Out-Host
            $status = 'PASS'
            $detail = ''
        }
        catch { $status = 'FAIL'; $detail = $_.Exception.Message }
    }
    $checks.Add([pscustomobject]@{ Check = $Name; Status = $status; Detail = $detail })
    Write-Host "$status - $Name $detail"
    return ($status -eq 'PASS')
}
function Native([string]$Tool, [string[]]$Arguments) {
    $oldPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & $Tool @Arguments
        if ($LASTEXITCODE -ne 0) { throw "$Tool exited with $LASTEXITCODE" }
    } finally { $ErrorActionPreference = $oldPreference }
}
$oldPath = $env:PATH
$oldData = $env:STLA_TDM_DATA_DIR
Push-Location $repo
try {
    $env:STLA_TDM_DATA_DIR = $null
    $info = & (Join-Path $PSScriptRoot 'checks/check-environment.ps1') -ReportOnly
    if ($info.SdkReady) { $env:PATH = (Split-Path -Parent $info.Dotnet) + ';' + $env:PATH }
    $null = Check 'Node and npm' $true { if (-not $info.NodeReady) { throw 'Required Node/npm unavailable' } }
    $null = Check '.NET SDK' $true { if (-not $info.SdkReady) { throw 'Required SDK unavailable' } }
    $null = Check 'Documentation' $info.NodeReady {
        Native 'node.exe' @('--test','scripts/*.test.mjs')
        Native 'node.exe' @('scripts/check-docs.mjs')
    }
    Push-Location $web
    try {
        $deps = $info.DependenciesReady
        if ($InstallDependencies -or -not $deps) {
            $deps = Check 'Dependency install' $info.NodeReady {
                $modules = Get-Item -LiteralPath (Join-Path $web 'node_modules') -Force -ErrorAction SilentlyContinue
                if ($modules -and ($modules.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Refusing npm ci against a linked node_modules directory.' }
                Native 'npm.cmd' @('ci')
            }
        } else {
            $deps = Check 'Installed dependencies' $info.NodeReady { Native 'npm.cmd' @('ls','--depth=0') }
        }
        $null = Check 'Frontend lint' $deps { Native 'npm.cmd' @('run','lint') }
        $null = Check 'Frontend tests' $deps { Native 'npm.cmd' @('test') }
        $built = Check 'TypeScript and production build' $deps { Native 'npm.cmd' @('run','build') }
    } finally { Pop-Location }
    $api = Check 'API tests' $info.SdkReady { Native $info.Dotnet @('test','StlaTdm.slnx','-c','Release') }
    Push-Location $web
    try {
        $browser = Check 'Chromium installation' ($deps -and $info.SdkReady -and $built) { Native 'npm.cmd' @('exec','--','playwright','install','chromium') }
        $null = Check 'Browser integration' $browser {
            Native 'npm.cmd' @('run','test:browser')
        }
    } finally { Pop-Location }
    $null = Check 'Package and smoke test' ($info.SdkReady -and $built) {
        $output = Join-Path $repo ('artifacts\acceptance\verify-' + [guid]::NewGuid().ToString('N'))
        & (Join-Path $PSScriptRoot 'release/publish.ps1') -SkipWeb -OutputRoot $output
    }
} finally {
    Pop-Location
    $env:PATH = $oldPath
    $env:STLA_TDM_DATA_DIR = $oldData
}
$checks | Format-Table -AutoSize -Wrap | Out-Host
Write-Host 'Company SMB, dual-computer and human visual acceptance are separate manual gates.'
if (@($checks | Where-Object Status -ne 'PASS').Count) { exit 1 }
exit 0
