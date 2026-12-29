# Product specification

## D44 | Hosted apps

The workspace root contains the gallery and shared seed notebooks. Each
numbered folder contains a standalone protected app alongside its data,
model, native report and Analyst. A presenter can open any app without
visiting the gallery. The gallery lists destinations and forwards links;
it is not the backend for those apps. Keep the local rehearsal edition
self-contained. Workspace membership and capacity are not isolated by folders.

## Approved v1.7 customer clarity, commercial-scale single-truth data & streamlined workbench (D85)

Per [D85](DECISIONS.md), `v1.7.0` resolves the findings of the 22-experience business-practitioner review while keeping `F64` `Paused` (`0` cloud calls until separate deployment approval):

| Wave | Scope | Contract & Decisive Check |
|---|---|---|
| `D85a` Single-Truth Commercial Data (`01`..`22`) | `sample-data.mjs`, `decision-sample.mjs`, `depth_11.py`, `depth_13.py`, `workflow-dossiers-a..d.mjs`, `scenarios.mjs`, `catalogue.mjs`, `industry-pages.mjs`, `twins-*.mjs` | Every experience presents one coherent domain, asset list, timeframe and commercial scale across `Explore` Stages 1-4, `Board`, `Report`, `Detail` and `Guide`: `06` `300-800 t` (`Cocoa EUR 114,000` / `EUR 114.0k`, book `EUR 218,500`), `11` `x100` depot packs (`+200` with receipt, `-500` shortfall), `12` `x1,000` monthly cohorts (`-EUR 13,000` Promo Delivery vs `+EUR 3,000` Regular), `13` `Civic Notice & Evidence Audit` (`slug: 'palafabric'`, `Library/Reading room/Archives/Bookmobile`), `07` optical/industrial ML (`Sorter v3, Yield v5, Vision v2`), `10` clinical wings (`East, West, North, South`), `04` `Line 03` silent, `08` `EV-102` stale, `15` `06:00-14:00` `776/800`, `17` `LOT-B204/B205` walkthrough |
| `D85b` Streamlined Workbench & Technical Drawer | `workflow-workbench.mjs`, `rca-workbench.mjs`, `rehearsal.mjs`, `app.mjs`, `gallery.css` | `.tw-companion` remains paired beside its primary visual in Stage 1 (`Observe`); duplicate entity pill bars are collapsed into a compact single-row focus bar; `03` nested 4-tab bar and `14/15` nested 4-step bars are flattened under the top 4-stage rail; `V2 Ontology Graph` and `Agent & MCP Rehearsal` move into `<details class="wf-tech-drawer" data-wf-tech-drawer>` |
| `D85c` Live Cross-Stage Reactivity & Scoped Decisions | `workflow-workbench.mjs`, `twin-stage.mjs`, `rehearsal.mjs`, `workflow-dossiers-a..d.mjs` | Stage 2 `Analyze` renders `[data-wf-live-state]` reflecting active scenario/lever/replay selections from Stages 1 and 3; Stage 4 `Decide` filters operational presets to valid choices for the selected entity (retaining `02` `<5` k-anonymity and `Unknown` operational refusal guards); `14/15` rehearsal staging syncs into `fad.wfQueue.v16.<id>` |
| `D85d` Plain Practitioner Copy & Executive Framing | `twin-stage.mjs`, `twins-*.mjs`, `plant-live.mjs`, `car-fleet.mjs`, `building-twin.mjs`, `shell.mjs`, `app.mjs` | Internal engineering codes (`D15`, `D30 VAULT`, `F04_Emitter`, `Trimetric X·Y·Z`, `Pin A/B/C`) are replaced by domain terminology; `01, 02, 12, 13` surface an executive summary KPI ribbon directly above the workspace; `check.ps1`, Python `unittest` and `395`-route Edge `visual-gate.mjs` exit `0` |

## Approved v1.6 clarity, richness & guided workflows (D83)

Per [D83](DECISIONS.md), `v1.6.0` eliminates vertical multi-widget clutter on `#/<slug>/explore` and gives every experience (`01`..`22`) a progressive **4-Stage Guided Operator Workbench**, true-3D perspective parity (`22/22`), a bespoke domain analytical SVG visualization, a 3-tab operational evidence dossier, and a browser-tab-scoped **Decision & Action Queue** (`sessionStorage` key `fad.wfQueue.v16.<id>` with in-memory fallback, validated up to 24 items, zero operational or network writes) while keeping `F64` `Paused`.

