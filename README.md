# Fabric App Demos

Explore 22 business questions in one gallery, from a missed finance target to a congested substation feeder, a biologics cold-chain excursion, a reinsurance treaty layer, an omni-channel markdown vs reallocation choice, or an HBM KV-cache GPU quota and carbon trade-off. Each experience pairs the right primary surface for the domain (`11` multi-section Strada-style executive and practitioner reporting dashboards where 2D waterfalls, variance bridges, and tabular ledgers clarify financial, HR, clinical, governance, and commercial decisions, plus `11` interactive true-3D perspective spatial twins where physical equipment, corridors, rooms, and pods show where telemetry originates) beside a companion desk (`22/22`, led by an executive KPI headline) inside a progressive **4-Stage Guided Operator Workbench** (`1. Observe & Triage`, `2. Analyze & Evidence`, `3. Rehearse & Stress-Test`, `4. Decide & Queue`, plus `All stages` presenter mode), bespoke domain analytical SVG visuals, 3-tab operational evidence dossiers, a bidirectional Stage 3 domain counterfactual desk, a tab-scoped Decision & Action Queue, a business-first Executive Board (`#/<slug>/board` with 4 domain KPIs and a 3-page Power BI export note), Sticky Guided Demo Tours, 3-Slot Scenario Compare, Markdown Briefing Export, and a collapsible technical architecture drawer (`Ontology Graph` + grounded `Agent & MCP Playground`). All data is synthetic.

