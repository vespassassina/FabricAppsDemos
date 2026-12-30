// Wave C workflow dossiers (experiences 05, 07, 10, 11, 13, 14, 15).
// All figures are synthetic and aligned with the shipped twin nodes. Pure data, no imports.

const e = (id, aliases, label, status, badge, summary, unknown = false) =>
  ({ id, aliases, label, status, badge, summary, unknown, suppressed: false });
const SUP_COLS = ['Ref ID', 'Entity', 'Record Type', 'Timestamp (CET)', 'Operational Detail'];
const HIS_COLS = ['Case ID', 'Entity', 'Date', 'Prior Outcome', 'Lesson Applied'];

export const WORKFLOW_DOSSIERS_C = Object.freeze({
  '05': {
    id: '05',
    persona: 'VP Supply Chain',
    mission: 'Decide which corridor to re-plan before berth demurrage and customs holds at the Rotterdam hub turn into missed customer dates, without inventing an ETA for S-403.',
    stageLabels: ['1 · Corridor view', '2 · ETA coverage', '3 · Berth and customs', '4 · Re-plan decision'],
    defaultEntity: 'S-403',
    entities: [
      e('S-401', ['Rotterdam Singapore'], 'S-401 Rotterdam → Singapore', 'ok', '3 h slack', 'Revised ETA 42 h against a plan of 37 h. Slack stays positive after berth window.'),
      e('S-402', ['Rotterdam Dubai'], 'S-402 Rotterdam → Dubai', 'ok', '1 h slack', 'Revised ETA 26 h against a plan of 28 h. Cleared customs on 2026-12-14.'),
      e('S-403', ['Rotterdam Durban', 'unknown corridor'], 'S-403 Rotterdam → Durban', 'unknown', 'ETA Unknown', 'No carrier ETA was reported. The corridor is drawn dashed. Planned 44 h, slack −2 h on the last known plan.', true),
      e('S-404', ['Santos Rotterdam'], 'S-404 Santos → Rotterdam', 'alert', '−3 h slack', 'Revised ETA 46 h against a plan of 39 h. Berth demurrage of EUR 4,800 per day is accruing.'),
      e('S-405', ['Santos Lagos'], 'S-405 Santos → Lagos', 'ok', '4 h slack', 'Revised ETA 22 h against a plan of 24 h.'),
      e('S-406', ['Santos Dubai'], 'S-406 Santos → Dubai', 'warn', 'Customs hold', 'Revised ETA 52 h against a plan of 55 h. A customs documentation hold is open.'),
      e('RTM-HUB', ['Rotterdam hub', 'Rotterdam'], 'Rotterdam hub', 'warn', '2 berths busy', 'Deep-sea berths 3 and 4 are occupied; the next free window is 2026-12-15T06:00+01:00.')
    ].map(x => x),
    chart: {
      archetype: 'gantt',
      title: 'Corridor timeline, planned against revised ETA',
      subtitle: 'Hours from departure. A dashed bar means the ETA is Unknown and is never estimated.',
      unit: 'hours',
      maxSpan: 120,
      lanes: [
        { entityId: 'S-401', label: 'S-401 Rotterdam → Singapore', start: 0, plannedEnd: 37, actualEnd: 42, status: 'ok', note: '3 h slack after revision.' },
        { entityId: 'S-402', label: 'S-402 Rotterdam → Dubai', start: 6, plannedEnd: 34, actualEnd: 32, status: 'ok', note: 'Arrives 2 h ahead of plan.' },
        { entityId: 'S-403', label: 'S-403 Rotterdam → Durban', start: 4, plannedEnd: 48, actualEnd: null, status: 'unknown', note: 'ETA Unknown. No carrier report; dashed corridor.' },
        { entityId: 'S-404', label: 'S-404 Santos → Rotterdam', start: 10, plannedEnd: 49, actualEnd: 56, status: 'alert', note: 'Late by 7 h; demurrage accruing.' },
        { entityId: 'S-405', label: 'S-405 Santos → Lagos', start: 12, plannedEnd: 36, actualEnd: 34, status: 'ok', note: 'On track.' },
        { entityId: 'S-406', label: 'S-406 Santos → Dubai', start: 8, plannedEnd: 63, actualEnd: 60, status: 'warn', note: 'Customs hold may add 6 h.' }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Corridor ledger. An empty hatched cell means Unknown.',
        columns: ['Shipment', 'Lane', 'Planned ETA (h)', 'Revised ETA (h)', 'Slack (h)', 'Open hold'],
        rows: [
          ['S-401', 'Rotterdam → Singapore', 37, 42, 3, 'None'],
          ['S-402', 'Rotterdam → Dubai', 28, 26, 1, 'None'],
          ['S-403', 'Rotterdam → Durban', 44, null, -2, 'ETA missing'],
          ['S-404', 'Santos → Rotterdam', 39, 46, -3, 'Berth demurrage'],
          ['S-405', 'Santos → Lagos', 24, 22, 4, 'None'],
          ['S-406', 'Santos → Dubai', 55, 52, 2, 'Customs hold'],
          ['S-404', 'Demurrage per day (EUR)', 4800, 4800, null, 'Tariff tier 2'],
          ['RTM-HUB', 'Berth utilisation (%)', 72, 88, null, 'Berths 3 and 4']
        ]
      },
      supporting: {
        caption: 'Source records behind the corridor ledger.',
        columns: SUP_COLS,
        rows: [
          ['BL-88401', 'S-401', 'Bill of lading', '2026-12-13T08:15+01:00', '18 x 40 ft containers, 412 t, electronics.'],
          ['BL-88402', 'S-402', 'Bill of lading', '2026-12-13T09:40+01:00', '12 x 40 ft containers, 276 t, machinery parts.'],
          ['BL-88403', 'S-403', 'Bill of lading', '2026-12-13T10:05+01:00', '22 x 40 ft containers, 530 t, mining spares.'],
          ['AIS-3391', 'S-403', 'AIS log', '2026-12-14T13:00+01:00', 'Last position fix is 31 h old; no ETA message received.'],
          ['AIS-3392', 'S-404', 'AIS log', '2026-12-14T11:20+01:00', 'Vessel waiting at anchorage 9 km from quay.'],
          ['BRT-0412', 'RTM-HUB', 'Berth schedule', '2026-12-14T07:00+01:00', 'Berth 3 released 2026-12-15T06:00+01:00.'],
          ['CUS-7720', 'S-406', 'Customs hold', '2026-12-14T10:30+01:00', 'Certificate of origin mismatch; broker resubmitting.'],
          ['DEM-2204', 'S-404', 'Demurrage invoice', '2026-12-14T12:00+01:00', 'EUR 4,800 per day, 2 days accrued, EUR 9,600.'],
          ['CAR-5510', 'S-405', 'Carrier advice', '2026-12-14T09:10+01:00', 'ETA revised 2 h earlier due to tailwind.']
        ]
      },
      history: {
        caption: 'Prior corridor cases.',
        columns: HIS_COLS,
        rows: [
          ['C-2101', 'S-403', '2026-09-18', 'Held ETA blank for 2 days; carrier confirmed late.', 'Do not estimate a missing ETA. Ask the carrier.'],
          ['C-2102', 'S-404', '2026-10-02', 'Paid EUR 14,400 demurrage.', 'Pre-book a berth when slack is below 0.'],
          ['C-2103', 'S-406', '2026-10-21', 'Customs hold cleared in 9 h.', 'Resubmit documents the same day.'],
          ['C-2104', 'S-401', '2026-11-05', 'Rerouted via Suez, saved 2 days.', 'Compare reroute cost to demurrage first.'],
          ['C-2105', 'RTM-HUB', '2026-11-19', 'Berth conflict delayed 3 vessels.', 'Stagger arrivals across berths.'],
          ['C-2106', 'S-402', '2026-12-01', 'Early arrival left cargo on quay 20 h.', 'Align trucking with the revised ETA.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'S-403 has no ETA. Operational re-plans are blocked until a carrier ETA is received; only verification is allowed.',
      owners: ['VP Supply Chain', 'Hub Operations Manager', 'Customs Broker Lead'],
      presets: [
        { id: 'replan-berth', label: 'Re-plan Rotterdam berth window', kind: 'operational', allowUnknown: false, entities: ['S-404', 'RTM-HUB', 'S-403'], defaultNote: 'Move S-404 to the 2026-12-15T06:00+01:00 berth window.' },
        { id: 'expedite-customs', label: 'Expedite customs for S-406', kind: 'operational', allowUnknown: false, entities: ['S-406', 'RTM-HUB'], defaultNote: 'Broker to resubmit origin certificate today.' },
        { id: 'notify-customers', label: 'Notify affected customers', kind: 'commercial', allowUnknown: false, entities: ['S-401', 'S-402', 'S-404', 'S-405'], defaultNote: 'Send revised ETAs for S-401 and S-404 only.' },
        { id: 'request-eta', label: 'Request carrier ETA for S-403', kind: 'verification', allowUnknown: true, entities: ['S-403', 'RTM-HUB'], defaultNote: 'Ask the carrier for a confirmed ETA and last port call.' }
      ]
    }
  },

  '07': {
    id: '07',
    persona: 'Head of AI Risk',
    mission: 'Separate pooled grade-mix shift on Sorter v3 from real within-grade drift on Yield v5, and block Vision v2 promotion while 20% of inspection outcomes are still awaiting labels.',
    stageLabels: ['1 · Fleet health', '2 · Mix shift vs drift', '3 · Label maturity', '4 · Champion decision'],
    defaultEntity: 'SRT-V3',
    entities: [
      e('SRT-V3', ['Sorter v3', 'sorter pooled'], 'Sorter v3 (All grades)', 'warn', 'TVD 0.30 · Mix shift', 'Pooled TVD reads 0.30 because inbound lot mix moved from Grade A to Grade B; within-grade TVD stays 0.02 and 0.04.'),
      e('SRT-V3-A', ['Sorter Grade A', 'Grade A'], 'Sorter v3 · Grade A slice', 'ok', 'TVD 0.02 · Mature', 'Grade A within-slice TVD is 0.02 with 100% matured inspection labels. Safe to promote within grade.'),
      e('YLD-V5', ['Yield v5', 'yield model'], 'Yield v5 (Within-grade drift)', 'alert', 'TVD 0.24 · Drift', 'True within-grade score drift across both Grade A (0.24) and Grade B (0.22) despite 96% matured labels. Needs recalibration.'),
      e('VIS-V2', ['Vision v2', 'vision inspection'], 'Vision v2 (Awaiting labels)', 'unknown', 'Coverage 72% · Hold', 'Only 72% of optical defect labels have matured against the 80% promotion gate; awaiting-label items are never counted as errors.', true),
      e('LBL-QA', ['Label audit queue', 'delayed labels'], 'Optical QA label queue', 'warn', '28% pending', 'Lab verification queue holds 28% of Vision v2 frames awaiting destructive confirmation.')
    ],
    chart: {
      archetype: 'bars',
      title: 'Label maturity coverage by production ML variant',
      subtitle: 'Share of inspection outcomes with verified ground-truth labels. Promotion requires at least 80%.',
      unit: '% matured',
      target: { value: 80, label: '80% maturity gate' },
      items: [
        { entityId: 'SRT-V3', label: 'Sorter v3 (pooled)', baseline: 80, actual: 95, display: '95%', status: 'ok' },
        { entityId: 'SRT-V3-A', label: 'Sorter v3 · Grade A', baseline: 80, actual: 100, display: '100%', status: 'ok' },
        { entityId: 'YLD-V5', label: 'Yield v5', baseline: 80, actual: 96, display: '96% (drifted)', status: 'alert' },
        { entityId: 'VIS-V2', label: 'Vision v2', baseline: 80, actual: 72, display: '72% (< 80% gate)', status: 'unknown' },
        { entityId: 'LBL-QA', label: 'QA label backlog', baseline: 80, actual: null, display: 'Unknown (awaiting lab)', status: 'unknown' }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Production ML drift and label-maturity ledger. Pooled TVD is separated from within-grade TVD.',
        columns: ['Variant', 'Pooled TVD', 'Within-grade TVD', 'Label coverage (%)', 'Gate (80%)', 'Verdict'],
        rows: [
          ['SRT-V3', 0.30, 0.03, 95, 'Pass', 'Hold pooled · Reweight grade mix'],
          ['SRT-V3-A', 0.02, 0.02, 100, 'Pass', 'Promote within Grade A / B'],
          ['YLD-V5', 0.23, 0.24, 96, 'Pass', 'Recalibrate within-grade drift'],
          ['VIS-V2', 0.16, null, 72, 'Fail', 'Insufficient coverage (< 80%)'],
          ['LBL-QA', null, null, null, 'Unknown', 'Awaiting lab ground truth']
        ]
      },
      supporting: {
        caption: 'Model cards, stratified TVD splits and QA label-lag logs.',
        columns: SUP_COLS,
        rows: [
          ['MC-SRT-03', 'SRT-V3', 'Model card', '2026-12-01T10:00+01:00', 'Sorter v3 optical classifier, stratified across Grade A and Grade B feedstock.'],
          ['TVD-SRT-1214', 'SRT-V3-A', 'Stratified TVD audit', '2026-12-14T06:30+01:00', 'Pooled TVD 0.30 collapses to 0.02 (Grade A) and 0.04 (Grade B) once lot mix is held constant.'],
          ['TVD-YLD-1214', 'YLD-V5', 'Stratified TVD audit', '2026-12-14T06:35+01:00', 'Yield v5 drifts inside both grades (0.24 and 0.22) after upstream moisture change.'],
          ['LLA-VIS-02', 'VIS-V2', 'Label-lag audit', '2026-12-14T08:00+01:00', '72% of frames verified; 28% awaiting QA bench confirmation and excluded from error rate.'],
          ['QA-BENCH-09', 'LBL-QA', 'QA lab backlog', '2026-12-14T09:15+01:00', 'Batch of 140 retained samples scheduled for metallography review by 2026-12-16.']
        ]
      },
      history: {
        caption: 'Prior model governance and promotion reviews.',
        columns: HIS_COLS,
        rows: [
          ['ML-301', 'SRT-V3', '2026-05-22', 'Retrained unnecessarily on supplier grade-mix shift.', 'Stratify by grade before triggering retraining.'],
          ['ML-302', 'YLD-V5', '2026-07-08', 'Within-grade drift left uncalibrated for two weeks.', 'Recalibrate when within-grade TVD crosses 0.20.'],
          ['ML-303', 'VIS-V2', '2026-09-30', 'Unlabelled frames treated as pass inflated precision.', 'Never count awaiting-label items as pass or error.'],
          ['ML-304', 'LBL-QA', '2026-11-12', 'Expedited QA bench cleared promotion gate in 36 h.', 'Verify pending labels before challenger sign-off.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'Variants below 80% label coverage (Vision v2) block operational promotion; only label verification is permitted.',
      owners: ['Head of AI Risk', 'Model Validation Lead', 'Plant Quality Lead'],
      presets: [
        { id: 'promote-sorter-grade', label: 'Promote Sorter v3 with grade-stratified priors', kind: 'operational', allowUnknown: false, entities: ['SRT-V3', 'SRT-V3-A', 'VIS-V2'], defaultNote: 'Reweight prior mix for Grade A and Grade B without retraining.' },
        { id: 'recalibrate-yield', label: 'Schedule Yield v5 within-grade recalibration', kind: 'operational', allowUnknown: false, entities: ['YLD-V5'], defaultNote: 'Recalibrate Grade A and Grade B moisture curves on verified labels.' },
        { id: 'expedite-vision-labels', label: 'Expedite QA ground-truth labels for Vision v2', kind: 'verification', allowUnknown: true, entities: ['VIS-V2', 'LBL-QA'], defaultNote: 'Clear QA bench backlog to lift Vision v2 coverage above 80%.' }
      ]
    }
  },

  '10': {
    id: '10',
    persona: 'Chief Operating Officer',
    mission: 'Reconcile 83 staffed beds minus 6 blocked into 77 usable beds at 08:00 (64 occupied, 83.1%), and withhold campus-wide occupancy at 09:00 while North ward census is silent.',
    stageLabels: ['1 · Ward census', '2 · Staffed vs usable', '3 · Silent feed gate', '4 · Flow decision'],
    defaultEntity: 'W-NORTH',
    entities: [
      e('W-NORTH', ['North ward', 'North'], 'North Ward (09:00 census silent)', 'unknown', 'Missing census at 09:00', 'Reported 22 staffed, 2 blocked, 20 usable, 17 occupied at 08:00; census interface silent at 09:00, blocking campus-wide roll-up.', true),
      e('W-SOUTH', ['South ward', 'South'], 'South Ward', 'warn', '18 / 21 usable', '23 staffed, 2 blocked for isolation, 21 usable, 18 occupied (85.7%) across both cuts.'),
      e('W-EAST', ['East ward', 'East'], 'East Ward', 'ok', '14 / 18 usable', '19 staffed, 1 blocked for terminal clean, 18 usable, 14 occupied (77.8%) with 4 usable beds free.'),
      e('W-WEST', ['West ward', 'West'], 'West Ward', 'alert', '15 / 18 usable', '19 staffed, 1 blocked, 18 usable, 15 occupied (83.3%) with surgical admissions queued.'),
      e('ED-FLOW', ['ED', 'Emergency boarding'], 'ED Admissions Queue', 'alert', '6 awaiting bed', 'Six admitted patients awaiting transfer onto East and South usable beds.')
    ],
    chart: {
      archetype: 'waterfall',
      title: '08:00 campus bed waterfall: Staffed → Blocked → Usable → Occupied',
      subtitle: 'Complete 4-ward 08:00 snapshot (83 staffed, 6 blocked, 77 usable, 64 occupied = 83.1%). Physical bed count is not in snapshot and never invented; 09:00 campus total is withheld.',
      unit: 'beds',
      items: [
        { entityId: 'W-SOUTH', label: 'Staffed beds (08:00)', delta: 83, cumulative: 83, kind: 'start', display: '83' },
        { entityId: 'W-SOUTH', label: 'Blocked (isolation / clean)', delta: -6, cumulative: 77, kind: 'neg', display: '−6' },
        { entityId: 'W-EAST', label: 'Usable beds', delta: 0, cumulative: 77, kind: 'total', display: '77' },
        { entityId: 'W-WEST', label: 'Occupied beds', delta: -64, cumulative: 13, kind: 'neg', display: '−64' },
        { entityId: 'ED-FLOW', label: 'Free usable beds (08:00)', delta: 0, cumulative: 13, kind: 'total', display: '13 free' }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Ward census ledger across 08:00 and 09:00 cuts. Physical count is Unknown (absent from snapshot); North is silent at 09:00.',
        columns: ['Ward · Cut', 'Physical', 'Staffed', 'Blocked', 'Usable', 'Occupied'],
        rows: [
          ['W-NORTH · 08:00', null, 22, 2, 20, 17],
          ['W-SOUTH · 08:00', null, 23, 2, 21, 18],
          ['W-EAST · 08:00', null, 19, 1, 18, 14],
          ['W-WEST · 08:00', null, 19, 1, 18, 15],
          ['Campus · 08:00 (4/4 wards)', null, 83, 6, 77, 64],
          ['W-NORTH · 09:00 (silent)', null, null, null, null, null],
          ['Campus · 09:00 (withheld 3/4)', null, null, null, null, null]
        ]
      },
      supporting: {
        caption: 'Shift rosters, isolation holds and HL7 ADT census logs.',
        columns: SUP_COLS,
        rows: [
          ['ADT-0800-ALL', 'W-EAST', 'HL7 census cut', '2026-12-14T08:00+01:00', '4 of 4 wards reported: 83 staffed, 6 blocked, 77 usable, 64 occupied (83.1%).'],
          ['ADT-0900-GAP', 'W-NORTH', 'Census feed alert', '2026-12-14T09:00+01:00', 'North ward HL7 feed silent at 09:00; campus availability blocked (3 of 4 wards reporting).'],
          ['ISO-SOUTH-02', 'W-SOUTH', 'Isolation hold', '2026-12-14T07:15+01:00', '2 staffed beds held for droplet isolation cohort on South ward.'],
          ['CLN-EAST-01', 'W-EAST', 'Terminal clean', '2026-12-14T08:20+01:00', '1 bed in terminal clean on East ward; 4 usable beds ready for ED transfers.'],
          ['EDB-0845', 'ED-FLOW', 'ED boarding list', '2026-12-14T08:45+01:00', '6 patients ready for ward placement once usable bed assignment is confirmed.']
        ]
      },
      history: {
        caption: 'Prior bed-management governance reviews.',
        columns: HIS_COLS,
        rows: [
          ['HC-501', 'W-NORTH', '2026-11-09', 'Silent ward interface treated as zero occupied inflated free beds.', 'Block campus roll-up whenever any ward census is missing.'],
          ['HC-502', 'W-SOUTH', '2026-11-21', 'Physical bed baseline invented as 100 in slide pack.', 'Report Unknown when physical bed count is absent from snapshot.'],
          ['HC-503', 'W-EAST', '2026-12-02', 'Transfers routed to usable beds cut ED wait by 1.8 h.', 'Allocate against usable beds, never staffed or physical.'],
          ['HC-504', 'ED-FLOW', '2026-12-09', 'Morning discharge huddle freed 4 beds before 11:00.', 'Pair ED transfers with confirmed ward census cuts.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'North ward has no 09:00 census. Operational transfers targeting North or campus-wide ratios are blocked until North census is verified.',
      owners: ['Chief Operating Officer', 'Campus Bed Manager', 'Director of Nursing'],
      presets: [
        { id: 'move-ed-east', label: 'Transfer 4 ED boarders to East Ward usable beds', kind: 'operational', allowUnknown: false, entities: ['W-EAST', 'ED-FLOW', 'W-NORTH'], defaultNote: 'Use the 4 confirmed usable beds on East Ward.' },
        { id: 'clear-south-clean', label: 'Review South and West isolation & cleaning holds', kind: 'operational', allowUnknown: false, entities: ['W-SOUTH', 'W-WEST'], defaultNote: 'Re-check 3 blocked beds after morning infection-control round.' },
        { id: 'verify-north-census', label: 'Verify North Ward 09:00 census with charge nurse', kind: 'verification', allowUnknown: true, entities: ['W-NORTH', 'ED-FLOW'], defaultNote: 'Obtain signed manual count and restore HL7 feed before restoring campus KPI.' }
      ]
    }
  },

  '11': {
    id: '11',
    persona: 'Director Sustainment',
    mission: 'Protect Day 1..4 depot stock across Linen, Gloves and Saline at commercial 100-pack scale, exposing how a 3-day slip on the Day-2 convoy (+700 per line) flips Linen from +200 to −500 units.',
    stageLabels: ['1 · Depot stock', '2 · Daily burn', '3 · Convoy delay', '4 · Resupply decision'],
    defaultEntity: 'LINEN',
    entities: [
      e('LINEN', ['Linen', 'linen bay'], 'Linen high-bay stores', 'alert', '+200 → −500 u', '1,000 opening + 700 Day-2 scheduled receipt − 1,500 4-day demand = +200 units on time, or −500 units Shortfall if excluded or delayed 3 days.'),
      e('GLOVES', ['Gloves', 'gloves bay'], 'Nitrile Gloves stores', 'ok', '+1,000 → +300 u', '1,800 opening + 700 Day-2 scheduled receipt − 1,500 4-day demand = +1,000 units on time (+300 units without receipt).'),
      e('SALINE', ['Saline', 'saline bay'], 'Sterile Saline stores', 'ok', '+800 → +100 u', '1,400 opening + 700 Day-2 scheduled receipt − 1,300 4-day demand = +800 units on time (+100 units without receipt).'),
      e('CVY-D2', ['Day-2 convoy', 'QA dock'], 'Day-2 Convoy (+2,100 u)', 'warn', '700 u / line', 'Carries 700 units each of Linen, Gloves and Saline (2,100 total). A 3-day delay pushes arrival to Day 5, outside the 4-day window.'),
      e('QA-HOLD', ['QA inspection cage', 'unconfirmed receipt'], 'Inbound QA Hold Gate', 'unknown', 'Unverified manifest', 'Unaccepted or unscheduled supplier promises have no signed QA release and cannot be booked into runway.', true)
    ],
    chart: {
      archetype: 'curve',
      title: 'Linen Day 1..4 closing balance: Day-2 convoy on time vs excluded / delayed 3 days',
      subtitle: 'Depot units across Day 1 to Day 4 against the 0-unit shortfall floor.',
      unit: 'units',
      target: { value: 0, label: '0-unit shortfall floor' },
      xLabels: ['Day 1', 'Day 2', 'Day 3', 'Day 4'],
      series: [
        { id: 's1', label: 'With +700 Day-2 receipt (on time)', tone: 'action', values: [600, 900, 500, 200] },
        { id: 's2', label: 'Receipt excluded or +3 d delayed', tone: 'comparison', dashed: true, values: [600, 200, -200, -500] }
      ],
      pins: [
        { entityId: 'LINEN', xIndex: 1, value: 900, label: 'Day-2 +700 receipt accepted' },
        { entityId: 'CVY-D2', xIndex: 2, value: -200, label: 'Day 3 shortfall (−200 u) if delayed' },
        { entityId: 'LINEN', xIndex: 3, value: -500, label: 'Day 4 −500 u shortfall' },
        { entityId: 'QA-HOLD', xIndex: 1, value: null, label: 'QA hold: unverified manifest' }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Quartermaster Day 1..4 stock ledger (commercial 100-pack depot units).',
        columns: ['Item', 'Day 1 Open', 'Day-2 Scheduled', '4-Day Demand', 'Day 4 (On Time)', 'Day 4 (Delayed / Excluded)'],
        rows: [
          ['LINEN', 1000, 700, 1500, 200, -500],
          ['GLOVES', 1800, 700, 1500, 1000, 300],
          ['SALINE', 1400, 700, 1300, 800, 100],
          ['CVY-D2 (Total)', 4200, 2100, 4300, 2000, -100],
          ['QA-HOLD', null, null, null, null, null]
        ]
      },
      supporting: {
        caption: 'Depot stock counts, Day-2 convoy manifests and QA hold records.',
        columns: SUP_COLS,
        rows: [
          ['CVY-D2-2100', 'CVY-D2', 'Convoy manifest', '2026-12-15T06:00+01:00', 'Day-2 convoy carries 700 Linen, 700 Gloves and 700 Saline packs (2,100 units total).'],
          ['STK-LIN-01', 'LINEN', 'High-bay count', '2026-12-14T07:00+01:00', '1,000 Linen units open; daily demand 400, 400, 400, 300 (1,500 over 4 days).'],
          ['STK-GLV-01', 'GLOVES', 'High-bay count', '2026-12-14T07:10+01:00', '1,800 Gloves units open; remains +300 at Day 4 even without Day-2 convoy.'],
          ['STK-SAL-01', 'SALINE', 'High-bay count', '2026-12-14T07:20+01:00', '1,400 Saline units open; remains +100 at Day 4 without Day-2 convoy.'],
          ['QA-0049', 'QA-HOLD', 'QA gate notice', '2026-12-14T11:30+01:00', 'Unscheduled broker lot lacks batch certificate; held outside bookable runway.']
        ]
      },
      history: {
        caption: 'Prior depot sustainment reviews.',
        columns: HIS_COLS,
        rows: [
          ['SU-401', 'LINEN', '2026-08-12', '3-day convoy slip pushed Day-2 receipt past Day 4, causing −500 unit Linen shortfall.', 'Trigger laundry surge when convoy delay reaches 2 days.'],
          ['SU-402', 'CVY-D2', '2026-09-19', 'Southern bypass kept Day-2 convoy inside Day 3.', 'Pre-clear alternate route before Day-2 dispatch.'],
          ['SU-403', 'GLOVES', '2026-10-30', 'Gloves buffer absorbed 2-day delay without airlift.', 'Prioritise expedite spend on shortfall lines only.'],
          ['SU-404', 'QA-HOLD', '2026-11-18', 'Uncertified stock counted early failed QA inspection.', 'Never count QA-held stock before signed release.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'No operational ERP writeback occurs. Unverified QA-HOLD lots cannot be released into stock; only QA verification is allowed.',
      owners: ['Director Sustainment', 'Quartermaster Depot Lead', 'Convoy Operations Officer'],
      presets: [
        { id: 'expedite-linen-laundry', label: 'Stage 500-unit Linen surge turn & priority bay release', kind: 'operational', allowUnknown: false, entities: ['LINEN', 'CVY-D2', 'QA-HOLD'], defaultNote: 'Cover the −500 unit Day-4 Linen exposure if the Day-2 convoy slips.' },
        { id: 'reroute-day2-convoy', label: 'Reroute Day-2 convoy (+2,100 u) to hold Day-3 arrival', kind: 'operational', allowUnknown: false, entities: ['CVY-D2', 'GLOVES', 'SALINE'], defaultNote: 'Keep the +700/line delivery inside the 4-day projection window.' },
        { id: 'verify-qa-manifest', label: 'Verify QA certificate on held inbound lot', kind: 'verification', allowUnknown: true, entities: ['QA-HOLD', 'CVY-D2', 'LINEN'], defaultNote: 'Inspect batch paperwork at the QA dock before counting any held units.' }
      ]
    }
  },

  '13': {
    id: '13',
    persona: 'Municipal Audit Steward',
    mission: 'Reconcile civic service status at the 09:30 and 10:30 recorded-time cuts, show how Notice N21 v2 at 10:15 resolves Reading room to Open, and keep Archives as Unknown (never closed) when zero notices exist.',
    stageLabels: ['1 · Recorded cut', '2 · Competing notices', '3 · Supersession audit', '4 · Steward finding'],
    defaultEntity: 'SVC-READ',
    entities: [
      e('SVC-LIB', ['Library', 'central library'], 'Library (Conflicting notices)', 'warn', 'Conflicting · 2 offers', 'Notice N11 (open, 200 seats) and Notice N12 (reduced, 180 seats) remain side-by-side across both 09:30 and 10:30 cuts pending steward review.'),
      e('SVC-READ', ['Reading room', 'reading hall'], 'Reading room (Resolved at 10:30)', 'ok', '09:30 Conflict → 10:30 Open', 'At 09:30, N21 v1 (closed) conflicts with N22 (open, 80 seats). At 10:15, signed N21 v2 withdraws v1 so the 10:30 cut resolves to Open.'),
      e('SVC-ARC', ['Archives', 'municipal archives'], 'Archives (No current notice)', 'unknown', 'Unknown · 0 notices', 'Zero current notices on file. Silence never implies closure; status remains Unknown across both cuts.', true),
      e('NTC-21V2', ['N21 v2', 'superseding notice'], 'Notice N21 v2 (Recorded 10:15)', 'ok', 'Withdraws N21 v1', 'Signed clerk retraction recorded at 10:15 CET; absent from the 09:30 cut and active in the 10:30 cut.')
    ],
    chart: {
      archetype: 'matrix',
      title: 'Civic service status across Recorded-Time Cuts (09:30 vs 10:30 CET)',
      subtitle: 'Bitemporal audit matrix. Competing claims stay visible; zero notices stay Unknown.',
      unit: 'reconciled state',
      colLabels: ['Cut 09:30 CET', 'Cut 10:30 CET', 'Competing Offers', 'Audit Rule'],
      rows: [
        { entityId: 'SVC-LIB', label: 'Library', cells: [{ value: 2, text: 'Conflicting (2)', tone: 'warn' }, { value: 2, text: 'Conflicting (2)', tone: 'warn' }, { value: 2, text: '200 vs 180 seats', tone: 'warn' }, { value: 1, text: 'Keep side-by-side', tone: 'warn' }] },
        { entityId: 'SVC-READ', label: 'Reading room', cells: [{ value: 2, text: 'Conflicting (2)', tone: 'warn' }, { value: 1, text: 'Open (0 conflicts)', tone: 'ok' }, { value: 0, text: 'N21 v2 withdrew v1', tone: 'ok' }, { value: 1, text: 'Supersession at 10:15', tone: 'ok' }] },
        { entityId: 'SVC-ARC', label: 'Archives', cells: [{ value: null, text: 'Unknown', tone: 'unknown' }, { value: null, text: 'Unknown', tone: 'unknown' }, { value: null, text: '0 notices', tone: 'unknown' }, { value: null, text: 'Silence ≠ closed', tone: 'unknown' }] },
        { entityId: 'NTC-21V2', label: 'Notice N21 v2', cells: [{ value: null, text: 'Not yet recorded', tone: 'unknown' }, { value: 1, text: 'Active (10:15)', tone: 'ok' }, { value: 1, text: 'Signed retraction', tone: 'ok' }, { value: 1, text: ' Immutable lineage', tone: 'ok' }] }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Civic notice bitemporal ledger. Recorded time governs which cut sees a notice; prior versions are never overwritten.',
        columns: ['Service / Notice', 'Cut 09:30 Status', 'Cut 10:30 Status', 'Offers at 09:30', 'Offers at 10:30', 'Evidence'],
        rows: [
          ['SVC-LIB', 'Conflicting', 'Conflicting', 2, 2, 'N11 (200 seats) vs N12 (180 seats)'],
          ['SVC-READ', 'Conflicting', 'Open', 2, 0, 'N21 v2 recorded 10:15 withdraws N21 v1'],
          ['SVC-ARC', null, null, 0, 0, 'Zero notices on file (Unknown, never closed)'],
          ['NTC-21V2', null, 'Recorded 10:15', null, 0, 'Supersedes N21 v1 without deleting history'],
          ['Total queued offers', '4 offers', '2 offers', 4, 2, 'Library (2) remains open at 10:30']
        ]
      },
      supporting: {
        caption: 'Signed municipal notices and clerk lineage records.',
        columns: SUP_COLS,
        rows: [
          ['N11-0810', 'SVC-LIB', 'Civic notice', '2026-12-14T08:10+01:00', 'Library main hall posted Open with 200 public study seats.'],
          ['N12-0845', 'SVC-LIB', 'Competing notice', '2026-12-14T08:45+01:00', 'Facilities notice states 180 seats due to east-gallery electrical inspection.'],
          ['N21-V1-0905', 'SVC-READ', 'Civic notice v1', '2026-12-14T09:05+01:00', 'Reading room erroneously filed Closed by relief desk clerk.'],
          ['N21-V2-1015', 'NTC-21V2', 'Superseding notice v2', '2026-12-14T10:15+01:00', 'Signed retraction withdraws N21 v1; Reading room reconciles to Open with N22 (80 seats).'],
          ['ARC-AUDIT-00', 'SVC-ARC', 'Registry check', '2026-12-14T10:20+01:00', 'No notice submitted by Municipal Archives; published status held as Unknown.']
        ]
      },
      history: {
        caption: 'Prior civic transparency and audit cases.',
        columns: HIS_COLS,
        rows: [
          ['CA-701', 'SVC-READ', '2026-06-11', '09:30 snapshot overwritten after 10:15 correction.', 'Preserve every recorded-time cut without retroactive edits.'],
          ['CA-702', 'SVC-ARC', '2026-07-23', 'Unreported archive desk auto-published as Closed.', 'Zero notices must render Unknown, never Closed.'],
          ['CA-703', 'SVC-LIB', '2026-09-16', 'Conflicting seat counts silently averaged.', 'Keep competing notices side-by-side until steward sign-off.'],
          ['CA-704', 'NTC-21V2', '2026-11-25', 'Retracted notice deleted from audit trail.', 'Append v2 supersession so 09:30 inquiries remain reproducible.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'Archives has zero notices (Unknown) and cannot be published as Open or Closed; only a clerk notice request is permitted.',
      owners: ['Municipal Audit Steward', 'City Clerk', 'Civic Operations Lead'],
      presets: [
        { id: 'publish-1030-reading', label: 'Publish 10:30 Reading room status as Open (N21 v2 lineage)', kind: 'operational', allowUnknown: false, entities: ['SVC-READ', 'NTC-21V2', 'SVC-ARC'], defaultNote: 'Cite N22 and 10:15 retraction N21 v2 while retaining 09:30 history.' },
        { id: 'adjudicate-library', label: 'Escalate Library N11 vs N12 seat-capacity conflict', kind: 'operational', allowUnknown: false, entities: ['SVC-LIB'], defaultNote: 'Hold both notices visible until Facilities confirms 180 vs 200 seats.' },
        { id: 'request-archives-notice', label: 'Request signed opening notice from Municipal Archives', kind: 'verification', allowUnknown: true, entities: ['SVC-ARC'], defaultNote: 'Keep Archives displayed as Unknown until a signed notice is recorded.' }
      ]
    }
  },

  '14': {
    id: '14',
    persona: 'Maintenance Reliability Lead',
    mission: 'Approve the equivalent bearing and seal for the pump repair, cover it from stock plus a purchase, and keep the requester and buyer roles separate.',
    stageLabels: ['1 · Fitment', '2 · Equivalence', '3 · Stock and buy', '4 · Role-separated approval'],
    defaultEntity: 'BR-351',
    entities: [
      e('P-04', ['pump', 'pump 04'], 'P-04 Process pump', 'warn', 'Down for repair', 'Bearing and seal worn; repair window 2026-12-16.'),
      e('BR-350', ['original bearing'], 'BR-350 Original bearing', 'warn', '0 free', 'Original part number, 35 mm, no free stock.'),
      e('BR-351', ['equivalent bearing', '2RS'], 'BR-351 Equivalent bearing', 'ok', '2 + 2 to buy', 'Approved equivalent: 35 mm shaft, 2RS seal. 2 from stock and 2 to buy.'),
      e('BR-352', ['ZZ bearing'], 'BR-352 ZZ bearing', 'alert', 'Rejected', 'Metal shield only; does not meet the seal requirement.'),
      e('SL-120', ['mechanical seal'], 'SL-120 Mechanical seal', 'ok', '1 in stock', 'Fits P-04, 1 in stock.'),
      e('NW01', ['warehouse bin'], 'NW01 Warehouse bin', 'ok', '3 reserved · 2 free', 'Bin holds 5 bearings: 3 reserved for other work, 2 free.')
    ],
    chart: {
      archetype: 'bars',
      title: 'Need against cover by source',
      subtitle: 'Quantity of BR-351 needed for P-04 and spares, in pieces.',
      unit: 'pieces',
      target: { value: 4, label: 'Required 4 pieces' },
      items: [
        { entityId: 'BR-351', label: 'Required', baseline: null, actual: 4, display: '4', status: 'ok' },
        { entityId: 'NW01', label: 'Free stock', baseline: 4, actual: 2, display: '2', status: 'warn' },
        { entityId: 'BR-351', label: 'To buy', baseline: 0, actual: 2, display: '2', status: 'warn' },
        { entityId: 'BR-350', label: 'Original BR-350 free', baseline: 4, actual: 0, display: '0', status: 'alert' },
        { entityId: 'BR-352', label: 'BR-352 (rejected)', baseline: 4, actual: 0, display: '0 usable', status: 'alert' },
        { entityId: 'SL-120', label: 'Seal SL-120', baseline: 1, actual: 1, display: '1', status: 'ok' }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Fitment and cost ledger.',
        columns: ['Part', 'Shaft (mm)', 'Seal', 'Free stock', 'To buy', 'Net cost (EUR)'],
        rows: [
          ['BR-350', 35, '2RS', 0, 4, 192.0],
          ['BR-351', 35, '2RS', 2, 2, 96.0],
          ['BR-352', 35, 'ZZ', 0, 0, null],
          ['SL-120', 40, 'Mechanical', 1, 0, 0.0],
          ['Unit price BR-351', null, null, null, null, 48.0],
          ['Stock value used', null, null, 2, null, 96.0],
          ['Purchase value', null, null, null, 2, 96.0],
          ['Net after stock credit', null, null, null, null, 96.0]
        ]
      },
      supporting: {
        caption: 'Bills of materials and vendor terms.',
        columns: SUP_COLS,
        rows: [
          ['BOM-P04', 'P-04', 'Pump BOM', '2026-12-10T09:00+01:00', 'Drive end bearing 35 mm, 2RS, qty 2 per repair kit.'],
          ['EQ-0350', 'BR-350', 'Equivalence rule', '2026-12-10T09:20+01:00', 'BR-350 may be replaced by BR-351 when shaft 35 mm and 2RS.'],
          ['EQ-0352', 'BR-352', 'Equivalence rule', '2026-12-10T09:25+01:00', 'ZZ shield is not equivalent for a wet duty.'],
          ['STK-NW01', 'NW01', 'Bin count', '2026-12-14T07:30+01:00', '5 bearings: 3 reserved, 2 free.'],
          ['VT-2210', 'BR-351', 'Vendor tier contract', '2026-11-01T08:00+01:00', 'EUR 48.00 each for 1 to 9 pieces, 3 day lead time.'],
          ['VT-2211', 'BR-351', 'Vendor tier contract', '2026-11-01T08:00+01:00', 'EUR 44.00 each for 10 or more pieces.'],
          ['REQ-5041', 'P-04', 'Requisition', '2026-12-14T10:10+01:00', 'Raised by planner for 4 x BR-351.'],
          ['WO-7782', 'P-04', 'Work order', '2026-12-14T10:15+01:00', 'Repair planned 2026-12-16T08:00+01:00.'],
          ['SL-BOM', 'SL-120', 'Seal data', '2026-12-10T09:40+01:00', 'Mechanical seal, 40 mm shaft, 1 in stock.']
        ]
      },
      history: {
        caption: 'Prior fitment cases.',
        columns: HIS_COLS,
        rows: [
          ['FT-601', 'BR-352', '2026-05-14', 'ZZ bearing failed in 3 weeks.', 'Wet duty needs a contact seal.'],
          ['FT-602', 'BR-351', '2026-06-30', 'Equivalent fitted, ran 9 months.', 'Equivalence rule is safe on this pump.'],
          ['FT-603', 'NW01', '2026-08-02', 'Reserved stock used by mistake.', 'Count only free stock.'],
          ['FT-604', 'P-04', '2026-09-12', 'Delay of 2 days awaiting parts.', 'Buy early when stock is short.'],
          ['FT-605', 'BR-350', '2026-10-05', 'Original discontinued.', 'Record approved equivalents.'],
          ['FT-606', 'SL-120', '2026-11-17', 'Seal fitted with wrong shaft size.', 'Check shaft before issue.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'The requester cannot approve their own sourcing proposal, and BR-351 dynamic load rating remains Unknown until engineering verification.',
      owners: ['Maintenance Reliability Lead', 'Requester (Planner)', 'Buyer (Procurement)'],
      presets: [
        { id: 'issue-stock', label: 'Reserve 2 free BR-351 bearings from bin NW01', kind: 'operational', allowUnknown: false, entities: ['BR-351', 'NW01', 'P-04'], defaultNote: 'Reserve the 2 unallocated bearings in NW01 while holding 3 existing reservations.' },
        { id: 'buy-two', label: 'Stage dry-run buyer approval for 2 BR-351 (EUR 96.00)', kind: 'commercial', allowUnknown: false, entities: ['BR-351', 'BR-350', 'P-04'], defaultNote: 'Role-separated buyer review for EUR 96.00 net after stock credit.' },
        { id: 'reject-zz', label: 'Keep BR-352 (ZZ shield) blocked from wet-duty pump P-04', kind: 'operational', allowUnknown: false, entities: ['BR-352', 'SL-120'], defaultNote: 'ZZ shield fails washdown seal spec; keep SL-120 paired with 2RS only.' },
        { id: 'inspect-fit', label: 'Verify BR-351 dynamic load certificate & shaft fit', kind: 'verification', allowUnknown: true, entities: ['BR-351', 'BR-352', 'SL-120', 'P-04'], defaultNote: 'Confirm vendor load-rating sheet and 35 mm bore before maintenance sign-off.' }
      ]
    }
  },

  '15': {
    id: '15',
    persona: 'Production Lead',
    mission: 'Reconcile 776 verified good units across Hours 1..8 against the 100 u/h takt target, keep stale Hour 9 as Unknown (never zero), and hand over open cards P-12, K-104 and Q-17 inside WIP caps.',
    stageLabels: ['1 · Hourly output', '2 · WIP cap check', '3 · Stale hour gate', '4 · Shift handover'],
    defaultEntity: 'K-104',
    entities: [
      e('L-04', ['finishing line', 'line 04'], 'Finishing Line 04 (776 good u)', 'warn', '776 u · 8/9 hours', 'Verified good output across Hours 1..8 totals 776 units against 800 planned (−24 u); Hour 9 counter is stale.'),
      e('K-104', ['kanban card', 'tray card'], 'K-104 Replenishment card', 'warn', 'Blocked at infeed', 'Tray replenishment card K-104 is held at the infeed cap; releasing it frees finishing starved minutes.'),
      e('P-12', ['production card', 'order P-12'], 'P-12 Production order card', 'ok', 'Active · WIP cap 3/3', 'Active production card on Line 04; lane WIP sits at cap 3 of 3 so a card must clear before pulling another.'),
      e('H-09', ['Hour 9', 'stale hour'], 'Hour 9 counter (feed stale)', 'unknown', 'Unknown · heartbeat lost', 'PLC counter heartbeat missed for Hour 9. Output is held as Unknown and excluded from shift averages, never logged as 0.', true),
      e('Q-17', ['quality hold'], 'Q-17 Quality containment card', 'warn', 'Open · Shift B', '12 painted housings held for surface check; carried explicitly in Shift A → Shift B handover.'),
      e('SH-B', ['shift B', 'handover'], 'Shift A → Shift B handover', 'ok', 'Sealed log ready', 'Handover note covers P-12, K-104, Q-17 and the stale Hour 9 counter check.')
    ],
    chart: {
      archetype: 'curve',
      title: 'Hourly good output against 100 u/h takt target (Hours 1..9)',
      subtitle: 'Verified units per shift hour (total 776 good units across Hours 1..8). Hour 9 is Unknown while the counter feed is stale.',
      unit: 'units / h',
      target: { value: 100, label: 'Hourly target 100 u' },
      xLabels: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H8', 'H9'],
      series: [
        { id: 's1', label: 'Verified good units', tone: 'action', values: [96, 100, 92, 98, 101, 95, 99, 95, null] },
        { id: 's2', label: 'Takt target (100 u/h)', tone: 'comparison', dashed: true, values: [100, 100, 100, 100, 100, 100, 100, 100, 100] }
      ],
      pins: [
        { entityId: 'K-104', xIndex: 2, value: 92, label: 'H3 dip (92 u): K-104 tray starve' },
        { entityId: 'P-12', xIndex: 4, value: 101, label: 'H5 recovery (101 u)' },
        { entityId: 'L-04', xIndex: 7, value: 95, label: 'H8 cumulative 776 u' },
        { entityId: 'H-09', xIndex: 8, value: null, label: 'H9 Unknown (stale PLC)' }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Shift hourly output ledger. Hatched cells mark stale PLC telemetry (Unknown, never 0).',
        columns: ['Shift Hour', 'Target (u)', 'Verified Good (u)', 'Cumulative (u)', 'Feed', 'Board Note'],
        rows: [
          ['H1', 100, 96, 96, 'Verified', 'Startup check'],
          ['H2', 100, 100, 196, 'Verified', 'On takt'],
          ['H3', 100, 92, 288, 'Verified', 'K-104 infeed starve (−8 u)'],
          ['H4', 100, 98, 386, 'Verified', 'P-12 running at WIP cap'],
          ['H5', 100, 101, 487, 'Verified', 'Steady run'],
          ['H6..H8 (3 h)', 300, 289, 776, 'Verified', '95 + 99 + 95 u; Q-17 hold opened'],
          ['H9', 100, null, null, 'Stale', 'Unknown (heartbeat missing)']
        ]
      },
      supporting: {
        caption: 'Kanban cards, PLC counter status and sealed shift handover notes.',
        columns: SUP_COLS,
        rows: [
          ['K-104', 'K-104', 'Kanban replenishment card', '2026-12-14T09:00+01:00', 'Infeed tray replenishment blocked; caused 8-unit dip in Hour 3.'],
          ['P-12', 'P-12', 'Production kanban card', '2026-12-14T06:00+01:00', 'Active lot card in lane at 3/3 WIP cap; sealed board blocks over-pull.'],
          ['Q-17', 'Q-17', 'Quality containment card', '2026-12-14T11:30+01:00', '12 units held for paint inspection; assigned to Shift B quality lead.'],
          ['PLC-H09', 'H-09', 'Counter heartbeat alert', '2026-12-14T14:00+01:00', 'Hour 9 optical counter silent; shift total held at 776 verified units (8 hours).'],
          ['HND-104', 'SH-B', 'Shift handover packet', '2026-12-14T14:05+01:00', 'Carries P-12, K-104, Q-17 and PLC-H09 verification action to Shift B.']
        ]
      },
      history: {
        caption: 'Prior shopfloor board and handover reviews.',
        columns: HIS_COLS,
        rows: [
          ['SF-801', 'K-104', '2026-09-08', 'Bypassing WIP cap flooded finishing lane.', 'Clear blocked replenishment card before pulling new WIP.'],
          ['SF-802', 'H-09', '2026-10-01', 'Silent hour logged as 0 units distorted OEE.', 'Hold missing counter hours as Unknown until PLC readback.'],
          ['SF-803', 'Q-17', '2026-11-03', 'Quality hold omitted from shift handover.', 'Require explicit owner on every open containment card.'],
          ['SF-804', 'SH-B', '2026-12-04', 'Structured card handover cut startup delay by 18 min.', 'Seal handover log with card IDs and open checks.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'Hour 9 output is Unknown. Shift-close OEE claims are blocked until the PLC counter is verified; kanban handover and counter checks remain open.',
      owners: ['Production Lead', 'Shift A Supervisor', 'Shift B Supervisor'],
      presets: [
        { id: 'release-k104', label: 'Unblock replenishment card K-104 within WIP cap', kind: 'operational', allowUnknown: false, entities: ['K-104', 'P-12', 'L-04', 'H-09'], defaultNote: 'Refill infeed tray without breaching the 3-card WIP limit.' },
        { id: 'send-handover', label: 'Log Shift A → Shift B handover (P-12, K-104, Q-17)', kind: 'operational', allowUnknown: false, entities: ['SH-B', 'Q-17', 'P-12', 'K-104'], defaultNote: 'Record 776 verified units (Hours 1..8) plus open containment Q-17.' },
        { id: 'check-counter', label: 'Verify Hour 9 PLC counter register before closing shift', kind: 'verification', allowUnknown: true, entities: ['H-09', 'L-04', 'SH-B'], defaultNote: 'Read local PLC register and backfill Hour 9 once verified.' }
      ]
    }
  }
});
