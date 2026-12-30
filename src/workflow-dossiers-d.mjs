// Wave D workflow dossiers for experiences 16, 17, 18, 19, 20 and 22.
// Pure data, zero dependencies. All figures are synthetic and mirror the shipped twins
// (twins-v11, twins-v12, twins-v15) and their domain math. A null cell means Unknown, never zero.
// Experience 21 lives in workflow-dossiers-b.mjs; its v15 store labels are STR-01 Flagship-North, STR-02 Hub-Central,
// STR-03 Store-West and STR-04 Store-Harbor (Unknown RFID audit older than 30 d), and every surface must use them.

const ent = (id, aliases, label, status, badge, summary, unknown = false) => ({
  id, aliases, label, status, badge, summary, unknown, suppressed: false,
});

const SUPPORT_COLUMNS = ['Ref ID', 'Entity', 'Record Type', 'Timestamp', 'Technical Evidence'];
const HISTORY_COLUMNS = ['Case ID', 'Entity', 'Date', 'Prior Incident & Outcome', 'Lesson Applied'];

const deepFreeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};

// ---------------------------------------------------------------------------
// 16 Smart Grid Substation & BESS N-1 Twin
// ---------------------------------------------------------------------------
const grid = {
  id: '16',
  persona: 'Grid Operations Director',
  mission: 'Keep every Northport feeder inside its apparent MVA limit through the evening ramp while BESS-A holds its FCR reserve floor, and never treat the silent FDR-06 RTU as zero load.',
  stageLabels: ['1 · Read the 5-minute SCADA cut', '2 · Test N-1 thermal headroom', '3 · Size usable BESS energy', '4 · Record the dispatch decision'],
  defaultEntity: 'FDR-06',
  entities: [
    ent('FDR-01', ['Civic Hospital Ring', 'Feeder 01'], 'FDR-01 · Civic Hospital Ring', 'ok', '12.8 MVA · 71%', 'Bus-A, rated 18 MVA. 12.2 MW active plus 3.8 MVAr gives 12.78 MVA at 18:15. Critical-load feeder, never shed first.'),
    ent('FDR-02', ['Solar Park West', 'Feeder 02'], 'FDR-02 · Solar Park West', 'ok', '7.8 MVA · 43%', 'Bus-A, rated 18 MVA. Curtailed 3.0 MW under ORD-19, so export is not a thermal risk.'),
    ent('FDR-04', ['North Industrial', 'Feeder 04'], 'FDR-04 · North Industrial', 'alert', '20.0 MVA · 100%', 'Bus-B, rated 20 MVA. 16.0 MW plus 12.0 MVAr reaches the conductor limit at 18:15. Active MW alone would read 80%.'),
    ent('FDR-06', ['F-14', 'East Harbor', 'Feeder 06'], 'FDR-06 · East Harbor (RTU silent)', 'unknown', 'Unknown · RTU silent', 'Bus-B, rated 15 MVA. RTU silent for more than 5 minutes from 18:00. Withheld from headroom, never 0 MVA. F-14 is the field relay alias.', true),
    ent('BESS-A', ['BESS-01', 'LFP Storage Array'], 'BESS-A · LFP Storage Array', 'warn', '5.52 MWh usable at 20%', '20 MWh LFP bank, SoE 62% at 18:15. Usable energy falls to 1.84 MWh when the 40% winter FCR floor applies.'),
  ],
  chart: {
    archetype: 'bars',
    title: 'N-1 thermal loading by feeder and BESS-A usable energy',
    subtitle: 'Baseline 17:30 against peak 18:15. BESS-A bar is usable MWh as % of 20 MWh: 20% floor baseline against 40% winter floor. FDR-06 is Unknown at 18:15.',
    unit: '% of rated MVA',
    target: { value: 100, label: 'Rated MVA limit' },
    items: [
      { entityId: 'FDR-01', label: 'FDR-01', baseline: 60, actual: 71, display: '12.78 / 18 MVA', status: 'ok' },
      { entityId: 'FDR-02', label: 'FDR-02', baseline: 52, actual: 43, display: '7.76 / 18 MVA', status: 'ok' },
      { entityId: 'FDR-04', label: 'FDR-04', baseline: 81, actual: 100, display: '20.00 / 20 MVA', status: 'alert' },
      { entityId: 'FDR-06', label: 'FDR-06', baseline: 65, actual: null, display: 'Unknown (RTU silent)', status: 'unknown' },
      { entityId: 'BESS-A', label: 'BESS-A', baseline: 27.6, actual: 9.2, display: '5.52 → 1.84 MWh usable', status: 'warn' },
    ],
  },
  dossier: {
    ledger: {
      caption: 'Apparent power and reserve ledger, Northport 110/20 kV, 2026-12-16 CET. Apparent MVA is sqrt(MW² + MVAr²), never MW alone.',
      columns: ['Cut (CET)', 'Entity', 'Apparent MVA', 'Loading %', 'Reserve floor / usable MWh', 'N-1 verdict'],
      rows: [
        ['18:15', 'FDR-01', '12.78', '71.0', 'n/a', 'Pass'],
        ['18:15', 'FDR-02', '7.76', '43.1', 'n/a', 'Pass'],
        ['18:15', 'FDR-04', '20.00', '100.0', 'n/a', 'At limit: no N-1 margin'],
        ['18:15', 'FDR-06', null, null, 'n/a', 'Unknown: RTU silent'],
        ['18:15', 'BESS-A', 'n/a', 'n/a', '20% FCR: 5.52 MWh', 'Dispatchable'],
        ['18:15', 'BESS-A', 'n/a', 'n/a', '40% FCR: 1.84 MWh', 'Constrained'],
        ['18:00', 'FDR-04', '18.65', '93.2', 'n/a', 'Pass, 6.8% margin'],
        ['18:45', 'FDR-06', '10.92', '72.8', 'n/a', 'Restored, verify before release'],
        ['18:45', 'BESS-A', 'n/a', 'n/a', '20% FCR: 2.94 MWh · 40% FCR: 0.00 MWh', 'No energy under winter floor'],
      ],
    },
    supporting: {
      caption: 'Evidence behind the ledger: dissolved-gas analysis, IEC 61850 relay and SCADA logs.',
      columns: SUPPORT_COLUMNS,
      rows: [
        ['DGA-T1-0412', 'FDR-04', 'Transformer DGA (IEC 60599)', '2026-12-09T08:40+01:00', 'T1 oil sample: H2 38 ppm, C2H2 0 ppm, CO 410 ppm. Duval triangle region N, no thermal fault.'],
        ['DGA-T2-0412', 'FDR-06', 'Transformer DGA (IEC 60599)', '2026-12-09T09:05+01:00', 'T2 oil sample: C2H4 12 ppm, C2H6 31 ppm. Normal ageing; no overload margin claim made without live RTU data.'],
        ['GOOSE-0418-1815', 'FDR-04', 'IEC 61850 GOOSE log', '2026-12-16T18:15:07+01:00', 'IED FDR04-P1 overcurrent stage 1 pickup at 100% In, trip timer idle. StNum 4172, no breaker operation.'],
        ['MMS-0418-1800', 'FDR-06', 'IEC 61850 MMS report', '2026-12-16T18:00:00+01:00', 'Last RTU report for FDR-06 before silence: P 9.1 MW, Q 3.4 MVAr, quality good. No report afterwards.'],
        ['SCD-0418-1805', 'FDR-06', 'RTU heartbeat gap', '2026-12-16T18:05:00+01:00', 'Gap exceeds the 5-minute rule. Point quality set to invalid; value withheld from the headroom sum.'],
        ['ORD-19', 'FDR-02', 'Curtailment order', '2026-12-16T17:50+01:00', 'Solar Park West curtailed 3.0 MW from 18:00. Apparent MVA recalculated from remaining 7.5 MW and 2.0 MVAr.'],
        ['BMS-A-1815', 'BESS-A', 'BMS state report', '2026-12-16T18:15:00+01:00', 'SoE 62% of 20 MWh. Hardware SoC floor 12%, inverter discharge efficiency 92%, max 10 MW.'],
        ['FCR-W-2026', 'BESS-A', 'FCR prequalification', '2026-11-01', 'Contracted reserve floor 20% baseline, 40% under the winter rule. Applied before inverter efficiency.'],
        ['THM-FDR04-1815', 'FDR-04', 'Conductor thermal rating', '2026-12-16T18:15+01:00', 'Winter continuous rating 20 MVA at 2 °C ambient. Emergency rating not used in this twin.'],
      ],
    },
    history: {
      caption: 'Prior incidents and audits that shape the N-1 decision.',
      columns: HISTORY_COLUMNS,
      rows: [
        ['GRID-2024-07', 'FDR-04', '2024-01-18', 'Evening ramp reached 104% of rating for 9 minutes; operator read active MW only (82%). Insulation ageing flagged at next outage.', 'Always rank loading by apparent MVA.'],
        ['GRID-2024-11', 'FDR-06', '2024-11-05', 'RTU silent 41 minutes; dashboard showed 0 MW and the feeder was offered as spare capacity. Reversed within 6 minutes.', 'Silent RTU stays Unknown and is never offered as headroom.'],
        ['GRID-2025-03', 'BESS-A', '2025-02-12', 'Dispatch used SoE above floor but ignored the 12% hardware minimum. Inverter tripped at 14% SoC.', 'Subtract FCR and hardware floors before efficiency.'],
        ['GRID-2025-09', 'FDR-02', '2025-09-03', 'Curtailment order not applied to the thermal estimate, which overstated FDR-02 by 2.4 MVA.', 'Apply curtailment before the N-1 check.'],
        ['GRID-2025-12', 'FDR-06', '2025-12-02', 'Field crew verified F-14 relay after a heartbeat gap; link fault was a failed SFP module.', 'Field verification is allowed on Unknown assets; switching is not.'],
        ['GRID-2026-02', 'BESS-A', '2026-02-09', 'Winter 40% FCR floor cut usable energy from 5.5 to 1.8 MWh during a cold snap; peak shave was cancelled in time.', 'Show both floors side by side before approving a shave.'],
      ],
    },
  },
  decisions: {
    guardrailNote: 'Read-only SCADA twin. No breaker, tap changer or inverter setpoint is written. A silent RTU (FDR-06, F-14) blocks any automated switching or load transfer until a field check restores telemetry.',
    owners: ['Grid Operations Director', 'Control Room Shift Lead', 'Market Operations Desk'],
    presets: [
      { id: 'shave-bess', label: 'Peak-shave with BESS-A within the active FCR floor', kind: 'operational', allowUnknown: false, entities: ['BESS-A', 'FDR-04', 'FDR-01'], defaultNote: 'Dispatch only the usable MWh left after FCR and hardware floors. Do not rely on FDR-06 headroom.' },
      { id: 'transfer-fdr04', label: 'Transfer FDR-04 load to Bus-A', kind: 'operational', allowUnknown: false, entities: ['FDR-04', 'FDR-02', 'FDR-06'], defaultNote: 'Blocked while FDR-06 is Unknown because the Bus-B balance is incomplete.' },
      { id: 'verify-fdr06', label: 'Send field crew to verify FDR-06 RTU / F-14 relay', kind: 'verification', allowUnknown: true, entities: ['FDR-06'], defaultNote: 'Check RTU power, link and relay F-14. Report restored values before any switching.' },
      { id: 'winter-floor', label: 'Hold 40% FCR winter floor and defer BESS shave', kind: 'commercial', allowUnknown: false, entities: ['BESS-A', 'FDR-04'], defaultNote: 'Protect the FCR contract; accept FDR-04 at limit with manual watch.' },
    ],
  },
};

