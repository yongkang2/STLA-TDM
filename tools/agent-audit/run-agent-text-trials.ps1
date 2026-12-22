[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$plan = Get-Content -Raw (Join-Path $repo 'artifacts/agent-text-audit/trial-plan.private.json') | ConvertFrom-Json
$running = @()
foreach ($trial in $plan.plan) {
    $log = Join-Path $plan.trialRoot ($trial.id + '.jsonl')
    $err = Join-Path $plan.trialRoot ($trial.id + '.stderr')
    if (Test-Path -LiteralPath $log) { throw "Trial output already exists: $log" }
    Write-Host ('Starting specimen ' + $trial.id)
    $process = Start-Process -FilePath (Get-Command codex).Source -ArgumentList @('exec','--ignore-user-config','--ignore-rules','--ephemeral','--approve-for-me','--json','--skip-git-repo-check','-c','project_doc_max_bytes=0','-C',$trial.dir,'-') -WindowStyle Hidden -RedirectStandardInput $trial.promptPath -RedirectStandardOutput $log -RedirectStandardError $err -PassThru
    $null = $process.Handle
    $running += [pscustomobject]@{ Process = $process; Trial = $trial }
    if ($running.Count -eq 3 -or $trial.id -eq $plan.plan[-1].id) {
        foreach ($run in $running) {
            $run.Process.WaitForExit()
            $code = $run.Process.ExitCode
            [IO.File]::WriteAllText((Join-Path $plan.trialRoot ($run.Trial.id + '.exit')), [string]$code)
            Write-Host ('Finished specimen ' + $run.Trial.id + ' exit=' + $code)
        }
        $running = @()
    }
}
