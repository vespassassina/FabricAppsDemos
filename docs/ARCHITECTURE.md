# Native Fabric architecture

**DRAFT / pending user approval · 2026-12-17 · proposed, not tenant verified**

For platform owners and implementers: can a single native gallery prove fifteen independent governed stories? The acceptance standard is a real inventory, identity matrix, data-change trace and integration transcript per story, not a plausible screenshot. [Decisions](DECISIONS.md) and [gates](PLAN.md) control scope.

## Ownership and topology

One capacity-backed workspace. Proposed shared folder `Gallery` owns one native Fabric app item, its generated Rayfin TypeScript bindings, functions, routes, theme primitives and reviewed deployment registry. Load one route at a time. The shell owns no business arithmetic. A route is not a separately deployed security boundary. Check that one app can reference all intended items, fit platform limits and preserve Back/deep links. Otherwise pause for a native multi-item decision.

Each brief names a workspace folder, an owner role and a source profile. Inside that folder prefix logical items with its two-digit ID. These are **planned item roles**, not provisioned names, IDs or assumptions about supported folder APIs:

| Profile | Items owned by that experience |
|---|---|
| Every entry | Semantic model `Measures` with glossary and role policy, Fabric data agent `Analyst` with tested source bindings, and the selected source profile below. The domain owner approves data and measures; the integration owner verifies links and consent. Guide content is part of the app, not the agent. |
| Graph add-on | 03, 05, 07, 08, 09, 11 and 13 also own a physical ontology `Context`. For other entries show model relationships in Guide and mark ontology ID and ontology MCP as not applicable. A missing required ontology is a failure, not this state. |
| Batch | `Seed` notebook generates deterministic snapshot tables in `Facts` lakehouse. Validate complete run, refresh the model and verify ontology bindings before promoting. |
| Stream | Batch plus an approved Fabric-hosted synthetic producer `Emitter`, `Feed` eventstream and `Events` Eventhouse with KQL database and named saved queries. Retain an aligned, deduplicated facts snapshot for governed measures. Probe the producer runtime, ingestion method, scheduling and cost first. |

The model owns calculations and totals across UI and agent. Prefer model-backed ontology bindings where supported; otherwise bind approved curated keys to the same run and verify joins. No calculated totals from ontology traversal. The app's route code stays with the shared app; scenario-owned Fabric items belong in the scenario folder. Studio objects and client configuration are **external references**, not Fabric items. Inventory generated child items and managed endpoints under their parents. Verify create, move, list, update, rebind, restore and retire support by item type. Never flatten unsupported items into root silently. A folder is organisation, not storage isolation or access control.

## Data contract

- Each table key in a brief is scoped by `runId`. Dimension IDs are stable synthetic identifiers; fact foreign keys must resolve to exactly one version for the effective instant. The immutable run manifest fixes seed, generator and dimension versions, policy versions, business clock anchor and mode. Append-only observations can advance inside that run. Each published snapshot holds its own source watermarks, row counts and content digest. Shared dimensions are generated locally from the same version, not joined across demos. No production imports, personal data or third-party prices.
- UTC instants in storage; unless overridden, group by Europe/Brussels Gregorian calendar, Monday week start, half-open intervals including start and excluding end. A date means the local business date, not a UTC truncation. Show ISO dates and 24-hour Central European time with offset, including repeated DST hours. Use elapsed UTC time for durations. Date-only snapshots represent local close. Historical as-of time, ingestion time and query time are distinct.
- Brief sizes are trial targets. Use fixed-point amounts and rates, sum before rounding, display money to two decimals and percentages to one unless a brief overrides. Ratios divide filtered totals, never average percentages unless stated. Missing required inputs, non-finite values, invalid units or zero denominators yield unavailable with a reason, not zero. A complete observed zero remains zero. No matching records is empty, not a zero KPI. Reject invalid keys and conflicting duplicates; identical repeat events count once. Report coverage for partial inputs; never label a partial sum complete.
- Operator selects an approved seed and anchor, creates a new isolated run, checks it, then switches one validated registry version. Do not mutate published snapshots. Pin existing sessions to their run; if a source cannot retain it, stop and prompt reload rather than mix versions. Roll back by selecting the last complete supported run. No automatic deletion. Reset restores the route's default view within that run, not its data. Replay preserves event IDs and relative times under a new run and visibly separates simulated time from wall time. It is not live.
- An operator-approved freshness policy per feed defines expected cadence, grace, lateness allowance and maximum retained age after probing. A source is stale when its expected watermark is missed beyond grace, even on successful queries. Batch health tracks scheduled run completion, not the age of a selected historical date. No policy or no watermark means unknown. Once retention expires clear prior values. Cap rows, dates, query duration, fan-out and payload sizes before processing using one policy per source, measured in Sprint 0. Page large tables with stable key tie-breaks. No unbounded client fetch.