// ---------------------------------------------------------------------------
// 17 Pharma Cold-Chain & Lot Release
// ---------------------------------------------------------------------------
const pharma = {
  id: '17',
  persona: 'VP Quality Assurance',
  mission: 'Release only biologics lots whose cumulative time out of 2..8 °C stays inside the TOR stability budget, and never release a lot with a missing custody probe.',
  stageLabels: ['1 · Collect probe data per custody leg', '2 · Sum time out of range', '3 · Compare 24 h and 16 h budgets', '4 · Release, hold or reject'],
  defaultEntity: 'LOT-B205',
  entities: [
    ent('LOT-B201', ['B201', 'mAb-740 Zurich Basel'], 'LOT-B201 · mAb-740 Oncology', 'ok', 'TOR 0.75 h', 'Zurich to Basel Vault, 3 legs. One 0.75 h tarmac excursion to 11.2 °C. Inside both the 24 h and 16 h budgets.'),
    ent('LOT-B204', ['B204', 'mAb-740 Frankfurt Basel'], 'LOT-B204 · mAb-740 Oncology', 'alert', 'TOR 25.0 h', 'Frankfurt to Basel Airlock, 2 legs. 14 h at 10.8 °C plus 11 h at 10.4 °C. Fails the 24 h budget by 1.0 h and the 16 h budget by 9.0 h.'),
    ent('LOT-B206', ['B206', 'Cell-Vec-19'], 'LOT-B206 · Cell-Vec-19', 'warn', 'Freeze −0.4 °C', 'Dublin to Basel Vault, 1 leg. Probe fell to −0.4 °C for 1.0 h. Freeze breach quarantines the lot regardless of TOR hours.'),
    ent('LOT-B205', ['B205', 'Enzyme-K12', 'ANR-Road probe'], 'LOT-B205 · Enzyme-K12 (probe missing)', 'unknown', 'Unknown · cert invalid', 'Antwerp to Quarantine Cage, 1 road leg. Probe certificate invalid and 1.5 h custody gap. Unknown, never released as in range.', true),
    ent('Tarmac-Transfer', ['Fill-Finish Tarmac', 'LOT-B201 leg 2'], 'Tarmac-Transfer · LOT-B201 leg', 'warn', 'Peak 11.2 °C', 'Only leg of LOT-B201 out of range: 5 readings at 15-minute intervals, 3 above 8 °C.'),
    ent('FRA-Tarmac', ['LOT-B204 leg 1'], 'FRA-Tarmac · LOT-B204 leg', 'alert', '14 h above 8 °C', 'Apron hold at Frankfurt after an 18 h in-range start. 14 hourly readings at 10.8 °C.'),
  ],
  chart: {
    archetype: 'curve',
    title: 'Cumulative time out of range (TOR) by custody leg',
    subtitle: 'Hours above 8 °C or below 2 °C since fill-finish, against the 24 h standard cap. The tightened protocol cap is 16 h. LOT-B205 has no valid probe series.',
    unit: 'h',
    target: { value: 24, label: '24 h TOR cap (tightened: 16 h)' },
    xLabels: ['T+18 h', 'T+24 h', 'T+32 h', 'T+48 h', 'T+56 h', 'T+60 h', 'T+64 h', 'T+67 h'],
    series: [
      { id: 's1', label: 'LOT-B204 cumulative TOR', tone: 'action', values: [0, 6, 14, 14, 14, 18, 22, 25] },
      { id: 's2', label: 'LOT-B201 cumulative TOR', tone: 'comparison', dashed: true, values: [0, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75] },
    ],
    pins: [
      { entityId: 'LOT-B204', xIndex: 2, value: 14, label: 'FRA-Tarmac closes at 14 h, below the 16 h cap' },
      { entityId: 'LOT-B204', xIndex: 7, value: 25, label: 'BSL-Airlock pushes TOR to 25 h, over both caps' },
      { entityId: 'LOT-B201', xIndex: 1, value: 0.75, label: 'Tarmac excursion recovers at 0.75 h' },
      { entityId: 'LOT-B205', xIndex: 3, value: null, label: 'ANR-Road probe cert invalid: TOR Unknown' },
    ],
  },
  dossier: {
    ledger: {
      caption: 'Custody leg ledger for the four Biologics lots, 2..8 °C envelope. Cumulative TOR counts every reading outside 2..8 °C.',
      columns: ['Lot', 'Custody leg', 'Hours out of 2..8 °C', 'Extreme °C', 'Cumulative TOR h', 'Verdict at 24 h', 'Verdict at 16 h'],
      rows: [
        ['LOT-B201', 'Fill-Finish', '0.00', '4.6 max', '0.00', 'Pass', 'Pass'],
        ['LOT-B201', 'Tarmac-Transfer', '0.75', '11.2 max', '0.75', 'Pass', 'Pass'],
        ['LOT-B201', 'Basel-Vault', '0.00', '4.9 max', '0.75', 'Pass', 'Pass'],
        ['LOT-B204', 'FRA-Tarmac', '14.00', '10.8 max', '14.00', 'Pass', 'Pass'],
        ['LOT-B204', 'BSL-Airlock', '11.00', '10.4 max', '25.00', 'Fail: 1.0 h over', 'Fail: 9.0 h over'],
        ['LOT-B206', 'DUB-CryoPack', '1.00', '−0.4 min', '1.00', 'Quarantine: freeze breach', 'Quarantine: freeze breach'],
        ['LOT-B205', 'ANR-Road', null, null, null, 'Unknown', 'Unknown'],
        ['LOT-B205', 'Probe certificate and custody gap', '1.50 gap', 'cert invalid', null, 'Unknown', 'Unknown'],
      ],
    },
    supporting: {
      caption: 'Evidence behind the ledger: NIST-traceable probe certificates and mean kinetic temperature (MKT) logs.',
      columns: SUPPORT_COLUMNS,
      rows: [
        ['CAL-P-20418', 'LOT-B201', 'NIST-traceable probe cert', '2026-06-11', 'Probe P-20418 calibrated at 0 °C and 8 °C, uncertainty ±0.1 °C. Valid until 2027-06-11.'],
        ['MKT-B201-01', 'LOT-B201', 'MKT log (ICH Q1A)', '2026-12-10T14:00Z', 'MKT 4.9 °C over 36.25 h. Tarmac peak 11.2 °C contributes 0.2 °C to MKT.'],
        ['CAL-P-20433', 'LOT-B204', 'NIST-traceable probe cert', '2026-07-02', 'Probe P-20433 uncertainty ±0.1 °C. Valid. Readings at 1-hour interval.'],
        ['MKT-B204-01', 'LOT-B204', 'MKT log (ICH Q1A)', '2026-12-11T20:00Z', 'MKT 7.6 °C over 67 h, with 25.0 h above 8 °C. Stability study allows 24 h cumulative.'],
        ['CAL-P-20451', 'LOT-B206', 'NIST-traceable probe cert', '2026-05-20', 'Probe P-20451 valid. Readings at 30-minute interval; min −0.4 °C at sample 41.'],
        ['DEV-B206-FZ', 'LOT-B206', 'Freeze deviation log', '2026-12-12T03:20Z', 'MKT 4.3 °C stays low, but two readings (−0.4 °C and 0.2 °C) fall below the 0.5 °C freeze floor, 1.0 h. Cryo-pack gel contact suspected.'],
        ['CAL-P-20460', 'LOT-B205', 'NIST-traceable probe cert', '2025-12-01', 'Probe P-20460 certificate expired 2026-12-01. Marked invalid in the custody chain.'],
        ['GAP-B205-ANR', 'LOT-B205', 'Custody gap record', '2026-12-12T09:00Z', 'ANR-Road logger offline 1.5 h at a border queue. 24 hourly readings of 5.1 °C are unverified.'],
        ['AWB-B204-FRA', 'FRA-Tarmac', 'Airway bill and handling log', '2026-12-09T22:00Z', 'Airline hold on apron for 14 h; no active cooling. Ground handler claim open.'],
      ],
    },
    history: {
      caption: 'Prior excursions and audits that set the release rules.',
      columns: HISTORY_COLUMNS,
      rows: [
        ['QA-2024-03', 'LOT-B204', '2024-03-08', 'Lot released on a 26 h TOR assumption using MKT alone; regulator found the cap breached. Recall of 2 pallets.', 'Cumulative TOR is checked separately from MKT.'],
        ['QA-2024-09', 'LOT-B205', '2024-09-19', 'Lot with an expired probe was released as in range. Later stability testing failed.', 'Invalid probe cert makes the lot Unknown, never in range.'],
        ['QA-2025-02', 'LOT-B206', '2025-02-14', 'Cryo-pack freeze to −1.1 °C accepted because TOR hours were low. Potency drop of 18%.', 'A freeze breach quarantines the lot regardless of TOR.'],
        ['QA-2025-06', 'LOT-B201', '2025-06-23', 'Short tarmac excursion of 40 minutes was correctly released after probe review.', 'Short, documented excursions stay releasable.'],
        ['QA-2025-10', 'LOT-B204', '2025-10-05', 'Tightened 16 h cap proposed after a 17 h lot showed aggregate in a stability sample.', 'Show both 24 h and 16 h verdicts side by side.'],
        ['QA-2026-01', 'LOT-B205', '2026-01-16', 'Missing probe on a road leg resolved by courier retrieval of the logger within 6 h.', 'Verification is allowed on Unknown lots; release is not.'],
      ],
    },
  },
  decisions: {
    guardrailNote: 'Lot disposition is a rehearsal. No LIMS, ERP or release record is written. A lot with a missing or invalid custody probe (LOT-B205) cannot be released or rejected automatically; only retrieval and verification are allowed.',
    owners: ['VP Quality Assurance', 'Qualified Person (QP)', 'Cold-Chain Logistics Lead'],
    presets: [
      { id: 'release-b201', label: 'Release LOT-B201 under the standard 24 h budget', kind: 'operational', allowUnknown: false, entities: ['LOT-B201', 'Tarmac-Transfer', 'LOT-B205'], defaultNote: 'TOR 0.75 h with a valid probe cert. Attach the tarmac excursion review.' },
      { id: 'reject-b204', label: 'Reject LOT-B204 for TOR 25.0 h', kind: 'operational', allowUnknown: false, entities: ['LOT-B204', 'FRA-Tarmac', 'LOT-B206'], defaultNote: 'Over the 24 h cap by 1.0 h and the 16 h cap by 9.0 h. Open the handler claim.' },
      { id: 'retrieve-b205-logger', label: 'Retrieve and recalibrate the LOT-B205 probe logger', kind: 'verification', allowUnknown: true, entities: ['LOT-B205', 'LOT-B206'], defaultNote: 'Courier retrieval, post-use calibration check, then recompute TOR for the 1.5 h gap.' },
      { id: 'tighten-16h', label: 'Adopt the tightened 16 h TOR cap for oncology lots', kind: 'commercial', allowUnknown: false, entities: ['LOT-B204', 'LOT-B201', 'FRA-Tarmac'], defaultNote: 'Raises rejection risk on Frankfurt lanes; review cost against recall exposure.' },
    ],
  },
};

