<#
.SYNOPSIS
  Builds and checks the self-contained Windows executable, then produces the executable, a zip with the executable and
  the desktop installer, and their checksums.

.PARAMETER Runtime
  .NET runtime identifier of the package. Default win-x64.

.PARAMETER OutputRoot
  Where the package folder and zip are written. Default: artifacts/release next to this script's repository root.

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

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
if (-not $OutputRoot) { $OutputRoot = Join-Path $repo 'artifacts/release' }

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
    $exe = Join-Path $stage 'STLA-TDM.exe'
    $pe = [IO.BinaryReader]::new([IO.File]::OpenRead($exe))
    try {
        $pe.BaseStream.Position = 0x3c
        $pe.BaseStream.Position = $pe.ReadInt32() + 24 + 68
        if ($pe.ReadUInt16() -ne 2) { throw 'The executable must use the Windows GUI subsystem.' }
    }
    finally { $pe.Dispose() }
    $before = Get-FileHashes $stage
    $profile = Join-Path ([IO.Path]::GetTempPath()) ('stla-tdm-smoke-' + [guid]::NewGuid().ToString('N'))
    $log = Join-Path $profile 'console.log'
    New-Item -ItemType Directory -Path $profile | Out-Null
    $process = $null
    try {
        $port = Get-Random -Minimum 20000 -Maximum 60000
        $url = "http://127.0.0.1:$port"
        # The working directory is deliberately not the package folder: a shortcut may start it from anywhere.
        $arguments = @("--Kestrel:Endpoints:Http:Url=$url", '--Launch:OpenBrowser=false', "`"--Storage:ProfileDir=$profile`"")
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
        if ($page.Headers['Cache-Control'] -notmatch 'no-cache') { throw "The start page must send Cache-Control: no-cache; got '$($page.Headers['Cache-Control'])'." }
        $asset = [regex]::Match($page.Content, 'src="(/assets/[^"/]+\.js)"').Groups[1].Value
        if (-not $asset) { throw 'The application page does not reference a bundled JavaScript entry point.' }
        $script = Invoke-WebRequest -Uri "$url$asset" -UseBasicParsing -TimeoutSec 5
        if ($script.Headers['Content-Type'] -notmatch 'javascript') { throw "The bundled JavaScript entry point was not served: $asset" }
        Write-Host '    start page and JavaScript served from the executable'

        $listeners = @(Get-NetTCPConnection -State Listen -OwningProcess $process.Id)
        $addresses = @($listeners | ForEach-Object { $_.LocalAddress } | Sort-Object -Unique)
        if ($addresses.Count -eq 0 -or @($addresses | Where-Object { $_ -ne '127.0.0.1' }).Count -gt 0) {
            throw "The program must listen on 127.0.0.1 only; it listens on: $($addresses -join ', ')"
        }
        Write-Host "    listening on: $($addresses -join ', ') (loopback only)"

        $second = Start-Process -FilePath $exe -ArgumentList $arguments -WorkingDirectory ([IO.Path]::GetTempPath()) -PassThru -WindowStyle Hidden `
            -RedirectStandardOutput ($log + '.2') -RedirectStandardError ($log + '.2.err')
        # Windows PowerShell 5.1 only reports ExitCode when the handle was opened while the process ran.
        $null = $second.Handle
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
$OutputRoot = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputRoot)
$stage = Join-Path $OutputRoot $name
$zip = "$stage.zip"
$download = Join-Path $OutputRoot 'STLA-TDM.exe'
Write-Host "STLA-TDM $version for $Runtime -> $stage"

if (Test-Path -LiteralPath $stage) {
    $existing = Get-Item -LiteralPath $stage
    if ($existing.Parent.FullName -ne (Get-Item -LiteralPath $OutputRoot).FullName -or
        ($existing.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Unmanaged staging path: $stage" }
    Remove-Item -LiteralPath $existing.FullName -Recurse -Force
}
if (Test-Path $zip) { Remove-Item -Force $zip }
New-Item -ItemType Directory -Path $OutputRoot -Force | Out-Null

if (-not $SkipWeb) {
    Step 'Building the pages'
    Invoke-Tool 'npm' @('ci') (Join-Path $repo 'web')
    Invoke-Tool 'npm' @('run', 'build') (Join-Path $repo 'web')
}
if (-not (Test-Path (Join-Path $repo 'server\wwwroot\index.html'))) { throw 'server\wwwroot\index.html is missing; build the pages first.' }

Step 'Publishing a single Windows executable with its runtime and pages'
Invoke-Tool 'dotnet' @('publish', 'server\StlaTdm.Api.csproj', '-c', 'Release', '-r', $Runtime, '--self-contained', 'true',
    '--artifacts-path', (Join-Path $OutputRoot '.build'), '-o', $stage, '-p:DebugType=none', '-p:DebugSymbols=false', '-p:OutputType=WinExe', '-p:PublishSingleFile=true',
    '-p:IncludeAllContentForSelfExtract=true', '-p:EnableCompressionInSingleFile=true', '-p:IsTransformWebConfigDisabled=true')

$files = @(Get-ChildItem -LiteralPath $stage -Force)
if ($files.Count -ne 1 -or $files[0].Name -ne 'StlaTdm.Api.exe') {
    throw "Expected a single executable from dotnet publish, found: $($files.Name -join ', ')"
}
Rename-Item -LiteralPath $files[0].FullName -NewName 'STLA-TDM.exe'

if ($SkipSmokeTest) {
    Write-Host 'Skipping the start-up check.'
}
else {
    Step 'Starting the package and checking it'
    Test-Package $stage $version
}

Step 'Writing the executable, zip and checksums'
Copy-Item -LiteralPath (Join-Path $stage 'STLA-TDM.exe') -Destination $download -Force
Compress-Archive -LiteralPath $download, (Join-Path $PSScriptRoot 'Install STLA-TDM.cmd'), (Join-Path $PSScriptRoot 'install-desktop.ps1') `
    -DestinationPath $zip -CompressionLevel Optimal
foreach ($file in @($download, $zip)) {
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash
    Set-Content -LiteralPath "$file.sha256" -Value ('{0}  {1}' -f $hash, (Split-Path $file -Leaf)) -Encoding ASCII
    Write-Host "Done: $file" -ForegroundColor Green
}
