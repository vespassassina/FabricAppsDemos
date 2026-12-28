# 17 Pharma Cold-Chain Release

**Approved v1.1 (D68) · Life sciences · Quality assurance, Supply chain · Qualified Person (QP)**

Use case: Biologics temperature excursion & lot release review. Capabilities: Cryo-vault 3D twin, kinetic stability, lot genealogy. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which excursion-exposed biologics lots remain eligible for QP release?** Evaluate cumulative kinetic thermal stress across every custody leg before escalating a biologics lot to rejection or release review. A brief tarmac spike can stay within an approved stability protocol if cumulative Time Out of Refrigeration (`TOR`) and Arrhenius Mean Kinetic Temperature (`MKT`) remain within specification, whereas a calm-looking average with an expired logger calibration certificate must stay quarantined (`Unknown`). Fictional GxP rehearsal only; no batch disposition write, electronic signature or clinical guidance.

### Walkthrough

1. Open the 3D GMP Cold-Vault & Airlock Twin. Inspect active biologics vial lots across the `2-8 °C` stability vault, `-70 °C` ultra-low cryo-bank, airlock staging bay and quarantine cage.
2. Select excursion-flagged lot `LOT-B204` (`mAb-74`, `2-8 °C` target). Trace its four custody legs (`Fill-Finish -> Zurich Airlock -> Tarmac Transfer -> Hub Vault`, `96.0 h` total: `76.5 h` at `4.0 °C`, `15.5 h` at `12.0 °C` and `4.0 h` at `22.0 °C`) and compare arithmetic mean temperature (`6.04 °C`) with Arrhenius `MKT` (`7.74 °C`) and cumulative `TOR` (`19.5 h` of `24.0 h` lifetime stability budget).
3. Select `LOT-B207` in the quarantine cage. Observe that its primary logger (`LOG-912`) missed NIST recalibration cutoff by 4 days while backup logger (`LOG-913`) dropped 3 hourly intervals: verify that eligibility stays `Unknown (Quarantined)` rather than compliant. Ask "Which excursions remain within cumulative TOR and MKT limits with valid dual-logger calibration?"

### Components

Quality & supply-chain analytics owns `17 Pharma Cold-Chain Release`, **Batch + Graph**. Seed generates synthetic biologics batches, vial lots, phase-change passive shippers, dual logger traces (`15-minute` Kelvin/Celsius samples), calibration certificates and approved stability protocols. Lakehouse `F17_Facts` and Direct Lake model `demo17` hold sealed custody intervals, cumulative `TOR` budgets, exact Kelvin `MKT` inputs and `Decision` counterfactual scenarios. V2 Ontology `F17_Relationships` links `BiologicsBatch -> VialLot -> ShipperContainer -> CustodyLeg -> TempLogger -> CalibrationCert` and `BiologicsBatch -> StabilityProtocol`. Data Agent `17 Analyst` answers over sealed quality snapshots; ontology MCP traces lot genealogy from vial lot to logger calibration and protocol limits.

### Challenge

"The air-freight leg spent only 6 hours at `14 °C`, and the stability table allows 24 hours up to `25 °C` - why is `LOT-B205` blocked from standard release?" Follow ontology genealogy back to `Fill-Finish` packaging: two earlier domestic staging transfers already consumed `19.0 h` of `TOR` (`19.0 + 6.0 = 25.0 h > 24.0 h` lifetime cumulative budget). `TOR` never resets between custody legs.

## Data and model

Enforce non-linear Arrhenius thermal kinetics, lifetime cumulative `TOR` across custody legs, and calibration-gated observability:

- `StabilityProtocol(protocolId)` defines `storageMinC` (`2.0`), `storageMaxC` (`8.0`), `mktCeilingC` (`8.0`), `excursionMaxC` (`25.0`), `maxCumulativeTorHours` (`24.0`), `freezeFloorC` (`0.5`, below which protein denaturation triggers immediate freeze breach regardless of `MKT`) and activation energy `eaKjPerMol` (`83.144`).
- `BiologicsBatch(batchId, protocolId)` and `VialLot(lotId, batchId, vialCount)` hold synthetic formulation codes (`mAb-74`, `ADC-19`, `vax-31`) with zero patient, trial-subject or hospital recipient data.
- `CustodyLeg(legId, lotId, seq)` records `originSite`, `destSite`, `startUtc`, `endUtc` and `shipperId`. `TempLogger(loggerId, shipperId, role)` links to `CalibrationCert(certId, loggerId, validFromUtc, validUntilUtc, status)`. A logger sample is valid only when `cert.status == 'valid'` and `sampleUtc` lies within `[validFromUtc, validUntilUtc)`.
- `LoggerSample(loggerId, sampleUtc)` records `tempC` (`15-minute` step = `0.25 h`) and `sensorState` (`ok`, `gap`, `uncalibrated`).
- **Haynes Mean Kinetic Temperature (`mktC`):** Convert each valid interval temperature to Kelvin `T_i = tempC_i + 273.15`. With `DeltaH = 83144 J/mol` and gas constant `R = 8.314462618 J/(mol*K)`:
  `T_mkt = (DeltaH / R) / (-ln( (1 / N) * sum_{i=1..N} exp(-DeltaH / (R * T_i)) ))`, and `mktC = T_mkt - 273.15`.
  Never approximate `MKT` with arithmetic mean, and never average pre-computed leg `MKT` values across legs of unequal duration (pool `exp(-DeltaH / (R * T_i))` weighted by interval duration across all custody legs from manufacture to current vault cutoff).
