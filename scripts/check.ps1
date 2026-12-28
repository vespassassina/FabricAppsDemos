#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    $files = @(Get-ChildItem .\tests -File -Recurse -Filter '*.test.mjs')
    if (!$files.Count) { throw 'No tests found. Add a tests\*.test.mjs suite.' }
    Write-Output 'Checking static gallery and packaging syntax. No linter or connected release build.'
    foreach ($module in @(Get-ChildItem .\src, .\scripts, .\tests -File -Filter '*.mjs')) {
        & node.exe --check $module.FullName
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    & node.exe .\scripts\check-sanitized.mjs
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    foreach ($file in $files) {
        # Import the module directly: CLI file discovery can count an empty module as a pass.
        $tap = @(& node.exe --test-reporter=tap $file.FullName)
        $status = $LASTEXITCODE
        $tap
        if ($status -ne 0) { exit $status }
        if (!($tap -match '^# pass [1-9]\d*$')) {
            throw "No passing test cases in $file. Register an active node:test case."
        }
    }
} finally {
    Pop-Location
}
exit 0