### Snapshot and historical time

1. Every mutable business record has its full logical key, effective instant or interval, `recordedUtc` (first available in Fabric), positive integer `revision` and operation (replace or withdraw). These fields are implicit in brief schemas; do not add a second revision to an already versioned table. Historical status transitions have effective start in the logical key. Revising one transition never overwrites a later transition. Select the highest accepted revision per key recorded by the knowledge cut, remove withdrawals, then resolve effective intervals at the business instant. A backdated entry recorded later cannot affect the earlier cut. Scheduled future activity uses the schedule **known** at the cut, not a later outcome. Where publication or approval also matters, require both recorded and released by the cut.
2. A stream observation key is `(runId, source, device or vehicle, sequence)`. Revision 1 is the original. Only the authorised producer's next revision naming the immediately preceding accepted revision, with correction reason and recorded instant, can supersede it. Compare canonical business payloads excluding transport retry metadata. Identical delivery of the same revision is idempotent. Conflicting payloads at the same revision, unauthorised edits, broken chains and impossible future observations are quarantined with counts, not last-write-wins. A late new sequence is not an edit. Resolve revisions before ordering by event time then sequence per device.
3. Publish an immutable `(runId, snapshotRevision)` with increasing revision, event cutoff `C`, knowledge cutoff `K`, source offsets and model/ontology binding versions. Include only data within recorded offsets and known by `K`. Seal a stream window ending at `C` after the approved lateness allowance and coverage checks. New data or corrections after publication produce a new snapshot, even if `C` is unchanged. Historical **as known** defaults to the original archived cut (for a stream, its first sealed revision, with actual `K` shown). A later corrected edition must be selected explicitly in historical mode. No archived cut means unavailable. Future evidence can appear only in a separately labelled later edition.
4. Publish the pointer only when the changed facts, model and required graph can serve that exact snapshot. All confirmed panels, pages, drill, Guide metadata, Ask, Studio and MCP demonstrations share that tuple, both cuts and filter context or decline. Provisional saved-query traces have their own event watermark and read offset, never feed sealed totals or answers, and freeze with the view. No claim that pinned reads are supported until F03–F06 prove them.

For [13 Palafabric](experiences/13-palafabric.md), project edition-specific notice versions and links from Facts, not a latest-only graph filtered in the browser. Prove both absence of later links at the original cut and their presence at the corrected cut. A missing edition blocks that traversal. The local tabletop brief is view state, never an ontology write, agent input, export or workflow trigger.

### Logical domains and scoped results

All columns are required unless explicitly optional, open-ended or inapplicable by variant (for example an external transfer boundary). IDs are nonempty opaque text, never numbers for arithmetic. Composite references include every parent key component in the same run; reference a stable lineage before resolving a revision, or specify the complete frozen version. Sequence, counts and revisions are integers; counts non-negative except signed differences. Flags are booleans, categories closed enumerations, dates local ISO dates, months year-month, instants UTC with offset, and currency codes ISO 4217. Physical quantities, money and rates are finite exact decimals with explicit unit and direction. Accept null for an open interval end, not a fabricated future date. Invalid or absent required fields are coverage failures, not defaulted values.

