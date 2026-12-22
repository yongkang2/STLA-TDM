param(
    [string]$Api = "$PSScriptRoot/../../artifacts/acceptance/api.trx",
    [string]$Browser = "$PSScriptRoot/../../web/test-results/browser.json"
)
$ErrorActionPreference = 'Stop'
$map = Get-Content "$PSScriptRoot/feature-map.json" -Raw | ConvertFrom-Json
[xml]$results = Get-Content -LiteralPath $Api -Raw -Encoding UTF8
$browserReport = Get-Content -LiteralPath $Browser -Raw -Encoding UTF8 | ConvertFrom-Json
$failures = @()
foreach ($row in $map.PSObject.Properties) {
    $id = $row.Name
    foreach ($method in $row.Value.api) {
        $runs = @($results.TestRun.Results.UnitTestResult | Where-Object {
            ($_.testName -split '\(', 2)[0] -ceq "StlaTdm.Api.Tests.$method"
        })
        if (!$runs.Count -or ($runs | Where-Object outcome -ne 'Passed')) {
            $failures += "$id missing or unsuccessful API test $method"
        }
    }
    foreach ($suite in $row.Value.browser) {
        $files = @($browserReport.suites | Where-Object file -eq "$suite.spec.ts")
        $tests = @($files.specs.tests | Where-Object { $_ })
        if (!$tests.Count -or ($tests | Where-Object { $_.status -ne 'expected' -or $_.results[-1].status -ne 'passed' })) {
            $failures += "$id missing or unsuccessful browser suite $suite"
        }
    }
    if ($row.Value.manual) { Write-Host "$id manual check pending - $($row.Value.manual)" }
    if ($row.Value.deferred) { Write-Host "$id deferred - $($row.Value.deferred)" }
}
if ($failures.Count) { throw ($failures -join [Environment]::NewLine) }
Write-Host 'All mapped automated checks have passing results. Company and visual acceptance remain separate.'