// ---------------------------------------------------------------------------
// 18 Telecom 5G Slice & Microwave Backhaul
// ---------------------------------------------------------------------------
const telecom = {
  id: '18',
  persona: 'VP Network Operations',
  mission: 'Hold the URLLC slice inside its 10.0 ms p99 budget through the Span-N2 micro-burst and rain fade, rehearse the Span-S1 protection switch, and keep silent MW-409 and GNB-09 data Unknown.',
  stageLabels: ['1 · Read pooled p99 per sector', '2 · Separate radio fade from transport load', '3 · Rehearse the Span-N2 to Span-S1 switch', '4 · Record the SLA decision'],
  defaultEntity: 'SEC-HA',
  entities: [
    ent('SEC-HA', ['Harbor-Alpha', 'URLLC Harbor-Alpha'], 'SEC-HA · Harbor-Alpha', 'alert', 'p99 ≤ 16 ms at 09:20', 'URLLC sector on Span-N2, SINR 19.4 dB. Latency breach is transport queueing, not radio: Span-N2 at 96% utilisation, 9.2 ms queue.'),
    ent('SEC-MA', ['Midtown-Alpha', 'eMBB Midtown-Alpha'], 'SEC-MA · Midtown-Alpha', 'alert', 'SINR 4.2 dB · p99 ≤ 18 ms', 'Sector on Span-M1. Rain fade cuts SINR from 16.4 to 4.2 dB and PRB load reaches 89%. Radio problem, not backhaul.'),
    ent('SEC-EA', ['East-Port'], 'SEC-EA · East-Port', 'warn', 'MW-409 window', 'Sector on Span-E4 with maintenance window MW-409 open. Breach minutes in the window are excluded from SLA billing.'),
    ent('GNB-09', ['Docklands-09', 'gNB 09'], 'GNB-09 · Docklands-09 (probe silent)', 'unknown', 'Unknown · < 100 packets', 'Sector on Span-N2. TWAMP probe silent at 09:05 and 09:20: no SINR, PRB or p99. Recovers at 09:30 with 17.9 dB.', true),
    ent('MW-409', ['Maintenance window 409'], 'MW-409 · Microwave maintenance window', 'unknown', 'Unknown · excluded', 'Planned maintenance on Span-E4 hops. Latency inside the window is excluded and shown Unknown, never billed.', true),
    ent('Span-N2', ['DWDM N2', 'Primary ring path'], 'Span-N2 · Primary DWDM span', 'alert', '96% util · 9.2 ms queue', 'Primary path for Harbor sectors. Micro-burst at 09:20 drives queue to 9.2 ms. Falls to 74% at 09:30.'),
    ent('Span-S1', ['DWDM S1', 'Protection path'], 'Span-S1 · Protection span', 'ok', '34% util · 0.6 ms queue', 'Protection span. After a rehearsed switch it takes about 28 points more load and stays under 92% with 1.9 ms queue.'),
  ],
  chart: {
    archetype: 'curve',
    title: 'URLLC p99 latency per wave: primary Span-N2 against Span-S1 reroute',
    subtitle: 'Rehearsal waves 1 to 10, eight shown. Rain fade on SEC-MA is a radio effect and does not move the transport curves. Budget is 10.0 ms p99.',
    unit: 'ms',
    target: { value: 10, label: '10.0 ms URLLC p99 budget' },
    xLabels: ['Wave 1', 'Wave 2', 'Wave 3', 'Wave 4', 'Wave 5', 'Wave 6', 'Wave 8', 'Wave 10'],
    series: [
      { id: 's1', label: 'Primary Span-N2 p99', tone: 'action', values: [4.1, 4.4, 5.2, 9.2, 15.4, 11.8, 6.3, 4.6] },
      { id: 's2', label: 'Reroute Span-S1 p99', tone: 'comparison', dashed: true, values: [4.2, 4.3, 4.6, 5.1, 5.4, 5.0, 4.8, 4.7] },
    ],
    pins: [
      { entityId: 'SEC-HA', xIndex: 4, value: 15.4, label: 'Span-N2 micro-burst breaches 10 ms' },
      { entityId: 'SEC-MA', xIndex: 4, value: 18, label: 'Rain fade: SINR 4.2 dB, p99 up to 18 ms' },
      { entityId: 'Span-S1', xIndex: 5, value: 5.0, label: 'Protection path holds under 6 ms' },
      { entityId: 'GNB-09', xIndex: 2, value: null, label: 'GNB-09 probe silent: Unknown' },
      { entityId: 'MW-409', xIndex: 1, value: null, label: 'MW-409 window excluded from p99' },
    ],
  },
  dossier: {
    ledger: {
      caption: 'Pooled nearest-rank p99 per sector on 2026-12-16 CET. The p99 value is the upper edge of the histogram bin that holds the 99th percentile.',
      columns: ['Cut (CET)', 'Entity', 'Span / path', 'SINR dB', 'p99 ms (bin edge)', 'Verdict against 10.0 ms'],
      rows: [
        ['09:05', 'SEC-HA', 'Span-N2', '19.8', '≤ 8', 'Pass'],
        ['09:05', 'SEC-EA', 'Span-E4', '17.5', '≤ 14', 'Breach inside MW-409, excluded from billing'],
        ['09:05', 'GNB-09', 'Span-N2', null, null, 'Unknown: probe silent'],
        ['09:20', 'SEC-HA', 'Span-N2', '19.4', '≤ 16', 'Breach: transport queue 9.2 ms'],
        ['09:20', 'SEC-MA', 'Span-M1', '4.2', '≤ 18', 'Breach: rain-fade radio'],
        ['09:20', 'SEC-EA', 'Span-E4', '17.5', '≤ 14', 'Excluded: MW-409'],
        ['09:20', 'GNB-09', 'Span-N2', null, null, 'Unknown: probe silent'],
        ['09:30', 'SEC-MA', 'Span-M1', '6.1', '≤ 16', 'Breach, recovering'],
        ['09:30', 'GNB-09', 'Span-N2', '17.9', '≤ 8', 'Pass, probe restored'],
      ],
    },
    supporting: {
      caption: 'Evidence behind the ledger: OTDR fiber span traces, TWAMP probes and enterprise SLA contracts.',
      columns: SUPPORT_COLUMNS,
      rows: [
        ['OTDR-N2-1209', 'Span-N2', 'OTDR fiber trace', '2026-12-09T03:10+01:00', 'Span-N2 loss 7.9 dB over 28.4 km at 1550 nm, no event above 0.3 dB. Fiber clean.'],
        ['OTDR-S1-1209', 'Span-S1', 'OTDR fiber trace', '2026-12-09T03:40+01:00', 'Span-S1 loss 9.6 dB over 33.1 km. Margin 4.4 dB to the receiver floor, enough for reroute.'],
        ['DWDM-N2-0920', 'Span-N2', 'DWDM utilisation counter', '2026-12-16T09:20:00+01:00', 'Utilisation 96%, queue delay 9.2 ms; micro-burst from a batch backup flow.'],
        ['TWAMP-HA-0920', 'SEC-HA', 'TWAMP probe histogram', '2026-12-16T09:20:00+01:00', '500 packets: 320 up to 4 ms, 140 up to 8 ms, 40 up to 16 ms. Nearest-rank p99 sits in the 16 ms bin.'],
        ['TWAMP-MA-0920', 'SEC-MA', 'TWAMP probe histogram', '2026-12-16T09:20:00+01:00', '500 packets: 290, 160 and 50 in the 4, 8 and 18 ms bins. SINR 4.2 dB, PRB 89%.'],
        ['RF-MA-0920', 'SEC-MA', 'Radio KPI report', '2026-12-16T09:20:00+01:00', 'Rain-fade attenuation 11 dB on the 23 GHz hop feeding Midtown-Alpha; adaptive modulation dropped two steps.'],
        ['MW-409-WO', 'MW-409', 'Maintenance work order', '2026-12-16T09:00:00+01:00', 'Planned antenna realignment on Span-E4, 09:00 to 09:30. Breach minutes excluded under SLA clause 7.2.'],
        ['TWAMP-GNB09-0905', 'GNB-09', 'TWAMP probe status', '2026-12-16T09:05:00+01:00', 'Fewer than 100 packets in the window. p99 withheld and marked Unknown.'],
        ['SLA-AUTO-0031', 'SEC-HA', 'Enterprise SLA contract', '2026-01-01', 'Automotive URLLC slice: 10.0 ms p99, 99.95% monthly. Credit EUR 14,000 per breached month at the top tier.'],
      ],
    },
    history: {
      caption: 'Prior incidents and audits shaping the protection and SLA decisions.',
      columns: HISTORY_COLUMNS,
      rows: [
        ['NOC-2024-05', 'Span-N2', '2024-05-21', 'Micro-burst from a backup flow raised queue delay to 11 ms for 15 minutes. Slice SLA breached.', 'Watch queue delay on transport as well as radio KPIs.'],
        ['NOC-2024-10', 'SEC-MA', '2024-10-07', 'Rain fade was treated as backhaul and traffic was rerouted needlessly. No latency gain.', 'Separate SINR drop from transport load before switching.'],
        ['NOC-2025-02', 'MW-409', '2025-02-18', 'Maintenance minutes were counted as breach and credits of EUR 6,200 were issued in error.', 'Exclude maintenance windows; show them as Unknown.'],
        ['NOC-2025-06', 'GNB-09', '2025-06-12', 'Silent probe displayed as 0 ms and passed SLA review. A later audit reversed the credit decision.', 'Silent probes stay Unknown, never 0 ms.'],
        ['NOC-2025-09', 'Span-S1', '2025-09-30', 'Protection switch overloaded Span-S1 to 97% because load was not checked first.', 'Cap Span-S1 at 92% in the rehearsal.'],
        ['NOC-2026-03', 'GNB-09', '2026-03-04', 'Field team replaced a failed TWAMP reflector; probe restored in 40 minutes.', 'Probe verification is allowed while the sector is Unknown.'],
      ],
    },
  },
  decisions: {
    guardrailNote: 'Rehearsal only. No transport, slice or billing change is applied. Switching Span-N2 to Span-S1 and SLA credit decisions are blocked while GNB-09 or MW-409 data is Unknown; probe and field verification stay allowed.',
    owners: ['VP Network Operations', 'Transport Engineering Lead', 'Enterprise SLA Manager'],
    presets: [
      { id: 'switch-s1', label: 'Rehearse protection switch Span-N2 to Span-S1', kind: 'operational', allowUnknown: false, entities: ['SEC-HA', 'Span-N2', 'Span-S1', 'GNB-09'], defaultNote: 'Only with GNB-09 live: confirm Span-S1 stays under 92% utilisation after the shift.' },
      { id: 'hold-radio', label: 'Treat SEC-MA as radio fade and keep transport unchanged', kind: 'operational', allowUnknown: false, entities: ['SEC-MA', 'SEC-EA'], defaultNote: 'SINR 4.2 dB is a radio effect. Raise a 23 GHz hop review instead of rerouting.' },
      { id: 'verify-gnb09', label: 'Verify GNB-09 TWAMP probe and MW-409 window records', kind: 'verification', allowUnknown: true, entities: ['GNB-09', 'MW-409', 'SEC-EA'], defaultNote: 'Check reflector, packet counts and the work order before any SLA claim.' },
      { id: 'sla-credit', label: 'Approve enterprise SLA credit for the Harbor sectors', kind: 'commercial', allowUnknown: false, entities: ['SEC-HA', 'Span-N2'], defaultNote: 'Exclude MW-409 minutes. Hold the credit until GNB-09 data is complete.' },
    ],
  },
};

