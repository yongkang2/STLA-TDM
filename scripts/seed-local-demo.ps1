# Starts an isolated STLA-TDM instance (own profile, port and simulated share) and seeds disposable demo data.
# Cleanup: stop the process printed at the end and delete the -Root folder.
param(
    [int]$Port = 5190,
    [string]$Root = (Join-Path $env:TEMP ('stla-tdm-demo-' + [guid]::NewGuid().ToString('N'))),
    [string]$Exe = (Join-Path $env:LOCALAPPDATA 'Programs\STLA-TDM\STLA-TDM.exe'),
    [switch]$FromSource,
    [ValidateSet('Empty','Standard')][string]$Scenario = 'Standard'
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$Root = [IO.Path]::GetFullPath($Root)
if (Test-Path -LiteralPath $Root) { throw 'Use a new, disposable root; existing profiles are never reused.' }
if (@([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object Port -eq $Port).Count) { throw "Port $Port is occupied." }
$profileDir = Join-Path $Root 'profile'
$share = Join-Path $Root 'share'
New-Item -ItemType Directory -Force $profileDir, $share | Out-Null

$password = 'Demo-pass-123'
$base = "http://127.0.0.1:$Port"
$launchArgs = @("--Kestrel:Endpoints:Http:Url=$base", '--Launch:OpenBrowser=false', '--Launch:CreateDesktopShortcut=false', ('"--Storage:ProfileDir=' + $profileDir + '"'))
$oldDataDir = $env:STLA_TDM_DATA_DIR
try {
$env:STLA_TDM_DATA_DIR = $null
if ($FromSource) {
    $app = Join-Path $Root 'app'
    & dotnet build (Join-Path $repo 'server/StlaTdm.Api.csproj') -c Release -o $app -p:UseAppHost=false
    if ($LASTEXITCODE -ne 0) { throw 'Source build failed.' }
    $proc = Start-Process dotnet -ArgumentList (@(('"' + (Join-Path $app 'StlaTdm.Api.dll') + '"')) + $launchArgs) -WorkingDirectory (Join-Path $repo 'server') -PassThru -WindowStyle Hidden
} else {
    $proc = Start-Process $Exe -ArgumentList $launchArgs -WorkingDirectory $Root -PassThru -WindowStyle Hidden
}

$ready = $false
for ($i = 0; $i -lt 120; $i++) {
    if ($proc.HasExited) { throw "The program exited with code $($proc.ExitCode)." }
    try {
        $health = Invoke-RestMethod "$base/api/health" -TimeoutSec 2
        $owner = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $Port -State Listen
        if ($health.product -ne 'STLA-TDM' -or $owner.OwningProcess -ne $proc.Id) { throw 'Unexpected service on demo port.' }
        $ready = $true
        break
    } catch { Start-Sleep -Milliseconds 500 }
}

if (-not $ready) { throw 'Demo service never became ready.' }
if ($Scenario -eq 'Empty') {
    Write-Host "Open $base to register a new account. Synthetic root: $Root. Stop PID $($proc.Id) before deleting this root."
    return
}
$web = New-Object Microsoft.PowerShell.Commands.WebRequestSession
function Call($method, $path, $body) {
    $csrf = (Invoke-RestMethod "$base/api/session" -WebSession $web).csrfToken
    $params = @{ Method = $method; Uri = "$base$path"; WebSession = $web; Headers = @{ 'X-CSRF-TOKEN' = $csrf } }
    if ($null -ne $body) { $params.Body = ($body | ConvertTo-Json -Depth 6); $params.ContentType = 'application/json' }
    Invoke-RestMethod @params
}
function Op { [guid]::NewGuid().ToString('N') }

Call POST '/api/account/register' @{ username = 'demo_admin'; displayName = 'Demo Admin'; password = $password } | Out-Null
Call POST '/api/account/register' @{ username = 'demo_user'; displayName = 'Demo User'; password = $password } | Out-Null
Call POST '/api/session/login' @{ username = 'demo_admin'; password = $password; remember = $false } | Out-Null
Call PUT '/api/workspace' @{ sharedPath = $share } | Out-Null
Call POST '/api/team/create' $null | Out-Null
$member = (Call GET '/api/team' $null).memberId

$project = Call POST '/api/projects' @{ opId = Op; name = 'Demo project' }
$category = Call POST "/api/projects/$($project.id)/categories" @{ opId = Op; name = 'Winter' }
$rows = 1..5 | ForEach-Object {
    @{ row = $_ + 1; validity = 'pending'; fields = @{ name = "Demo test $_"; testDate = (Get-Date '2026-01-01').AddDays($_).ToString('yyyy-MM-dd'); vin = ('LVSDEMO{0:D10}' -f $_); vehicleModel = 'Demo Car'; executorId = $member } }
}
Call POST "/api/projects/$($project.id)/experiments/import" @{ batchId = Op; categoryId = $category.id; rows = $rows } | Out-Null

Write-Host "Open $base  (user: demo_admin or demo_user, password: $password)"
Write-Host "Simulated share: $share"
Write-Host "Cleanup: Stop-Process -Id $($proc.Id); Remove-Item -Recurse -Force '$Root'"

} catch {
    if ($proc -and -not $proc.HasExited) { Stop-Process -Id $proc.Id -Force }
    throw
} finally {
    $env:STLA_TDM_DATA_DIR = $oldDataDir
}