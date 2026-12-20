# Gallery development map | 2026-12-19

For presenters and builders. Each numbered folder owns its Facts, Measures Direct Lake model and published Analyst. See [scenario actions](SPEC.md#v1-scenario-map) and [verification](VERIFICATION.md). On 03, 05, 07, 08, 09, 11 and 13, Explore relationships groups the full scenario snapshot by source, independently of what-if filters. The data comes from the semantic model, not a deployed ontology.

| Demo | History | Visual and decision | Additional runtime or required graph |
|---|---|---|---|
| 01 Executive | 24 ledger periods | Cumulative variance, adverse recovery slider, region and unit drill | Signed close |
| 02 HR | 816 aggregate rows | FTE trend and movement reconciliation | Suppressed groups stay hidden |
| 03 Investigator | 72 line-months | Stop intervals and overlapping losses | Line to event: V2 endpoint discovered, binding unverified |
| 04 Plant | 104 line-weeks | Review line tiles, missing heartbeat | Plant emitter |
| 05 Logistics | 96 destination-months | Globe, route and ETA revision | Shipment to destination |
| 06 MTM | 72 book-months | Mark bridge, price and FX sensitivity | Local shock only |
| 07 ML | 72 deployment-months | Drift by grade and deployment | Version to deployment |
| 08 Cars | 48 depot-months | Battery threshold and pickup availability | Cars emitter; vehicle to depot |
| 09 Building | 96 room-type months | Floor cutaway, vacancy and metering | Building emitter; room to floor |
| 10 Hospital | 96 ward-months | Staffed, blocked and occupied beds | Denominator switch |
| 11 Sustainment | 72 item-months | Stock projection with and without delivery | Item to supply |
| 12 Retail | 72 category-months | Contribution and channel comparison | Campaign switch |
| 13 Palafabric | 96 service-months | Notice corrections and conflicts | Service to notice |
| 14 Parts | 72 seal-months | Stock, proposal and fictional approval | Local rehearsal |
| 15 Kanban | 78 shift-weeks | Hourly gap and handover | Local rehearsal |

## Data and code map

| Flow | Producer | Consumer |
|---|---|---|
| Scenario | `fabric/generators` to Delta and Direct Lake | `finance-client.mjs` to `briefing.mjs`, `studio.mjs` or `rehearsal.mjs` |
| [Industry pages](SPEC.md#industry-pages) | `briefing.mjs` reads finance close, workforce, scenario or history for the requested demo | `industry-pages.mjs` computes findings, charts and evidence. `industry-data.mjs` is local preview only. |
| History | `history_rollout.py` adds History, DimPeriod and DimCategory | `history-schema.mjs` validates period/category pairs before `mountHistory` draws the target comparison |
| Analyst | `analyst_content.py` and `analyst.py` select model schema and example DAX | All 15 found in OneLake. Connections exposes the matching authenticated MCP address. Studio picker and routing unverified. |
| Ask | `stage-connected.ps1` checks the deployment against verified model IDs | `connected.mjs` calls Fabric IQ as the viewer. AI text is unverified. |
| Telemetry | `function_app.ts` starts the selected Spark notebook, which ingests into its own Signals table and reads SignalLatest | `readTelemetry` reads one bounded OneLake projection per wave; `connected.mjs` shows per-entity readings |

## Telemetry routing

| Button | Notebook | KQL database | Projection |
|---|---|---|---|
| Plant | F04_Emitter | F04_Events | F04_Facts |
| Cars | F08_Emitter | F08_Events | F08_Facts |
| Building | F09_Emitter | F09_Events | F09_Facts |

Each run has ten waves spaced 20 seconds apart after Spark startup. The KQL table retains seven days. Files are separate from KQL retention. No timer starts a second job. A final snapshot is not a running feed. Leaving the route stops browser polling, not a submitted notebook. Check Fabric job history before retrying an uncertain start.