// ---------------------------------------------------------------------------
// 19 Catastrophe Reinsurance Tower
// ---------------------------------------------------------------------------
const reinsurance = {
  id: '19',
  persona: 'Chief Underwriting Officer',
  mission: 'Show how the WS-EIRA windstorm cedes through the 50 EUR m retention and layers L1 to L4, what reinstatements cost, and why the unmodelled CZ-03 surge keeps L4 Unknown.',
  stageLabels: ['1 · Group notices into occurrences', '2 · Net quota share, then retention', '3 · Cede through L1 to L4', '4 · Price reinstatements and sign off'],
  defaultEntity: 'L4',
  entities: [
    ent('RET', ['Retention', 'Net retention'], 'RET · Retention 50 EUR m', 'ok', '2 occurrences · net 294 / 84', 'Each occurrence faces a fresh 50 EUR m retention after 30% quota share. 168 h clause splits LN-04 into a second occurrence.'),
    ent('L1', ['Layer 1'], 'L1 · 50 xs 50 EUR m', 'warn', '84.00 EUR m ceded · Attached', 'Attaches at 50 EUR m, limit 50. Both occurrences pierce it: 50 + 34 of 100 aggregate. 16.00 EUR m aggregate left.'),
    ent('L2', ['Layer 2'], 'L2 · 100 xs 100 EUR m', 'warn', '100.00 EUR m ceded · Attached', 'Attaches at 100 EUR m, limit 100. Occurrence 1 exhausts one limit; reinstated once. 100.00 EUR m aggregate left.'),
    ent('L3', ['Layer 3'], 'L3 · 150 xs 200 EUR m', 'warn', '94.00 EUR m ceded · Attached', 'Attaches at 200 EUR m, limit 150. Occurrence 1 net 294 EUR m reaches 94 EUR m into the layer. 206.00 EUR m aggregate left.'),
    ent('L4', ['Layer 4'], 'L4 · 150 xs 350 EUR m (Unknown)', 'unknown', 'Unknown · 56 EUR m headroom', 'Attaches at 350 EUR m. Cedes 0 EUR m on modelled losses but the unmodelled CZ-03 surge keeps it Unknown with 56 EUR m net headroom.', true),
    ent('CZ-03', ['Cresta zone 03', 'LN-S3 surge'], 'CZ-03 · Storm surge (unmodelled)', 'unknown', 'Unknown · 36 geocodes', 'Surge notice LN-S3 has no modelled loss. 36 unverified geocodes (184 EUR m insured) in CZ-03 and CZ-04.', true),
  ],
  chart: {
    archetype: 'gantt',
    title: 'Treaty tower: attachment to exhaustion',
    subtitle: 'Net loss axis in EUR m. Planned bar is attachment to exhaustion; actual bar is how far occurrence 1 (net 294 EUR m) reaches. L4 is Unknown.',
    unit: 'EUR m',
    target: { value: 294, label: 'Occurrence 1 net loss 294 EUR m' },
    maxSpan: 500,
    lanes: [
      { entityId: 'RET', label: 'RET · Retention', start: 0, plannedEnd: 50, actualEnd: 50, status: 'ok', note: 'Fully consumed by each occurrence' },
      { entityId: 'L1', label: 'L1 · 50 xs 50', start: 50, plannedEnd: 100, actualEnd: 100, status: 'warn', note: 'Exhausted per occurrence; 84 of 100 aggregate used' },
      { entityId: 'L2', label: 'L2 · 100 xs 100', start: 100, plannedEnd: 200, actualEnd: 200, status: 'warn', note: 'Exhausted by occurrence 1; reinstated' },
      { entityId: 'L3', label: 'L3 · 150 xs 200', start: 200, plannedEnd: 350, actualEnd: 294, status: 'warn', note: 'Loss reaches 294 EUR m, 94 EUR m ceded' },
      { entityId: 'L4', label: 'L4 · 150 xs 350', start: 350, plannedEnd: 500, actualEnd: null, status: 'unknown', note: 'Unknown: CZ-03 surge unmodelled, 56 EUR m headroom' },
    ],
  },
  dossier: {
    ledger: {
      caption: 'Treaty CAT-XL-2026 ledger for WS-EIRA, EUR m. Reinstatements: 1 at 100% of annual premium pro rata to the amount ceded.',
      columns: ['Item', 'Entity', 'EUR m', 'Basis', 'Status'],
      rows: [
        ['Occurrence 1 net subject loss', 'RET', '294.00', '420 gross (LN-01, LN-02, LN-03) × 0.70 after quota share; LN-S3 unmodelled', 'Provisional'],
        ['Occurrence 2 net subject loss', 'RET', '84.00', 'LN-04 120 gross × 0.70, outside the 168 h window', 'Modelled'],
        ['L1 ceded', 'L1', '84.00', '50.00 + 34.00 of 100.00 aggregate', 'Attached'],
        ['L2 ceded', 'L2', '100.00', '100.00 of 200.00 aggregate', 'Attached'],
        ['L3 ceded', 'L3', '94.00', '94.00 of 300.00 aggregate', 'Attached'],
        ['L4 ceded', 'L4', null, 'Headroom 56.00 EUR m net, 80.00 EUR m gross', 'Unknown'],
        ['Reinstatement premium paid', 'L1 · L2 · L3', '16.76', '6.00 + 7.00 + 3.76 at 100% rate, one reinstatement', 'Paid'],
        ['Net benefit after premium', 'L1 · L2 · L3', '261.24', '278.00 ceded minus 16.76 premium', 'Provisional'],
        ['Unverified CZ-03 and CZ-04 exposure', 'CZ-03', null, '36 geocodes, 184 EUR m sum insured, surge not modelled', 'Unknown'],
      ],
    },
    supporting: {
      caption: "Evidence behind the ledger: Lloyd's and Bermuda treaty slips, catastrophe bordereaux and loss notices.",
      columns: SUPPORT_COLUMNS,
      rows: [
        ['SLIP-CAT-XL-2026-A', 'L1', "Lloyd's market treaty slip", '2025-12-18', 'Lead syndicate 2987 at 40%. 50 xs 50 EUR m, per occurrence, one reinstatement at 100%, premium 6.0 EUR m.'],
        ['SLIP-CAT-XL-2026-B', 'L2', "Lloyd's market treaty slip", '2025-12-18', '100 xs 100 EUR m, one reinstatement at 100%, premium 7.0 EUR m. Hours clause 168 h windstorm, 72 h convective.'],
        ['BDA-CAT-XL-2026-C', 'L3', 'Bermuda treaty slip', '2025-12-19', '150 xs 200 EUR m, Bermuda Class 4 reinsurer panel. Premium 6.0 EUR m.'],
        ['BDA-CAT-XL-2026-D', 'L4', 'Bermuda treaty slip', '2025-12-19', '150 xs 350 EUR m, top layer, premium 3.0 EUR m. Attaches only on modelled evidence of net loss.'],
        ['QS-30-2026', 'RET', 'Quota share inuring wording', '2025-12-17', '30% quota share inures to the benefit of the excess-of-loss treaty. Netting happens before retention.'],
        ['BDX-WS-EIRA-1', 'RET', 'Catastrophe bordereau', '2026-02-02', '1,200 risks in 8 Cresta zones; LN-01 gross 180 EUR m in CZ-01 on 2026-01-14.'],
        ['LN-S3', 'CZ-03', 'First notice of loss', '2026-01-15T22:00Z', 'Storm surge notice in CZ-03. Gross loss unmodelled: null in the ledger.'],
        ['GEO-QA-0114', 'CZ-03', 'Geocode quality report', '2026-02-05', '36 risks (24 in CZ-03 range 301 to 324, 12 in CZ-04 range 451 to 462) with unverified coordinates, 184 EUR m insured.'],
        ['LN-04', 'RET', 'Loss notice', '2026-01-21T09:00Z', 'Gross 120 EUR m in CZ-06, 27 hours after the 168 h window of occurrence 1 closed.'],
      ],
    },
    history: {
      caption: 'Prior catastrophe events and audits shaping layer decisions.',
      columns: HISTORY_COLUMNS,
      rows: [
        ['CAT-2022-01', 'RET', '2022-02-19', 'Windstorm losses merged into one event despite a 190 h gap. Overstated cession by EUR 38 m.', 'Apply the half-open hours clause window.'],
        ['CAT-2023-04', 'L1', '2023-08-11', 'Reinstatement premium missed in the net view, overstating benefit by EUR 4.1 m.', 'Show net benefit after reinstatement premium.'],
        ['CAT-2023-09', 'L3', '2023-10-30', 'Quota share was applied after retention, which cut retention burn wrongly.', 'Net inuring quota share first.'],
        ['CAT-2024-02', 'CZ-03', '2024-02-07', 'Unmodelled surge booked as zero loss; the top layer was reported clean and re-opened later.', 'Unmodelled exposure is Unknown, never 0 EUR m.'],
        ['CAT-2025-01', 'L4', '2025-01-24', 'Reinsurer queried headroom on the top layer; unverified geocodes delayed the net sign-off by 9 days.', 'Show headroom with each Unknown layer.'],
        ['CAT-2025-11', 'L2', '2025-11-14', 'Co-participation of 5% on a layer leaked EUR 3.2 m. CAT-XL-2026 carries 0% co-participation.', 'Check co-participation and reinstatement leakage per layer.'],
      ],
    },
  },
  decisions: {
    guardrailNote: 'Rehearsal only. No claims, treaty or accounting write occurs, and no policyholder data is used. L4 and the CZ-03 surge stay Unknown, so net sign-off and reinsurer collection notices are blocked until geocodes and surge are modelled.',
    owners: ['Chief Underwriting Officer', 'Head of Reinsurance', 'Group Actuary'],
    presets: [
      { id: 'signoff-l1-l3', label: 'Sign off L1 to L3 cessions as provisional', kind: 'operational', allowUnknown: false, entities: ['RET', 'L1', 'L2', 'L3'], defaultNote: 'Total ceded 278.00 EUR m less 16.76 EUR m reinstatement premium. L4 remains open.' },
      { id: 'notify-l4', label: 'Send collection notice to L4 reinsurers', kind: 'operational', allowUnknown: false, entities: ['L4', 'CZ-03'], defaultNote: 'Blocked while L4 is Unknown. No notice without modelled net loss.' },
      { id: 'model-cz03', label: 'Commission surge model and geocode repair for CZ-03 and CZ-04', kind: 'verification', allowUnknown: true, entities: ['CZ-03', 'L4'], defaultNote: '36 geocodes, 184 EUR m insured. Re-run the tower after verification.' },
      { id: 'buy-reinstate', label: 'Buy a second reinstatement on L2', kind: 'commercial', allowUnknown: false, entities: ['L2', 'L3', 'RET'], defaultNote: 'Price against the 7.00 EUR m L2 premium. Compare with the 16.76 EUR m already paid.' },
    ],
  },
};

