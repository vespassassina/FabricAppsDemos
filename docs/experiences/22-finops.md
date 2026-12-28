# 22 AI FinOps, GPU Quota and Carbon Twin

**Approved v1.5 (D81) · Technology and cloud · AI platform, FinOps · VP AI Platform**

Use case: GPU KV-cache HBM ceiling, reserved PTU spillover cost and carbon-aware regional batch routing. Capabilities: liquid-cooled GPU pod 3D twin, token telemetry stream, carbon-intensity routing. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which inference workloads can shift to low-carbon batch regions without breaching interactive TTFT or KV-cache headroom?** Separate HBM KV-cache saturation from raw GPU compute averages before co-locating long-context tenants or spilling into on-demand GPU pools. Shifting latency-tolerant batch embeddings to hydro-backed reserved headroom cuts spillover EUR and operational carbon together without touching interactive SLOs. Synthetic cluster, workload and telemetry data only; zero prompt contents, tenant secrets or user identifiers, and zero writes to any scheduler, Kubernetes cluster or cloud billing control plane.

### Walkthrough

1. Open the 3D Liquid-Cooled H100 AI Pod Row, Rear-Door Heat Exchanger Manifold and Carbon-Aware Region Router. Inspect active pods across `DE-West` (`380 gCO2/kWh`, `1.34 PUE`) and `SE-Central` (`28 gCO2/kWh`, `1.12 PUE`). `POD-DE01` runs at `54%` SM compute utilisation yet `96%` HBM KV-cache (`76.8 / 80.0 GB` at `32k` context), leaving `0` safe interactive slots before preemption breaches the `350 ms` P99 `TTFT` SLO.
2. Select `Pool-Batch-Embed` (`420M` tokens/h, `4 h` completion window) currently spilling into `DE-West` pay-as-you-go (`4.20 EUR / 1M` spillover). Toggle **Shift batch to SE-Central** to absorb `340M` tokens/h into idle `SE-Central` reserved PTU capacity (`0` marginal reservation fee) and spill only `80M` tokens/h locally: hourly spillover drops by `1,428 EUR/h` (`1,764 -> 336 EUR/h`) and scope-2 carbon drops from `141.2 kgCO2/h` to `15.4 kgCO2/h` (`-89.1%`) while `Pool-Interactive-EU` stays pinned in `DE-West` at `285 ms` P99 `TTFT`.
3. Inspect hatched `POD-SE04` (`PDU-SE04` Redfish/DCIM telemetry silent `> 90 s`, `KvCachePct = null`, `PowerKW = null`) in both the 3D pod row and the 10-wave telemetry replay (`F22_Events`). Verify that `POD-SE04` is excluded from routing targets as `Unknown`, never treated as `0%` utilised free capacity.

### Components

AI platform engineering owns `22 AI FinOps, GPU Quota and Carbon Twin`, **Stream + Graph**. Spark notebook `F22_Emitter` emits 10 deterministic waves (`kv_cache_pct`, `ttft_p99_ms`, `pod_kw`) into Eventhouse `F22_Events` and OneLake frames (`PDU-SE04` silent from wave 6; `POD-NL01` stale from wave 3). Lakehouse `F22_Facts` and Direct Lake model `demo22` store `Region`, `GpuPod`, `Workload`, `Clusters`, `History` (`96` rows) and multi-period `Decision` scenarios (`24` rows). V2 Ontology `F22_Relationships` links `Region -> Pod -> Workload`. Data Agent `22 Analyst` answers from sealed FinOps and SLO windows; ontology MCP traces which workloads depend on a thermally or memory-constrained pod.

### Challenge

"Why did `POD-DE01` breach `350 ms` TTFT (`610 ms`) when average GPU compute was only `54%`?" Long-context `32k` requests exhausted the `80 GB` HBM KV-cache (`96%` before burst, `104%` demand -> KV swap/preemption). Capacity planning on SM FLOPs alone hides memory-wall queueing.

## Data and model

Preserve exact HBM memory-wall, spillover billing and location-based carbon physics, and keep silent DCIM sensors explicit:

- **HBM KV-cache occupancy:** `usedHbmGb = modelWeightsGb + activeConcurrency * (contextTokens / 1024) * kvGbPer1kTokens`; `kvCachePct = round((usedHbmGb / hbmCapacityGb) * 100, 1)`. Above `92%` HBM (`80 GB` ceiling), KV preemption adds non-linear queueing (`ttftP99Ms = baseTtftMs + max(0, kvCachePct - 92) * 42`), breaching the `350 ms` interactive SLO even when `smComputePct < 60%`.
- **Reserved PTU vs spillover cost:** `spilloverTokM = max(0, activeTokM - reservedCapTokM)`; `spilloverEur = round(spilloverTokM * paygEurPer1M, 2)`. Reserved capacity already committed carries fixed sunk cost (`reservedHourlyEur`), so shifting `340M` batch tokens into idle `SE-Central` reserved capacity saves `340 * 4.20 = 1,428 EUR/h` in variable spillover.
- **Operational scope-2 carbon:** `itEnergyKWh = powerKW * 1.0`; `totalFacilityKWh = itEnergyKWh * pue`; `carbonKg = round((totalFacilityKWh * carbonGPerKWh) / 1000, 2)`. Unverified REC offsets are excluded from physical grid intensity unless `accounting = 'contractual_verified'` has a timestamped hourly match.
- **`Unknown` gate:** `POD-SE04` (`PDU-SE04` silent `> 90 s`) carries `KvCachePct = null`, `PowerKW = null` and `Status = 'Unknown'`. The router never schedules overflow onto an `Unknown` pod and reports regional fleet kW as `Known lower bound + 1 Unknown pod`, never `0 kW`.
- Seed `10` `Clusters` rows across two `15`-minute windows (`14:00`, `14:15`), `96` monthly `History` rows (`24` months x `4` regions), `24` multi-period `Decision` rows (`2026-11`, `2026-12`), and 10-wave `finops` telemetry (`PDU-SE04` silent).

## Screen and behaviour

**3D Liquid-Cooled H100 AI Pod Row, Rear-Door Heat Exchanger Manifold and Carbon-Aware Region Router (`Explore`)**: Rotatable trimetric CAD scene (`createCadRig`) with four liquid-cooled H100 rack pods, supply/return coolant manifolds, HBM KV-cache vertical bar gauges, regional HVDC hydro/thermal grid feed bus, and hatched `POD-SE04` (`PDU-SE04` silent `Unknown`). **GPU Quota, KV-Cache & Carbon Desk** (`[data-finops-desk="quota"]`) offers Batch Routing (`Pin DE-West`, `Shift SE-Central`, `Force All SE`), Context Ceiling (`16k`, `32k`, `64k`), and Carbon Basis (`Location hourly`, `Naive annual average`) session-only levers, plus 10-wave offline replay (`[data-offline-replay]`) when disconnected and live `F22_Events` frames when connected.

- **`Report` (`#/finops/report` - Spillover & Carbon):** Compares variable spillover EUR/h, P99 `TTFT` ms and hourly `kgCO2` across routing policies.
- **`Detail` (`#/finops/detail` - KV-Cache & PDU Audit):** Pod-by-pod HBM KV-cache occupancy vs SM compute, PUE, grid intensity and `PDU-SE04` silent-telemetry quarantine.
- **`Board` (`#/finops/board` - Executive Board):** Unified AI FinOps KPIs, side-by-side visuals, interactive slicers, top `Decision` variance ranker and 3-page Power BI PBIR contract.

| Palette (`[data-id="22"]`) | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#F1F5F9` / `#FFFFFF` / `#0F172A` / `#0F766E` / `#B45309` |
| Dark | `#0B111E` / `#131C2E` / `#E2E8F0` / `#2DD4BF` / `#FBBF24` |

Analyst also answers "Which pod is KV-cache saturated despite low compute utilisation, and which pod has silent PDU telemetry?" Refuse prompt-log inspection, tenant quota mutation, live job eviction or carbon-credit trading instructions.

## Proof and failure modes

1. **KV-cache wall before FLOPs:** `POD-DE01` at `32k` context uses `76.8 / 80.0 GB` (`96.0%` HBM) at `54%` SM compute (`TTFT = 285 ms`); adding burst or raising context to `64k` pushes HBM demand past `100%`, spiking P99 `TTFT` to `610 ms` (`> 350 ms` SLO). Naive compute-only sizing falsely reports `46%` free headroom.
2. **Carbon-aware batch shift:** `Shift SE-Central` moves `340M` batch tokens/h into idle `SE-Central` reserved PTU capacity (`28 gCO2/kWh`, `1.12 PUE`), cutting spillover from `1,764 EUR/h` (`420M * 4.20`) to `336 EUR/h` (`80M * 4.20`, saving `1,428 EUR/h`) and batch scope-2 emissions from `141.2 kgCO2/h` to `15.4 kgCO2/h` (`-89.1%`), while `Force All SE` adds `+38 ms` WAN RTT that pushes interactive `TTFT` over `350 ms` (`368 ms` breach).
3. **Silent PDU `Unknown`:** `POD-SE04` (`PDU-SE04` silent `> 90 s`) keeps `KvCachePct = null`, `PowerKW = null` and `Status = 'Unknown'` in both Direct Lake and 10-wave stream frames, blocking batch placement onto `POD-SE04`.