| Wave | Experiences | Contract & Decisive Check |
|---|---|---|
| `D83a` Shared 4-Stage Workbench & Streaming 3D Parity | Shell + `03, 04, 08, 09` | `[data-workflow-rail]` progressive stage switcher (`1. Observe & Triage`, `2. Analyze & Evidence`, `3. Rehearse & Stress-Test`, `4. Decide & Queue` + `All stages` presenter mode); `04`, `08`, `09` upgraded onto true-3D perspective `createCadScene` orbit while preserving connected/offline stream contracts and `Unknown` gates (`Line 03`, `CAR-06`, `R202`); `03` aligned with unified stage chrome |
| `D83b` Commercial, Finance, Retail & People | `01, 02, 06, 12, 21` | Full-width analytical SVGs + 3-tab supporting dossiers (GL vouchers, req batches, cocoa contracts, carrier/returns manifests, RFID/BOPIS logs) + session decision queues; `02` enforces `<5` primary + complementary suppression across all tabs and queue drafts; `21` blocks markdown/export on `Store-Harbor` (`Unknown`) |
| `D83c` Industrial, Supply Chain, Healthcare, AI & Bitemporal | `05, 07, 10, 11, 13, 14, 15` | Full-width analytical SVGs + 3-tab supporting dossiers (bills of lading, model cards, nurse rosters, laundry POs, signed bitemporal notices, pump BOMs, tugger logs) + session decision queues; `05` blocks auto-reroute on `S-403` (`Unknown`); `13` withholds `10:02` notice at `09:30` cut and blocks brief queue on `Unknown Archives` |
| `D83d` Critical Infrastructure, Risk & Cloud | `16, 17, 18, 19, 20, 22` | Full-width analytical SVGs + 3-tab supporting dossiers (DGA logs, NIST certs, OTDR spans, treaty slips, CTOT/GSE cards, PDU/residency logs) + session decision queues; silent assets (`FDR-06`, `GNB-09`, `GSE-FUEL-07`, `PDU-SE04`) stay hatched `Unknown` and block blind action queueing |

## Approved v1.5 upgrade & expansion (D80-D81)

Per [D80-D81](DECISIONS.md), `v1.5.0` upgrades analytical depth, interactive AI/MCP rehearsal and presenter workflows across the gallery while adding `21 Retail Omni-Channel Markdown and Allocation` ([brief](experiences/21-retail.md)) and `22 AI FinOps, GPU Quota and Carbon Twin` ([brief](experiences/22-finops.md)), raising the gallery to `23` surfaces (`Home` + `01`..`22`). `F64` stays `Paused` throughout local build and verification, then executes one bounded cloud rollout before immediate suspension.

| Count | v1.4.0 | v1.5.0 |
|---|---|---|
| Experiences / gallery surfaces | `20` / `21` | `22` / `23` |
| 3D CAD twins | `20` | `22` |
| 3-page Power BI PBIR reports / pages / visuals | `20` / `60` / `301` | `22` / `66` / `331` |
| V2 Ontology relationship graphs | `12` | `14` (`+F21_Relationships`, `+F22_Relationships`) |
| Live & offline 10-wave telemetry streams | `6` (`04, 08, 09, 16, 18, 20`) | `7` (`+22`, `F22_Events` / `F22_Emitter`) |
| Multi-period `Decision` generators (`>= 24r, >= 2p, >= 3m`) | `11` / `20` | `22` / `22` |

| Wave | Contract | Decisive check |
|---|---|---|
| `D80a` Generator parity, Board slicers & CSV guard | `depth_02, 04, 05, 09, 10, 11, 12, 13, 14.py` `_decisions()` emit `>= 24` rows across `>= 2` periods and `>= 3` metrics preserving existing primary-period rows and entity tables; `serializeSafeCsv` keeps `/^-?\d+(?:\.\d+)?$/` unprefixed while escaping formula strings; `mountBoard` renders `[data-board-slicer]`, `[data-open-pbi-report]` and exact PBIR visual count (`16` on `01`, `15` on `02`..`22`) | All `22` `depth_*.py` pass multi-period/metric assertions; `-5.2` stays `-5.2` while `-1+1` becomes `'-1+1` |
| `D80b` Agent & MCP Playground | `src/agent-playground.mjs` (`[data-agent-playground]`) across `01`..`22` (`Explore` drawer, `Guide`, `Connections`): multi-turn grounded Q&A citing exact snapshot rows/measures/ontology hops, explicit safety refusal proofs (`02` `<5` cohort suppression, operational writes, silent `Unknown`), and `Copy MCP JSON-RPC` + `Copy Studio YAML` (`Recorded synthetic rehearsal · Not live` offline) | Grounded + refusal turns verified across `01`..`22`; valid JSON-RPC/YAML output; `0` inline `style` attributes |
| `D80c` Tour HUD, 3-slot compare & Print/Briefing export | Sticky `[data-tour-hud]` across routes (`Step N/M`, talking points, scenario deep links); `3`-slot named Scenario Compare (`Base / Stress / Mitigated`, `[data-scenario-slots]`) on `mountTwinWorkbench`; `@media print` layout and `Export Briefing (.md)` (`[data-export-briefing]`) on `Board` and `01` `Briefing` | Tour navigation preserves state across routes; 3-slot deltas match KPI changes; Markdown export contains provenance and zero secrets |
| `D81` Retail (`21`) & AI FinOps (`22`) | `21` (**Batch + Graph**): BOPIS + display ringfence (`Store-West` `0` exportable), sibling cannibalisation + return drag (`Reallocate 140u` beats `Markdown -30%` by `+2,184 EUR`), overdue RFID `Store-Harbor` `Unknown`. `22` (**Stream + Graph**): `80 GB` HBM KV-cache wall (`96%` at `54%` compute), `SE-Central` batch shift (`-1,428 EUR/h` spillover, `-89.1%` kgCO2), silent `PDU-SE04` `Unknown` | Counterexample tests, `44/44` PBIR `validate` `0` errors, 23-surface Edge `visual-gate.mjs` `0` findings, bounded `F64` verify + `Paused` |

