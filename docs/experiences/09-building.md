# 09 Building Digital Twin

**DRAFT / pending user approval · Property · Facilities, Operations · Facilities manager**

Use case: Building performance. Capabilities: Exploded floors, spatial relationships. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Where is energy being used in empty rooms?** Separate a large floor's normal energy use from unusual consumption when monitored rooms are empty. Select a room, follow its meter and inspect occupancy coverage before requesting a facilities review. The twin is a synthetic building model, not a control system or a model of a real site.

### Walkthrough

1. Open the stacked building. Separate the floors, choose the highest after-hours intensity and switch to the room plan.
2. Pick a highlighted room. Scrub the evening intervals to compare measured energy with occupied, vacant and unknown periods. Follow the meter relationship to check whether the reading is shared.
3. Ask “Which rooms used the most directly metered energy in confirmed vacant intervals?” Inspect coverage. Reset view. If geometry fails, use the floor tree. If occupancy drops out, open Unknown and avoid calling it vacancy.

### Components

Facilities analytics owns `09 Building Digital Twin`, **Batch + Graph**. Seed creates a fictional floor layout, relationships and quarter-hour readings. Facts stores geometry, occupancy states and meter deltas. Measures calculates aligned energy and intensity. Context links Building → Floor → Room → Sensor and Meter → serves → Room with effective dates. Analyst and agent MCP compare qualified rooms. Ontology MCP follows a room to its active meter. The twin is a time-aware relationship view, not evidence that a specific digital-twin product is provisioned.

### Challenge

“Is that whole load really on this floor?” Expand a shared air-handling unit to see an occupied zone elsewhere. The room that contains the unit is not necessarily the only space it serves. Check the shared schedule before attributing energy to the quiet floor.

## Data and model

[Building evidence](../RESEARCH.md#09-building-digital-twin--property--facilities-manager) separates location from service. Extend Context and Facts with `Equipment(equipmentId, locatedRoomId, meterId)`, `Zone(zoneId)`, `Supplies(equipmentId, zoneId, validFromUtc)` and `Membership(zoneId, roomId, validFromUtc)` with exclusive ends. Selecting a shared meter highlights all currently served rooms across floors, exposing a reference list instead of allocating the load. Test one unit in an empty room serving an occupied second floor. Use measured interval deltas, not differencing across unverified cumulative meter resets.

- `Building(buildingId)` has display label and zone. `Floor(floorId)` contains building, ordinal and elevation m. `Room(roomId)` has floor, room type, area m², local polygon coordinates in metres and geometry version. `Sensor(sensorId)` maps to room and active interval. `Meter(meterId)` has direct, shared or parent role. `Serves(meterId, roomId, validFromUtc)` has exclusive end. Reject overlapping direct assignments.
- `Energy(meterId, startUtc)` contains interval end, consumption kWh and quality. `Presence(sensorId, startUtc)` has interval end, occupied/vacant/unknown and quality, no identity. `Schedule(buildingId, date)` stores open intervals. Align 15-minute intervals in UTC including DST transitions.
- Seed two buildings with five floors each and 120 rooms in total over 30 days. Vary office, meeting and common-area profiles, weekend baseload and evening events. Include an after-hours load, occupancy outage, shared meter and room remap. Only schematic fictional shapes.
- Direct energy = sum of validated leaf-meter kWh once per interval. Vacant energy includes only fully observed intervals where every required active presence sensor confirms vacancy; any occupied reading wins, missing coverage otherwise means unknown. After hours means outside published opening intervals. Intensity = selected direct kWh / sum of distinct eligible room areas in m², not area per interval. Vacant share = vacant kWh / direct kWh with known occupancy. Show known intervals / expected room intervals and shared energy separately. No area or known consumption means no respective ratio. Never add a parent meter to its children.

## Screen and behaviour

**Cutaway twin**. Preview stacked floor silhouettes. Wide: building tree, exploded axonometric stack and room inspector. Selecting a floor flattens it into an equivalent labelled plan. Fill scale = kWh/m² for the selected period, hatched unknown, explicit shared-meter badge. Aligned strip below has time on x, kWh per interval on y and a distinct occupancy band. Room details show mapped meter and schedule.

| Palette | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#EDF6F7` / `#FCFFFF` / `#123238` / `#006070` / `#764391` |
| Dark | `#0C1E25` / `#16303A` / `#E5FCFF` / `#72E6ED` / `#D8B2FF` |

Building → floor → room selection intersects date, schedule and room type. Scrubbing selects interval evidence, retaining period totals. Tree arrows navigate, Enter opens a floor, plus/minus buttons zoom. No required dragging or motion. Compact starts with ranked rooms and optional flat plan. Settings: stack or plan, energy or intensity, after-hours filter. Connections shows topology and geometry versions. Analyst also answers “Which readings are shared or missing?” Refuse claims about individuals, access patterns, control changes or guaranteed savings.

## Proof and failure modes

A 20 m² room records 2 kWh vacant, 3 occupied and 1 unknown. Direct intensity 0.30 kWh/m², vacant share 2/5 = 40%, known coverage 2/3. A matching 6 kWh parent cannot double the total. Check remapping exactly at an interval boundary, missing geometry table parity, stale readings and [shared states](../DESIGN.md#state-and-accessibility-contract). Risk: equating absence of sensor data with an empty room.
