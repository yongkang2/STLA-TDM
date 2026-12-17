[CmdletBinding()]
param(
    [switch]$NoBrowser,
    [switch]$Fast,
    [switch]$Stop,
    [string]$ProfileDir = (Join-Path $env:LOCALAPPDATA 'STLA-TDM'),
    [switch]$Worker
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$web = Join-Path $repo 'web'
$profile = [IO.Path]::GetFullPath($ProfileDir)
$defaultProfile = $profile -eq (Join-Path $env:LOCALAPPDATA 'STLA-TDM')
$sha = [Security.Cryptography.SHA256]::Create()
try {
    $key = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes(
        "$repo|$profile".ToUpperInvariant()))).Replace('-', '')
} finally { $sha.Dispose() }
$logs = Join-Path $repo 'artifacts\source-preview-logs'
if (-not $defaultProfile) { $logs = Join-Path $logs $key }
$stateFile = Join-Path $logs 'worker.json'
$urlFile = Join-Path $logs 'url.txt'
$launcherError = Join-Path $logs 'launcher.err.log'
$powershell = Join-Path $PSHOME 'powershell.exe'

function Get-PreviewWorker {
    if (-not (Test-Path -LiteralPath $stateFile)) { return }
    $state = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
    $process = Get-Process -Id $state.pid -ErrorAction SilentlyContinue
    if ($process) {
        try {
            $null = $process.Handle
            if ($process.StartTime.ToFileTimeUtc() -eq $state.started) {
                return @{ Process = $process; EventName = $state.eventName }
            }
        } catch [InvalidOperationException] {
            if (-not $process.HasExited) { throw }
        }
    }
}

function Test-Preview([string]$url) {
    try {
        $health = Invoke-RestMethod "$url/api/health" -TimeoutSec 1
        return $health.product -eq 'STLA-TDM'
    } catch { return $false }
}

function Get-PreviewUrl {
    if (-not (Test-Path -LiteralPath $urlFile)) { return }
    $value = Get-Content -LiteralPath $urlFile -Raw -ErrorAction SilentlyContinue
    if (-not $value) { return }
    $url = $value.Trim()
    if ($url -match '^http://127\.0\.0\.1:\d+$') { return $url }
}

function Stop-PreviewWorker($current) {
    try { $signal = [Threading.EventWaitHandle]::OpenExisting($current.EventName) }
    catch [Threading.WaitHandleCannotBeOpenedException] { $signal = $null }
    if ($signal) {
        try { $null = $signal.Set() } finally { $signal.Dispose() }
    }
    if (-not $current.Process.WaitForExit(30000) -or $current.Process.ExitCode -ne 0) {
        throw "Could not confirm that the preview stopped. See $logs."
    }
}

function Get-BackendPort {
    foreach ($port in @(5183, 0)) {
        $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $port)
        $listener.ExclusiveAddressUse = $true
        try {
            $listener.Start()
            return $listener.LocalEndpoint.Port
        } catch [Net.Sockets.SocketException] {
            if ($port -eq 0) { throw }
        } finally { $listener.Stop() }
    }
}