Use exact decimal products and rational division through aggregation. Round nearest, ties to even, only at final display or explicitly specified monetary allocation. Preserve the exact sum before rounding. Validate representation and physical precision with the chosen SDK and engine; an unsupported precision, overflow or lossy conversion blocks the affected result with `numeric-range`, never truncates, wraps or silently uses floating point. F07 fixes physical bounds, not business rules.

| Boundary | Minimum logical fields |
|---|---|
| Request | Unique request ID, entry and query key, registry and definition versions, run and snapshot revision, `C`, `K`, half-open interval or selected business date, typed facet IDs and allowed scenario values with units, reporting currency if applicable, sort field and direction, positive page size and optional opaque continuation. Resolve latest once before fan-out. Bind continuation to authorised viewer, complete scope, snapshot and stable final primary-key tie-breaker. Reject stale or mismatched tokens. |
| Result | Echo request ID and resolved scope including versions, cuts and applied parameters. Include checked time, source watermark, freshness, outcome, typed rows with evidence keys, full-slice totals, measure units, valid and expected counts with grain, exclusion reasons, applied order and optional next token. Coverage and totals span the whole slice, not the page. A missing value carries a reason. |
| Outcomes | `complete` includes valid zeros; `empty` means a successful query with no matching population; `partial` means expected records or inputs missing, even if none valid. Show coverage and only independently complete measures or explicitly defined qualified-subset ratios. `suppressed` reveals no protected count or complement. `error` carries safe code, operation, reason, next step, retryable flag and correlation ID without data. Denial returns no protected context. Staleness is separate from completeness. |

## Reads and identity

1. Resolve authenticated viewer, authorised entry, version, run, filter IDs, period and display units server-side. Validate typed inputs against allowed values. Reject unknown IDs, mixed contexts and out-of-range requests. Never accept a client-supplied endpoint or executable query. Tie each reply to the latest request and context; drop superseded responses and clear data on identity or permission change. No cross-user result cache.
2. Use semantic model `executeQuery` with **delegated identity only**, fixed query templates and allowed parameters. Test positive and denied roles in the actual viewer context. RLS applies only when supported and evidenced on this path. Lakehouse SQL analytics connector is read-only; SQL-type connectors default to application identity (currently app item owner), with delegation options. Do not inherit that default for restricted data or introduce CRUD through warehouse or SQL database.
3. Eventhouse connector is **preview, application authentication only**. Use saved queries with typed parameters and bounded windows, never arbitrary client KQL. App viewers may get results without database access. Only common synthetic event projections are allowed; no model RLS inheritance or delegated/workspace identity assumption. Verify app entitlement before each request. Reject restricted scenarios on this path. Owner transfer or revoked permission invalidates health until retested.
4. Ground each `Analyst` in its own model for measures and curated ontology for relationships where supported. Ask passes an explicit permitted filter and as-of summary with the question; require returned measure, scope, cutoff and supporting keys. If the service cannot honour the slice, decline comparison. Check numeric claims against a model query, disclose mismatches and withhold unverified numbers. Instructions alone are not authorisation. Verify agent, Studio and MCP source permissions independently. No writes, arbitrary tools, personal details or cross-entry retrieval. Minimise logs to correlation, status, timings and versions.

## Registry and integration proof

One reviewed record per entry holds immutable slug, display order, folder reference, route module, taxonomy, preview query, token set, owner, freshness policy, run, version and item bindings. Store resolved tenant, workspace, app, folder, source item, model, ontology and agent IDs, approved Studio destination, actual MCP server address, transport, sign-in method, required scope, approved client format, validation time and evidence reference in a permission-filtered registry. Keep secrets, access tokens, private connection strings and authorisation headers out of this registry, UI, clipboard and logs.

Validate unique slug, order, ownership and non-shared scenario IDs, allowed hosts, item types and workspace membership against inventory, not string shape alone. Fail closed on mismatches. An operator registers a new folder and bindings, supplies its brief, route, tags, preview, policies and two themes, runs the same tests and promotes a new manifest. Derive Home and routes from that manifest. Isolate invalid candidates, retain the prior valid version and report rejection. Retirement requires a separately approved reversal plan.