## Approved post-v1.2.0 waves (D74-D77)

Per [D74-D77](DECISIONS.md), four sequential waves follow `v1.2.0` in the order `D74 -> D75 -> D76 -> D77`. Fabric capacity `F64` stays `Paused` and no wave makes a cloud call. Visual and interaction contracts: [DESIGN.md](DESIGN.md#d74-d77--strict-csp-depth-track-staged-prompts-telemetry-strips-companion-desks-ontology-graph-and-presenter-navigation). Readers: owner, presenters, implementers and reviewers.

| Wave | Contract | Decisive check |
|---|---|---|
| `D74` Depth view CSP | `.dp-track` is inline SVG positioned by geometry attributes only; zero `style` attributes and zero `style.setProperty` in `.ip-depth`. `Unknown` draws no mark and sorts last | Opening the disclosure on all `20` `Report` pages yields `0` CSP reports and `0` `style` attributes; existing `tests/depth-view.browser.mjs` contracts still pass |
| `D74` Offline `Decision` parity | `src/decision-sample.mjs` returns deterministic rows (`6..500`, exactly `DECISION_FIELDS`, at least one `null` `Unknown` row) through `localIndustry(id).depth` for all `20` experiences, labelled `Expanded synthetic snapshot · Not live`. Same seed gives identical rows | Offline `Report` shows `Explore expanded scenario` for `01`..`20`; row count and field-set tests; a failed connected read still never falls back to these rows |
| `D74` Offline Ask | Without `#iq-question`, `[data-ask-iq]` and `[data-guide-ask]` stage the prompt in `[data-staged-prompt]` (`<= 1000` characters), copy when permitted and announce the approved offline message. `Question loaded for Fabric IQ` appears only when the input exists | Clipboard granted and denied both leave a visible staged prompt and no send claim |
| `D74` Metadata | `09` `stream: true` (`Signal replay` badge, `Synthetic · replay, not live`). `Home` bar: `20 Interactive 3D Twins`, `6 Live Eventstreams`, `20 Semantic Models & SQL`, `12 V2 Ontologies`, `20 Data Agents & MCP`, `2 Governed Rehearsals`. `missionLenses` counts `{ all: 20, streams: 6, ontology: 12, commercial: 5, critical: 8, rehearsal: 2 }` with `commercial = 01, 02, 06, 12, 19` and `critical = 09, 10, 11, 13, 16, 17, 18, 20` | Catalogue and lens count tests; `streams` lens derives from `stream: true` (`04, 08, 09, 16, 18, 20`) |
| `D74` Live frames | `mountTwinWorkbench` returns its cleanup function with `onFrame(frame)` and `onStatus(status)` attached and renders `[data-twin-stream]`. `mountConnected` wires `04, 08, 09, 16, 18, 20`. Frames are validated and capped (`<= 64` assets, `<= 10` retained waves) before rendering. `Live` only on healthy Eventhouse status. Silent assets `F-14` / `FDR-06`, `MW-409` / `GNB-09`, `GSE-FUEL-07` stay `Unknown`, never `0`. Direct Lake snapshot provenance stays visible | Adversarial frame tests (oversize, missing fields, out-of-order waves, silent asset); Direct Lake labels unchanged |
| `D75` Companion desks | `02` `[data-hr-desk="mobility"]`, `06` `[data-mtm-desk="hedge"]`, `07` `[data-ml-desk="drift"]`, `10` `[data-hosp-desk="census"]`, `11` `[data-sust-desk="convoy"]`, `14` `[data-parts-desk="fitment"]`, `15` `[data-kanban-desk="wip"]` via `renderCompanion`, so all `17` `tw-root` experiences have a desk (`04, 08, 09` keep bespoke workbenches). Levers are session-only | Oracles from the [scenario map](#v1-scenario-map): `02` `110.75 -> 108.25 FTE` and no count `< 5`; `06` cocoa `EUR 114`; `07` grade A mix versus drift; `10` incomplete coverage blocks the total; `11` linen `+2 -> -5`; `14` `EUR 96`; `15` gap `28`, `K-104` leaves sealed counts unchanged |
| `D75` Ontology Graph | `src/ontology-graph.mjs` renders `[data-ontology-graph]` + `[data-ontology-inspector]` from `relationships(id, facts)` (export unchanged) in local and connected modes for `03, 05, 07, 08, 09, 11, 13, 16, 17, 18, 19, 20`. Deterministic layout, `<= 40` nodes and `<= 80` edges drawn, full edge table kept. Selection highlights the `1-hop` neighbourhood and stages a grounded Ontology MCP prompt | Same input gives identical SVG; keyboard selection; `12` graphs mounted offline; non-ontology apps mount none |
| `D76` Quick Switcher and rail | `#quick-switcher` (`Ctrl+K` / `Cmd+K`, `[data-open-switcher]`) searches `Home` and `20` experiences by ID, title, industry, persona, capability and surface. `.exp-stepper-rail` steps `01`..`20` without wrap, keeping the surface | Keyboard-only open, search, `Enter`, `Escape`; focus restored to the invoker |
| `D76` Scenario deep links | `#/<slug>/<page>?key=value&...` parsed by `src/url-state.mjs`: query `<= 128` characters, `<= 6` keys, per-experience allowlisted keys (`step`, `mode`, `stress`, `c0`..`c5`), enum and integer-range validation with clamping, value pattern `[A-Za-z0-9_.-]{1,24}`, invalid keys dropped and counted, no HTML sink. Lever changes update the hash by debounced `history.replaceState` | Adversarial parser tests (oversize, duplicate keys, encoded markup, prototype keys such as `__proto__`, out-of-range numbers); round trip reproduces the same scenario |
| `D76` Offline replay | `src/offline-waves.mjs` emits deterministic 10-wave frames per streaming experience into the `D74` adapter. `[data-offline-replay]` (`Play` / `Pause`, `Step wave`, `Wave 1..10`) mounts on `Explore` only when not connected, badged `Recorded replay (offline) · Synthetic · Not connected to Fabric`; never shown with a live strip | Identical frames per run; wave `10` stops play; silent assets `Unknown` in every wave; no network request |
| `D77` Public snapshot | `.worktrees/public-candidate` mirrors `v1.2.0` plus `D74`-`D76` with private GUIDs, emails, `.fabricapps.net` hostnames, environment and Studio IDs and internal runbooks replaced by named placeholders; independent history per `D39` | Sanitization gate and `scripts/check.ps1` exit `0` in the candidate; local commit only, no push |

## Approved v1.2 expansion (D71-D72)

Per [D71](DECISIONS.md), the two `D67` backlog candidates join the local gallery as `19` and `20` (`docs/experiences/19-reinsurance.md`, `20-aviation.md`), expanding `src/catalogue.mjs` from `18` to `20` experiences and the gallery to `21` surfaces (`Home` + `01`..`20`). Fabric capacity `F64` stays `Paused`; hosted deployment is the separate proposal `D73`. Each keeps the 4-surface contract, `Unknown`-versus-zero physics, session-only levers and zero PII or operational writes.

| Count | v1.1 | v1.2 |
|---|---|---|
| Experiences / gallery surfaces | `18` / `19` | `20` / `21` |
| 3D CAD twins | `18` | `20` |
| `Report` and `Detail` workbenches | `36` | `40` |
| Ontology-backed relationship graphs | `10` | `12` (adds `F19_Relationships`, `F20_Relationships`) |
| Live stream architectures | `5` (`04, 08, 09, 16, 18`) | `6` (adds `20`, `F20_Events`) |

| v1.2 demo | Domain and persona | Capabilities | Explore, Report and Detail contracts |
|---|---|---|---|
| 19 Reinsurance | Insurance and specialty risk · Chief Underwriting Officer · [Brief](experiences/19-reinsurance.md) | Treaty tower 3D twin, **Batch + Graph** (`F19_Facts`, no Eventhouse), bordereau lineage V2 Ontology (`F19_Relationships`) | **Explore:** Cat XL tower over peril footprint (half-open hours-clause occurrences, inuring `QS-30` before `clamp(net - A, 0, L)`, aggregate limit, pro-rata reinstatement premium, `Unknown` surge and geocode gate). **Report:** Layer Erosion. **Detail:** Bordereau Audit. |
| 20 Aviation | Aviation and ground operations · Hub turnaround coordinator · [Brief](experiences/20-aviation.md) | Pier and de-icing pad 3D twin, surface stream (`F20_Events`, `F20_Emitter`), turnaround lineage V2 Ontology (`F20_Relationships`) | **Explore:** Contact stands and `PAD-W1` (CPM `TOBT`, `[-5, +10] min` slot band, holdover `elapsed > hotFloorMin`, wingspan stand fit, `> 90 s` silent `Unknown`). **Report:** Slot Risk. **Detail:** Stand & HOT Audit. |

## Approved v1.1 expansion (D67-D68)

Per [D67-D68](DECISIONS.md), three non-industrial experiences (`16`-`18`) expand `src/catalogue.mjs` from `15` to `18` (`docs/experiences/16-grid.md`, `17-pharma.md`, `18-telecom.md`). Each preserves the 4-surface contract (`Explore` 3D spatial twin, `Report` and `Detail` two-column Decision & Evidence Workbenches, `Guide` Flight Deck), strict `Unknown`-versus-zero physics, read-only rehearsal levers and zero PII or operational writes:

| v1.1 demo | Domain and persona | Capabilities | Explore, Report and Detail contracts |
|---|---|---|---|
| 16 Grid | Energy and utilities · Grid dispatcher · [Brief](experiences/16-grid.md) | Substation 3D twin, SCADA telemetry (`F16_Events`), reactive MVA physics, V2 Ontology (`F16_Relationships`) | **Explore:** 110/20 kV switchyard + containerized BESS twin (`apparentMva = sqrt(P^2 + Q^2)` vs rating, `usableMwh` above `20% FCR` floor). **Report:** Feeder `MVA` vs `MW` thermal vector chart. **Detail:** BESS `SoE` reserve envelope + curtailment vs silent RTU audit. |
| 17 Pharma | Life sciences · Qualified Person (QP) · [Brief](experiences/17-pharma.md) | Cryo-vault 3D twin, Arrhenius `MKT` kinetics, lot genealogy V2 Ontology (`F17_Relationships`) | **Explore:** GMP `2-8 °C` & `-70 °C` cold-vault + quarantine cage twin (`mktC` in Kelvin, lifetime cumulative `TOR` across legs, `0.5 °C` freeze floor). **Report:** `MKT °C` vs cumulative `TOR` stability envelope. **Detail:** Dual-logger trace + NIST calibration validity bars. |
| 18 Telecom | Telecoms · RAN performance lead · [Brief](experiences/18-telecom.md) | 5G sector & fiber ring 3D twin, TWAMP packet stream (`F18_Events`), slice lineage V2 Ontology (`F18_Relationships`) | **Explore:** Rooftop Massive-MIMO 3-sector array + DWDM metro fiber ring twin (pooled histogram nearest-rank `p99`, shared backhaul vs radio `SINR` isolation). **Report:** Enterprise slice `p99` hop decomposition. **Detail:** `SINR dB` vs `p99 ms` fault-isolation scatter + maintenance/silence audit. |

## Industry pages

For each existing persona, `#/<slug>/report` identifies a priority and `#/<slug>/detail` investigates a business case. Both work as direct links. Each provides an interactive visual and a numerical evidence table from the same selection. Reuse the scoped Fabric model in the protected app. Never substitute local samples on a read failure. Label local previews explicitly.

| Demo | Report | Detail |
|---|---|---|
| 01 Executive | Regional variance waterfall | Monthly close and offsetting movements |
| 02 HR | Workforce movement bridge | FTE and cost comparison respecting suppression |
| 03 Investigator | Downtime Pareto | Pre-stop event timeline, not causal attribution |
| 04 Plant | Weekly OEE heatmap | Pace versus missing signals |
| 05 Logistics | Arrival accuracy by destination | Shipment delays and ETA revisions, including unknowns |
| 06 MTM | Commodity exposure curves | Price and currency shock matrix |
| 07 ML | Deployment accuracy trends | Drift versus measured error, distinguishing coverage from error |
| 08 Cars | Depot readiness calendar | Pickup and charging exceptions |
| 09 Building | Vacant energy by room type | Floor and room meter drill |
| 10 Hospital | Ward occupancy trends | Staffed, blocked and usable beds |
| 11 Sustainment | Stock balances by item | Delivery-delay scenarios |
| 12 Retail | Category contribution trends | Channel margin waterfall |
| 13 Palafabric | Service conflict timeline | Notice sources and corrections |
| 14 Parts | Seal stock cover | Bearing fit and purchase shortfall |
| 15 Kanban | Shift throughput comparison | Hourly shortfall and handover |
| 16 Grid | Feeder MVA versus MW loading | BESS reserve envelope and curtailment audit |
| 17 Pharma | Kinetic MKT versus cumulative TOR | Custody leg logger and calibration audit |
| 18 Telecom | Slice p99 hop decomposition | Radio SINR versus shared backhaul isolation |
| 19 Reinsurance | Layer erosion by occurrence and reinstatement | Bordereau audit of unknown surge and geocodes |
| 20 Aviation | Departure slot risk by cause | Stand fit, holdover and silent asset audit |

## V1 scenario map

The [development map](DEVELOPMENT-MAP.md) pairs these scenarios with their historical measure, visual and runtime. For 03-15, history is a separate synthetic fact, not a reconstruction of the short scenario. History measures are unweighted averages at the selected grain. For 04, 08 and 09, a bounded Spark job feeds the telemetry panel, never the sealed replay. Fabric IQ uses the signed-in viewer's semantic model; it is not the published Analyst or a source for telemetry.

For presenters and builders. These are the interactive slices, not claims that all backend services exist. Use the corresponding numbered experience brief for the full story. Each row describes the inputs, the visual and the action that should change the answer.

| Route | Grain and measures | Presenter action and expected result |
|---|---|---|
| 01 Executive | Unit, month, budget and actual fees and costs in EUR thousands | Drill the signed Fabric close or explicitly choose the sample waterfall. Nordic goes from 40 to 32. |
| 02 HR | Monthly approved scope, people, 1/40 FTE ticks and EUR cents | Compare Department 01 in June and July 2025. The line drops from 110.75 to 108.25 FTE at 116 people. |
| 03 Investigator | Line, observation offsets and closed stop intervals | Narrow the evidence window, select a precursor and compare 40 raw minutes with 30 distinct minutes. |
| 04 Plant | Line-hour productive seconds, rejects and heartbeat | Advance replay to 10:00. Line 03 drops out of ranking, not to zero. |
| 05 Logistics | Journey endpoints, promised and estimated hours, transfer slack | Rotate the globe, select an arc and switch forecast. Rotterdam initially has one late of two known. |
| 06 MTM | Book, tonnes, USD marks and EUR conversion | Change FX and inspect each bridge leg. Baseline cocoa closes at EUR 114. |
| 07 ML | Deployment and grade, two-bin shares and labelled outcomes | Select grade A to separate mix from within-grade drift. |
| 08 Cars | Depot-hour vehicle state, battery and pickups | Raise minimum charge to remove a 60% car; stale readings remain unknown. |
| 09 Building | Floor, room, quarter-hour kWh and occupancy state | Select a room in the cutaway. Unknown usage stays outside the vacancy denominator. |
| 10 Hospital | Ward-hour occupied, staffed and blocked beds | Change denominator and then advance the census. Incomplete coverage blocks total availability. |
| 11 Sustainment | Item-day opening, due quantities and usage | Exclude the scheduled shipment and trace linen from +2 to -5 closing units. |
| 12 Retail | Category, channel, sales, refunds and allocated costs in cents | Switch to promotion and inspect contribution after fulfilment. |
| 13 Palafabric | Service and notice version at a known time | Advance the correction desk to 10:30. Two disputed services become one. |
| 14 Parts | Request revision, equipment, stock, contract and receipt | Confirm the seal, inspect the EUR 96 proposal and switch buyer for fictional approval. |
| 15 Kanban | Shift-hour plan, actual and action history | Explain the 28-unit gap, create K-104 and hand over without changing the count. |
| 16 Grid | Feeder rated kVA, active kW, reactive kVAr, BESS SoE and curtailment | Compare apparent MVA (`20.0 MVA`) against active MW (`16.0 MW`) on `FDR-04`; `20% FCR` floor caps usable peak-shaving reserve and `FDR-06` stays `Unknown`. |
| 17 Pharma | Lot custody legs, Arrhenius MKT in Kelvin, cumulative TOR, min temp and logger cert | Inspect `LOT-B204` across tarmac + airlock legs (`TOR = 3.0 h > 2.0 h`), `LOT-B206` freeze breach (`-0.4 °C`) and `LOT-B205` expired logger (`Unknown`). |
| 18 Telecom | Sector latency histograms, radio SINR, PRB load, DWDM span utilization and maintenance windows | Isolate shared `Span-N2` backhaul contention (`Harbor-Alpha` + `Harbor-Beta`) from `Midtown-Alpha` RF fade; `MW-409` excludes billable SLA breach and `GNB-09` stays `Unknown`. |
| 19 Reinsurance | Loss notices by UTC and zone, treaty layers, inuring quota share, reinstatement terms and bordereau status in EUR m | Split `WS-EIRA` under `168 h` (`L1 84`, `L2 100`, `L3 94`, `L4 0`; net benefit `261.24`), toggle `72 h` to exhaust `L1` (`100/100`), and keep `L4` `Unknown` while `CZ-03` surge is unmodelled. |
| 20 Aviation | Turn tasks and dependencies, slot windows, de-icing applications, holdover floors, stand spans and surface pulses | Delay `T-417` catering `+9` (no change) then fuel `+6` (`CTOT +11`, breach); queue `DEP-522` `+4 min` past its `35 min` floor; fit `ARR-731` on `G-B05` only; `T-438` shows `TOBT Unknown`. |
| 21 Markdown | Store on-hand, BOPIS ringfences, display minimums, RFID audit ages, sibling cannibalisation and transfer costs in EUR | Compare `Reallocate 140u` (`10,872 EUR`) against `Clearance -30%` (`8,688 EUR` after `-1,680` cannibalisation and `-944` return surge); withhold `STR-04` (`47 d` RFID) as `Unknown`. |
| 22 FinOps | Pod SM compute, 80 GB HBM KV-cache watermarks, PTU spillover EUR/h, p95 TTFT ms and regional Scope-2 gCO2/kWh | Diagnose `POD-DE01` `96%` KV-cache roof at `54%` SM; shift batch to `SE-Central` (`-1,428 EUR/h`, `-89.1%` Scope-2, `285 ms` TTFT); keep `POD-SE04` `Unknown` while `PDU-SE04` is silent. |

**Planning baseline · 2026-12-17 · gallery build and platform probes under [D22](DECISIONS.md)**

For the owner, presenters, builders and reviewers. Can a presenter demonstrate a governed answer, show how it was produced and hand it off without searching Fabric? Accept only a witnessed run of every [brief](../README.md#pick-a-demo) against its real Fabric items. [Decisions](DECISIONS.md) distinguish commitments from proposals. All details not explicitly confirmed are proposed.

## Outcomes

| ID | Observable contract |
|---|---|
| G1 Discover | Open Home, narrow by industry, use case, persona and capability, inspect a meaningful preview and launch the chosen experience. Back restores the result set, scroll and focus. A failed experience does not hide others. |
| G2 Explore | Each experience has a distinct task, theme, layout and settings. Start at its named question, change a filter, drill to evidence, inspect a measure definition and return without losing context. No write to an operational record. |
| G3 Trust | Synthetic provenance remains visible even when live. Show source time, last query time, run and freshness separately. A changed Fabric row or event must be observable through the real query path. Replay is labelled. A successful render or polling clock is not evidence of live data. |
| G4 Govern | One workspace, one dedicated folder per experience, its own governed semantic model and/or small ontology and its own Fabric data agent. Proposed: model for all, additional ontology for 03, 05, 07, 08, 09, 11 and 13. Never borrow another experience's agent. Inventory and prove bindings. |
| G5 Converse | Ask a scoped question of the named agent, check its answer against the same model slice, follow evidence and demonstrate a refusal. Prove a connected agent in Copilot Studio and a direct agent MCP client call for each experience. Also prove ontology MCP for the seven proposed ontologies. |
| G6 Connect | From Settings inspect actual identifiers, permissions needed, endpoint, client configuration, validation time and state. Copy one field or safe configuration without opening Fabric. No secrets, fake addresses or implicit access grants. |
| G7 Extend | Add a sixteenth entry in a controlled test without changing shell routes, filters or existing briefs. Incomplete or duplicate registrations cannot displace valid entries. |
| G8 Release | Fifteen distinct working routes, real sources, agents, integrations and witnessed accessible journeys. Internal increments are not customer releases. Failure of one required path blocks release. |
| G9 Guide | Open each in-app Guide without leaving the route family. Explain the business decision, how the data flows, each component and limitation, and how to demonstrate and recover. Resume the exact prior slice or explicitly reset. Guide remains usable without data or AI. |

## Boundaries and acceptance

- **Confirmed:** presenter-led demos with exploration, native Fabric, synthetic data processed in Fabric, the original twelve topics plus Palafabric and both manufacturing workflow briefs, distinct experiences and direct integration details. The executive story reflects prior interest in custom reporting over governed shared measures. The remaining narratives are proposals, not verified customer requirements. No customer, staff or contact data.
- **Proposed:** read-only exploration with in-memory session preferences, not a transactional system, alert dispatcher, production digital twin, audited filing or autonomous decision maker. No real customer onboarding, cross-tenant federation, general query console or operational AI tools. No production suitability claim for previews.
- **Identity:** a CEO, engineer or presenter is a story lens, not a permission. An authorised viewer may explore; an authorised integration reader may additionally see allowed metadata; an operator separately manages synthetic runs. Permission tests use real distinct identities, not persona switches. A presenter may lack any of these rights.
- **External demonstration:** for each entry, a permitted user follows the published agent handoff from the app, asks the brief's first question in Studio and matches a cited model answer. Separately, an approved Fabric-auth-capable MCP client uses the copied safe configuration, lists tools and asks the same question of that published agent. For physical ontologies also read the brief's named relationship through the distinct ontology service. Show denial without authority. [Architecture](ARCHITECTURE.md) defines verification and blockers.
- **In-app AI:** propose a scoped Ask panel using a supported authenticated agent call. If unsupported, show unavailable, not generated imitation. A link-only handoff would require explicit scope review. Model answers and primary exploration must remain usable when AI fails.

## Approved coverage

The user approved 01–12 and subsequently requested 13 through 15 on 2026-12-17, not the detailed scenarios. Numbers map to the [catalogue](../README.md#pick-a-demo). These industry and function labels are also the initial Home taxonomy.

| ID | Industry | Functions | Primary persona |
|---|---|---|---|
| 01 | Financial services | Finance | CFO |
| 02 | Cross-industry | HR | HR director |
| 03 | Manufacturing | Operations | Reliability engineer |
| 04 | Manufacturing | Operations | Plant manager |
| 05 | Distribution | Logistics | Logistics controller |
| 06 | Food manufacturing | Purchasing, Finance | Commodity buyer |
| 07 | Chemicals and process manufacturing | MLOps, Operations | ML platform lead |
| 08 | Mobility | Logistics, Operations | Fleet manager |
| 09 | Property | Facilities, Operations | Facilities manager |
| 10 | Healthcare | Operations | Hospital operations director |
| 11 | Defence | Logistics, Purchasing | Support coordinator |
| 12 | Retail | Commercial, Finance | Commercial director |
| 13 | Defence | Civil resilience | Tabletop coordinator |
| 14 | Manufacturing | Purchasing | Buyer |
| 15 | Manufacturing | Operations | Shift lead |
| 16 | Energy and utilities | Grid operations, Trading | Grid dispatcher |
| 17 | Life sciences | Quality assurance, Supply chain | Qualified Person (QP) |
| 18 | Telecoms | Network operations, Enterprise SLA | RAN performance lead |
| 19 | Insurance and specialty risk | Underwriting, Reinsurance | Chief Underwriting Officer |
| 20 | Aviation and ground operations | Ground operations, Slot management | Hub turnaround coordinator |
| 21 | Retail | Merchandising, Supply chain | VP Merchandising |
| 22 | Technology and cloud | AI platform, FinOps | VP AI Platform |

Manufacturing includes food and chemicals when browsing the parent industry. Healthcare concerns aggregate capacity only. Defence covers fictional non-combat supply support (11) and civil resilience (13). In [Palafabric](experiences/13-palafabric.md), war and hybrid disruption are exercise context only. Investigate contradictory public-service notices and review a session-only tabletop response brief. No real monitoring, operational intelligence or response, attribution, detection methods, cyber techniques, infrastructure vulnerabilities or external action. No clinical advice, personal records, weapons, targeting, investment advice, trading or remote control. No underwriting, pricing or claims advice for a real cedant (19) and no flight dispatch, de-icing or air traffic instruction (20). Customer inspirations are internal provenance only, not screen copy. See [D13–D15 and D19–D20](DECISIONS.md).

## Scenario contract

Each [brief](../README.md#pick-a-demo) supplies catalogue labels, data, business rules, narrative and decisive checks. All inherit [data and access rules](ARCHITECTURE.md), [interaction states](DESIGN.md) and [evidence requirements](VERIFICATION.md). [Domain research](RESEARCH.md) informs realism, not customer-specific policies. Proposed sizes and distributions are seed targets for probes, not performance guarantees or observed customer figures. Example numbers are hand-calculation oracles, never display fixtures for live mode. The design differentiator is a coherent, stateful task with linked evidence and integration controls, not a claim that another BI product cannot draw a particular chart. Release requires approval of the plan and separate authority for every external step.
