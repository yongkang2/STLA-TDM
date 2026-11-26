<#
.SYNOPSIS
  Builds the front end and produces the Windows release package: a self-contained zip with the program, the runtime, the
  pages, a launcher, and a checksum list. Then starts the package the way a person would and checks it.

.PARAMETER Runtime
  .NET runtime identifier of the package. Default win-x64.

.PARAMETER OutputRoot
  Where the package folder and zip are written. Default: artifacts next to this script's repository root.

.PARAMETER SkipWeb
  Use the pages already built in server\wwwroot instead of building them again.

.PARAMETER SkipSmokeTest
  Only produce the package; do not start it.
#>
[CmdletBinding()]
param(
    [string]$Runtime = 'win-x64',
    [string]$OutputRoot,
    [switch]$SkipWeb,
    [switch]$SkipSmokeTest
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (-not $OutputRoot) { $OutputRoot = Join-Path $repo 'artifacts' }

function Step([string]$text) { Write-Host "==> $text" -ForegroundColor Cyan }

function Invoke-Tool([string]$file, [string[]]$arguments, [string]$workingDirectory = $repo) {
    Push-Location $workingDirectory
    try {
        & $file @arguments
        if ($LASTEXITCODE -ne 0) { throw "$file $($arguments -join ' ') failed with exit code $LASTEXITCODE" }
    }
    finally { Pop-Location }
}

function Get-FileHashes([string]$directory) {
    $hashes = [ordered]@{}
    Get-ChildItem -Path $directory -Recurse -File | Sort-Object FullName | ForEach-Object {
        $relative = $_.FullName.Substring($directory.Length).TrimStart('\')
        $hashes[$relative] = (Get-FileHash -Algorithm SHA256 -Path $_.FullName).Hash
    }
    return $hashes
}

# Starts the program from the package folder with a throwaway profile, then checks what AC15 asks of a package.
function Test-Package([string]$stage, [string]$version) {
    $exe = Join-Path $stage 'StlaTdm.Api.exe'
    $before = Get-FileHashes $stage
    $profile = Join-Path ([IO.Path]::GetTempPath()) ('stla-tdm-smoke-' + [guid]::NewGuid().ToString('N'))
    $log = Join-Path $profile 'console.log'
    New-Item -ItemType Directory -Path $profile | Out-Null
    $process = $null
    try {
        $port = Get-Random -Minimum 20000 -Maximum 60000
        $url = "http://127.0.0.1:$port"
        # The working directory is deliberately not the package folder: a shortcut may start it from anywhere.
        $arguments = @("--Kestrel:Endpoints:Http:Url=$url", '--Launch:OpenBrowser=false', "--Storage:ProfileDir=$profile")
        $process = Start-Process -FilePath $exe -ArgumentList $arguments -WorkingDirectory ([IO.Path]::GetTempPath()) `
            -PassThru -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError ($log + '.err')

        $health = $null
        for ($i = 0; $i -lt 60 -and -not $health; $i++) {
            if ($process.HasExited) { throw "The program exited with code $($process.ExitCode): $(Get-Content -Raw ($log + '.err'))" }
            try { $health = Invoke-RestMethod -Uri "$url/api/health" -TimeoutSec 2 } catch { Start-Sleep -Milliseconds 500 }
        }
        if (-not $health) { throw 'The program did not answer on its health endpoint within 30 seconds.' }
        if ($health.product -ne 'STLA-TDM' -or $health.version -ne $version) { throw "Unexpected health answer: $($health | ConvertTo-Json -Compress)" }
        Write-Host "    health: $($health.product) $($health.version)"

        $page = Invoke-WebRequest -Uri "$url/" -UseBasicParsing -TimeoutSec 5
        if ($page.Content -notmatch 'id="root"') { throw 'The start page of the package is not the application page.' }
        Write-Host '    start page served from the package'

        $listeners = @(Get-NetTCPConnection -State Listen -OwningProcess $process.Id)
        $addresses = @($listeners | ForEach-Object { $_.LocalAddress } | Sort-Object -Unique)
        if ($addresses.Count -eq 0 -or @($addresses | Where-Object { $_ -ne '127.0.0.1' }).Count -gt 0) {
            throw "The program must listen on 127.0.0.1 only; it listens on: $($addresses -join ', ')"
        }
        Write-Host "    listening on: $($addresses -join ', ') (loopback only)"

        $second = Start-Process -FilePath $exe -ArgumentList $arguments -WorkingDirectory ([IO.Path]::GetTempPath()) -PassThru -WindowStyle Hidden `
            -RedirectStandardOutput ($log + '.2') -RedirectStandardError ($log + '.2.err')
        if (-not $second.WaitForExit(30000)) { Stop-Process -Id $second.Id -Force; throw 'A second instance did not refuse to start.' }
        if ($second.ExitCode -ne 2) { throw "A second instance should exit with code 2 (already running), it exited with $($second.ExitCode)." }
        Write-Host '    a second instance is refused'

        foreach ($expected in @('profile.json', 'data\state.sqlite')) {
            if (-not (Test-Path (Join-Path $profile $expected))) { throw "The program did not create $expected in its profile directory." }
        }
        Write-Host '    data is kept outside the package folder'
    }
    finally {
        if ($process -and -not $process.HasExited) { Stop-Process -Id $process.Id -Force }
        if ($process) { $process.WaitForExit(10000) | Out-Null }
    }

    $after = Get-FileHashes $stage
    $changed = @($after.Keys | Where-Object { -not $before.Contains($_) -or $before[$_] -ne $after[$_] }) + @($before.Keys | Where-Object { -not $after.Contains($_) })
    if ($changed.Count -gt 0) { throw "Running the package changed its own folder: $($changed -join ', ')" }
    Write-Host '    the package folder was not written to'
    Remove-Item -Recurse -Force $profile -ErrorAction SilentlyContinue
}

$versionNode = Select-Xml -Path (Join-Path $repo 'Directory.Build.props') -XPath '//Version' | Select-Object -First 1
if (-not $versionNode) { throw 'No <Version> in Directory.Build.props.' }
$version = $versionNode.Node.InnerText.Trim()
$name = "STLA-TDM-$version-$Runtime"
$stage = Join-Path $OutputRoot $name
$zip = "$stage.zip"
Write-Host "STLA-TDM $version for $Runtime -> $stage"

if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
if (Test-Path $zip) { Remove-Item -Force $zip }
New-Item -ItemType Directory -Path $OutputRoot -Force | Out-Null

if (-not $SkipWeb) {
    Step 'Building the pages'
    Invoke-Tool 'npm' @('ci') (Join-Path $repo 'web')
    Invoke-Tool 'npm' @('run', 'build') (Join-Path $repo 'web')
}
if (-not (Test-Path (Join-Path $repo 'server\wwwroot\index.html'))) { throw 'server\wwwroot\index.html is missing; build the pages first.' }

Step 'Publishing the program with its runtime'
Invoke-Tool 'dotnet' @('publish', 'server\StlaTdm.Api.csproj', '-c', 'Release', '-r', $Runtime, '--self-contained', 'true',
    '-o', $stage, '-p:DebugType=none', '-p:DebugSymbols=false', '-p:UseAppHost=true', '-p:IsTransformWebConfigDisabled=true')

Step 'Adding the launcher and the first-run notes'
Copy-Item -Path (Join-Path $repo 'scripts\package\*') -Destination $stage
Set-Content -Path (Join-Path $stage 'version.txt') -Value $version -Encoding ASCII

foreach ($required in @('StlaTdm.Api.exe', 'wwwroot\index.html', 'appsettings.json', 'appsettings.Production.json', 'Start STLA-TDM.cmd', 'README.txt', 'version.txt')) {
    if (-not (Test-Path (Join-Path $stage $required))) { throw "The package is missing $required." }
}
$leftovers = @(Get-ChildItem -Path $stage -Recurse -File -Include '*.pdb', '*.Tests.dll', 'launchSettings.json')
if ($leftovers.Count -gt 0) { throw "The package contains development files: $($leftovers.Name -join ', ')" }

Step 'Writing the checksum list'
$hashes = Get-FileHashes $stage
$lines = $hashes.GetEnumerator() | ForEach-Object { '{0}  {1}' -f $_.Value, ($_.Key -replace '\\', '/') }
Set-Content -Path (Join-Path $stage 'SHA256SUMS.txt') -Value $lines -Encoding ASCII

if ($SkipSmokeTest) {
    Write-Host 'Skipping the start-up check.'
}
else {
    Step 'Starting the package and checking it'
    Test-Package $stage $version
}

Step 'Creating the zip'
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel Optimal
$zipHash = (Get-FileHash -Algorithm SHA256 -Path $zip).Hash
Set-Content -Path "$zip.sha256" -Value ('{0}  {1}' -f $zipHash, (Split-Path $zip -Leaf)) -Encoding ASCII
$size = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Host "Done: $zip ($size MB)" -ForegroundColor Green