// ---------------------------------------------------------------------------
// 20 Airport Gate Turnaround & De-Icing
// ---------------------------------------------------------------------------
const airport = {
  id: '20',
  persona: 'Hub Turnaround Director',
  mission: 'Keep turn T-417 inside its EUROCONTROL CTOT window of −5 to +10 minutes, protect the de-icing holdover for DEP-522, and treat silent GSE-FUEL-07 as Unknown, never idle.',
  stageLabels: ['1 · Build the turn critical path', '2 · Check the CTOT slot window', '3 · Count down the de-icing holdover', '4 · Record the gate decision'],
  defaultEntity: 'T-417',
  entities: [
    ent('T-417', ['Turn T-417', 'DEP-417'], 'T-417 · Turn at Gate G-A03', 'ok', 'TOBT 05:53Z · CTOT +5 min', 'On-block 05:10Z, critical path deboard, fuel, board, doors close = 43 min. ETOT 06:05Z is +5 min against CTOT 06:00Z, inside −5 to +10.'),
    ent('G-A03', ['Gate A03', 'Stand G-A03'], 'G-A03 · Contact stand, Code C', 'ok', 'Code C · span 36.0 m', 'Pier A contact stand for T-417. Narrow-body stand with span limit 36.0 m exclusive. Occupancy sensor live.'),
    ent('DEP-522', ['PAD-W1', 'Type IV de-icing'], 'DEP-522 · De-icing at PAD-W1', 'warn', 'HOT 32 / 35 min', 'Type IV, OAT −3 °C, light snow. Final step 06:30Z, ETOT 07:02Z, holdover floor 35 min, 3 min margin. CTOT 07:05Z.'),
    ent('ARR-731', ['Inbound ARR-731'], 'ARR-731 · Inbound wide-body', 'warn', 'Fits G-B05, G-B06', 'Wide-body span 64.8 m on block 07:40Z. G-A04 rejected as Code C 36.0 m; G-B06 MARS half G-B06R occupied.'),
    ent('GSE-FUEL-07', ['Fuel truck 07', 'GSE fuel 07'], 'GSE-FUEL-07 · Fuel truck (silent)', 'unknown', 'Unknown · silent 142 s', 'Telemetry silent over the 90 s rule. T-438 TOBT is Unknown while its fuel task depends on this truck. Never treated as idle.', true),
    ent('G-B02', ['Stand G-B02'], 'G-B02 · Contact stand (sensor silent)', 'warn', 'Occupancy not confirmed', 'Pier B stand with a silent occupancy sensor. Withheld from stand offers, never assumed free.'),
  ],
  chart: {
    archetype: 'gantt',
    title: 'Turnaround critical path against the CTOT window',
    subtitle: 'Minutes after on-block 05:10Z (06:10 CET). CTOT of T-417 at minute 50, allowed window minutes 45 to 60. DEP-522 and the GSE-FUEL-07 fuel task are shown on the same axis.',
    unit: 'min',
    target: { value: 50, label: 'T-417 CTOT 06:00Z' },
    maxSpan: 130,
    lanes: [
      { entityId: 'T-417', label: 'T-417 critical path', start: 0, plannedEnd: 43, actualEnd: 43, status: 'ok', note: 'Deboard 8, fuel 18, board 15, doors 2; TOBT 05:53Z' },
      { entityId: 'G-A03', label: 'T-417 catering at G-A03', start: 8, plannedEnd: 27, actualEnd: 27, status: 'ok', note: '19 min, 14 min slack' },
      { entityId: 'T-417', label: 'T-417 taxi-out to ETOT', start: 43, plannedEnd: 50, actualEnd: 55, status: 'ok', note: 'ETOT 06:05Z, +5 min inside −5 to +10' },
      { entityId: 'DEP-522', label: 'DEP-522 de-icing holdover', start: 80, plannedEnd: 115, actualEnd: 112, status: 'warn', note: 'Final step 06:30Z, HOT 35 min, ETOT 07:02Z, 3 min margin' },
      { entityId: 'GSE-FUEL-07', label: 'T-438 fuel on GSE-FUEL-07', start: 106, plannedEnd: 124, actualEnd: null, status: 'unknown', note: 'Truck silent 142 s: end Unknown' },
    ],
  },
  dossier: {
    ledger: {
      caption: 'Turn ledger for T-417 and DEP-522 on 2026-12-16, UTC. Critical path method: ready time is the longest dependency path.',
      columns: ['Task / Item', 'Entity', 'Start (UTC)', 'End (UTC)', 'Slack / margin min', 'Status'],
      rows: [
        ['Deboard (GSE-BRG-03)', 'T-417', '05:10', '05:18', '0', 'Critical'],
        ['Fuel (GSE-FUEL-03)', 'T-417', '05:18', '05:36', '0', 'Critical'],
        ['Board (GSE-BRG-03)', 'T-417', '05:36', '05:51', '0', 'Critical'],
        ['Doors close', 'T-417', '05:51', '05:53', '0', 'TOBT 05:53'],
        ['Catering (GSE-CAT-02)', 'G-A03', '05:18', '05:37', '14', 'Float'],
        ['Load baggage (GSE-BAG-02)', 'T-417', '05:20', '05:42', '9', 'Float'],
        ['Taxi-out to ETOT', 'T-417', '05:53', '06:05', '5 to the +10 edge', 'CTOT 06:00, +5 min, compliant'],
        ['Holdover Type IV, light snow', 'DEP-522', '06:30', '07:02', '3 before expiry at 07:05', 'Protected, tight'],
        ['Fuel task, T-438', 'GSE-FUEL-07', '06:56', null, null, 'Unknown: truck silent 142 s'],
        ['Stand occupancy', 'G-B02', null, null, null, 'Unknown: sensor silent'],
      ],
    },
    supporting: {
      caption: 'Evidence behind the ledger: EUROCONTROL CTOT messages and SAE ARP4737 holdover cards (synthetic, never operational).',
      columns: SUPPORT_COLUMNS,
      rows: [
        ['SAM-T417-0527', 'T-417', 'EUROCONTROL SAM slot allocation', '2026-12-16T04:52Z', 'CTOT 06:00Z allocated to the departing flight. Tolerance −5 to +10 min (05:55Z to 06:10Z).'],
        ['SRM-T417-0545', 'T-417', 'EUROCONTROL SRM slot revision', '2026-12-16T05:20Z', 'No revision. CTOT unchanged. Taxi-out allowance 12 min applied to the ETOT.'],
        ['CPM-T417-0510', 'T-417', 'Critical path computation', '2026-12-16T05:10Z', 'Longest path deboard 8, fuel 18, board 15, doors 2 equals 43 min. TOBT 05:53Z.'],
        ['ARP4737-IV-LS', 'DEP-522', 'SAE ARP4737 holdover card (synthetic)', '2026-12-15', 'Type IV, OAT 0 to −3 °C, light snow: 35 min floor. Moderate snow would give 20 min.'],
        ['DEICE-DEP522-0630', 'DEP-522', 'De-icing final step record', '2026-12-16T06:30Z', 'Final application at PAD-W1 started 06:30Z. Holdover clock starts here.'],
        ['PAD-W1-QUEUE', 'DEP-522', 'Pad queue log', '2026-12-16T06:45Z', 'Two bays, 12 min queue allowance. ETOT 07:02Z leaves 3 min before holdover expiry.'],
        ['GSE-FUEL-07-HB', 'GSE-FUEL-07', 'GSE heartbeat', '2026-12-16T06:58:22Z', 'Last position and tank report 142 s ago; threshold 90 s. State Unknown.'],
        ['STD-GB02-0612', 'G-B02', 'Stand sensor record', '2026-12-16T06:12Z', 'Occupancy sensor silent. Stand withheld from offers.'],
        ['ARR731-STAND-FIT', 'ARR-731', 'Stand fit evaluation', '2026-12-16T06:40Z', 'Wide-body 64.8 m: G-A04 rejected, G-B06 MARS half G-B06R occupied 07:00Z to 08:30Z, G-B02 not offered.'],
      ],
    },
    history: {
      caption: 'Prior turnarounds and audits shaping the gate decision.',
      columns: HISTORY_COLUMNS,
      rows: [
        ['HUB-2024-02', 'T-417', '2024-02-13', 'Delay summed across tasks instead of using the critical path; a false CTOT miss was declared and the slot was released.', 'Use the longest dependency path, not an arithmetic sum.'],
        ['HUB-2024-12', 'DEP-522', '2024-12-09', 'Holdover expired 2 min before takeoff; respray cost 9 min and the CTOT slot was lost.', 'Always show holdover margin against ETOT including queue.'],
        ['HUB-2025-01', 'GSE-FUEL-07', '2025-01-21', 'Silent fuel truck displayed as idle and was assigned a second turn; both departures slipped.', 'Silent GSE is Unknown, never idle.'],
        ['HUB-2025-04', 'G-B02', '2025-04-16', 'Stand with a silent sensor was offered to an inbound; found occupied on approach.', 'Unknown stand occupancy is withheld from offers.'],
        ['HUB-2025-11', 'ARR-731', '2025-11-26', 'Wide-body offered Code C stand with 36.0 m span; rejected on safety audit.', 'Span must be below the stand limit.'],
        ['HUB-2026-02', 'GSE-FUEL-07', '2026-02-10', 'Dispatcher radio check restored telemetry in 4 minutes; the turn recovered within the window.', 'Verification of silent GSE is allowed; reassignment is not.'],
      ],
    },
  },
  decisions: {
    guardrailNote: 'Rehearsal only. No A-CDM, EUROCONTROL, stand-allocation or GSE dispatch write is made. Silent GSE-FUEL-07 and stand G-B02 block automated reassignment or stand offers; a dispatcher radio check or manual stand check is allowed.',
    owners: ['Hub Turnaround Director', 'Ramp Duty Manager', 'De-Icing Coordinator'],
    presets: [
      { id: 'hold-ctot', label: 'Hold T-417 to CTOT 06:00Z and push at ETOT 06:05Z', kind: 'operational', allowUnknown: false, entities: ['T-417', 'G-A03', 'ARR-731'], defaultNote: 'Within −5 to +10 min. Keep catering and baggage on their float.' },
      { id: 'reassign-fuel', label: 'Reassign the T-438 fuel task to another truck', kind: 'operational', allowUnknown: false, entities: ['GSE-FUEL-07', 'G-B02'], defaultNote: 'Blocked while GSE-FUEL-07 is Unknown; verify first.' },
      { id: 'verify-gse', label: 'Radio-check GSE-FUEL-07 and manually confirm stand G-B02', kind: 'verification', allowUnknown: true, entities: ['GSE-FUEL-07', 'G-B02', 'ARR-731'], defaultNote: 'Confirm position, tank level and occupancy before any reassignment or stand offer.' },
      { id: 'prioritise-deice', label: 'Prioritise DEP-522 on PAD-W1 to keep the holdover margin', kind: 'commercial', allowUnknown: false, entities: ['DEP-522', 'T-417'], defaultNote: 'Margin is 3 min. A respray would lose the CTOT slot.' },
    ],
  },
};