The [standalone deployment](docs/DEPLOYMENT.md#standalone-deployments-d44)
uses a protected gallery at workspace root and one independently hosted
app per numbered folder. The local preview keeps all 22 together and
requires no workspace.

![Fabric App Demos Home mosaic showing golden-hour cel-shaded covers, mission lenses and capability facets across 22 synthetic industry experiences](docs/screenshots/00-home-gallery.png)

| 21 Retail Markdown & Inventory: BOPIS ringfences and reallocation | 22 AI FinOps, GPU Quota & Carbon Twin: HBM KV-cache and Sweden shift |
|---|---|
| [![Multi-section retail markdown vs 140-unit reallocation dashboard with BOPIS ringfence waterfall and Store-Harbor Unknown RFID audit](docs/screenshots/21-retail-explore.png)](docs/screenshots/21-retail-explore.png) | [![Four-pod H100/B200 liquid-cooled hall twin showing 96% HBM KV-cache wall, Sweden batch shift and silent PDU-SE04 Unknown](docs/screenshots/22-finops-explore.png)](docs/screenshots/22-finops-explore.png) |

| 19 Catastrophe Reinsurance Tower: treaty layers and hours clause | 20 Airport Gate Turnaround: critical path and de-icing holdover |
|---|---|
| [![Multi-section 2D reinsurance treaty tower dashboard with 168-hour vs 72-hour clause toggle, Unknown peril hatch and layer erosion ledger](docs/screenshots/19-reinsurance-explore.png)](docs/screenshots/19-reinsurance-explore.png) | [![Terminal pier and de-icing pad twin with critical-path Gantt, slot tolerance and holdover bar](docs/screenshots/20-aviation-explore.png)](docs/screenshots/20-aviation-explore.png) |

| 16 Grid & BESS Dispatch: substation feeder loading | 17 Pharma Cold-Chain Release: lot eligibility |
|---|---|
| [![Switchyard twin with feeder loading and battery reserve desk](docs/screenshots/16-grid-explore.png)](docs/screenshots/16-grid-explore.png) | [![Cold-vault twin with custody chain and QP release rehearsal](docs/screenshots/17-pharma-explore.png)](docs/screenshots/17-pharma-explore.png) |

| 05 Global Logistics: 3D sea-corridor globe and flat map | 09 Building Digital Twin: two-floor BIM cutaway |
|---|---|
| [![Orthographic 3D sea-corridor globe paired with an antimeridian-safe flat map and missing-ETA gate](docs/screenshots/05-logistics-explore.png)](docs/screenshots/05-logistics-explore.png) | [![Two-story architectural cutaway of North Block showing evening lighting, room power plaques and unoccupied load](docs/screenshots/09-building-explore.png)](docs/screenshots/09-building-explore.png) |

| 03 Root Cause Investigator: ISA-88 workcells and unioned stops | 07 ML Model Fleet Manager: deployment drift workbench |
|---|---|
| [![3D filler and packing workcell cutaway with deduplicated stop intervals and candidate pre-stop signals](docs/screenshots/03-investigator-explore.png)](docs/screenshots/03-investigator-explore.png) | [![Monthly error rates for three deployed models compared against ceiling thresholds with sortable evidence](docs/screenshots/07-ml-report.png)](docs/screenshots/07-ml-report.png) |

| 01 Executive Briefing: regional variance waterfall | 01 Executive Board: domain KPIs, variance ranker & briefing export |
|---|---|
| [![Waterfall chart and regional variance table showing how income and cost lines move the close from plan to actual](docs/screenshots/01-executive-report.png)](docs/screenshots/01-executive-report.png) | [![Executive Board uniting 4 domain KPIs, Report and Detail SVGs, Decision variance ranker and 3-page Power BI export note](docs/screenshots/01-executive-board.png)](docs/screenshots/01-executive-board.png) |

| 04 Plant Live: weekly equipment effectiveness | 07 ML Model Fleet Manager: deployment drift workbench |
|---|---|
| [![Thirteen-week OEE heatmap across four production lines paired with ranked target gaps](docs/screenshots/04-plant-report.png)](docs/screenshots/04-plant-report.png) | [![Monthly error rates for three deployed models compared against ceiling thresholds with sortable evidence](docs/screenshots/07-ml-report.png)](docs/screenshots/07-ml-report.png) |

## Try it locally

Install [Git](https://git-scm.com/downloads) and [Node.js 24](https://nodejs.org/). The local preview uses Node built-ins. It needs neither an npm install nor a Fabric account.

```powershell
git clone https://github.com/vespassassina/FabricAppsDemos.git
cd FabricAppsDemos
node .\scripts\preview.mjs
```

Open the printed `http://127.0.0.1:<port>/` address in your browser. Keep the terminal open. Stop with **Ctrl+C** and restart after edits. The port changes on each start. Do not open `index.html` directly.

**First walkthrough:** choose **Global Logistics**, open **Explore**, and compare the promised arrival with the latest forecast. Find the shipment without an estimate. Is it on time, or is the answer unknown? Open **Guide** for the scenario and definitions. Return Home, search for `fleet`, then filter by Mobility to see how vehicle readiness differs from model drift. Use **Settings** to change theme or reduce motion.

## Local versus connected

| | Local edition | Connected Fabric edition |
|---|---|---|
| Data | Bundled fictional examples and deterministic replay data | Synthetic data in your own Fabric workspace |
| Reads | No sign-in or remote queries | Delegated Direct Lake semantic-model queries; Logistics uses a read-only Lakehouse SQL analytics connector |
| AI, ontologies and events | Local scenario scrubbers, 22/22 bespoke decision desks, 3-Slot Scenario Compare, Executive Board (`#/<slug>/board`) with consulting-grade exhibits (`//` broken-axis bridges, action titles, booktabs tables), live slicers and Markdown Briefing Export, photography-only Home Gallery, Sticky Guided Demo Tours, interactive Agent & MCP Playground, formula-safe CSV export, DAX / SQL Query Inspector, 22 portable 3-page PBIR templates (`66` pages, `331` visuals), 10-wave offline telemetry replay (`04, 08, 09, 16, 18, 20, 22`), 14 interactive SVG Ontology Graphs (`03, 05, 07, 08, 09, 11, 13, 16, 17, 18, 19, 20, 21, 22`), `Ctrl+K` Quick Switcher, validated scenario deep links and copy-ready MCP configs; no live agents or emitters | 22 published Data Agents (`01`..`22`), 22 live-bound 3-page Power BI reports (`66` pages, `331` visuals), 14 active V2 Ontologies (`03, 05, 07, 08, 09, 11, 13, 16, 17, 18, 19, 20, 21, 22`), private Copilot Studio 22-tool draft, and 7 on-demand Spark/Eventhouse streams (`04, 08, 09, 16, 18, 20, 22`) |
| Installation | Run the preview above | [Build, configure and verify the deployment](docs/DEPLOYMENT.md) |

This is a demo, not an operational system. Use invented inputs only. The source includes generators and integration code, **not** a one-click workspace installer, deployed resources, credentials or ready-made Power BI reports. Hosting the local package does not turn sample data into connected data. Fabric services may incur costs. Check your tenant policy, licences, region and capacity first.

## Develop and test

For the full local check, use Windows PowerShell, Git, Node 24 with npm, and Python 3.10+ available as `python`. Run from the repository root:

```powershell
npm ci --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE) { throw 'Dependency installation failed.' }
powershell.exe -NoProfile -File .\scripts\check.ps1
if ($LASTEXITCODE) { throw 'Local checks failed.' }
node .\scripts\package.mjs
```

The last command creates a new unbound package under `dist` and prints its location. The checks cover local syntax and deterministic tests, not hosted permissions or live data. For the hosted version, open the app through Fabric in the intended workspace. If the static URL asks for sign-in, use the Fabric item link. For a data failure, compare the browser request with the configured backend URL before changing data sources.

## How it fits together

- `src/`: `catalogue.mjs` defines the 22 experiences (`11` UI dashboards + `11` 3D spatial twins) and guides; `twin-stage.mjs`, `cad3d.mjs`, `globe.mjs` and `twins-*.mjs` drive the editorial UI reporting dashboards (`01, 02, 06, 07, 10, 11, 12, 13, 15, 19, 21`), the zero-dependency 3D spatial twins (`03, 04, 05, 08, 09, 14, 16, 17, 18, 20, 22`), 3-Slot Scenario Compare, and 22 bespoke companion desks; `sw.mjs` provides same-origin Service Worker static asset caching; `ontology-graph.mjs` renders the 14 interactive SVG Ontology Graphs; `agent-playground.mjs` powers the interactive grounded Agent & MCP Playground; `offline-waves.mjs` and `url-state.mjs` power deterministic 10-wave offline telemetry replay and validated scenario deep links; `industry.mjs`, `industry-visuals.mjs`, `depth-view.mjs` and `decision-sample.mjs` render the 44 McKinsey/BCG-style Decision and Evidence Exhibits, the 22 Executive Boards (`#/<slug>/board`), Markdown Briefing Export, formula-safe CSV export, and DAX / SQL Query Inspector; `shell.mjs`, `app.mjs`, `connected.mjs` and `finance-client.mjs` handle the photography-only Home Gallery, Sticky Guided Demo Tours, `Ctrl+K` Quick Switcher, warm in-app routing and delegated Fabric reads.
- `reports/`: 22 portable 3-page Power BI PBIR report definitions (`66` pages, `331` visuals) validated by `powerbi-report-author`.
- `fabric/`: synthetic generators and streaming examples. `rayfin/`: hosting manifest, connector schemas and Functions source.
- `scripts/`: preview, local and headless Edge visual gates (`check.ps1`, `visual-gate.mjs`), standalone packaging and operator tools. Cloud scripts are **not** part of local installation. Some submit jobs or change capacity; review their prerequisites before use.
- `tests/`: local contracts and fixtures. `docs/`: [experience map](docs/DEVELOPMENT-MAP.md), designs, implementation notes and verification records.

## Read by decision

- What are we promising? [Product specification](docs/SPEC.md) and [decision register](docs/DECISIONS.md).
- Why would these decisions matter? [Domain research and counterexamples](docs/RESEARCH.md). The proposed briefs take precedence over illustrative research samples.
- How would it work? [Architecture, evidence and feasibility gates](docs/ARCHITECTURE.md).
- What would a visitor see? [Home and shared interaction design](docs/DESIGN.md) and the twenty-two briefs below.
- What comes first? [Roadmap](docs/ROADMAP.md) and [sprint and task plan](docs/PLAN.md).
- What would count as proof? [Verification](docs/VERIFICATION.md), [licensing](docs/LICENSING.md) and [lessons](docs/LESSONS.md).

## Pick a demo

| Experience | Opening question |
|---|---|
| [01 Executive Briefing](docs/experiences/01-executive.md) | Where did we miss plan? |
| [02 HR Reporting](docs/experiences/02-hr.md) | Which teams grew despite high turnover? |
| [03 Root Cause Investigator](docs/experiences/03-investigator.md) | What happened just before the stop? |
| [04 Plant Live](docs/experiences/04-plant.md) | Which line needs attention now? |
| [05 Global Logistics](docs/experiences/05-logistics.md) | Which shipments will arrive late? |
| [06 Commodity Purchasing & MTM](docs/experiences/06-mtm.md) | How much of today's revaluation came from prices versus FX? |
| [07 ML Model Fleet Manager](docs/experiences/07-ml.md) | Which deployed model versions are drifting? |
| [08 Connected Car Fleet](docs/experiences/08-cars.md) | Which cars are available and sufficiently charged? |
| [09 Building Digital Twin](docs/experiences/09-building.md) | Where is energy being used in empty rooms? |
| [10 Hospital Capacity](docs/experiences/10-hospital.md) | Which wards have usable spare capacity? |
| [11 Defence Sustainment](docs/experiences/11-sustainment.md) | Which support depots lack everyday supplies? |
| [12 Retail Profitability](docs/experiences/12-retail.md) | Which channels lose margin after fulfilment? |
| [13 Civic Notice & Evidence Audit](docs/experiences/13-palafabric.md) | Which reported service closures still need clarification? |
| [14 Spare Parts Assistant](docs/experiences/14-spare-parts.md) | Which bearing fits, and how many should we buy? |
| [15 Manufacturing Kanban](docs/experiences/15-kanban.md) | Who will follow up on the 28 missing units? |
| [16 Grid & BESS Dispatch](docs/experiences/16-grid.md) | Which substation feeder will overload before the battery reserve clears? |
| [17 Pharma Cold-Chain Release](docs/experiences/17-pharma.md) | Which excursion-exposed biologics lots remain eligible for QP release? |
| [18 5G RAN & Fiber Slice Twin](docs/experiences/18-telecom.md) | Which enterprise 5G slices are breaching SLA from backhaul contention rather than radio fade? |
| [19 Catastrophe Reinsurance Tower](docs/experiences/19-reinsurance.md) | Which treaty layers attach after hours-clause aggregation and reinstatement erosion? |
| [20 Airport Gate Turnaround & De-Icing Twin](docs/experiences/20-aviation.md) | Which departures will miss slot tolerance from critical-path turnaround or de-icing holdover expiry? |
| [21 Retail Omni-Channel Markdown & Inventory Twin](docs/experiences/21-retail.md) | Should we run a -30% chain markdown or reallocate 140 units from surplus stores once BOPIS ringfences, sibling cannibalisation, and stale RFID counts are priced? |
| [22 AI FinOps, GPU Quota & Carbon Twin](docs/experiences/22-finops.md) | Which GenAI workloads are bottlenecked by HBM KV-cache rather than compute, and can we shift batch inference to low-carbon Sweden without breaching TTFT SLOs? |

## Licence

Original project materials are available under the [MIT License](LICENSE). Third-party dependencies retain their own terms. Keep the generated `NOTICE.txt` with connected browser bundles. See [licensing and service requirements](docs/LICENSING.md). This independent sample does not grant rights to Microsoft services or trademarks.
