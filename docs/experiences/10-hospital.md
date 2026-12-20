# 10 Hospital Capacity

**DRAFT / pending user approval · Healthcare · Operations · Hospital operations director**

Use case: Capacity planning. Capabilities: Occupancy calendar, capacity reconciliation. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which wards have usable spare capacity?** Compare staffed capacity with occupied places and temporary closures. An empty physical bed is not necessarily available. Identify where to request an operational review before the next shift. No patient records, diagnosis, treatment, triage or individual placement.

### Walkthrough

1. Choose the last complete hourly census. Compare physical, staffed, temporarily blocked and available places. Select a ward with a sustained high ratio rather than relying on a single peak.
2. Open its seven-day calendar. Compare the same hour on nearby weekdays, then inspect the capacity bridge and closure categories to distinguish a denominator change from higher occupancy.
3. Ask “Which wards have the fewest available staffed places at the selected census?” Verify the simultaneous cutoff. Reset view. If a ward has no current census, show it as missing and move to the last complete hour before comparing totals.

### Components

Hospital operations analytics owns `10 Hospital Capacity`, **Batch**, model relationships only. Seed creates aggregate inventories and hourly census counts. Facts holds no patient, clinician or appointment identifiers. Measures relates Campus → Ward → Census ← Hour and Ward → Closure category counts. Analyst, Studio and agent MCP expose aggregate capacity only. A census is a point-in-time count; available here means staffed, unblocked and unoccupied in this synthetic inventory.

### Challenge

“Which denominator changed?” Switch between staffed occupancy and usable occupancy. Temporary turnaround blocks reduce usable places but not staffed inventory. Compare shared equipment counts beside the capacity bridge, never add equipment to a bed count.

## Data and model

[Hospital evidence](../RESEARCH.md#10-hospital-capacity--healthcare--operations-manager) motivates two explicitly named measures, not a clinical threshold. Primary **staffed occupancy** = occupied / staffed. The separate **usable occupancy** view below excludes temporary blocks from the denominator. For either period view use the selected denominator's place-hours. Add effective licensed inventory to the physical inventory record, checking the fictional no-surge policy physical ≤ licensed. Add `Equipment(poolId, type, hourUtc, state)` with item count and a separate pool-to-ward mapping. Display each shared pool once. Thirty licensed and physical, 25 staffed, 20 occupied and three blocked give two available, 80% staffed occupancy and 90.9% usable occupancy. The indexed dictionary excerpt is not a verified local rule.

- `Ward(wardId)` holds campus, service group and active UTC interval. `Inventory(wardId, effectiveUtc)` has physical places and exclusive end. `Census(wardId, hourUtc, revision)` records staffed places before temporary blocks, occupied places, recorded UTC and approval. `Block(wardId, hourUtc, revision, reason)` counts mutually exclusive staffed-place closures for cleaning, facilities or scheduled refurbishment. `Hour(hourUtc)` provides local hour, date, offset and shift.
- Seed two campuses, 18 wards, 28 days of hourly counts with varying ward sizes, weekday patterns, scheduled closures, a temporary staff-capacity dip and a missing submission. Generate counts coherently from prior census plus aggregate arrivals and departures without retaining person rows. Seed a separate invalid revision for testing. Use the latest approved revision known at query cutoff, never combine revisions.
- Usable = staffed − blocked. Available = usable − occupied. Unstaffed = physical − staffed. Require `0 ≤ occupied ≤ usable ≤ staffed ≤ physical`. Flag invalid observations and block aggregate claims; never clamp negatives. Usable occupancy = sum occupied / sum usable across the **same** census. A closed ward with zero usable places has no usable occupancy percentage. Show coverage = submitted valid / expected active wards. Time-range usable occupancy = total occupied place-hours / total usable place-hours across complete hourly intervals, not a sum of census counts or mean of ward percentages.

## Screen and behaviour

**Capacity board**. Preview a short ward-by-hour calendar. Wide: campus hierarchy left, ward rows across hourly columns in the centre and selected-hour capacity staircase right. Colour intensity plus printed values reflect occupancy, hatching denotes unknown and a distinct closed label denotes zero capacity. Bridge uses places on a zero-based axis: physical less unstaffed, blocked and occupied equals available. Trend below distinguishes occupied and usable lines.

| Palette | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#F0F7FC` / `#FFFFFF` / `#163048` / `#005D8B` / `#704691` |
| Dark | `#111E30` / `#1C2D42` / `#EFF8FF` / `#89D7FF` / `#DEB9FF` |

Campus and service group constrain eligible wards. Date and hour select a single census; selecting a ward reveals its week without changing campus totals. Arrow through cells, Enter opens reconciliation; repeated local hours include offset. Compact uses a sorted census list and a daily expandable hour list. Settings: census or place-hours view, count or ratio shading, initial campus. Connections shows census vintage and expected reporting cadence.

Analyst also answers “Did usable capacity fall while occupancy stayed flat?” Require before/after counts and timestamps. Refuse any personal, clinical or patient-allocation question.

## Proof and failure modes

Ward A: physical 30, staffed 25, blocked 5, occupied 18 gives two available and 90% usable occupancy. Ward B: 10 usable and five occupied. Combined usable occupancy is 23/30 = 76.7%, not 70%. No current B blocks the campus total. A blocked count exceeding staffed places fails validation. Test offset-labelled repeated hours, no matching ward, failed revision query and [shared states](../DESIGN.md#state-and-accessibility-contract). Risk: representing a management census as clinical availability.