// ---------------------------------------------------------------------------
// 22 AI FinOps, GPU Quota & Carbon Twin
// ---------------------------------------------------------------------------
const finops = {
  id: '22',
  persona: 'VP AI Platform',
  mission: 'Free the HBM KV-cache wall on POD-DE01 while compute sits at 54%, shift batch work to SE-Central to save EUR 1,428/h and cut carbon by 89.1%, and keep silent POD-SE04 out of routing.',
  stageLabels: ['1 · Read compute against HBM KV-cache', '2 · Choose the context ceiling', '3 · Route batch by cost and carbon', '4 · Record the quota decision'],
  defaultEntity: 'POD-DE01',
  entities: [
    ent('POD-DE01', ['DE01', 'Pool-Interactive-EU'], 'POD-DE01 · Interactive PTU, DE-West', 'alert', 'KV 96% · SM 54%', 'Liquid-cooled H100 pod, HBM 76.8 of 80 GB at 32k context while SM compute is only 54%. KV-cache wall, not compute, limits capacity.'),
    ent('POD-DE02', ['DE02', 'Pool-Batch-Embed'], 'POD-DE02 · Batch embed, DE-West', 'warn', 'KV 78% · spillover PAYG', 'Batch pool, SM 78%, HBM 62.4 of 80 GB. Pinned to DE-West it spills 420M tokens/h at EUR 4.20 per 1M, EUR 1,764/h.'),
    ent('POD-SE01', ['SE01', 'Pool-Batch-Hydro'], 'POD-SE01 · Reserved PTU, SE-Central', 'ok', 'KV 62% · SM 31%', 'Swedish hydro pod, 28 gCO2/kWh, PUE 1.12. 49.6 of 80 GB HBM at 32k, 520M tokens/h reserved with room for batch.'),
    ent('POD-NL01', ['NL01', 'Pool-RAG-EU'], 'POD-NL01 · RAG pool, NL-West', 'ok', 'KV 72% · SM 61%', 'Amsterdam edge pod, 57.6 of 80 GB HBM. Balanced compute and memory; no change required.'),
    ent('POD-SE04', ['PDU-SE04', 'SE04', 'Pool-Reserve-SE'], 'POD-SE04 · Reserve pod (PDU silent)', 'unknown', 'Unknown · PDU silent', 'PDU-SE04 Redfish/DCIM silent for more than 90 s. Power, compute and KV-cache are Unknown, excluded from placement, never 0% busy.', true),
  ],
  chart: {
    archetype: 'bars',
    title: 'HBM KV-cache against SM compute utilisation per pod',
    subtitle: 'Baseline bar is SM compute %, actual bar is HBM KV-cache % at 32k context. POD-DE01 hits the wall at 96% while compute sits at 54%. POD-SE04 is Unknown.',
    unit: '%',
    target: { value: 95, label: 'KV-cache wall 95%' },
    items: [
      { entityId: 'POD-DE01', label: 'POD-DE01', baseline: 54, actual: 96, display: '76.8 / 80 GB', status: 'alert' },
      { entityId: 'POD-DE02', label: 'POD-DE02', baseline: 78, actual: 78, display: '62.4 / 80 GB', status: 'warn' },
      { entityId: 'POD-SE01', label: 'POD-SE01', baseline: 31, actual: 62, display: '49.6 / 80 GB', status: 'ok' },
      { entityId: 'POD-NL01', label: 'POD-NL01', baseline: 61, actual: 72, display: '57.6 / 80 GB', status: 'ok' },
      { entityId: 'POD-SE04', label: 'POD-SE04', baseline: null, actual: null, display: 'Unknown (PDU silent)', status: 'unknown' },
    ],
  },
  dossier: {
    ledger: {
      caption: 'GPU quota, KV-cache and carbon ledger. Context ceiling 32k unless stated. EUR per hour is the Azure pay-as-you-go spillover rate of EUR 4.20 per 1M tokens.',
      columns: ['Item', 'Entity', 'Metric', 'Value', 'Status'],
      rows: [
        ['HBM KV-cache at 32k', 'POD-DE01', 'Used / capacity vs SM compute', '76.8 / 80 GB (96%) at SM 54%', 'KV-cache wall'],
        ['HBM KV-cache at 32k', 'POD-DE02', 'Used / capacity vs SM compute', '62.4 / 80 GB (78%) at SM 78%', 'Spillover PAYG'],
        ['HBM KV-cache at 32k', 'POD-SE01', 'Used / capacity vs SM compute', '49.6 / 80 GB (62%) at SM 31%', 'Within limits'],
        ['HBM KV-cache at 32k', 'POD-NL01', 'Used / capacity vs SM compute', '57.6 / 80 GB (72%) at SM 61%', 'Within limits'],
        ['HBM KV-cache at 32k', 'POD-SE04', 'Used / capacity vs SM compute', null, 'Unknown'],
        ['HBM KV-cache at 64k', 'POD-DE01', 'Demand vs capacity', '83.2 GB demand, capped at 100% of 80 GB', 'KV-cache wall'],
        ['Pin DE-West spillover', 'POD-DE02', 'EUR per hour', 'EUR 1,764/h (420M tok/h × EUR 4.20 per 1M)', 'Spillover PAYG'],
        ['Shift SE-Central spillover', 'POD-SE01', 'EUR per hour', 'EUR 336/h (80M tok/h); saves EUR 1,428/h', 'Within limits'],
        ['Batch Scope-2 carbon', 'POD-SE01', 'kgCO2 vs Pin DE-West', '−89.1% on the hourly grid basis', 'Within limits'],
        ['Scope-2 carbon, interactive', 'POD-DE01', 'kgCO2 per hour', 'POD-DE01 interactive PTU emits 134.4 kgCO2/h (264.0 kW × PUE 1.34 × 380 g)', 'KV-cache wall'],
        ['Scope-2 carbon, batch spillover', 'POD-DE02', 'kgCO2 per hour', 'POD-DE02 batch spillover PAYG emits 141.2 kgCO2/h (277.3 kW × PUE 1.34 × 380 g)', 'Spillover PAYG'],
        ['Scope-2 carbon, reporting estate', 'POD-SE04', 'kgCO2 per hour', 'Four-pod reporting estate totals 355.9 kgCO2/h; POD-SE04 is Unknown, never 0', 'Unknown'],
      ],
    },
    supporting: {
      caption: 'Evidence behind the ledger: liquid-cooling PDU telemetry and EU data-residency manifests.',
      columns: SUPPORT_COLUMNS,
      rows: [
        ['PDU-DE01-1415', 'POD-DE01', 'Liquid-cooling PDU telemetry', '2026-12-16T14:15:00+01:00', 'Rack power 264.0 kW, coolant supply 32 °C, return 41 °C, RDHx manifold flow steady. PUE 1.34 in DE-West.'],
        ['PDU-DE02-1415', 'POD-DE02', 'Liquid-cooling PDU telemetry', '2026-12-16T14:15:00+01:00', 'Rack power 277.3 kW at SM 78%. Coolant return 43 °C, inside the 45 °C limit.'],
        ['PDU-SE01-1415', 'POD-SE01', 'Liquid-cooling PDU telemetry', '2026-12-16T14:15:00+01:00', 'Rack power 192.0 kW, PUE 1.12, free cooling from the SE-Central hydro loop.'],
        ['PDU-NL01-1415', 'POD-NL01', 'Liquid-cooling PDU telemetry', '2026-12-16T14:15:00+01:00', 'Rack power 210.0 kW, PUE 1.22 in NL-West.'],
        ['PDU-SE04-1400', 'POD-SE04', 'Redfish/DCIM heartbeat', '2026-12-16T14:00:00+01:00', 'Last PDU reading before silence. More than 90 s without a report; power and KV-cache marked Unknown.'],
        ['KV-TRACE-DE01', 'POD-DE01', 'KV-cache occupancy trace', '2026-12-16T14:30:00+01:00', 'Context 64k demands 83.2 GB against 80 GB HBM; paging to host memory starts and TTFT rises.'],
        ['RES-MANIFEST-EU-07', 'POD-SE01', 'EU data-residency manifest', '2026-12-01', 'Batch embedding for EU tenants may run in SE-Central. Region approved under the EU residency clause, no non-EU transfer.'],
        ['RES-MANIFEST-EU-09', 'POD-DE01', 'EU data-residency manifest', '2026-12-01', 'Interactive tenant traffic pinned to DE-West and NL-West for latency and residency; SE-Central excluded for interactive.'],
        ['GRID-CI-SE', 'POD-SE01', 'Hourly grid carbon intensity', '2026-12-16T14:00+01:00', 'SE-Central 28 gCO2/kWh against DE-West 380 gCO2/kWh on the hourly basis; annual average 210.'],
      ],
    },
    history: {
      caption: 'Prior capacity and cost events shaping the routing decision.',
      columns: HISTORY_COLUMNS,
      rows: [
        ['AI-2025-03', 'POD-DE01', '2025-03-12', 'Adding GPUs was approved for an interactive pool at 55% compute; the wall was HBM KV-cache, so cost rose with no latency gain.', 'Read KV-cache beside compute before buying capacity.'],
        ['AI-2025-06', 'POD-DE02', '2025-06-24', 'Pinned batch work spilled to PAYG for 9 hours, costing EUR 16,200 more than reserved capacity.', 'Route batch to reserved headroom first.'],
        ['AI-2025-08', 'POD-SE04', '2025-08-19', 'Silent PDU showed 0 kW and the pod was handed new work; thermal alarm followed.', 'Silent PDU stays Unknown and is quarantined from routing.'],
        ['AI-2025-10', 'POD-SE01', '2025-10-08', 'Annual-average carbon basis hid a 380 against 28 gCO2/kWh hourly gap, and a lower-carbon shift was missed.', 'Show hourly basis next to the annual average.'],
        ['AI-2025-12', 'POD-DE01', '2025-12-15', 'A move of interactive traffic to SE-Central added 87 ms round trip and broke the 350 ms TTFT SLO.', 'Shift only batch work; keep interactive pinned.'],
        ['AI-2026-02', 'POD-SE04', '2026-02-03', 'Technician reseated the PDU management card; telemetry restored after 25 minutes.', 'Verification is allowed on silent pods; placement is not.'],
      ],
    },
  },
  decisions: {
    guardrailNote: 'Rehearsal only. No quota, scheduler or routing change is applied. Silent POD-SE04 (PDU-SE04) blocks automatic placement and quota release; a technician or DCIM verification is allowed. Interactive traffic stays in the EU residency regions.',
    owners: ['VP AI Platform', 'FinOps Lead', 'Sustainability Controller'],
    presets: [
      { id: 'shift-se-central', label: 'Shift batch to SE-Central', kind: 'operational', allowUnknown: false, entities: ['POD-DE02', 'POD-SE01', 'POD-SE04'], defaultNote: 'Saves EUR 1,428/h and −89.1% kgCO2 against Pin DE-West. Interactive traffic unchanged.' },
      { id: 'cap-context-32k', label: 'Cap context at 32k on POD-DE01', kind: 'operational', allowUnknown: false, entities: ['POD-DE01', 'POD-NL01'], defaultNote: 'Holds KV-cache at 96%, below the 64k wall; review interactive quality.' },
      { id: 'verify-pdu-se04', label: 'Verify PDU-SE04 and DCIM telemetry for POD-SE04', kind: 'verification', allowUnknown: true, entities: ['POD-SE04'], defaultNote: 'Check management card, link and last reading. Do not place work until live.' },
      { id: 'buy-ptu', label: 'Reserve additional PTU in SE-Central', kind: 'commercial', allowUnknown: false, entities: ['POD-SE01', 'POD-DE02'], defaultNote: 'Only after the shift result is measured; compare against EUR 336/h spillover.' },
    ],
  },
};

export const WORKFLOW_DOSSIERS_D = deepFreeze({
  '16': grid,
  '17': pharma,
  '18': telecom,
  '19': reinsurance,
  '20': airport,
  '22': finops,
});
