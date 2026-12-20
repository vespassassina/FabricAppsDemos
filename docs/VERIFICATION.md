# Verification and release evidence

## D40 | Report templates | 2026-12-20

The release candidate contains 15 local PBIP templates with 76 visuals.
Microsoft's report CLI validated all 15 sanitized definitions. The local
gate includes checks for relative model paths, template-only logical IDs,
page references, visual roles and disabled ledger totals.

The source models exposed the requested fields. Rendered review, filter
behaviour and reconciliation of the Logistics totals remain open. The
preview process could not launch the Azure CLI. No reports were published.

## Gallery connector routing | 2026-12-20

Edge recorded HTTP 200 for runtime configuration and HTTP 500 for the
static-origin Logistics GraphQL request. Rayfin 2.1.0 reproduced the missing
regional backend prefix for both connector types with an empty base URL.
The control plane reported a distinct regional BaaSService URL. This
demonstrates a routing difference, not the cause of the server exception.
Routing and console diagnostics failed before the change. The Node 24
local gate passed 500 tests after it. After the protected static update,
the presenter reported successful access through the Fabric item link
and no further HTTP 500. This does not verify every hosted route.

## D38 logistics SQL preflight | 2026-12-20

The hosted `demo05` connector returned HTTP 500 even on a constant query. With F64 active, the gallery subscription's SQL and Power BI reads matched all six Journeys rows and all 96 History rows joined to Dimperiod and Dimcategory, including null estimates. The live model had no security roles. The gallery and SQL endpoint each listed only the same workspace administrator. This does not prove access for another viewer. Recheck permissions and model restrictions before expanding access.

## D37 industry pages | 2026-12-19

Rayfin `up staticapp deploy --skip-build --json` returned success for the existing protected gallery. The 37-file static package resolves all 30 new routes, retains all 15 model and published Analyst bindings, and excludes preview fixtures. No Functions, access or model changes.

Node 24 combined gate: 414 passed, exit 0. After the final two-decimal formatting change, 46 affected scenario and packaging tests passed. Edge smoke: 77 cases passed, including 60 local interactions with changed numerical evidence at 390 x 844 light and 1440 x 900 dark. Screenshots and records: `dist\industry-pages`. A separate sweep exercised 107 control combinations with local inputs restricted to the fields each view requests. S-403 has no morning ETA; 47 h in the evening minus 44 h promised gives 3 h late. Local checks do not prove authenticated model reads, all keyboard flows or emitter starts.

## Sprints 6-8 | 2026-12-19

2026-12-19 18:31 +01:00: with F64 Active, the presenter clicked Start telemetry once in Plant. The screenshot showed "Telemetry stopped" without a wave. F04_Emitter history before and after contained only the original completed job (identifier withheld). No new submission was visible. Do not count this as a successful hosted run. The hosted HR Explore view also reported a model read failure. Neither error establishes a permissions cause. No retry or permission change made.

Follow-up: OneLake catalog search for `Analyst` filtered to `DataAgent` returned all 15 exact workspace item IDs, including `01 Analyst`, with no continuation. This proves discovery for the project CLI identity, not the Studio picker. The RCA ontology advertised `ask_ontology`, `list_ontology_entities` and `list_ontology_rules` (HTTP 200). Discovery alone proves no binding. No metered ontology question was sent. Studio requested account selection, and Fabric and the protected app requested sign-in. The Node 24 gate passed 412 tests (exit 0). F64 returned to Paused.

Protected static deployment (identifier withheld) succeeded (32 files, 2.2 MB). All 15 staged MCP addresses were distinct and matched their Analyst IDs. The local gate passed 412 tests including the relationship grouping and unknown ETA case. The hosted portal displayed the HR guide. The standalone page required sign-in and blocked pop-ups. The presenter confirmed Ask and all three feeds. Two job-history reads found only the earlier author job for each emitter, not new button runs. No duplicate jobs submitted. Full hosted route, theme, viewport and keyboard checks remain open.

15/15 published definitions and `publishedDescription` values matched the intended agents. All 15 endpoints answered authenticated MCP questions. For June 2025 West, 33,020,930 actual cents less 35,459,852 plan cents equals -2,438,922 cents, matching the Finance answer. The first 03 question failed to retrieve events; a scoped Filler question returned Heat spike (-14), Pressure drop (-4) and Interlock (-1). HR refused individual pay. Other returned numbers and all other refusals were not independently reconciled.

