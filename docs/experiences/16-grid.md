# 16 Grid & BESS Dispatch

**Approved v1.1 (D68) · Energy and utilities · Grid operations, Trading · Grid dispatcher**

Use case: Substation congestion & storage dispatch. Capabilities: Substation 3D twin, SCADA telemetry, reactive MVA physics. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which substation feeder will overload before the battery reserve clears?** Check apparent thermal loading (`MVA`), not active power (`MW`) alone, before relying on local battery storage to shave an evening peak. Poor power factor can push a feeder past its thermal ceiling while active megawatts still look comfortable, and contracted frequency-containment reserves (`FCR`) reduce usable peak-shaving capacity. Synthetic demonstration topology only; no SCADA breaker control or market order submission.

### Walkthrough

1. Open the 110/20 kV switchyard twin at the 18:15 CET evening ramp (`+01:00`). Compare active (`MW`), reactive (`MVAr`) and apparent (`MVA`) load across radial feeders `F-11` through `F-14` against each cable's continuous thermal rating.
2. Select overloaded feeder `F-12` and trace its 20 kV busbar tie to `BESS-A`. Inspect total state of energy (`SoE`) versus usable dispatchable energy above the statutory `20%` `FCR` floor, then scrub the reactive compensation lever to see how capacitor bank support changes `MVA` without shedding customer load.
3. Ask "Which 20 kV feeders exceed 95% of thermal MVA rating while usable BESS energy falls short of the two-hour peak?" Verify the telemetry watermark. If an RTU bay goes silent, keep its feeder in `Unknown` rather than `0 MVA` or safe headroom.

### Components

Grid operations analytics owns `16 Grid & BESS Dispatch`, **Stream + Graph**. On-demand Spark notebook `F16_GridTelemetry` emits synthetic 15-second bay observations through Eventstream into Eventhouse `F16_Events` (`BayNow` and `FeederWave` bounded queries). Lakehouse `F16_Facts` and Direct Lake semantic model `demo16` hold validated 15-minute settlement intervals, thermal ratings, `FCR` reserve schedules, solar curtailment orders and counterfactual `Decision` rows. V2 Ontology `F16_Relationships` links `Substation -> TransformerBay -> Busbar -> Feeder -> SolarAggregator` and `Busbar -> BESSUnit -> ReserveContract`. Data Agent `16 Analyst` answers over sealed snapshots; ontology MCP traverses feeder-to-storage topology.

### Challenge

"Why is `F-12` in thermal alarm at `16.0 MW` on a `20.0 MVA` cable while `PV-West` dropped to `0.4 MW`?" Check reactive flow (`12.2 MVAr` inductive load gives `20.1 MVA` apparent load, `100.6%` of rating) and separate a dispatched solar curtailment instruction (`CurtailmentOrder`) from cloud cover or a silent inverter RTU.

## Data and model

Separate active power balance (`MW`), thermal conductor loading (`MVA`), usable storage headroom (`MWh`) and RTU observability:

- `Substation(substationId)` holds voltage levels (`110/20 kV`), synthetic grid zone and transformer bays `T1`, `T2`. `Busbar(busbarId)` records coupler state (`closed` or `split`, read-only snapshot). `Feeder(feederId, busbarId)` stores rated continuous `MVA`, emergency 30-minute `MVA` and customer mix category (no meter-point MPAN/POD identifiers or household data).
- `IntervalFlow(feederId, startUtc)` stores 15-minute `activeMw`, `reactiveMvar`, `voltagePu`, `curtailedPvMw` and `rtuQuality` (`ok`, `stale`, `silent`). Apparent load is computed strictly per interval as `apparentMva = sqrt(activeMw^2 + reactiveMvar^2)` before comparing with `ratedMva`; never compute `sqrt(sum(P)^2 + sum(Q)^2)` across unaligned feeders unless they share one synchronous busbar at identical timestamp and `ok` quality.
- `BESSUnit(bessId, busbarId)` stores nameplate `capacityMwh`, `maxDischargeMw`, round-trip discharge efficiency (`0.92`), `fcrFloorPct` (`20%` statutory reserve) and `minHardwareSocPct` (`5%`). `BESSState(bessId, startUtc)` records `soePct`, `terminalMw` (signed: positive discharging, negative charging), `rackTempC` and `rtuQuality`.
- **Usable peak-shaving energy (`usableMwh`):** `max(0, (soePct - max(fcrFloorPct, minHardwareSocPct)) / 100 * capacityMwh * dischargeEfficiency)`. Reserved `FCR` energy (`20%`) is never counted toward feeder peak-shaving duration.
- **Peak deficit (`deficitMwh`):** Across a selected 2-hour ramp window (`8` quarter-hour intervals), feeder overload energy above `95%` thermal rating (`sum(max(0, apparentMva - 0.95 * ratedMva) * 0.25)`) is compared with busbar-coupled `usableMwh` capped per interval by `maxDischargeMw * 0.25`. Any `silent` or `stale` RTU interval in the window marks coverage incomplete (`Unknown` deficit), never `0 MWh`.
- Seed 1 substation (`Substation Nord-2`), 2 transformers (`40 MVA` each), 2 coupled 20 kV busbars, 4 radial feeders (`F-11`..`F-14`), 2 containerized battery bays (`BESS-A` `10 MWh / 5 MW`, `BESS-B` `8 MWh / 4 MW`), 1 solar aggregator (`PV-West` `12 MWp`) and 14 days of 15-minute intervals (`1,344` intervals per asset). Seed an inductive industrial ramp on `F-12`, an active curtailment order on `PV-West`, a `BESS-B` thermal derate and a 45-minute RTU dropout on `F-14`.

