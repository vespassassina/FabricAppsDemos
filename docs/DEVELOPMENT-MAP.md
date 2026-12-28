# Gallery development map | 2026-12-28

For presenters and builders. The gallery is 21 standalone protected Fabric Apps (D44-D78): the `fabric-app-demos-gallery` directory plus `fabric-demo-01`..`20`, each with its own URL, manifest, model binding and lifecycle in workspace `FabricAppDemos`. Each numbered folder owns its Facts, Measures Direct Lake model (with the D43/D73 `Decision` table), native Power BI report and published Analyst. See [scenario actions](SPEC.md#v1-scenario-map) and [verification](VERIFICATION.md#d78--hosted-21-app-v130-static-redeployment-d74-d76-showcase-refresh-f64-suspension-and-privatepublic-release--2026-12-28).

Every experience has four surfaces plus shared presenter navigation (`Ctrl+K` Quick Switcher `#quick-switcher`, Prev/Next stepper rail `.exp-stepper-rail`, and validated hash deep links `src/url-state.mjs`):

- `Explore`: an interactive 3D CAD system twin (`src/cad3d.mjs`, `src/system-twins.mjs`, `src/twins-v11.mjs`, `src/twins-v12.mjs`) with scenario scrubbers, `20/20` bespoke decision desks (`17` `tw-root` companion desks + `3` live-stream workbenches), and deterministic 10-wave offline telemetry replay (`src/offline-waves.mjs`) on `04, 08, 09, 16, 18, 20` when disconnected.
- `Report` and `Detail`: 40 Decision and Evidence Workbenches (`src/industry.mjs`, `src/depth-view.mjs`, `src/decision-sample.mjs`) with strict-CSP inline SVG depth tracks, sortable unknown-safe columns, record inspection, `Ask Fabric IQ` (grounded prompt staging offline) and a link to the matching native Power BI report.
- `Guide`: a Presenter Flight Deck with the per-app lineage diagram and prompt launchers.
- `Connections`: 5 rows (`Workspace and items`, `Analyst`, `Agent MCP`, `Studio`, `Ontology MCP`) with secret-free copy actions.

On `03, 05, 07, 08, 09, 11, 13, 16, 17, 18, 19` and `20`, Explore relationships renders a zero-dependency interactive SVG Ontology Graph (`src/ontology-graph.mjs`) with `1-hop` neighbourhood highlight and entity inspection alongside the grouped scenario edge table, while `Connections` binds each experience's live V2 Ontology item (`F03, F05, F07, F08, F09, F11, F13, F16, F17, F18, F19, F20_Relationships`, `ontologyStatus: "active"`) over OneLake `depth_v1_*` tables.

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

## Data and code map

| Flow | Producer | Consumer |
|---|---|---|
| Scenario | `fabric/generators` to Delta and Direct Lake | `finance-client.mjs` to `briefing.mjs`, `studio.mjs` or `rehearsal.mjs` |
| [Industry pages](SPEC.md#industry-pages) | `briefing.mjs` reads finance close, workforce, scenario or history for the requested demo | `industry-pages.mjs` computes findings, charts and evidence; `industry.mjs` and `depth-view.mjs` render the workbenches. `industry-data.mjs` is local preview only. |
| History | `history_rollout.py` adds History, DimPeriod and DimCategory | `history-schema.mjs` validates period/category pairs before `mountHistory` draws the target comparison |
| Analyst | `analyst_content.py` and `analyst.py` select model schema, including `Decision`, and example DAX | 20 published Analysts verified via MCP and attached as `Invoker` tools (`Analyst01`..`Analyst20`) in private unpublished Copilot Studio draft `Fabric App Demos` ((identifier withheld)). |
| Ontology | Twelve V2 TMDL items (`F03, F05, F07, F08, F09, F11, F13, F16, F17, F18, F19, F20_Relationships`, `compatibilityLevel: 1000000`) | `Connections` on all 12 ontology routes exposes `V2 Ontology MCP active` (`Copy Ontology ID`, `Copy Ontology MCP`, `Copy Ontology mcp.json`), verified via `ask_ontology`. |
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

D56 replaced the stale `F09_Emitter` binding in the deployed `fabric-demo-09` function and static `bindings.mjs`. Plant and Cars ingest into their own Signals table and read SignalLatest; Building uses the D47 Eventstream path into `BuildingEvents`.

Each run has ten waves spaced 20 seconds apart after Spark startup. The KQL table retains seven days. Files are separate from KQL retention. No timer starts a second job. A final snapshot is not a running feed. Leaving the route stops browser polling, not a submitted notebook. Check Fabric job history before retrying an uncertain start.