| Channel | Proof required for **each** entry |
|---|---|
| Native Ask | Supported authenticated call to its own published, described and permission-tested Fabric data agent. Verify the brief's question, evidence and refusal. No assumption that a native connector exists. |
| Copilot Studio | Connect that published agent to an approved Studio agent using same tenant and signed-in account with item/source rights. Confirm the correct connected agent was used, run the same scoped question and compare results. Verify allowed handoff destination. Publication and boundary approval required. |
| Data-agent MCP | All fifteen. For a published agent the documented URL pattern is `https://api.fabric.microsoft.com/v1/mcp/workspaces/{workspace_id}/dataagents/{data_agent_id}/agent`. Use actual inventory IDs, Streamable HTTP and a client with its own Fabric authentication flow for `https://api.fabric.microsoft.com/.default`. User or service principal tokens are documented; propose signed-in user for demos. Client handles bearer auth outside the gallery. No dynamic client registration or client identity metadata: clients needing automatic discovery of these cannot connect unaided. |
| Ontology MCP | Graph add-on only. Resolve the configured service address for this ontology from the approved environment. Verify tenant, workspace and ontology, interactive sign-in and documented scope `McpServers.FabricIQOntology.All`, protocol initialisation, tool listing and a permitted relationship read in the chosen independent client. Confirm wrong-scope denial. Test actual copy/import without credentials. This is not a data-agent endpoint. |

Validate the data-agent URL with `initialize`, protocol completion, `tools/list` and `tools/call` using the published single tool's discovered name and schema, never a hardcoded signature. Match the model answer and test refusal. Negotiate optional MCP tasks for long requests only if supported; otherwise use bounded wait and a visible timeout. Validate the selected client's secret-free `mcp.json` format by import and an authenticated call. Include only display key, approved transport and URL plus non-secret client-required descriptors. No embedded auth header. Disclose client processing geography and permission requirements before handoff.

Microsoft's **ontology** instructions show both an Agent 365 tenant/workspace/ontology address and an environment-based form. Do not synthesise an ontology URL from IDs or choose by appearance. Resolve by supported discovery or actual configured binding and handshake. Until each channel passes show **Unverified** for that channel with configuration copy disabled. A changed binding, account, scope or expired evidence invalidates verification. If an independent client, direct agent invocation, folder lifecycle or required ontology path is unsupported, stop the affected gate and request a decision. Never substitute a screenshot or shared agent.

## Evidence

Microsoft Learn sources consulted 2026-12-17. Dates below are page updates. Confidence is high for documented distinctions, unknown for this tenant, composition, licences and preview availability.