## Screen and behaviour

**3D Switchyard & BESS Twin (`Explore`)**: Isometric/rotatable CAD switchyard (`createCadRig`) showing dual `110/20 kV` finned oil transformers (`T1`, `T2`), overhead gantry busbars, four underground feeder bays (`F-11`..`F-14`), containerized `BESS-A` and `BESS-B` enclosures with chilled-liquid manifolds, and `PV-West` inverter skids. HTML `.tw-pin-chip` overlays display `MVA %` vs rating and usable `MWh`. Counterfactual stress lever shifts evening EV/heat-pump inductive load (`0%` to `+20%`) or toggles `20% FCR` reserve lock locally in session memory.

- **`Report` (`#/grid/report` - Feeder thermal loading):** Two-column workbench pairing a multi-feeder `MVA` vs `MW` vector loading chart (highlighting the reactive `MVAr` wedge pushing `F-12` over `100%` rating) with a sortable feeder register.
- **`Detail` (`#/grid/detail` - BESS dispatch & curtailment ledger):** Stacked battery state-of-energy envelope (`Hardware floor 5%`, `FCR locked 15%`, `Usable dispatchable MWh`) aligned with solar curtailment orders and RTU watermark gaps.

| Palette (`[data-id="16"]`) | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#EEF6F4` / `#FFFFFF` / `#102A2E` / `#00635B` / `#8A4500` |
| Dark | `#0B1B1F` / `#142B30` / `#EAFBF8` / `#5CEAC8` / `#FFC074` |

All controls honour `>= 44 px` hit targets, strict `style-src 'self'` CSP, `--svg-font-floor` (`>= 11 px` desktop, `>= 10 px` mobile) and `<= 400 px` Explore fold height at `1366x768`. Analyst also answers "How much solar output was curtailed by dispatch instruction versus missing telemetry?" Refuse breaker switching, tap-changer commands, `FCR` reserve violation or market bidding advice.

## Proof and failure modes

1. **Reactive `MVA` trap:** `F-12` (`20.0 MVA` rating) carries `16.0 MW` active and `12.0 MVAr` reactive power. Active ratio `16 / 20 = 80%` looks green, but true apparent load `sqrt(16^2 + 12^2) = 20.0 MVA` (`100.0%`) triggers thermal warning.
2. **Reserve floor subtraction:** `BESS-A` (`10.0 MWh` nameplate, `0.92` discharge efficiency) at `35.0% SoE` with a `20.0% FCR` floor yields `(0.35 - 0.20) * 10.0 * 0.92 = 1.38 MWh` usable energy, never `3.50 MWh` or `3.22 MWh`.
3. **Silent RTU vs zero load:** When `F-14` drops heartbeat at `18:30 CET`, `F-14` leaves the ranked headroom denominator (`3/4` feeders observed) and renders diagonal `Unknown` hatch rather than `0.0 MVA`.
4. **Curtailment vs irradiance:** `PV-West` dropping from `6.2 MW` to `1.0 MW` under active `CurtailmentOrder CO-88` attributes `5.2 MW` to dispatched curtailment, not forecast error.
