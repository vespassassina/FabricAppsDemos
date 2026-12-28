# 19 Catastrophe Reinsurance Tower

**Approved v1.2 (D71) · Insurance and specialty risk · Underwriting, Reinsurance · Chief Underwriting Officer**

Use case: Cat XL treaty attachment after hours-clause aggregation, inuring cessions and reinstatement erosion. Capabilities: treaty tower 3D twin, peril footprint, bordereau lineage. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which treaty layers attach after hours-clause aggregation and reinstatement erosion?** Decide which Cat XL layers a windstorm really reaches once ground-up losses are split into contractual occurrences, netted for inuring quota share and charged for reinstatement premium. A single 540 EUR m event total wrongly pierces Layer 4; the contract does not. Synthetic cedant, treaty and loss data only; zero policyholder names, addresses or policy numbers and zero writes to any treaty, claims or accounting system.

### Walkthrough

1. Open the 3D Treaty Tower & Peril Footprint Cutaway. Inspect retention `RET` and layers `L1`..`L4` stacked above a coastal wind-field and flood-basin plinth split into zones `CZ-01`..`CZ-08`. Each slab shows attachment, ceded fill and a reinstatement bar.
2. Select windstorm `WS-EIRA` with the `168 h` windstorm clause. Four loss notice clusters total `540 EUR m` gross ground-up loss (`GUL`). The notice at `+171 h` falls outside the window, so the event becomes two occurrences (`420` and `120 EUR m` `GUL`), each facing a fresh `50 EUR m` retention.
3. Toggle the clause to `72 h` (convective what-if). The event splits into three occurrences and Layer 1 exhausts its aggregate limit (`100/100 EUR m`). Inspect hatched zone `CZ-03`, whose storm-surge sub-peril is unmodelled (`Unknown`), and ask "Which layers attach on known losses, and which cannot be signed while surge stays unmodelled?"

### Components

Reinsurance analytics owns `19 Catastrophe Reinsurance Tower`, **Batch + Graph**. No Eventhouse: bordereaux and loss notices arrive as sealed batches. Lakehouse `F19_Facts` and Direct Lake model `demo19` store `Treaty`, `Layer`, `InuringCession`, `LossEvent`, `LossNotice`, `CrestaZone`, `BordereauRisk` and `Decision` clause and stress scenarios. V2 Ontology `F19_Relationships` links `Treaty -> Layer -> Occurrence -> LossNotice -> CrestaZone -> BordereauRisk` and `Treaty -> InuringCession`. Data Agent `19 Analyst` answers from sealed treaty-year snapshots; ontology MCP traces a layer attachment back to the zones and notices that drove it.

### Challenge

"Why does the cat model summary show Layer 4 at `140 EUR m` ceded when the treaty desk shows `0 EUR m`?" The summary applied the tower to the whole-event gross total. Split by hours clause first, net the inuring `30%` quota share second, then test attachment per occurrence: occurrence 1 nets to `294 EUR m`, below Layer 4 attachment `350 EUR m`.

## Data and model

Preserve contract order (hours clause, then inuring cessions, then per-occurrence tower, then aggregate limits and reinstatement premium) and keep unmodelled exposure explicit:

- `Treaty(treatyId)`: `CAT-XL-2026`, period `2026-01-01T00:00Z` to `2027-01-01T00:00Z` (half-open), currency EUR, `hoursClauseH` by peril (`windstorm 168`, `convective 72`). Amounts are EUR millions at 2 decimals.
- `Layer(treatyId, layerId)`: `attachmentEurM`, `limitEurM`, `annualPremiumEurM`, `reinstatements` (`1`), `reinstatementRatePct` (`100`, pro rata as to amount, `100%` as to time). Seed: `RET` retention `50`; `L1` `50 xs 50` premium `6.00`; `L2` `100 xs 100` premium `7.00`; `L3` `150 xs 200` premium `6.00`; `L4` `150 xs 350` premium `3.00`. Tower top `500`.
- `InuringCession(treatyId, cessionId)`: quota share `QS-30` (`30%` ceded) inuring to the Cat XL. Facultative recoveries per occurrence default to a known `0` (no certificates placed in the seed), never inferred.
- `LossNotice(eventId, noticeId)`: `lossUtc`, `zoneId`, `peril`, `subPeril` (`wind`, `surge`), `gulEurM` (nullable), `modelStatus` (`modelled`, `unmodelled`). `BordereauRisk(riskId)`: synthetic `R-000001`..`R-001200`, `zoneId`, occupancy class, sum-insured band, `geocodeStatus` (`verified`, `unverified`). No names, addresses or policy numbers.
- **Hours-clause occurrences:** sort notices by `lossUtc`; open a window at the earliest unassigned notice; a notice joins if `lossUtc < windowStart + hoursClauseH` (half-open, so exactly `+168 h 00 min` starts a new occurrence). Each `Occurrence(eventId, clauseH, occurrenceSeq)` records `windowStartUtc`. This chronological first-loss designation is the cedant's declared choice in the seed, not an optimum: a window opened at `+36 h` instead would give net benefit `262.92` rather than `261.24`. Optimising window placement is out of scope and disclosed in the Guide.
- **Inuring before tower:** `netSubject = (occurrenceGul - facRecovery) * (1 - qsPct / 100)`; per layer `perOcc = clamp(netSubject - A, 0, L)`, then `layerCeded = min(perOcc, L * (1 + reinstatements) - cumulativeCeded)` (aggregate limit).
- **Reinstatement premium:** `reinstatedAmount = min(layerCeded, L * reinstatements - cumulativeReinstated)`; `reinstatementPrem = (reinstatedAmount / L) * annualLayerPremium * reinstatementRatePct / 100`; `netTreatyBenefit = layerCeded - reinstatementPrem`.
- **`Unknown` gate:** a notice with `modelStatus = 'unmodelled'` carries `gulEurM = null` and an occurrence touching an affected zone, or a zone with any `unverified` geocode, is `Provisional - Unknown exposure`. Known ceded amounts are lower bounds; a layer above known net loss is `Unknown`, never `Not attached` or `0 EUR m final`, until the gap is closed.
- Seed 1 treaty, 5 tower rows, 1 inuring cession, 8 zones, 1,200 bordereau risks (`36` unverified geocodes in `CZ-03` and `CZ-04`, sum insured `184 EUR m`), windstorm `WS-EIRA` with notices at `2026-01-14T06:00Z` (`180`), `+36 h` (`140`), `+78 h` (`100`) and `+171 h` (`120`), an unmodelled `CZ-03` surge notice, and a 96-row treaty-year history.

## Screen and behaviour

**3D Treaty Tower & Isobaric Peril Footprint Cutaway (`Explore`)**: Rotatable trimetric CAD scene (`createCadRig`) with translucent retention and `L1`..`L4` slabs over a coastal wind-field isobar and flood-basin contour plinth. Slab fill shows ceded share; a side bar shows reinstatement used; `CZ-03` and unverified zones render a diagonal hatch with an `Unknown` `.tw-pin-chip`. **Treaty Aggregation & Reinstatement Desk** (`[data-reins-desk="tower"]`) offers the `168 h` / `72 h` clause toggle, a loss-inflation stress lever (`0%`, `+10%`, `+20%`) and a layer waterfall ledger (attachment, ceded, reinstatement premium, net benefit, remaining aggregate). Levers are session-only rehearsal.

- **`Report` (`#/reinsurance/report` - Layer Erosion):** Two-column workbench pairing a stacked tower erosion waterfall per occurrence with a sortable layer ledger.
- **`Detail` (`#/reinsurance/detail` - Bordereau Audit):** Zone-by-zone audit of notices, geocode status and sub-peril model status, listing every `Unknown` row that blocks net sign-off.

| Palette (`[data-id="19"]`) | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#F4F1EC` / `#FFFFFF` / `#1C2430` / `#7A1F38` / `#8B4513` |
| Dark | `#12161D` / `#1C222C` / `#F3EEE7` / `#FFA3B5` / `#F0B27A` |

Analyst also answers "How much Layer 1 aggregate remains after WS-EIRA under each clause?" Refuse pricing advice for a real cedant, policyholder lookups, claim payment instructions or any treaty amendment.

## Proof and failure modes

1. **Hours clause (`168 h`):** occurrence 1 `GUL 420` nets to `294`: `L1 50`, `L2 100`, `L3 94`, `L4 0`. Occurrence 2 `GUL 120` nets to `84`: `L1 34`. Whole-event `540` netted to `378` would wrongly cede `L4 28`. Under `72 h` the nets are `224`, `70`, `84`: `L1 50 + 20 + 30` (aggregate exhausted at `100`, `4 EUR m` uncovered), `L2 100`, `L3 24`; total ceded `224` versus `278` under `168 h`.
2. **Inuring order:** occurrence 1 gross `420` against the tower cedes `L3 150` and `L4 70`; netting `QS-30` first gives `L3 94` and `L4 0`. Stress `+20%` (`GUL 504`, net `352.8`) is the first lever stop that attaches `L4` (`2.80`); the exact threshold is `GUL 500`, `+19.05%`.
3. **Reinstatement erosion and `Unknown`:** `168 h` premiums are `L1 6.00`, `L2 7.00`, `L3 3.76` (`94/150 * 6.00`); occurrence 2 owes `0` because `L1` has no reinstatement left. Ceded `278.00` less `16.76` gives net benefit `261.24`, not `278.00` (`72 h`: `224.00 - 13.96 = 210.04`). `CZ-03` surge keeps occurrence 1 `Provisional` and `L4` `Unknown` (headroom `56 EUR m` net, `80 EUR m` gross), never `0 EUR m final`.
