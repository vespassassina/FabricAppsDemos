# 08 Connected Car Fleet

**DRAFT / pending user approval · Mobility · Logistics, Operations · Fleet manager**

Use case: Fleet availability. Capabilities: IoT telemetry, depot replay. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which cars are available and sufficiently charged?** Check whether a depot can cover upcoming reservations. A parked car can be booked, charging or out of contact. Compare eligibility with demand, then inspect the event trail before raising a capacity question. No live driver tracking or remote vehicle actions.

### Walkthrough

1. Pick the morning demand window and select a depot with a shortfall. Read eligible, excluded and unknown counts before comparing with bookings.
2. Select an excluded vehicle. Scrub from arrival through its charging session. Compare the most recent charge reading with the threshold and check its age.
3. Ask “Which depots have fewer confirmed eligible cars than unassigned reservations?” Inspect the cutoff. Reset view and return to latest. On reconnect, wait for fresh device readings rather than carrying parked status forward indefinitely.

### Components

Mobility analytics owns `08 Connected Car Fleet`, **Stream + Graph**. Emitter sends synthetic vehicle observations. Feed delivers them to Events. `DepotNow` and `VehicleTrace` are saved queries scoped by run, depot or vehicle, UTC bounds and pinned source offset. Facts holds sealed state, reservations and depot references. Measures computes eligibility and demand. Context links Vehicle → last observed at → Depot, Vehicle → Session → Charger and Depot → Reservation. Analyst and agent MCP use confirmed snapshots; ontology MCP follows a session to a charger. State of charge (SoC) is battery percentage, not range.

### Challenge

“Are those cars idle or just parked between bookings?” Shift the horizon and compare trip time with scheduled time. A connected plug is not proof of active power draw, but an open charging session still excludes the car under this policy.

## Data and model

[Fleet evidence](../RESEARCH.md#08-connected-car-fleet--mobility--fleet-coordinator) supports a pool comparison. Add `Trip(tripId)` with vehicle, start/end UTC and distance km and `Duty(vehicleId, startUtc)` with exclusive end and depot. Exclude overlapping trips and vehicles outside duty for any part of the requested window. The comparison strip shows utilisation = union of in-duty trip minutes per vehicle / scheduled vehicle-minutes, aggregated by summing both terms. Overlapping trips of 20 and 30 minutes sharing 10 minutes count 40 of 60 minutes, flagged for source review. Use a trusted synthetic depot zone rather than precise coordinates. Unknown duty coverage blocks the comparison.

- `Vehicle(vehicleId)` holds class, battery capacity kWh, home depot and active interval. `Depot(depotId)` holds synthetic zone and capacity. `Ping(vehicleId, sequence)` contains observed and ingested UTC, depot zone or in-transit, SoC %, odometer km and mode. No identifiable routes, registration plates, people or real GPS. `Charger(chargerId)` has depot and power kW. `Session(sessionId)` has vehicle, charger, UTC interval and delivered kWh.
- `Reservation(reservationId, effectiveUtc)` holds depot, class, optional assigned vehicle, pickup interval and status. `Hold(holdId)` records vehicle and unavailable interval. `FleetSnapshot(snapshotRevision, vehicleId)` records event cutoff, knowledge cutoff, chosen ping sequence and revision, last known zone and quality. Under [snapshot rules](../ARCHITECTURE.md#snapshot-and-historical-time), apply the same recorded-time and revision cut to pings, reservation and assignment transitions, holds, charging sessions, vehicle activity, trips and duty. Resolve the last effective reservation state by event cutoff; compare its planned interval with the requested window. An open trip or session blocks until a known end. Historical freshness uses the snapshot clock, not today's wall clock. Reject overlapping active assignments for one car.
- Seed 180 electric cars, six depots, 40 chargers, two weeks of history and a proposed one-minute heartbeat. Simulate morning/evening peaks, overnight charging, slower charge near full, depot transfers and a disconnected device. Include duplicate and delayed pings. Reject SoC outside 0–100 and impossible odometer regressions for the same device.
- For the selected future horizon, count distinct active vehicles currently at the depot with fresh eligible parked state, SoC ≥ threshold (proposed 60%), no overlapping confirmed assignment, hold or charging session. Unknown location or stale telemetry is a separate unknown, never eligible. Demand = confirmed unassigned pickups starting in the horizon for that depot and class. Confirmed gap = eligible minus demand, not a guarantee of future availability. Count assigned demand and assigned cars outside both terms. Eligibility share = eligible / active cars last associated with that depot and class, with unknown count shown. Do not substitute home depot for a fresh observed location.

## Screen and behaviour

**Depot board**. Preview a charge distribution strip. Wide: depot tabs above lanes for Ready, Reserved, Charging, Other unavailable and Unknown. Each car appears once, priority Unknown then Hold, Reserved, Charging, Ready, Other. Holds appear in Other unavailable. Selected vehicle opens a time scrubber with x = elapsed time, y = SoC %, plus separate reservation and session bands. Demand blocks show pickup count by hour. No imitation live street map.

| Palette | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#F1F6EC` / `#FFFFFF` / `#1D301F` / `#36651D` / `#225694` |
| Dark | `#111F19` / `#1D3025` / `#EFFCE9` / `#B5EE73` / `#89C9FF` |

Depot, vehicle class and horizon intersect. Status selection narrows cards only; dashboard totals retain context. Moving the cursor never changes current eligibility unless the user enters historical mode. Compact uses a grouped list and full-width trace. Tab among lanes, arrow by vehicle and step time by keyboard. Settings: one/two/four-hour horizon starting at the event cutoff, follow latest and a charge threshold (60% baseline or 80% illustration). Enable the alternative only with a validated typed model query. Connections shows device and model watermarks.

**Exact agent scope.** Ask, Studio and agent MCP must use the selected depot scope, class, window, threshold, run, snapshot revision and both cuts. Verify echoed scope and model value before accepting an answer. If a channel cannot bind this scope, decline and offer **Return to 60% baseline** as an explicit action requiring a new question. Never substitute the baseline. Clear pending and visible answers when any parameter changes.

Analyst also answers “Which vehicles were excluded for stale telemetry?” Refuse driver identification, dispatch, unlocking or claims of guaranteed travel range.

## Proof and failure modes

A fresh unreserved 70% car on duty qualifies at 60%, not at 80%. A 60% answer arriving after the switch must disappear. An unsupported 80% question gives a refusal, not a 60% count. A hold effective 09:00 but recorded 11:00 cannot remove it from a 10:00 snapshot known at 10:05. A corrected edition known after 11:00 excludes it. Pause and reconnect on the earlier snapshot retain the earlier count; Resume latest invalidates its answer.

Four last-associated cars: parked at 60%, stale at 90%, assigned at 85%, charging at 70%. Expect one eligible, one unknown, 25% eligible and gap −1 for two unassigned pickups. An assignment ending exactly at window start does not overlap. An older delayed ping cannot move a car back to a depot. Test an actual ingested change, empty depot, failed trace, stale fleet, reconnect and [shared states](../DESIGN.md#state-and-accessibility-contract). Risk: comparing now with future demand as a dispatch promise.