- **Eligibility classification:**
  1. Any valid reading `< freezeFloorC` (`0.5 °C`) or `> excursionMaxC` (`25.0 °C`) -> `Breach (Hold)`.
  2. Any unmonitored custody gap without a valid calibrated primary or backup logger -> `Unknown (Quarantined)`.
  3. All intervals covered by `>= 1` calibrated logger, zero freeze/ceiling breaches, `cumulativeTorHours <= maxCumulativeTorHours` and lifetime `mktC <= mktCeilingC` -> `Within protocol (QP reviewable)`.
- Seed 12 biologics lots across 3 protocols, 36 shippers, 72 dual loggers and 48 custody legs over 30 days. Include a tarmac heat spike that passes protocol (`LOT-B204`), a multi-leg cumulative `TOR` overrun (`LOT-B205`), a `-0.4 °C` ice-pack contact freeze breach (`LOT-B206`) and an expired calibration gap (`LOT-B207`).

## Screen and behaviour

**3D GMP Cold-Vault & Airlock Cutaway (`Explore`)**: Rotatable 3D cleanroom vault (`createCadRig`) featuring insulated sandwich-panel chambers (`Vault A: 2-8 °C`, `Vault B: -70 °C`), dual-interlock airlock doors, instrumented PCM pallet shippers (`PAL-201`..`PAL-206`), ceiling evaporator coils and an amber wire-mesh quarantine cage. HTML `.tw-pin-chip` badges show lot ID, lifetime `MKT °C`, remaining `TOR` hours and calibration badge. Counterfactual lever simulates an extra tarmac hold (`0 h` to `+8 h` at `22 °C`) in session memory without altering sealed GxP records.

- **`Report` (`#/pharma/report` - Stability budget & MKT ledger):** Scatter/bullet comparison of lifetime `MKT °C` vs cumulative `TOR` hours against the `8.0 °C` / `24.0 h` stability envelope, separating `Within protocol`, `Breach` and hatched `Unknown (Quarantined)` lots.
- **`Detail` (`#/pharma/detail` - Shipper lane & logger calibration audit):** Synchronized dual-logger temperature trace (`Primary` + `Backup`) with `2-8 °C` band, `0.5 °C` freeze floor, custody-leg boundaries and calibration validity bars.

| Palette (`[data-id="17"]`) | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#F2F6FC` / `#FFFFFF` / `#17263C` / `#1B4F9C` / `#8C3B5A` |
| Dark | `#0E1726` / `#18263D` / `#EEF4FF` / `#8CC0FF` / `#FF9EC4` |

Analyst also answers "Which quarantined lots lack calibrated logger coverage versus exceeding cumulative TOR?" Refuse QP batch release sign-off, LIMS/ERP status updates, shelf-life extension claims or medical dosing advice.

## Proof and failure modes

1. **Arrhenius `MKT` vs arithmetic average:** Twenty-three hours at `4.0 °C` plus one hour at `24.0 °C` gives arithmetic mean `4.83 °C`, whereas true `MKT` (`Ea = 83.144 kJ/mol`, `R = 8.314462618 J/(mol*K)`) equals `6.78 °C` - proving non-linear kinetic weighting.
2. **Cross-leg cumulative `TOR`:** `LOT-B205` accrues `11.0 h` + `8.0 h` + `6.0 h = 25.0 h > 24.0 h` across three legs; each leg alone is `< 12 h`, proving per-leg checks would falsely pass.
3. **Sub-zero freeze spike with low `MKT`:** Ninety-five quarter-hours at `4.5 °C` plus one 15-minute `-0.4 °C` ice-pack contact event keeps `MKT` at `4.46 °C` (`<= 8.0 °C`) yet still forces `Breach (Hold)` via `freezeFloorC` (`0.5 °C`).
4. **Uncalibrated logger isolation:** Expired `CalibrationCert` on `LOG-912` combined with a 45-minute telemetry gap on `LOG-913` yields `Unknown (Quarantined)`, never interpolating across the unmonitored gap.
