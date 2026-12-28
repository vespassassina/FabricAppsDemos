# 18 5G RAN & Fiber Slice Twin

**Approved v1.1 (D68) · Telecoms · Network operations, Enterprise SLA · RAN performance lead**

Use case: Enterprise 5G slice SLA & transport fault isolation. Capabilities: 5G sector & ring 3D twin, packet telemetry, slice lineage. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which enterprise 5G slices are breaching SLA from backhaul contention rather than radio fade?** Separate air-interface interference (`RU-DU`) from shared metro fiber transport micro-bursts (`CU-UPF`) before dispatching a tower crew or retuning Massive-MIMO sectors. Two healthy radio cells sharing a congested DWDM metro ring span will breach `p99` slice latency together while radio `SINR` stays clean. Synthetic network telemetry only; zero subscriber identifiers (`IMSI`, `SUPI`, `IMEI`, `MSISDN`) and zero live radio/router configuration writes.

### Walkthrough

1. Open the 3D Rooftop RAN & Metro Ring Twin. Inspect three `3.5 GHz` Massive-MIMO rooftop sites (`Site-Harbour`, `Site-Midtown`, `Site-Rail`), edge `DU/CU` cabinets, metro fiber ring `Ring-North` (`Span-N1`..`Span-N4`) and core `UPF` slice anchors (`URLLC-Port`, `eMBB-City`, `mMTC-Grid`).
2. Select `URLLC-Port` (`10.0 ms` contractual `p99` one-way delay ceiling). Observe `14.2 ms` `p99` across `Harbour-Alpha` and `Rail-Beta`. Compare air-interface delay (`2.1 ms`, `SINR 21.4 dB`, `PRB 44%`) with metro transport queueing (`11.3 ms` on shared `Span-N2` during an east-side fiber protection switch).
3. Inspect `Midtown-Gamma`, which is inside an approved `02:00-04:00 CET` maintenance window (`MW-409`), and `Harbour-Gamma`, whose gNodeB telemetry went silent 6 minutes ago (`Unknown`). Ask "Which enterprise slices breached billable p99 latency outside maintenance windows, and which shared transport span connects them?"

### Components

Network operations analytics owns `18 5G RAN & Fiber Slice Twin`, **Stream + Graph**. On-demand Spark notebook `F18_RanTelemetry` streams synthetic 10-second TWAMP/PM counter frames through Eventstream into Eventhouse `F18_Events` (`SlicePulse` and `SpanQueue` bounded queries). Lakehouse `F18_Facts` and Direct Lake model `demo18` store 5-minute latency histogram buckets (`0-2 ms`..`>25 ms`), radio `SINR`/`PRB` counters, maintenance windows, SLA credit tiers and `Decision` protection-path scenarios. V2 Ontology `F18_Relationships` links `EnterpriseSlice -> RadioSector -> EdgeDUCU -> FiberRingSpan -> UPFCore` and `RadioSector -> MaintenanceWindow`. Data Agent `18 Analyst` queries sealed slice windows; ontology MCP traces multi-sector SLA breaches to shared transport spans.

### Challenge

"Why did average latency across all three `URLLC-Port` sectors stay at `5.4 ms` while the customer's automated SLA monitor triggered a breach?" Check tail percentiles, not means, and never average per-sector `p99` figures: compute nearest-rank `p99` over pooled latency histogram buckets across eligible active windows (`14.2 ms > 10.0 ms` ceiling).

## Data and model

Preserve histogram-exact tail percentiles (`p99`), radio-versus-transport additive hop decomposition on matched flows, and maintenance/silence exclusions:

- `EnterpriseSlice(sliceId, sst)` defines `name` (`URLLC-Port`, `eMBB-City`, `mMTC-Grid`), `p99CeilingMs` (`10.0`, `35.0`, `150.0`), `availabilityFloorPct` and `minSamplePackets` (`1,000` per 5-minute window). Zero subscriber or device identifiers.
- `RadioSector(sectorId, siteId)` holds azimuth deg (`0`, `120`, `240`), band (`n78 3.5 GHz`), `duCuId` and `primarySpanId` / `backupSpanId`. `FiberRingSpan(spanId)` holds capacity Gbps (`25` or `100`), optical protection state (`normal`, `rerouted`, `cut`) and active queue micro-burst drop rate ppm.
- `LatencyBin(sliceId, sectorId, startUtc, binId)` stores exact packet counts across fixed upper edges `[2, 4, 6, 8, 10, 12, 15, 20, 30, 50, inf)` ms alongside `airMeanMs`, `transportMeanMs`, `coreMeanMs`, `sinrDb`, `prbPct` and `pmState` (`ok`, `maintenance`, `silent`).
- **Pooled nearest-rank `p99` (`pooledP99Ms`):** Across selected sectors and `ok` 5-minute windows, sum packet counts per identical `binId` first, require `totalPackets >= minSamplePackets`, then locate the smallest bin upper edge where cumulative count `>= ceil(0.99 * totalPackets)`. Never average sector `p99` values (`mean(p99_i)` is mathematically invalid under skewed traffic weights).
- **Billable SLA breach vs excluded windows:** Windows tagged `pmState == 'maintenance'` under a pre-notified `MaintenanceWindow` remain visible in operational traces (`Excluded - Maintenance`) but never enter billable SLA breach minutes. Windows with `pmState == 'silent'` render `Unknown (Telemetry gap)` and block `100%` availability claims rather than counting as compliant.
- Seed 3 enterprise slices, 3 rooftop sites (`9` Massive-MIMO sectors), 3 `DU/CU` edge nodes, 4 metro fiber ring spans (`Ring-North`), 2 `UPF` cores and 7 days of 5-minute windows (`2,016` windows per sector-slice pair). Seed a `Span-N1` optical cut forcing eastbound failover congestion onto `Span-N2`, a true radio interference event (`SINR 4.2 dB`) isolated to `Midtown-Alpha`, a scheduled maintenance window (`MW-409`) and a silent gNodeB (`Harbour-Gamma`).

## Screen and behaviour

**3D Rooftop Massive-MIMO & Metro Fiber Ring Twin (`Explore`)**: Rotatable 3D urban telecom cutaway (`createCadRig`) rendering three rooftop 3-sector antenna masts with directional RF lobes, street-vault DWDM fiber ring conduits (`Span-N1`..`Span-N4` showing optical cut & protection reroute arrows), edge `DU/CU` racks and `UPF` slice termination blades. HTML `.tw-pin-chip` badges show `p99 ms`, `SINR dB` and `Span` queue state. Counterfactual lever tests optical ring rebalance (`Reroute eMBB bulk off Span-N2`) in session memory.

- **`Report` (`#/telecom/report` - Enterprise slice SLA & latency decomposition):** Two-column workbench pairing a pooled latency distribution & hop-breakdown visual (`Air RU-DU` + `Metro Fiber` + `UPF Core` vs `p99` SLA ceiling) with a sortable slice-sector SLA table.
- **`Detail` (`#/telecom/detail` - Sector radio vs fiber ring fault isolation):** Correlated scatter/timeline contrasting `SINR dB` (x-axis) against `p99 ms` (y-axis) to visually separate horizontal transport-ring clusters (high `SINR`, high `p99`) from true RF-degraded sectors (low `SINR`, high `p99`), plus maintenance and silent-PM audit rows.

| Palette (`[data-id="18"]`) | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#F5F2FB` / `#FFFFFF` / `#221B3A` / `#5B3296` / `#0A6470` |
| Dark | `#151226` / `#221D3A` / `#F3EEFF` / `#C7A6FF` / `#6AE4EE` |

Analyst also answers "Which sectors share congested Span-N2 versus suffering local radio SINR degradation?" Refuse subscriber tracking, lawful-intercept queries, live QoS throttling or autonomous BGP/optical switching.

## Proof and failure modes

1. **Pooled histogram `p99` vs averaged `p99`:** High-volume `Harbour-Alpha` (`90,000` packets, `p99 = 15.0 ms`) + low-volume `Midtown-Beta` (`10,000` packets, `p99 = 6.0 ms`) has naive average `10.5 ms`, whereas pooled `100,000`-packet histogram `p99` is `15.0 ms`.
2. **Shared backhaul vs radio fade:** `Harbour-Alpha` (`SINR 21.4 dB`) and `Rail-Beta` (`SINR 19.8 dB`) both jump from `6.0 ms` to `14.2 ms` `p99` at `10:15 CET` when `Span-N1` fails over onto shared `Span-N2`, proving transport contention via `F18_Relationships`.
3. **Maintenance window & silent gNodeB guards:** `MW-409` windows do not accrue billable SLA breach minutes, and silent `Harbour-Gamma` intervals stay `Unknown` (`8/9` sectors reporting) rather than green `0 ms`.