`F03_Relationships` exists in the 03 folder. The new ontology editor opened in a separate frame without accessible controls. No entity bindings were verified. Six other items were not created. The Studio `developer` environment contains a private draft. Tools > Fabric IQ Data MCP opened the catalog but the presenter could not find `01 Analyst`. No unrelated tools were substituted. See [Microsoft's tool instructions](https://learn.microsoft.com/en-us/fabric/data-science/data-agent-microsoft-copilot-studio-tool) (2026-12-01).

After sign-in and resume, Fabric opened the correct RCA item. Only portal navigation was accessible, not the embedded editor. Desktop automation of the host was blocked. Studio still showed an account picker and the gallery a sign-in screen at last observation. F64 was paused again.

2026-12-19 16:40 +01:00 follow-up: the existing signed-in portal showed the dark gallery home with 15 results. The Studio draft showed an unfiltered data-agent picker. The RCA editor explicitly showed no entity or relationship types. Complete job histories for 04, 08 and 09 still contained one completed author run each. No new run submitted. The embedded controls were not accessible for interaction. Presenter checks deferred.

## Sprints 1-5 | 2026-12-19

Rayfin updated the existing protected AppBackend, static site and Functions. The authenticated endpoint returned HTTP 200. The initial connector step warned about missing project-level TypeScript configuration. With the solution referencing `functions`, compilation succeeded. Connector apply reported 0 applied, 16 skipped, 0 failed: the 15 semantic models and Fabric IQ do not use generated SQL dialect configurations. This is not proof of a hosted AI answer.

Rayfin CLI queries returned 24 distinct nonblank Finance months plus a blank member, 816 HR rows and 72, 104, 96, 72, 72, 48, 96, 96, 72, 72, 96, 72 and 78 history rows for 03-15 respectively. The app decoders accepted 02-15. Model 07 uses the corrected history_v2 fact. All 15 workspace Analyst definitions matched their drafts. No agent was published.

Author runs produced ten projections each for Plant, Cars and Building (110, 230 and 114 raw rows respectively). Each included a duplicate and a late event. These runs did not exercise the app identity. Browser canvas reads and screenshot timed out. Hosted route interactions, viewer sign-in, Fabric IQ answers, button-triggered runs, app access to OneLake, keyboard, viewport and theme checks remain unverified. No new ontology was verified.

The combined local gate passed 411 tests. After the busy-job handling change the staged Functions build and both packaging tests passed. The connected module ships inside `briefing.mjs`; the protected stage adds `bindings.mjs`. No local scenario fixtures ship in this stage.

## V1 connected gallery | Direct Lake

The existing Fabric app loaded in the signed-in portal with 15 results. All 15 Rayfin `executeQuery` calls succeeded from the bound project. Finance returned 24 periods. The deployed decoder accepted these row counts in order from 02 to 15: 816, 9, 24, 6, 3, 9, 16, 16, 8, 12, 18, 8, 2, 8. HR calculated 116 people at the initial selection, Plant flagged Line 01 and Kanban totalled 776 good units. The initial HR CLI error was a request file outside the bound project, not a model failure. Use project-relative input and `--output-file` for complete results.

`git diff --check` and `powershell.exe -NoProfile -File .\scripts\check.ps1` exited 0. The connected checks exercised the connectors and calculations, not individual hosted screens. The browser exposed only the portal controls outside the embedded gallery and desktop automation was blocked. Hosted HR month changes and Plant replay remain unchecked.

## 2026-12-19 | V1 integration

Local browser, 848 x 974 CSS px, dark theme: changed the first selector and inspected the second record on 01-13. On 14 reached the EUR 96 proposal; on 15 created K-104. The local 01 case uses the separate sample, not a signed-in query. `powershell.exe -NoProfile -File .\scripts\check.ps1` exited 0 with 322 passes. The existing protected Rayfin app accepted the finance-enabled package and `up status` reported deployed and authenticated. No new capacity was started. No new semantic models, agents, streams, ontologies or external workflows were deployed. This is not coverage of all themes, devices, failure paths or connected flows.

## E02 protected seed, 2026-12-18

D30 covers the synthetic seed and five-person disclosure rule. Opening
maps each active baseline key to a department before the first movement.
This preparation data must never be served by the gallery or its agent.
The empty generator failed 17 of 36 checks. Expected closing headcount
is 3,000 + 24 x (30 - 20) + 4 x 30 = 3,360. The 864 transfers do not
change enterprise headcount. Generator verification does not establish
that the disclosure, reporting or hosted access gates have passed.

The original stable cohort's department gained five hires. A whole-team
check failed before the correction. Replaying D01 at 2025-06-30 and
2025-07-31 showed the same 116 keys, with closing FTE falling from
110.75 to 108.25. Ten contracts lost 10 hours each, or 100 / 40 = 2.5
FTE. Node 24.24.0 passed 38 HR checks and 179 overall. The sorted compact
JSON seed SHA-256 is `dda3e590324eb905939b89d7f53c4a6ee637e9804938418bf71dd686e59a5f6d`.

Sol closed the local seed only at `57841da`. Three compiling mutations
failed four checks: initial hours mix, monthly hires, final headcount and
stable department membership. Restoration matched the pre-mutation CRLF
source SHA-256 `FC595503255DCDA8443DCF6FA8539266C20C58485267A67798206BE5B045A3D9`.
All 38 seed checks and the full local gate passed again. Five department
months showed growth despite exits. The smallest observed monthly directed
transfer pair had six contributors, so the seed alone cannot prove that
small pairs are withheld.

## E02 protected monthly replay

The interface stub failed 14 of 17 checks. The three passing checks used
the seed alone. The first implementation passed those 17. Independent
contract intersections with [2025-01-01, 2027-01-01) gave 2,321,520
person-days and 83,499,520 FTE-day ticks across 77,424 monthly allocations.
With no overtime supplied, base of 50,099,712,000 cents plus employer
charges of 16,699,904,000 cents matched 66,799,616,000 cents in replay.
The small fixture separately checks that two transfers on one day pay
1,500 overtime cents once to the final department.

Additional probes exposed a date alias overwriting overtime, an empty
list treated as no overtime, monthly cost exceeding signed BIGINT and
malformed reference types escaping as TypeError. Ten regression cases
failed before correction. After rejecting noncanonical dates, invalid
types and out-of-range amounts, all 31 focused checks and 210 local
checks passed on Node 24.24.0. A separate 9999-12-31 probe accepted
2^63 - 1 cents and rejected one cent more. This stage does not publish
person-level rows or establish disclosure safety.

Review found a transfer on the old spell's exclusive end before an exit
and same-day rehire. That case failed while the prior-day control passed.
After enforcing the transfer boundary, 33 replay checks and 212 local
checks passed with no skips. The new department alone receives the
1,700 overtime cents on the rehire day.

Astra closed local replay only at `b0afcdd`. Four simultaneous compiling
changes doubled overtime, added a snapshot tick, bypassed the cost limit
and allowed a transfer on the exclusive end. Six checks failed. Restoring
the checkpoint returned 33/33 focused and 212/212 overall with no skips.
The clean working files matched the reviewed SHA-256 values:

- `hr_close.py`: `4206F98646D0E8224C65EA7AA701E3C402C56E1F51668C4C0B3078A85280AD12`
- `hr-close.test.mjs`: `AFD70A6AB78F0B5641118B0E0F9F0CC6C0C8F677EB1264103828DC7A933192CF`

## E02 department reconciliation

All 34 bridge checks failed against the empty interface. As an independent
control, adding movement endpoints to the original department totals through
2025-12 gave 3,180 people. Division totals V1 through V6 were 508, 504,
520, 571, 555 and 522. Reclassifying the same departments under 2026-01
boundaries gave 541, 540, 512, 518, 542 and 527. Twelve departments changed
division. Both lists sum to 3,180 before any January movements.

Removing the baseline and repeating a January hire under a different move
ID and sequence incorrectly raised hires from 30 to 31. Checking only the
last destination missed the impossible chain. On Node 24.24.0, two duplicate
hire cases and two malformed movement kinds failed (35/39 passed). A hire,
exit and rehire without a baseline remained valid.

Reversing the full movement chain from the close when opening evidence
is absent now rejects both duplicate hires without inferring an opening.
All 39 bridge checks and 251 local checks passed. All 816 month/path
balances reconciled, including the division totals above. Reversing the
input order of periods, paths, movements and snapshots produced the same
results by month and path. These are protected counts, not viewer data.

Astra closed local reconciliation at `b48ee7d`. Three simultaneous
compiling changes counted internal transfers as inbound, counted repeat
departures as distinct people and skipped reverse validation. Ten checks
failed. Restoration matched the reviewed hashes and returned 39/39 bridge
checks and 251/251 overall with no skips.

## E02 headcount disclosure

Seven checks failed against the empty projection. Only the 24 reporting
months are candidates, not the opening baseline: 24 x 34 = 816 scopes
and 816 x 6 = 4,896 headcount cells. The threshold applies to distinct
people, not event counts. This projection does not certify hours or pay.
Across the synthetic reporting months, 156 of 1,596 observed department
and contract-band groups had fewer than five people, spanning 23 months.

The first projection left a four-person transfer recoverable by subtraction,
accepted an incomplete month and treated a previous boolean as integer zero.
Three of 11 checks failed. After correction, 11/11 focused and 262/262
local checks passed. Two earlier full runs failed intermittently, one in
the ledger suite. The cause was not isolated. The synthetic seed returned
4,896 available headcount cells. Each direction independently matched
144 monthly transfer pairs and 864 events, not 1,728 separate transfers.
Small-pair suppression was exercised on separate fixtures. No Fabric
publication, agent permissions or cross-channel checks are implied.

Review exposed embedded synthetic person keys in path metadata and
iteration of unbounded previous-edition keys. Three new cases failed
before correction. The corrected projection rejected an embedded key
in a full-seed label without echoing it. All 14 focused checks and
265 local checks passed with no skips.

Astra closed the local headcount projection at `35799cf`. Five simultaneous
mutations changed the threshold, disabled complementary pair suppression,
accepted incomplete months, treated false as zero and missed embedded keys.
Eight checks failed. Restoration matched all reviewed hashes and returned
14/14 focused and 265/265 overall. This does not certify payroll disclosure.

## E02 department contract mix

At `35799cf`, across 25 closes including the baseline, 144 of 1,800
department-band groups were empty and 156 had one to four people.
The new checks failed twice in 37 replay tests. D31 changes the synthetic
mix, not the disclosure threshold. The original 2,184 movements have
canonical SHA-256 `20a3401ec57949b721d76e95cca2c92bd0850598f19e5365332c1eae253c2f56`.

After rebalancing, each of the 1,800 groups has at least six people.
The movement digest and the original 70/20/10 opening mix are unchanged.
For all 600 month/department keys, summed snapshot ticks and monthly
employment ticks and cents matched the original aggregate SHA-256
`ccda751a2b6246dffa35fdc2136b78803a79b070ccf168ad7bfd9fbc33bf4ac3`.
The new sorted compact seed JSON SHA-256 is
`001077096090253778c6393e6472cbdece829abd572edaf26129474fd515d93c`.
All 37 focused checks and 269 local checks passed without skips.

Astra closed D31 at `ca2112c`. Reducing the swap count to four left 144
groups below five. Changing one movement ID broke the ledger digest.
Restoring both changes matched all four reviewed hashes and returned
37/37 focused and 269/269 overall.

## E02 FTE and employment cost

The empty metrics interface failed 40 of 41 checks. Only the interface
shape passed. Before overtime, D01 held 116 people in both months:

| Month | 40 / 30 / 20 h contracts | FTE-day ticks | Average FTE | Base plus charges (EUR) |
|---|---|---:|---:|---:|
| 2025-06 | 101 / 9 / 6 | 132,900 | 110.75 | 1,063,200 |
| 2025-07 | 91 / 19 / 6 | 134,230 | 108.25 | 1,073,840 |

Divide ticks by 40 and the month's calendar days. July has one more
day, so monthly cost rises even though average capacity falls.

Two initial checks used the small fixture's enterprise ID `E` rather
than the generated `ENT`. Correcting the lookups gave 41 passing checks.
Five further cases failed: missing payroll coverage, sibling and adjacent
band disclosure, the reserved `ALL` band and an embedded person key.
The last probe put the key in 816 projected cells before correction.

After correction, 46 focused checks and 315 local checks passed without
skips. The rebalanced seed produced 816 scopes, 13,056 available cells
and 288 directional pair rows. All scopes reconciled closing ticks to
contract counts and cost to base plus charges plus overtime. Enterprise
cost of 66,925,624,910 cents includes 126,008,910 cents of synthetic
overtime exactly once. D01 overtime rose from EUR 1,531 in June 2025
to EUR 1,589 in July. This is an illustrative schedule, not evidence
that reduced hours caused overtime. No Fabric publication was tested.

Review found that renaming or reparenting a department could expose
34,700 July day ticks and 1,100 closing ticks. With 30 people and a
last-day change, (1,200 - (34,700 - 1,100) / 30) / 20 reveals four
prior part-time contracts. Suppression now follows the department
through each month's hierarchy. Two metadata fixtures initially omitted
the key they tested. Both now verify the person and contract references
before testing rejection. A separate full-seed label probe rejected an
embedded nonstandard person key without echoing it. All 53 metrics checks
and 322 local checks passed with no skips.

## E01 family ledger, 2026-12-18

The exact browser queries ran via Rayfin CLI against Direct Lake under
the developer identity. For 2026-11 Costs, 96 unit/account rows reconciled
to -77,482,116 actual and -44,040,350 plan in cents. The signed difference
of -33,441,766 cents matched an independent sum of 192 generator balances.
This is a family variance, not the headline across all six families.
It does not prove a hosted viewer session.

Node 24.24.0 passed 141 cases, including 16 ledger checks. The local
546 x 974 browser used an in-memory CLI snapshot, never packaged. In dark
mode Costs > North > U01 > ACC36 showed a EUR 320,000 one-off charge
against zero plan and both source references. In light mode changing to
East then U11 retained focus and showed six accounts. A failed reload
cleared the ledger. Fixed the selected region foreground and verified
East in light mode. Wide-screen drill QA and hosted sign-in remain open.
Rayfin updated the existing item with zero skipped connectors. It reported
three warnings whose text was not retained. Endpoint health returned 200.
Sol closed only the local ledger slice at `a64bfc6`. Removing run and
budget guards compiled but failed three assertions. The tester verified
the original reader hash, clean diff and 16 passing cases after restore.
The restored full gate passed 141 cases.

## F03 connected gallery, 2026-12-18

The empty loader failed four lifecycle checks and never started the fifth
read. The navigation check now has a three-second timeout. The first
`--finance` package left the switch off. The connected package must enable
the route without embedding destination IDs or changing the offline package.
The original deployed site's 24 assets matched the illustrated shell.
Rayfin's dry run selected the recorded deployment with only `finance`,
no new workspace or capacity assignment and no warnings.

The in-place update returned success. Status confirmed the same item
and workspace. The final Node 24.24.0 gate passed 125 cases after two
intermittent Python subprocess failures during parallel browser checks.
The unchanged ledger test passed in isolation. Sol approved the local
checkpoint, not task closure. Edge exercised selection and open-month
recovery with a local fixture, not a viewer session. The browser run
was stopped after hanging; final layout and live reads need confirmation.
Sol closed the local slice at `f898769`. Removing the ready guard and
disabling the finance switch caught late disposal, stale month and package
failures. Both checkout hashes were restored. After a parallel packaging
timeout the serial focused run passed seven cases and the unchanged
Node 24.24.0 gate passed 125.

## F03 embedded viewer boundary, 2026-12-18

The SDK harness replaces the Microsoft imports at bundle time. Before
the handoff implementation, 37 cases failed on the old key-only factory.
Four more cases exposed an authenticated anonymous session, a missing
user and a viewer change before or during a read. A signed-in flag alone
does not identify the viewer who requested the result.

Sol reproduced a cleanup exception masking a sign-in failure. The test
harness reproduced the unsafe diagnostic during explicit disposal and
after both a rejected handoff and an empty session. See [Lessons](LESSONS.md).

Sol closed the local viewer client at `dfb50c8` only. Removing the anonymous
and post-query checks and rethrowing the SDK cleanup error compiled but
failed four of 45 cases on Node 27 alpha: anonymous access, disposal or
viewer change during a read, and unsafe cleanup diagnostics. After restore,
the source and tests matched Git after LF normalization and both original
CRLF checkout hashes matched. On Node 24.24.0 all 45 focused cases and
119 full-suite cases passed. The minified browser ESM was 344,395 bytes.

The offline checks cannot establish that a hosted viewer receives the
intended identity. Use [the embedded checks](DEPLOYMENT.md#embedded-finance-prerequisites)
before claiming a live app connection. Do not use a CLI session instead.

## F03 finance reader, 2026-12-18

The first reader query returned HTTP 400 because `[run_id]` is not a
measure. Read `SELECTEDVALUE('Period'[run_id])` at the selected close.
The corrected query against `01 Measures Direct Lake` returned six
November 2026 families. Reshaping the Power BI JSON response to aligned
SDK columns and rows gave 172,348,395 actual cents, 194,968,791 plan
cents and a signed gap of -22,620,396 cents. The separate model verifier
also matched 23 closed months, one open month and six bridge steps.

Node 24.24.0 passed 74 offline tests. The minified browser ESM bundle
of `src/finance-client.mjs` built in memory at 335,820 bytes. This is not
a hosted app test. Rayfin connector registration, browser authentication,
Arrow decoding, ordinary viewer access, denial and recovery remain unproved.

Sol closed the local reader slice at `3fd0d99`. Replacing the period lookup
with `[run_id]` and removing the mixed-run check preserved JavaScript syntax
but failed both intended tests. The tester confirmed the original reader
SHA-256 and 74 passing cases after restoration. A staged Rayfin `finance`
connector restricted to delegated `executeQuery` returned six November
families and the same signed gap through CLI invocation. The restored reader
rejected the open December 2026 result. This CLI path uses the developer's
identity, not a hosted viewer session.

**Sprint 0 · 2026-12-17 · readiness and proposed product gates**

## F02 manufacturing rehearsal regression

Start `node .\scripts\preview.mjs --qa` and open the printed loopback URL in a fresh tab on Home. Run `await (await import('/tests/rehearsal.browser.mjs')).verifyRehearsals()` in the browser console. Expect `Both rehearsals passed`. The module restores both tab storage entries in `finally`. It is not shipped. The offline gate checks syntax, not browser behaviour.

Against `7a83502`, the browser checked invalid storage recovery, role restrictions, approval invalidation, timeout recovery with one submission and receipt, incomplete shift data, handover, verification, unchanged 72 units and reset. Changing the stock deduction from two to one failed at the EUR 96 split assertion. The original source hash was restored and the original preview passed twice. Node 24.24.0 passed 60 offline cases. These are scripted local examples, not proof of Fabric authorisation, shared state, ERP connectivity or release readiness.

## F01 readiness

**Partial, not cleared for release.** Initial observations at 2026-12-17T11:57+01:00, followed by the [D22](DECISIONS.md) build authorisation. Configuration and workspace binding remain local and ignored.

| Observation | Evidence and limitation |
|---|---|
| Initial tooling at 2026-12-17T11:57+01:00 | Windows PowerShell 5.1, Git 2.56.1.windows.1, Node v27.0.0-alpha.0.0.0, npm 12.1.0 and Azure CLI 2.94.1. Node is a prerelease, not an approved Rayfin runtime. `fab.exe`, `rayfin.cmd`, `docker.exe` and `pwsh.exe` not found on PATH. No installation during this initial inspection. |
| Identity | `az account list` matched exactly one enabled default subscription and tenant from the local configuration. No account switch. CLI access does not establish developer, viewer or publishing rights. |
| Capacity | `az resource list` scoped to the subscription and `Microsoft.Fabric/capacities` found one matching name. Fabric `GET /v1/capacities/{id}` matched the configured name, F64, Active. `az group show` confirmed the configured Azure group exists in the same region but is not the capacity's group. Do not assume it is intended for gallery resources. |
| Initial workspace discovery | No unambiguous gallery match. Existing workspaces were not reused. |
| Provisioning and readback | At 2026-12-17T12:31+01:00 the local `gallery-probe.py check-lakehouse` returned 0. The default CLI profile had changed. Explicit subscription and tenant validation without switching accounts confirmed one bound Fabric-App-Demos-Gallery on the active configured F64. Verified 14 root folders, two items, zero notebooks. `01 Executive Briefing` holds `F01_Facts` with default schema `dbo` and SQL endpoint provisioning status `Success`. This is not a data query. |
| Native tooling | Private Windows ARM64 Node 24.24.0 and Rayfin CLI 2.1.0 run locally. `login status --json` reported a keychain error, not a verified identity. No interactive or plaintext fallback. Connector inventory lists semantic model, SQL analytics, SQL database, warehouse and Fabric IQ MCP, not Eventhouse. This limits this CLI probe, not necessarily other versions. |
| Pending | Viewer and restricted identity, native access, preview eligibility, tenant settings, licences, external processing consent, rights, retention, spending ceiling and owners. Confirm before affected probes. No agent calls or changes to tenant settings. Retain the dedicated workspace for further probes. Do not delete shared capacity or existing items as rollback. |

Bootstrap checks: `powershell.exe -NoProfile -File .\scripts\check.ps1`. Before exclusions and staging the suite returned 1 (two failures: local config not ignored and missing tracked files). Isolated no-suite, empty-module, passing and failing fixtures returned 1, 1, 0 and 1 respectively. Build, lint, release and benchmarks are not applicable until application tooling exists.

For testers, owners and reviewers. Can someone reproduce each claim, show where it fails and restore a known-good run? Local bootstrap and metadata reads do not prove any product gate. Research examples are arithmetic expectations. No task is closed.

## F02 local gallery probe

Before the catalogue expansion, a compiling search mutation (`every` to `some`) failed the missing-term test. Removing the North charge failed the single-posting witness. Restoring the original files returned SHA-256 prefixes `348D11739368222A` and `4F5803957CF26740` respectively. Both local gates returned 0. These checks do not close F02 or F03.

On 2026-12-17 the authorised F64 was resumed from Paused. The gallery workspace was renamed in place to FabricAppDemos and verified against the original workspace ID and capacity. Added `14 Spare Parts Assistant` and `15 Manufacturing Kanban`. Readback found 16 unique root folders including Gallery, two items, no notebook and a successful Executive SQL endpoint. Folders alone are not deployments.

On 2026-12-17 the browser canvas at 1280 x 720 showed 13 cards. Searching `fleet` returned 07 and 08; Mobility narrowed the result to 08. An unmatched search returned zero and Clear restored 13 and focused Search. Manufacturing returned four, adding Finance left one, and Defence returned two. `#/%ZZ/guide` showed Page unavailable and offered Home. Browser Back from Guide restored the search and originating link.

In light and dark modes all 13 Guide routes showed five sections, Explore reported unavailable and Connections opened. No horizontal page overflow on those Guides. At 629 x 729, both themes showed two fleet cards, the five-section Connected Car Fleet Guide and unavailable Explore. Home restored `fleet` and focus to Guide 08. The document measured 615 CSS px wide. The preview was restarted on a new loopback port after interruption and all seven asset lengths matched disk.

After the photographic refinement at 580 x 729, all thirteen covers decoded. The first card measured 173 CSS px high and the page width was 566 CSS px. Light and dark captures showed two complete cards and the start of the third. Tags > Finance returned three. For the history regression, start `node .\scripts\preview.mjs --qa` and run `await (await import('/tests/history.browser.mjs')).verifyHistory()` in the fresh Home page. Fleet + Mobility, Guide 08, Home, Clear, hospital, Back twice previously returned hospital without Mobility and focused the count. The corrected build restored fleet, Mobility, one result and focus on Guide 08. The test module is excluded from the deployment package.

These scripted browser interactions do not prove keyboard-only use, screen reader behaviour, all breakpoints, reduced motion, complete screenshot coverage, actual source loading or native hosting. No model, agent, permission or streaming assertion follows from the local preview.

## F03 Executive Briefing seed fixture

Local generator only, 2026-12-17. Run `node .\tests\ledger.test.mjs` with Python 3 on PATH. The same generator is intended for a Fabric notebook; the browser must not load it or its output. No notebook, Delta write, model refresh or delegated query is proved by this fixture.

The initial candidate failed six independent checks covering versioning, timestamps, source identity, processed growth and regional fee/cost direction. A further witness found 752 nonzero postings in the supposedly one-off account. With a zero baseline and one North Retail posting, the local gate returned 0 (three bootstrap and thirteen ledger tests). The run has 24 periods, 16 units, 36 accounts, 27,072 signed balances and 752 separate processed values. December 2026 is open with plan only.

November 2026: EUR 1,949,687.91 plan versus EUR 1,723,483.95 actual, a shortfall of EUR 226,203.96. Removing the single EUR 320,000 charge would put contribution EUR 93,796.04 above plan. Net fees rose while blended yield fell from 22.48 to 22.10 basis points. These are synthetic reconciliation targets, not live results.

## Evidence matrix

Keep one row per task and revision with UTC run ID, Central European observation time and offset, tool versions, environment class, fixture digest, exact commands and exit codes, expected and actual output, proof references, skips, reviewer and unresolved decision. Never store credentials or raw private prompts. For release require these independent counts, not a single green summary:

| Gate | Required evidence | Present status |
|---|---|---|
| G1, G7 | Full Home search/facets, Back, isolated preview failure and sixteenth-entry rollback to fifteen | Not run |
| G2, G3, G9 | 15 witnessed end-to-end flows, 15 independent Guide walkthroughs, 15 changed-source traces; real stream arrival and recovery for 04 and 08 | Not run |
| G4 | 15 scenario folders, 15 distinct semantic models, 15 distinct agents, 7 physical ontologies under D20 and matching item inventory | Not run |
| G5, G6 | 15 native Ask, 15 Studio and 15 direct agent MCP successes with corresponding refusals; 7 separate ontology reads and denials. Verify imported safe configs and metadata access | Not run |
| G8 | All approved gates, independent review, rights, cost, supported client, rollback and explicit release decision | Blocked pending approval and evidence |

## Test design

1. **Reconcile first.** Verify keys, ordering, seed, counts, units, active dates and denominator on a tiny hand fixture in each brief. Compare real generated Fabric records with model results, displayed numbers and AI scope. Verify exact unrounded totals before display tolerance. Check the [research counterexamples](RESEARCH.md) against the chosen brief conventions, not a different illustrative population. Preserve expected outcomes before implementation.
2. **Prove real change.** In an approved isolated run, record source, model and UI cutoffs before and after a controlled change. For a stream trace sequence through producer, ingestion, saved query, provisional display and sealed model. Include duplicates, ties, out-of-order arrivals, a late correction, silence, clock skew, a stopped producer, replay and two sessions on different runs. A moving browser clock fails this test.
3. **Exercise edges.** Empty, one row, all zero, flat series, missing/invalid/non-finite measures, conflicting IDs, exact and over-limit ranges, daylight-saving shifts, closed markets, incomplete cohorts and hidden future revisions. Each fixture has exactly one outcome. Change filters rapidly and check a late answer cannot replace a newer slice. Verify no side effects on refusal.
4. **Prove access and integration.** Test authorised viewer, restricted model role, metadata reader and denied account. Confirm no model-role inference for Eventhouse. Test unpublished agent, unsupported client, expired validation, missing permissions, incorrect binding and forbidden scope. Compare discovered tool output to the same run. Review clipboard and exported client descriptors against a strict allow-list. Studio and client processing locations require documented consent.
5. **Home examples.** Full-access manufacturing parent returns 03, 04, 06, 07, 14, 15; Finance function returns 01, 06, 12; intersection is 06. Searching “fleet” returns 07 and 08, selecting Mobility leaves 08. Defence returns 11 and 13; Civil resilience narrows that to 13, Purchasing to 11 when selected alone within Defence. Search “Palafabric” returns only 13. Clear returns fifteen, occupying eighteen wide tracks over five rows. Test an empty intersection, a changed permission and a failing preview without resetting other results.
6. **Visual QA.** Use the `qa` flow at representative compact, medium and wide windows, for example 390 × 844, 1024 × 768 and 1440 × 900 CSS px, both themes, increased zoom, keyboard, screen reader and reduced motion. Capture one labelled screenshot per checklist state and record keyboard and spoken behaviour separately. Exercise loading, empty, valid zero, error, stale, disconnect, denial, return focus, Guide, Ask and copy failure on every route. Verify chart/table parity, globe and twin fallbacks, token contrast and no clipped controls.
7. **Capacity and performance.** Measure time to first usable card, route-ready and filter response percentiles, event-to-screen delay, agent completion, model refresh, memory, throttling and capacity consumption under cold, warm and concurrent load. Record sample count, seed, client, capacity and workload. Agree thresholds and benchmark regression rule from F07 before product work. Exceeding approved limits blocks release.

## Targeted review witnesses

The [independent review](REVIEW.md) covered the original twelve only. These are proposed checks, not executed product tests or a review verdict. Require fresh independent review of 13 through 15 and the expanded shared contracts.

- In [Palafabric](experiences/13-palafabric.md) compare both editions at 09:00 +01:00. Require 2 then 1 services needing clarification, 4 then 2 offers, one Unknown throughout. Match graph and table citations; the correction must be absent at the original cut even through MCP. Repeat with extra copies. Check no old answer or review survives a changed cut, cancellation preserves the brief, denial purges it and no review content reaches storage, logs, clipboard, agent or network.

- Replay the exact same snapshot on two pages and in the model and agent. Pause 04 at 90, publish a correction to 92, reconnect while paused, then resume. Reject the old answer even with an identical event cutoff. Reopen the original historical edition. Repeat correction versus conflicting delivery and missing-snapshot refusal on 08.
- Compare original and corrected knowledge cuts on the late 03 inspection, 08 hold and 11 cancellation. Verify event details, joins, graph, model and agent agree at each cut. Test 08 at both thresholds with the same 70% car. Unsupported scope must refuse on every channel.
- Rehearse the actual controls with a second presenter: inspect 03 Contradicts without a write, distinguish 05 signed −2 h from zero delay and select three delivery months then expand 06's evidence drawer. Inspect maintenance records on two separate 04 interruptions and compare 06 supply cover with signed tonnes.
- Verify typed request/response and pagination semantics with invalid units, arithmetic overflow, empty versus partial coverage, mismatched continuation and stale revision. Reconcile same-numbered tranches on two 11 lines and positive and negative allocation residuals in 12. Verify a 07 failed attempt survives grade filtering and a 02 repeated mover cannot be recovered through complementary cells.

## Future delivery loop

After authorisation, record these proposed full-loop folders in project rules: `src\streaming` and `src\concurrency` for ordering, timers and multi-session races; `fabric\contracts`, `fabric\generators` and `src\formats` for schemas, registry and client exports; `src\persistence` and `src\writes` for any later approved durable writes. Apply the stronger loop to equivalent boundaries even if moved. Operational writes remain out of scope. Full loop adds adversarial real inputs, full suite, every shipping configuration, broader mutations and independent strong-tier diff review.

- Separate tester, owning coder and reviewer contexts in a fresh isolated task worktree. Tester verifies the fixture and proves behavioural red. If a missing interface prevents red, coder supplies only a stub, then tester confirms red. Coder reproduces red, implements and runs targeted tests, suite and build. Same coder owns fixes. No weakened tests.
- Reviewer independently reruns the exact green diff and applicable gates. Future `scripts\check.ps1` must fail immediately on native nonzero exit and include lint, build, full tests and applicable release checks. Read actual exit codes before a separate checkpoint commit. Run the shipping release configuration once per slice. Record justified unavailable gates, never presume success.
- After reviewed checkpoint, coder applies compiling mutations to clean owned files. Tester independently observes failure, then verified restoration and matching hashes. Example mutants: duplicate a bridge row, reverse FX, remove watermark checks, count a transfer as an exit or accept an old reply. Mutate paired guards together where necessary. A compile failure is not a kill. Same reviewer validates restoration and alone closes the task. Record closure before any approved local merge.
- All architecture, design, documentation and reviews require GPT-6.3 Astra under the user's instruction. Verify model attribution and stop rather than substituting. User selects the next task. No git workflow until setup is separately authorised.