function Assert-ProfileAvailable([string]$message = 'Another STLA-TDM instance is using this profile. Finish transfers and stop that instance before opening this preview.') {
    $lockFile = Join-Path $profile 'instance.lock'
    if (-not (Test-Path -LiteralPath $lockFile)) { return }
    try {
        $lock = [IO.File]::Open($lockFile, [IO.FileMode]::Open, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
        $lock.Dispose()
    } catch [IO.IOException] {
        throw $message
    }
}

function Invoke-PreviewWorker {
    Add-Type -Path (Join-Path $PSScriptRoot 'SourcePreviewJob.cs')
    [SourcePreviewJob]::AttachWorker()
    $eventName = 'Local\STLA-TDM-source-stop-' + [guid]::NewGuid().ToString('N')
    $stopEvent = [Threading.EventWaitHandle]::new($false, [Threading.EventResetMode]::ManualReset, $eventName)
    $children = @()
    try {
        @{
            pid = $PID
            started = (Get-Process -Id $PID).StartTime.ToFileTimeUtc()
            eventName = $eventName
        } | ConvertTo-Json -Compress | Set-Content -LiteralPath "$stateFile.tmp" -Encoding ASCII
        Move-Item -LiteralPath "$stateFile.tmp" -Destination $stateFile -Force

        $environment = & (Join-Path $PSScriptRoot 'check-environment.ps1') -ReportOnly
        if (-not $environment.SdkReady -or -not $environment.NodeReady) {
            throw 'Install the repository versions of the .NET SDK and Node.js. See launcher.log.'
        }
        Push-Location $web
        try {
            $sha = [Security.Cryptography.SHA256]::Create()
            try {
                $hash = [Convert]::ToBase64String($sha.ComputeHash([IO.File]::ReadAllBytes((Join-Path $web 'package-lock.json'))))
            } finally { $sha.Dispose() }
            $stamp = 'node_modules\.stla-tdm-source-lock'
            if (-not (Test-Path $stamp) -or (Get-Content $stamp -Raw).Trim() -ne $hash -or
                -not $environment.DependenciesReady) {
                Write-Host 'Preparing frontend dependencies.'
                & npm.cmd ci --prefer-offline --no-audit
                if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
                Set-Content $stamp $hash -Encoding ASCII
            }
        } finally { Pop-Location }
        if ($stopEvent.WaitOne(0)) { return }

        $backendUrl = "http://127.0.0.1:$(Get-BackendPort)"
        Remove-Item Env:STLA_TDM_DATA_DIR -ErrorAction SilentlyContinue
        $env:STLA_TDM_DEV_API = $backendUrl
        $env:DOTNET_WATCH_SUPPRESS_LAUNCH_BROWSER = '1'
        $env:DOTNET_WATCH_RESTART_ON_RUDE_EDIT = '1'
        $env:ArtifactsPath = Join-Path $repo "artifacts\source-preview-build\$key"
        $env:NO_COLOR = '1'
        $backendLog = Join-Path $logs 'backend.log'
        $frontendLog = Join-Path $logs 'frontend.log'
        $serviceArgs = @("--Kestrel:Endpoints:Http:Url=$backendUrl",
            ('"--Storage:ProfileDir=' + $profile + '"'), '--Launch:OpenBrowser=false', '--Launch:CreateDesktopShortcut=false')
        if ($Fast) {
            $output = Join-Path $env:ArtifactsPath 'preview'
            $dll = Join-Path $output 'StlaTdm.Api.dll'
            $stamp = Join-Path $output 'source.sha256'
            $fingerprint = & node.exe scripts/preview-hash.mjs
            if ($LASTEXITCODE -ne 0 -or -not $fingerprint) { throw 'Could not check the preview inputs.' }
            if (-not (Test-Path $dll) -or -not (Test-Path "$output\wwwroot\index.html") -or
                -not (Test-Path $stamp) -or (Get-Content $stamp -Raw).Trim() -ne $fingerprint) {
                if (Test-Path $stamp) { Remove-Item -LiteralPath $stamp }
                & $environment.Dotnet build server/StlaTdm.Api.csproj -c Release --output $output -p:UseAppHost=false
                if ($LASTEXITCODE -ne 0) { throw 'API build failed.' }
                & npm.cmd --prefix web run build -- --outDir "$output\wwwroot"
                if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
                Set-Content $stamp $fingerprint -Encoding ASCII
            } else { Write-Host 'Reusing the fast preview build.' }
            $backendArgs = @(('"' + $dll + '"')) + $serviceArgs
        } else {
            $backendArgs = @('watch', '--project', ('"' + (Join-Path $repo 'server\StlaTdm.Api.csproj') + '"'),
                'run', '--no-launch-profile', '--') + $serviceArgs
        }
        $children += Start-Process $environment.Dotnet -ArgumentList $backendArgs -WorkingDirectory $repo -WindowStyle Hidden -PassThru -RedirectStandardOutput $backendLog -RedirectStandardError (Join-Path $logs 'backend.err.log')
        if (-not $Fast) {
            $vite = Join-Path $web 'node_modules\vite\bin\vite.js'
            $children += Start-Process 'node.exe' -ArgumentList @('"' + $vite + '"', '--host', '127.0.0.1', '--port', '5184', '--clearScreen', 'false') -WorkingDirectory $web -WindowStyle Hidden -PassThru -RedirectStandardOutput $frontendLog -RedirectStandardError (Join-Path $logs 'frontend.err.log')
        }
        $deadline = [DateTime]::UtcNow.AddMinutes(2)
        $url = $null
        while (-not $stopEvent.WaitOne(250)) {
            foreach ($child in $children) {
                if ($child.HasExited) { throw "A development process exited ($($child.ExitCode)). See $logs." }
            }
            if ($url) { continue }
            if ([DateTime]::UtcNow -ge $deadline) { throw "Preview did not start. See $logs." }
            $candidate = $backendUrl
            if (-not $Fast) {
                $localUrl = Select-String -LiteralPath $frontendLog -Pattern 'Local:\s+(http://127\.0\.0\.1:\d+)/' | Select-Object -First 1
                if (-not $localUrl) { continue }
                $candidate = $localUrl.Matches[0].Groups[1].Value
            }
            if ($Fast -or (Select-String -LiteralPath $backendLog -SimpleMatch "Now listening on: $backendUrl" -Quiet)) {
                if (Test-Preview $candidate) {
                    Set-Content -LiteralPath "$urlFile.tmp" -Value $candidate -Encoding ASCII
                    Move-Item -LiteralPath "$urlFile.tmp" -Destination $urlFile -Force
                    $url = $candidate
                    Write-Host "Ready: $url (API: $backendUrl)"
                }
            }
        }
    } finally {
        $stopEvent.Dispose()
    }
}

if ($Worker) {
    Invoke-PreviewWorker
    return
}

trap {
    Write-Host $_.Exception.Message -ForegroundColor Yellow
    exit 1
}

$mutex = [Threading.Mutex]::new($false, "Local\STLA-TDM-source-$key")
try {
    try { $locked = $mutex.WaitOne([TimeSpan]::FromMinutes(2)) }
    catch [Threading.AbandonedMutexException] { $locked = $true }
    if (-not $locked) { throw 'Another launch is still waiting. Check its console and try again.' }
    $current = Get-PreviewWorker
    if ($Stop) {
        if ($current) {
            Stop-PreviewWorker $current
            Write-Host 'Development preview stopped.'
        } else { Write-Host 'Development preview is already stopped.' }
        return
    }

    if ($current) {
        $existingUrl = Get-PreviewUrl
        if ($existingUrl -and -not (Test-Preview $existingUrl)) {
            Write-Host 'Waiting for the development API to return after a rebuild.'
            $retryDeadline = [DateTime]::UtcNow.AddSeconds(20)
            while (-not $current.Process.HasExited -and [DateTime]::UtcNow -lt $retryDeadline) {
                Start-Sleep -Milliseconds 500
                if (Test-Preview $existingUrl) { break }
            }
            if ($current.Process.HasExited) {
                $current = $null
            } elseif (-not (Test-Preview $existingUrl)) {
                # An API still holding the profile may have active requests. Recover only after it releases the profile.
                Assert-ProfileAvailable "The preview is unreachable and its data is still in use. If this is your running preview, finish transfers, then run Stop.cmd and open it again. Logs: $logs."
                Write-Host 'Restarting the disconnected development preview.'
                Stop-PreviewWorker $current
                $current = $null
            }
        }
    }

    if (-not $current) {
        if ($defaultProfile) {
            $installedPath = Join-Path $env:LOCALAPPDATA 'Programs\STLA-TDM\STLA-TDM.exe'
            $installed = @(Get-Process -Name 'STLA-TDM' -ErrorAction SilentlyContinue | Where-Object Path -eq $installedPath)
            if ($installed.Count) {
                Write-Host 'The installed STLA-TDM is using the same profile. Save your work and finish transfers before switching.'
                if ((Read-Host 'Close the installed app and open the development preview? (Y/N)') -notmatch '^[Yy]$') { return }
                foreach ($process in $installed) {
                    if ($process.HasExited) { continue }
                    Stop-Process -InputObject $process
                    if (-not $process.WaitForExit(15000)) { throw 'The installed application did not exit.' }
                }
            }
        }
        Assert-ProfileAvailable
        New-Item -ItemType Directory -Force -Path $logs | Out-Null
        foreach ($file in @($stateFile, $urlFile)) {
            if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
        }
        Write-Host "Starting STLA-TDM development preview. Logs: $logs"
        $workerArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $PSCommandPath + '"'),
            '-Worker', '-ProfileDir', ('"' + $profile + '"'))
        $workerInput = Join-Path $logs 'launcher.stdin'
        if ($Fast) { $workerArgs += '-Fast' }
        [IO.File]::WriteAllText($workerInput, '')
        $process = Start-Process $powershell -ArgumentList $workerArgs -WorkingDirectory $repo -WindowStyle Hidden -PassThru -RedirectStandardInput $workerInput -RedirectStandardOutput (Join-Path $logs 'launcher.log') -RedirectStandardError $launcherError
        # Keep launches serialized until the worker publishes its process identity.
        for ($attempt = 0; $attempt -lt 100 -and -not $process.HasExited; $attempt++) {
            if (Test-Path -LiteralPath $stateFile) { break }
            Start-Sleep -Milliseconds 100
        }
        if (-not (Test-Path -LiteralPath $stateFile)) {
            if (-not $process.HasExited) { Stop-Process -InputObject $process }
            throw "Could not start the development launcher. See $launcherError."
        }
    } else { $process = $current.Process }
} finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}

$deadline = [DateTime]::UtcNow.AddMinutes(10)
do {
    if ($process.HasExited) { throw "Development preview exited. See $logs." }
    $url = Get-PreviewUrl
    if ($url -and (Test-Preview $url) -and -not $process.HasExited) {
        Write-Host "Development preview: $url"
        if (-not $NoBrowser) { Start-Process $url }
        return
    }
    Start-Sleep -Milliseconds 250
} while ([DateTime]::UtcNow -lt $deadline)
throw "Development preview is still unavailable. See $logs."
