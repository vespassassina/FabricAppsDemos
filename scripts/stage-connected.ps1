param([Parameter(Mandatory=$true)][string]$BoundSite, [switch]$BindingsOnly)
$ErrorActionPreference = 'Stop'
$site = (Resolve-Path $BoundSite).Path
$journal = '.vscode\gallery-v1'
$workspace = (Get-Content .vscode\gallery-workspace.json -Raw | ConvertFrom-Json).id
$registry = Get-Content "$site\rayfin\.deployments.json" -Raw
$deployment = ($registry | ConvertFrom-Json).deployments.fabricappdemos
$manifest = [IO.File]::ReadAllText("$site\rayfin\rayfin.yml")
if ($deployment.fabricWorkspaceId -ne $workspace -or !$deployment.fabricItemId -or
    $deployment.itemName -ne 'fabric-app-demos-gallery' -or $manifest -notmatch 'assetAccess: public' -or
    $manifest -notmatch 'functions:\s+enabled: false' -or
    ([regex]::Matches($manifest, 'type: fabric-semanticmodel')).Count -ne 15 -or
    ([regex]::Matches($manifest, 'type: delegated')).Count -ne 15) {
    throw 'Expected the direct-access Entra-authenticated 15-model V1 deployment. Check the template and workspace.'
}
$functions = "$PSScriptRoot\..\rayfin\functions"
$sources = @{}
$domains = @{'04'='plant';'08'='cars';'09'='building'}
foreach ($code in $domains.Keys) {
    $sources[$code] = @{
        domain=$domains[$code]
        notebook=[guid]::Parse((Get-Content "$journal\signals-$code.notebook.id" -Raw).Trim()).ToString()
        lake=[guid]::Parse((Get-Content "$journal\F${code}_Facts.id" -Raw).Trim()).ToString()
    }
}
$js = "export const workspace = '$workspace';`nexport const sources = " + ($sources | ConvertTo-Json -Compress) + ";`n"
[IO.File]::WriteAllText("$functions\src\bindings.ts", $js)
& node.exe "$functions\node_modules\typescript\bin\tsc" --build $functions
if ($LASTEXITCODE) { throw 'Functions build failed.' }
if ($BindingsOnly) { return }
$meta = Get-Content "$journal\analyst-metadata.json" -Raw -Encoding UTF8 | ConvertFrom-Json
if ($meta.workspaceId -ne $workspace) { throw 'Wrong analyst workspace.' }
$map = @{}
foreach ($i in 1..15) {
    $code = $i.ToString('00')
    $agent = $meta.agents.$code
    $model = [guid]::Parse($agent.semanticModelId).ToString()
    $name = if ($i -eq 1) {'finance'} else {"demo$code"}
    $id = [guid]::Parse($agent.dataAgentId).ToString()
    $endpoint = "https://api.fabric.microsoft.com/v1/mcp/workspaces/$workspace/dataagents/$id/agent"
    if ($agent.state -ne 'published' -or $agent.mcpUrl -cne $endpoint -or
        $id -ne (Get-Content "$journal\analyst-$code.id" -Raw) -or
        $manifest -notmatch "name: $name\s+type: fabric-semanticmodel\s+config:\s+workspaceId: $workspace\s+itemId: $model\s") {
        throw "Unverified agent or model for $code"
    }
    $map[$code] = @{model=$model;agent=$id;mcp=$endpoint;prompt=$agent.firstQuestion;telemetry=$sources.ContainsKey($code)}
}
$stage = node.exe "$PSScriptRoot\package.mjs" --finance --lakes
if ($LASTEXITCODE) { throw 'Gallery build failed.' }
Copy-Item -LiteralPath "$site\rayfin\.deployments.json" -Destination "$stage\rayfin"
Copy-Item -LiteralPath "$PSScriptRoot\..\rayfin\tsconfig.json" -Destination "$stage\rayfin"
$target = New-Item -ItemType Directory -Path "$stage\rayfin\functions"
foreach ($file in 'src','package.json','package-lock.json','host.json','tsconfig.json') {
    Copy-Item -LiteralPath "$functions\$file" -Destination $target.FullName -Recurse
}
Push-Location $target.FullName
try {
    # The Windows npm shim otherwise prefers its adjacent system Node over the project runtime.
    $npm = Join-Path (Split-Path (Get-Command npm.cmd).Source) 'node_modules\npm\bin\npm-cli.js'
    & node.exe $npm ci --ignore-scripts --no-audit --no-fund | Out-Host
    if ($LASTEXITCODE) { throw 'Check the configured feed for the locked Functions packages.' }
    & node.exe .\node_modules\typescript\bin\tsc --build ..
    if ($LASTEXITCODE) { throw 'Staged Rayfin connector compilation failed.' }
} finally {
    Pop-Location
}
$enabled = @'
functions:
    enabled: true
    buildCommand: npm run build
    auth:
      type: application
'@
$iq = @'
  - name: assistant
    type: fabriciqmcp
    version: "1"
    operations:
      - name: executeQuery
    auth:
      type: delegated
    config: {}
'@
$next = ($manifest -replace 'functions:\s+enabled: false',$enabled).TrimEnd() + "`n$iq`n"
[IO.File]::WriteAllText("$stage\rayfin\rayfin.yml",$next)
[IO.File]::WriteAllText("$stage\site\bindings.mjs",'export const bindings = ' + ($map | ConvertTo-Json -Compress) + ';')
Write-Output $stage
