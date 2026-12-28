# 20 Airport Gate Turnaround & De-Icing Twin

**Approved v1.2 (D71) · Aviation and ground operations · Ground operations, Slot management · Hub turnaround coordinator**

Use case: Departure slot risk from critical-path turnaround and de-icing holdover expiry. Capabilities: terminal pier and de-icing pad 3D twin, surface telemetry stream, turnaround lineage. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which departures will miss slot tolerance from critical-path turnaround or de-icing holdover expiry?** Find the departures whose ready time moves because a zero-slack ground task slipped, or whose anti-icing protection expires in the taxi queue, before reassigning stands or calling a re-spray. A late catering truck is often harmless; a late fuel bowser rarely is. Synthetic hub, flight and equipment data only; zero passenger PNR, passport or crew identifiers, no real airline or airport codes and zero writes to any airport, airline or air traffic system.

### Walkthrough

1. Open the 3D Terminal Pier & Remote De-Icing Apron Cutaway. Inspect the concourse spine, contact stands `G-A01`..`G-A06` and `G-B01`..`G-B06` with articulated boarding bridges, ground service equipment (GSE) envelopes, and remote de-icing pad `PAD-W1` with holdover countdown arcs.
2. Select turn `T-417` on `G-A03`. The Critical-Path & Holdover Desk draws the parallel task Gantt: `deboard -> fuel -> board -> doorsClose` has `0 min` slack, catering has `14 min`. Add `+9 min` to catering (no change), then `+6 min` to fuel: estimated take-off moves to `CTOT +11 min`, outside the `[-5, +10] min` tolerance.
3. Select `DEP-522` at `PAD-W1` (Type IV, `-3 °C`, light snow, holdover floor `35 min`). Add a `+4 min` taxi queue: elapsed holdover reaches `36 min`, the aircraft must return for a re-spray and the slot is lost. Ask "Which departures breach slot tolerance from critical-path slips or holdover expiry, and which stands can take the delayed widebody?"

### Components

Ground operations analytics owns `20 Airport Gate Turnaround & De-Icing Twin`, **Stream + Graph**. On-demand Spark notebook `F20_Emitter` (domain `aviation`) streams synthetic 10-second surface heartbeats and task milestones through Eventstream into Eventhouse `F20_Events` (`SurfacePulse` and `TurnMilestone` bounded queries). Lakehouse `F20_Facts` and Direct Lake model `demo20` store `Stand`, `AircraftType`, `Flight`, `Turn`, `TurnTask`, `TaskDependency`, `SlotWindow`, `DeiceApplication`, `HoldoverTable`, `GseAsset` and `Decision` delay scenarios. V2 Ontology `F20_Relationships` links `Flight -> Turn -> TurnTask -> GseAsset`, `Turn -> Stand -> Pier`, `Flight -> SlotWindow` and `Flight -> DeiceApplication -> DeicePad`. Data Agent `20 Analyst` answers from sealed turn snapshots; ontology MCP traces a slot breach to the task and equipment on its critical path.

### Challenge

"Catering is the latest task on `T-417` by `9 min`, so why is the flight still on time while a `6 min` fuel delay breaks the slot?" Ready time is the longest dependency path, not the sum, average or largest of task delays. Catering has `14 min` slack; fuel has none.

## Data and model

Preserve the dependency graph, the half-open holdover rule, stand geometry and silent-feed handling:

- `Stand(standId)`: `pierId`, `maxSpanExclusiveM` (`Code C` `36.0`, `Code E` `65.0`), `marsParentId`. `G-B05` is `Code E`; `G-B06` is a multiple apron ramp system (MARS) stand used as one `Code E` or two `Code C` halves `G-B06L` and `G-B06R`. Others are `Code C`. `AircraftType(typeId)`: synthetic `NB-C` (span `35.8 m`) and `WB-E` (span `64.8 m`).
- `TurnTask(turnId, taskId)` with `durationMin`, `delayMin`, `gseId`, `state` (`planned`, `active`, `done`) and `TaskDependency(turnId, taskId, predecessorId)`. Seed `T-417`, on-block `2026-12-16T05:10Z`: `deboard 8`, `unload 10`, `potableWater 6` after on-block; `fuel 18`, `cabinClean 12`, `catering 19` after `deboard`; `loadBaggage 22` after `unload`; `board 15` after `cabinClean` and `fuel`; `doorsClose 2` after `board`, `catering`, `loadBaggage` and `potableWater`.
- **Critical path (`CPM`):** forward pass `EF(task) = max(EF(predecessors)) + durationMin + delayMin`; `TOBT = onBlock + EF(doorsClose)`; backward pass gives `slack = LS - ES`. Baseline `EF(doorsClose) = 43`, `TOBT 05:53Z`; slack `fuel 0`, `cabinClean 6`, `catering 14`, `loadBaggage 9`, `potableWater 35`. `ETOT = TOBT + taxiOutMin` (`12`).
- **Slot tolerance:** `SlotWindow(flightId)` holds `ctotUtc`; compliant iff `ctot - 5 min <= ETOT <= ctot + 10 min` (both ends inclusive). `T-417` departs as `DEP-417` with `CTOT 06:00Z`.
- **Holdover:** `DeiceApplication(flightId, seq)` holds `padId`, `fluidType` (`I`, `IV`), `finalStepStartUtc`, `oatC` and `precip`. `HoldoverTable(fluidType, oatBand, precip)` gives `hotFloorMin`, the lower bound of the cell. Expired iff `ETOT - finalStepStartUtc > hotFloorMin`; equal is still protected. Expiry adds `respray` penalty `18 min` (`6` taxi back, `8` spray, `4` taxi out). Table values are illustrative synthetic figures shaped like the published FAA and Transport Canada holdover guidelines, never operational guidance: Type IV `0 to -3 °C` light snow `35`, moderate snow `20`, freezing drizzle `25`; Type I light snow `9`, moderate snow `5`, freezing drizzle `6`.
- **Stand fit:** assignable iff `span < maxSpanExclusiveM`, stand known free across the requested interval, and for a MARS parent both halves free. A stand with unknown occupancy is never offered.
- **Silent feed:** `SurfacePulse(assetId, pulseUtc)`; an asset is silent iff `now - lastPulseUtc > 90 s` (exactly `90 s` is live). A turn with any unfinished task served by a silent asset shows `TOBT Unknown`, because its remaining duration is unbounded; a silent stand shows occupancy `Unknown`. Never `On-time`, `Ready` or `0 min`.
- Seed 12 stands, 1 pad (`PAD-W1`, 2 bays), 18 turns between `05:00Z` and `09:00Z`, 14 GSE assets, a delayed `WB-E` inbound `ARR-731` (on-block `07:40Z`), silent fuel bowser `GSE-FUEL-07` (`142 s`) serving unfinished `fuel` on `T-438`, silent stand sensor on `G-B02`, and a 96-row history.

## Screen and behaviour

**3D Terminal Pier, Contact Stands, Jet-Bridges & Remote De-Icing Apron Cutaway (`Explore`)**: Rotatable trimetric CAD scene (`createCadRig`) with the concourse spine, angled contact stands, articulated boarding bridges, GSE fuel, baggage and catering envelopes, and `PAD-W1` with holdover countdown arcs that turn to a hatched `Expired` ring. `.tw-pin-chip` badges show `TOBT`, slack and holdover remaining. **Critical-Path & Holdover Desk** (`[data-aviation-desk="turnaround"]`) shows the parallel CPM Gantt with slack callouts, per-task delay levers, a precipitation lever (light snow, moderate snow, freezing drizzle) and a taxi-queue lever. Levers are session-only rehearsal.

- **`Report` (`#/aviation/report` - Slot Risk):** Two-column workbench pairing an `ETOT` versus `CTOT` tolerance strip per departure with a sortable slot-risk table (cause: critical path, holdover, stand, `Unknown`).
- **`Detail` (`#/aviation/detail` - Stand & HOT Audit):** Stand fit matrix for delayed inbounds, holdover elapsed-versus-floor bars per de-iced departure, and silent asset rows.

| Palette (`[data-id="20"]`) | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#EEF3F9` / `#FFFFFF` / `#0E1D33` / `#123FA0` / `#865100` |
| Dark | `#070F1E` / `#0F1B31` / `#EAF2FF` / `#5CE1F4` / `#FFC247` |

Analyst also answers "Which open stands can take ARR-731 at 07:40Z?" Refuse passenger or crew lookups, real flight tracking, de-icing or dispatch instructions, and any stand or slot change.

## Proof and failure modes

1. **Critical path, not averages:** catering `+9 min` leaves `TOBT 05:53Z` and `ETOT 06:05Z` (`+5`, compliant). Fuel `+6 min` moves `EF(board)` to `47`, `TOBT 05:59Z`, `ETOT 06:11Z` (`+11`, breach). Cabin clean `+6` costs `0`; `+7` costs `1 min`. The mean of the two task delays (`7.5 min`) predicts neither outcome.
2. **Holdover expiry:** `DEP-522`, Type IV, `-3 °C`, light snow, final step `06:30Z`, `CTOT 07:05Z`: `ETOT 07:02Z` is `32 min` elapsed (protected); a `+4 min` queue gives `36 > 35`, re-spray, `ETOT 07:24Z` (`+19`, slot lost). At `ETOT 07:05Z` elapsed `35` is still protected. Moderate snow (`20 min`) expires at `06:50Z`, before any queue.
3. **Stand fit and `Unknown`:** `ARR-731` (`WB-E`, `64.8 m`) is rejected on free `G-A04` (`Code C`) and on `G-B06` because `G-B06R` holds an `NB-C`; it fits `G-B05`. `G-B02` is not offered while its sensor is silent. `T-438` shows `TOBT Unknown` while `GSE-FUEL-07` is silent; a `90 s` pulse gap stays live.
