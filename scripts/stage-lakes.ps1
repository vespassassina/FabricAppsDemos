param([Parameter(Mandatory=$true)][string]$BoundSite)
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path $BoundSite).Path
$binding = Get-Content .vscode\gallery-v1\verified.json -Raw | ConvertFrom-Json
$workspace = Get-Content .vscode\gallery-workspace.json -Raw | ConvertFrom-Json
$registry = Get-Content "$project\rayfin\.deployments.json" -Raw
$manifest = "$project\rayfin\rayfin.yml"
$original = [IO.File]::ReadAllText($manifest)
$finance = (Get-Content .vscode\finance-direct.submitted -Raw).Trim()
if ($binding.workspace -ne $workspace.id -or !$registry.Contains($workspace.id) -or
    !$original.Contains("itemId: $finance") -or !$original.Contains("workspaceId: $($workspace.id)") -or
    $original -notmatch 'assetAccess: public' -or $original -match 'name: demo\d+') {
    throw 'Expected the direct-access Entra-authenticated finance-only deployment. Inspect the existing binding.'
}
$entries = foreach ($number in 2..15) {
    $code = $number.ToString('00')
    $item = [guid]::Parse($binding.models.$code)
    if ($item -ne (Get-Content ".vscode\gallery-v1\$code Measures Direct Lake.id" -Raw)) {
        throw "Mismatch for $code"
    }
    @"
  - name: demo$code
    type: fabric-semanticmodel
    config:
      workspaceId: $($workspace.id)
      itemId: $item
    auth:
      type: delegated
    version: "1"
    operations:
      - name: executeQuery
"@
}
$stage = node.exe "$PSScriptRoot\package.mjs" --finance --lakes
if ($LASTEXITCODE) { throw 'Unable to bundle the gallery.' }
$backup = New-Item -ItemType Directory -Path "$stage\backup"
Copy-Item -LiteralPath $manifest -Destination $backup.FullName
Copy-Item -LiteralPath "$project\site" -Destination $backup.FullName -Recurse
Write-Output "Recovery copy: $backup"
[IO.File]::WriteAllText($manifest, $original.TrimEnd() + "`n" + ($entries -join "`n") + "`n")
Copy-Item -Path "$stage\site\*" -Destination "$project\site" -Recurse -Force
foreach ($fixture in 'workforce.mjs','sample-data.mjs') {
    $path = Join-Path "$project\site" $fixture
    if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
}
