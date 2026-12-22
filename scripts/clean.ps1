# Lists old compiler output by default. Only -Apply may remove files.
[CmdletBinding(SupportsShouldProcess)]
param(
    [ValidateSet('All','Preview','Package','Verification')]
    [string]$Group = 'All',
    [ValidateRange(1,3650)][int]$Days = 7,
    [switch]$Apply
)
$ErrorActionPreference = 'Stop'
$repo = (Get-Item -LiteralPath (Split-Path -Parent $PSScriptRoot)).FullName
$cutoff = [DateTime]::UtcNow.AddDays(-$Days)
$links = [IO.FileAttributes]::ReparsePoint
if ((Get-Item -LiteralPath $repo).Attributes -band $links) { throw 'Linked checkout' }

# Check each path component before listing children. Never follow a junction.
function Get-LocalDirectory([string]$relative) {
    $path = $repo
    foreach ($name in $relative.Split('/')) {
        if ($name -in '','.','..') { throw "Invalid path: $relative" }
        $path = Join-Path $path $name
        if (!(Test-Path -LiteralPath $path)) { return }
        $dir = Get-Item -LiteralPath $path -Force
        if (!$dir.PSIsContainer -or $dir.FullName -ne $path -or ($dir.Attributes -band $links)) {
            throw "Refusing redirected directory: $path"
        }
    }
    return $dir
}

function Get-CacheStats($dir) {
    if ($dir.LastWriteTimeUtc -ge $cutoff) { return }
    $size = 0L
    foreach ($item in Get-ChildItem -LiteralPath $dir.FullName -Force) {
        if (($item.Attributes -band $links) -or $item.LastWriteTimeUtc -ge $cutoff) { return }
        if ($item.PSIsContainer) {
            $sub = Get-CacheStats $item
            if ($null -eq $sub) { return }
            $size += $sub
        } else { $size += $item.Length }
    }
    return $size
}

function Show-Cache([string]$relative) {
    $dir = Get-LocalDirectory $relative
    if (!$dir) { return }
    $path = $dir.FullName
    $unknown = Get-ChildItem -LiteralPath $path -Force | Where-Object { !$_.PSIsContainer -or $_.Name -notin 'bin','obj' }
    $size = Get-CacheStats $dir
    if ($unknown -or $null -eq $size) { Write-Warning "Skipped recent, linked or unexpected output: $path"; return }
    Write-Output "$size bytes  $path"
    if ($Apply -and $PSCmdlet.ShouldProcess($path,'Remove compiler output')) {
        # Worker launches and builds can keep older outputs open without changing timestamps.
        $busy = Get-CimInstance Win32_Process | Where-Object {
            $_.ProcessId -ne $PID -and
                $_.Name -in 'powershell.exe','pwsh.exe','dotnet.exe','node.exe','STLA-TDM.exe' -and
                ([string]$_.CommandLine).IndexOf($repo,[StringComparison]::OrdinalIgnoreCase) -ge 0
        }
        if ($busy) { throw 'Stop active checkout processes before cleanup.' }
        if ((Get-LocalDirectory $relative).FullName -ne $path -or $null -eq (Get-CacheStats $dir)) { throw 'Cache changed' }
        Remove-Item -LiteralPath $path -Recurse -Force
    }
}

if ($Group -in 'All','Package') { Show-Cache 'artifacts/release/.build' }
if ($Group -in 'All','Preview') {
    $preview = Get-LocalDirectory 'artifacts/build/preview'
    if ($preview) {
        foreach ($dir in Get-ChildItem -LiteralPath $preview.FullName -Directory -Force) {
            if ($dir.Name -match '^[0-9a-f]{64}$') { Show-Cache "artifacts/build/preview/$($dir.Name)" }
        }
    }
}
if ($Group -in 'All','Verification') {
    $runs = Get-LocalDirectory 'artifacts/acceptance'
    if ($runs) {
        foreach ($dir in Get-ChildItem -LiteralPath $runs.FullName -Directory -Force) {
            if ($dir.Name -match '^verify-[0-9a-f]{32}$') { Show-Cache "artifacts/acceptance/$($dir.Name)/.build" }
        }
    }
}
