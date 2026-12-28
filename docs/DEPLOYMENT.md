# Deploying from a colleague's checkout

**New checkout:** start with [Build without Fabric access](#build-without-fabric-access). The first-install dry run below covers hosting the local edition only. The connected update procedure assumes an already provisioned app. Its private operator journals, generated bindings and deployment registry are deliberately absent from Git. Do not copy them from another tenant.

## Direct and embedded sign-in (D45)

Opening the protected site and establishing a connector session are
separate steps. In a direct tab, use **Sign in to Fabric** if prompted.
Complete the Fabric account picker yourself. If the window is blocked,
allow that sign-in window for the app and retry. A failed handoff inside
Fabric requires reopening the item in the signed-in portal, not reusing
a session from a direct visit. The deployment CLI login is not a viewer
login.

For a static update, keep the prior site intact. Build the connected
edition, retain only the matching app's verified launch and binding
modules, and use that app's original protected manifest and registry.
Check `rayfin up status --json` against the expected item and folder.
Run `rayfin up staticapp deploy --skip-build --json` only for an approved
target. Do not skip access checks or take over an identity. If the result
is uncertain, reconcile the live item before another submission.

## Standalone deployments (D44)

Keep one private deployment registry per app. Stage a fresh project with
`stageDemo` from `scripts/standalone.mjs` for each code 01-15. Resolve
the workspace, model and published Analyst from the same numbered folder.
Use the verified gallery hosting URL for the return link. Only 05 needs
the delegated SQL endpoint; only 04, 08 and 09 need their own notebook
and lakehouse for telemetry. Never copy the gallery registry into a demo.

For 05, supply the approved `@microsoft/rayfin-connector-fabric-graphql`
2.1.0 package in the stage's `node_modules` before compilation. Compile
the staged `rayfin\tsconfig.json` with the locked Functions TypeScript
compiler. Confirm the four read-only entities described under D38 below.

Run `rayfin up --workspace-id <workspace> --tenant <tenant> --dry-run`
inside each stage. Check the item name, protected hosting, connectors and
function scope before deploying. Move the app parent to the numbered
folder and confirm its generated items followed. Verify each signed-in
app directly, including the scenario query, before switching the directory.
Use `stageGallery` with the 15 distinct verified hosting URLs. Only the
directory reuses the original root gallery binding. Keep the previous
bundle and registry private for recovery. Do not remove existing access
controls, share credentials, or make static hosting public.

## Legacy connected update (pre-split gallery only)

Keep the SDK-resolved API base, including the full regional BaaSService
path. Do not replace it with the static site origin. In Edge, check the
Network destination for both `connector-invoke` and `connectors` requests.
Filter Console for `Fabric connector failure` for safe query diagnostics.
Never export raw session headers, configuration or query results.

The stage requires verified published metadata for every Analyst. From the checkout with the journals, run `analyst.py verify` using Azure CLI Python. Use `-X utf8` for MCP output on Windows. `analyst.py publish NN` checks the reviewed draft without writing. Only add `--write` with explicit publication approval. Keep the prepublication backup and inspect Fabric after any interrupted operation. Do not rerun draft provisioning over a published item.

Run `scripts\stage-connected.ps1 -BoundSite <original-protected-15-model-project>` from the checkout containing the ignored verification journals. Use Node 24, the approved Microsoft npm feed and the original Functions-disabled site as the input. Keep that site for recovery. The output is a separate bound project. Keep it private and use it for status and connector commands. Do not deploy a bare `--finance --lakes` package: it lacks the verified bindings.

Rayfin compiles the `rayfin` directory before classifying connectors. Keep `rayfin\tsconfig.json` referencing `functions` and restore locked Functions dependencies before `up`. Check component results even on exit 0. Semantic models and Fabric IQ skip SQL configuration generation. Check the actual viewer and Functions separately.

### Demo 05 SQL connector (D38)

Before replacing settings, preserve the `logisticssql` connector. An older 15-model manifest alone is not sufficient. In an isolated copy of the bound project, resolve `F05_Facts` in the gallery workspace. Run `rayfin connector add --type fabric-sqlanalytics --name logisticssql --workspace-id <gallery-workspace> --item-id <F05-lakehouse> --auth delegated --operations read` for initial discovery only. Confirm the resolved SQL endpoint, not just the Lakehouse name. Keep generated metadata and connection details local.

Compare the four tables with `tests\fixtures\logistics-sql-metadata.json`. Copy the reviewed `rayfin\connectors\logisticssql` TypeScript sources into the stage, replacing the placeholder. Compile from `rayfin` to `.temp\compiled` with standard decorators and the approved GraphQL marker 2.1.0. Verify four keyless entities with authenticated read only. Stop on any change to identity, existing services or other connectors. For a connector-only update, preview `rayfin up --workspace-id <gallery-workspace> --exclude-services staticHosting,functions --dry-run --json`. Apply only after approval. `up connector apply` alone does not register a new connector.

Keep the previous protected bundle for rollback. Verify the signed-in Explore, Accuracy and Delays routes after the static deployment. SQL access is evaluated as the viewer and does not inherit semantic model roles. Recheck access and live parity before sharing or changing the model's security.

**2026-12-18.** Sharing a hosted app lets a presenter use an existing deployment; it does not install the underlying Fabric items in another workspace. The protected gallery Home has loaded in Fabric. Test viewer access separately from deployment.

## Build without Fabric access

Use Git, Node 24, Python 3.10+ (`python` on PATH) and Windows PowerShell. Clone `https://github.com/vespassassina/FabricAppsDemos.git` and start at the checkout root. No Fabric account or source workspace configuration is needed to build.

```powershell
npm ci --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE) { throw 'Check package registry access and lock integrity.' }
powershell.exe -NoProfile -File .\scripts\check.ps1
if ($LASTEXITCODE) { throw 'Fix the checkout before packaging.' }
$project = node .\scripts\package.mjs
if ($LASTEXITCODE) { throw 'Packaging failed. Do not deploy the partial directory.' }
Set-Location -LiteralPath $project
```

Each run creates a new ignored staging directory with `rayfin\rayfin.yml` and `site\` containing the gallery, interactive scenarios and fifteen WebP covers. Keep the original deployment directory for updates. Never copy its `.env` or deployment registry to another user. A new staging directory is unbound, not proof that a previous deployment will be updated.

`src\workforce.mjs` is the synthetic aggregate snapshot produced by `python -B .\fabric\generators\hr_gallery.py` on stdout. Only replace the snapshot after successful generation and review of the output scope. Do not package spells, person identifiers or payroll inputs.

## Embedded finance prerequisites

Use `node .\scripts\package.mjs --finance` to stage Executive Briefing,
the browser SDK and its notices. The default package stays offline. Neither
command copies deployment state. For an update, back up the existing site
and manifest, retain the original deployment directory and replace only
its `site` content with the staged site. Register `finance` as `fabric-semanticmodel` with
delegated `executeQuery` only, bound to the verified Direct Lake item.
The deployed runtime configuration supplies the workspace, app item and
Fabric portal, not the semantic model ID. Never substitute an owner session.
Dry-run against the recorded app and workspace. Stop on an unexpected
target, takeover, access change or additional connector. To roll back,
restore the saved site and manifest and redeploy to that same app.
Open the app inside Fabric as an authorised viewer. Verify a closed month,
an open month, a denied read and return to a valid month without showing
stale results. Direct CLI queries do not prove this path.

For the original 2026-11 close, choose **Costs > Explore units**. Check
the four ranked regions, select a unit and expand one of its six accounts.
Compare the actual and plan source references and `FY2026-Budget-v1`.
Changing the month must remove the previous ledger immediately.

## Rehearse a first install

Use an approved Rayfin CLI (target 2.1.0), an authorised Fabric account with Contributor or higher permissions, and a dedicated empty workspace on approved capacity. Verify preview availability and policy first. Sign in with the organisation's secure login flow. Stop on keychain errors or a tenant mismatch. Do not use plaintext storage or a default workspace.

```powershell
$workspace = [guid](Read-Host 'Approved destination Fabric workspace GUID')
if ($workspace -eq [guid]::Empty) { throw 'Choose the approved destination.' }
rayfin up --workspace-id $workspace --dry-run
if ($LASTEXITCODE) { throw 'Dry run failed. Do not deploy.' }
```

Check the resolved tenant, workspace, app name, protected asset access and proposed changes. Stop if any existing item would be replaced. Only with separate deployment approval, run `rayfin up --workspace-id $workspace` from that same directory. Inspect `rayfin up status --json` privately. Check the hosted URL with an authorised viewer and confirm unauthorised access is refused. Confirm the Gallery folder placement, all images, search, Back and Guides. Reconcile the inventory before retrying an interrupted command. Do not delete existing resources to recover a failed install.

## Required before full deployment

The release rehearsal must start from a clean checkout with a different operator and no author-specific configuration. It must create or reconcile Gallery plus 15 experience folders, seed synthetic facts with verified manifests, deploy 15 semantic models and 15 data agents, bind seven ontologies and configure live streams for Plant Live and Connected Car Fleet. Resolve all identifiers from the destination, not this development workspace. Validate delegated access, restricted users, agent MCP, ontology MCP and Studio separately. Do not publish to bypass missing rights.

Those installers and bindings are **not included yet**. Require a second run without duplicates, a witnessed data change for every experience, recovery from interruption, and rollback to a known working version before calling the complete gallery portable.

References: Microsoft Learn [project structure](https://learn.microsoft.com/en-us/fabric/apps/project-structure) and [CLI deployment](https://learn.microsoft.com/en-us/fabric/apps/create-app-with-cli), checked 2026-12-17. Installed CLI `up` command definitions confirm explicit workspace ID and dry-run options. Neither is a successful remote rehearsal.
