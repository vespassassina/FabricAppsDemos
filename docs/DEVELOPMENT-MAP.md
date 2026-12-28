# Gallery development map | 2026-12-28

For presenters and builders. The gallery is 23 standalone protected Fabric Apps (`D44`-`D82`): the connected `fabric-app-demos-gallery` directory (`24` connectors + `7`-domain telemetry functions for in-frame navigation) plus `fabric-demo-01`..`22`, each with its own URL, manifest, model binding and lifecycle in workspace `FabricAppDemos`. Each numbered folder owns its Facts, Measures Direct Lake model (with multi-period `Decision`), 3-page native Power BI report and published Analyst. See [scenario actions](SPEC.md#v1-scenario-map) and [verification](VERIFICATION.md#d80-d82--v150-multi-period-generator-parity-agent--mcp-playground-guided-tour-hud-true-3d-perspective-03-rca--plant-oee-sunset-covers-in-frame-routing-experiences-21--22-and-hosted-F64-rollout--2026-12-28).

Every experience has five surfaces (`Explore`, `Report`, `Detail`, `Board`, `Guide`) plus `Connections`, Sticky Guided Tour HUD (`[data-tour-hud]`), `Ctrl+K` Quick Switcher (`#quick-switcher`), Prev/Next stepper rail (`.exp-stepper-rail`), and validated hash deep links (`src/url-state.mjs`):

- `Explore`: an interactive true-3D perspective CAD system twin (`src/cad3d.mjs`, `src/system-twins.mjs`, `src/twins-v11.mjs`, `src/twins-v12.mjs`, `src/twins-v15.mjs`) with 3-Slot Scenario Compare, `22/22` bespoke decision desks (including `src/rca-workbench.mjs` 4-stage RCA & Plant OEE on `03`), grounded Agent & MCP Playground (`src/agent-playground.mjs`), and deterministic 10-wave offline telemetry replay (`src/offline-waves.mjs`) on `04, 08, 09, 16, 18, 20, 22` when disconnected.
- `Report`, `Detail` and `Board`: 44 Decision and Evidence Workbenches plus 22 Executive Boards (`src/industry.mjs`, `src/depth-view.mjs`, `src/decision-sample.mjs`) with strict-CSP inline SVG depth tracks, interactive slicers, Markdown Briefing Export, formula-safe CSV export, DAX / SQL Query Inspector, `Ask Fabric IQ` and 3-page Power BI PBIR specifications (`66` pages, `331` visuals).
- `Guide`: a Presenter Flight Deck with the per-app lineage diagram, grounded Agent Playground and prompt launchers.
- `Connections`: 5 rows (`Workspace and items`, `Analyst`, `Agent MCP`, `Studio`, `Ontology MCP`) with secret-free copy actions and JSON-RPC / Studio YAML snippets.

On `03, 05, 07, 08, 09, 11, 13, 16, 17, 18, 19, 20, 21` and `22`, Explore relationships renders a zero-dependency interactive SVG Ontology Graph (`src/ontology-graph.mjs`) with `1-hop` neighbourhood highlight and entity inspection alongside the grouped scenario edge table, while `Connections` binds each experience's live V2 Ontology item (`F03, F05, F07, F08, F09, F11, F13, F16, F17, F18, F19, F20, F21, F22_Relationships`, `ontologyStatus: "active"`) over OneLake `depth_v1_*` tables.

| Demo | History | Visual and decision | Additional runtime or required graph |
|---|---|---|---|
| 01 Executive | 24 ledger periods | Cumulative variance, adverse recovery slider, region and unit drill | Signed close |
| 02 HR | 816 aggregate rows | FTE trend and movement reconciliation | Suppressed groups stay hidden |
| 03 Investigator | 72 line-months | Stop intervals and overlapping losses | `F03_Relationships` ((identifier withheld), `active`) |
| 04 Plant | 104 line-weeks | Review line tiles, missing heartbeat | Plant emitter (`F04_Emitter`) |
| 05 Logistics | 96 destination-months | Globe, route and ETA revision | `F05_Relationships` ((identifier withheld), `active`) |
| 06 MTM | 72 book-months | Mark bridge, price and FX sensitivity | Local shock only |
| 07 ML | 72 deployment-months | Drift by grade and deployment | `F07_Relationships` ((identifier withheld), `active`) |
| 08 Cars | 48 depot-months | Battery threshold and pickup availability | Cars emitter; `F08_Relationships` ((identifier withheld), `active`) |
| 09 Building | 96 room-type months | 3D BIM cutaway, vacancy and metering | Building sensors; `F09_Relationships` ((identifier withheld), `active`) |
| 10 Hospital | 96 ward-months | Staffed, blocked and occupied beds | Denominator switch |
| 11 Sustainment | 72 item-months | Stock projection with and without delivery | `F11_Relationships` ((identifier withheld), `active`) |
| 12 Retail | 72 category-months | Contribution and channel comparison | Campaign switch |
| 13 Palafabric | 96 service-months | Notice corrections and conflicts | `F13_Relationships` ((identifier withheld), `active`) |
| 14 Parts | 72 seal-months | Stock, proposal and fictional approval | Local rehearsal |
| 15 Kanban | 78 shift-weeks | Hourly gap and handover | Local rehearsal |
| 16 Grid & BESS | 96 feeder-months | Apparent MVA phasor triangle, FCR reserve floor and bay dispatch | Grid emitter (`F16_Emitter`); `F16_Relationships` ((identifier withheld), `active`) |
| 17 Pharma | 96 lane-months | Haynes Kelvin MKT, cumulative TOR custody ledger and freeze gate | `F17_Relationships` ((identifier withheld), `active`) |
| 18 5G RAN | 96 slice-months | Pooled TWAMP p99 histogram, shared DWDM span contention and maintenance exclusion | 5G RAN emitter (`F18_Emitter`); `F18_Relationships` ((identifier withheld), `active`) |
| 19 Reinsurance | 96 clause-months | 168 h versus 72 h hours-clause occurrences, inuring quota share, reinstatement erosion and Unknown CZ-03 surge | `F19_Relationships` ((identifier withheld), `active`) |
| 20 Aviation | 96 turn-task rows | T-417 CPM slack, DEP-522 holdover floor, stand fit and silent GSE-FUEL-07 | Aviation emitter (`F20_Emitter`); `F20_Relationships` ((identifier withheld), `active`) |
| 21 Retail Markdown | 96 markdown-rows | Sell-through hazard, inter-store transfer versus 40 % markdown, cannibalization guard and overdue STR-04 RFID Unknown | `F21_Relationships` ((identifier withheld), `active`) |
| 22 AI FinOps | 96 pod-allocation rows | Preemptible spot rebalance, regional gCO2/kWh carbon shift, token SLA and silent POD-SE04 PDU Unknown | FinOps emitter (`F22_Emitter`); `F22_Relationships` ((identifier withheld), `active`) |

## Data and code map

| Flow | Producer | Consumer |
|---|---|---|
| Scenario | `fabric/generators` to Delta and Direct Lake | `finance-client.mjs` to `briefing.mjs`, `studio.mjs` or `rehearsal.mjs` |
| [Industry pages](SPEC.md#industry-pages) | `briefing.mjs` reads finance close, workforce, scenario or history for the requested demo | `industry-pages.mjs` computes findings, charts and evidence; `industry.mjs` and `depth-view.mjs` render the workbenches. `industry-data.mjs` is local preview only. |
| History | `history_rollout.py` adds History, DimPeriod and DimCategory | `history-schema.mjs` validates period/category pairs before `mountHistory` draws the target comparison |
| Analyst | `analyst_content.py` and `analyst.py` select model schema, including `Decision`, and example DAX | 22 published Analysts verified via MCP and attached as `Invoker` tools (`Analyst01`..`Analyst22`) in private unpublished Copilot Studio draft `Fabric App Demos` ((identifier withheld)). |
| Ontology | Fourteen V2 TMDL items (`F03, F05, F07, F08, F09, F11, F13, F16, F17, F18, F19, F20, F21, F22_Relationships`, `compatibilityLevel: 1000000`) | `Connections` on all 14 ontology routes exposes `V2 Ontology MCP active` (`Copy Ontology ID`, `Copy Ontology MCP`, `Copy Ontology mcp.json`), verified via `ask_ontology`. |
| Ask | `stage-connected.ps1` checks the deployment against verified model IDs | `connected.mjs` calls Fabric IQ as the viewer and unwraps `AskPowerBI` JSON envelopes via `extractFabricIqAnswer`. |
| Telemetry | `function_app.ts` starts the selected Spark notebook, which ingests into its own Eventhouse table | `readTelemetry` reads one bounded OneLake projection per wave; `connected.mjs` shows per-entity readings |

## Telemetry routing

| Button | Notebook | KQL database and table | Projection |
|---|---|---|---|
| Plant | F04_Emitter | F04_Events | F04_Facts |
| Cars | F08_Emitter | F08_Events | F08_Facts |
| Building | F09_BuildingSensors ((identifier withheld)) | F09_Events, `BuildingEvents` | F09_Facts |
| Grid | F16_Emitter ((identifier withheld)) | F16_Events ((identifier withheld)) | F16_Facts ((identifier withheld)) |
| 5G RAN | F18_Emitter ((identifier withheld)) | F18_Events ((identifier withheld)) | F18_Facts ((identifier withheld)) |
| Aviation | F20_Emitter ((identifier withheld)) | F20_Events ((identifier withheld) / (identifier withheld)) | F20_Facts ((identifier withheld)) |
| AI FinOps | F22_Emitter ((identifier withheld)) | F22_Events ((identifier withheld) / (identifier withheld)) | F22_Facts ((identifier withheld)) |

D56 replaced the stale `F09_Emitter` binding in the deployed `fabric-demo-09` function and static `bindings.mjs`. Plant and Cars ingest into their own Signals table and read SignalLatest; Building uses the D47 Eventstream path into `BuildingEvents`.

Each run has ten waves spaced 20 seconds apart after Spark startup. The KQL table retains seven days. Files are separate from KQL retention. No timer starts a second job. A final snapshot is not a running feed. Leaving the route stops browser polling, not a submitted notebook. Check Fabric job history before retrying an uncertain start.