| Source | Constraint and contrary evidence |
|---|---|
| [Fabric apps overview](https://learn.microsoft.com/en-us/fabric/apps/overview), 2026-12-16 | Native hosting, functions, storage, authentication and generated Rayfin APIs. Capacity or active trial for capacity-backed apps; a Pro app option does not license all workloads. |
| [Connectors](https://learn.microsoft.com/en-us/fabric/apps/connectors), 2026-12-16 | Model delegation differs from application-only Eventhouse and SQL defaults. Preview saved queries need measured latency and permission checks. |
| [Workspace folders](https://learn.microsoft.com/en-us/fabric/fundamentals/workspaces-folders), 2026-12-16 | Ten nesting levels, reserved names and characters; creation restrictions include Dataflows Gen2, streaming semantic models and streaming dataflows. Not proof every other lifecycle operation works. |
| [Data agent MCP server](https://learn.microsoft.com/en-us/fabric/data-science/data-agent-mcp-server), 2026-09-04 | Published agent exposes a single tool. Documented URL, Fabric auth and registration limits support a direct path without an ontology, not a promise of universal client compatibility. |
| [Ontology MCP](https://learn.microsoft.com/en-us/microsoft-copilot-studio/mcp-fabric-iq-ontology), 2026-12-17 | Preview, not production. Ontology tenant setting, ontology item, paid F2+ or Fabric-enabled P1+, Microsoft 365 Copilot for Agent 365 governance. Conflicting endpoint instructions require verification. |
| [Connected Fabric data agent](https://learn.microsoft.com/en-us/fabric/data-science/data-agent-microsoft-copilot-studio), 2026-12-01 | Preview. Paid F2+ or P1+, Microsoft 365 Copilot and applicable builder/management licences, cross-geography AI processing/storage settings and same-account permissions need review. Responses may leave Fabric geographic or compliance boundaries under Studio terms. |

These sources predate the platform probes. See [F01 readiness](VERIFICATION.md#f01-readiness) for verified capacity, region, workspace, items and CLI versions. A disconnected app account does not establish CLI state. Confirm cost and AI processing boundaries before additional paid services. Measure idle and concurrent capacity, storage, refresh, streaming and AI consumption before committing to a tier. Preview-only functions may rule out a customer demonstration under policy.

## D43 | Expanded synthetic snapshot

For each experience, `fabric/generators/depth_XX.py` is a standalone
Python standard library module. `generate()` returns a dictionary of
lowercase table names to `(schema, rows)` pairs. Use simple Spark DDL
(`field string,count long,amount double`), lowercase fields and tuples
of Python str, int, float or None. Keep large tables lazy. No credentials,
files, dependencies, Spark calls, random clock or network in generators.
Use unprefixed logical names. The seed adds `depth_v1_` exactly once to
new physical tables. Never mix snapshots with rehearsals.

Expose a bounded `decision` projection derived from those linked tables:
`ordinal long,period string,segment string,entity string,metric string,unit string,baseline double,scenario double,evidence string,sourcekey string`.
Use 6-500 rows per experience, unique positive ordinals, non-blank strings
up to 512 characters, finite doubles or null for unknowns. Group comparable
entities by metric, unit, period and segment. Put the most useful comparison
first. Explain the changed assumption, inputs and caveats in the evidence.
Source keys must identify real synthetic rows. Never expose individual
workers, patients or suppressed aggregates. Store money as integer minor
units in facts and convert once in the projection. No cross-metric totals.
## D44 | Deployment boundary

The root directory has no demo data bindings or executable telemetry.
Each child serves a local build, not an iframe or an import from the
gallery. Deploy with its own verified model, Assistant, and Analyst
metadata only. Only 05 has delegated Logistics SQL. Only 04, 08 and 09
include a telemetry function, restricted to the corresponding notebook.
Use verified HTTPS hosting URLs from the deployment registry. A folder
organizes items, not access: workspace roles and capacity remain shared.
Do not take over an identity or grant access to complete deployment.

## D58-D62 | Client CSP, AskPowerBI envelope and deterministic label layout

- **Strict `style-src 'self'` CSP**: HTML and SVG markup never emit inline `style="..."` attributes or `element.setAttribute('style', ...)`. Dynamic coordinates (HTML pin chip percentages `--pin-x`/`--pin-y` and responsive SVG scale floor `--svg-font-floor`) are set solely via `CSSStyleDeclaration.prototype.setProperty`, which satisfies `style-src 'self'` without `'unsafe-inline'`.
- **Bounded `AskPowerBI` envelope extraction (`src/connected.mjs`)**: `extractFabricIqAnswer` enforces a 32-block and 64 KB per-block bound before `JSON.parse`; JSON envelopes containing `Answer` (`Status: "partial"` / `"error"`) render clean prose rather than raw tool JSON, while empty/dropped results throw `Error('No text')` so the status element never renders blank.
- **Deterministic label and pin layout (`src/label-layout.mjs`, `src/twin-stage.mjs`)**: `clampBoxToBounds`, `estimateTextBox` and `placeLabelsGreedy` resolve overlaps via deterministic priority ordering and nearest-free-slot sweeps within padded viewBox or CSS-pixel bounds, keeping stems synchronized with displaced chips and preserving zero external runtime dependencies.

