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
        { id: 'replan-berth', label: 'Re-plan Rotterdam berth window', kind: 'operational', allowUnknown: false, defaultNote: 'Move S-404 to the 2026-12-15T06:00+01:00 berth window.' },
        { id: 'expedite-customs', label: 'Expedite customs for S-406', kind: 'operational', allowUnknown: false, defaultNote: 'Broker to resubmit origin certificate today.' },
        { id: 'notify-customers', label: 'Notify affected customers', kind: 'commercial', allowUnknown: false, defaultNote: 'Send revised ETAs for S-401 and S-404 only.' },
        { id: 'request-eta', label: 'Request carrier ETA for S-403', kind: 'verification', allowUnknown: true, defaultNote: 'Ask the carrier for a confirmed ETA and last port call.' }
      ]
    }
  },

  '07': {
    id: '07',
    persona: 'Head of AI Risk',
    mission: 'Separate real population mix shift from within-grade drift in the credit and risk model fleet, and promote a challenger only once outcome labels are mature enough.',
    stageLabels: ['1 · Fleet health', '2 · Drift split', '3 · Label maturity', '4 · Champion decision'],
    defaultEntity: 'CR-PD-02',
    entities: [
      e('CR-PD-01', ['PD retail', 'champion'], 'CR-PD-01 Retail PD champion', 'ok', 'PSI 0.04', 'Stable. Two-bin PSI shows no mix shift; label maturity 92%.'),
      e('CR-PD-02', ['PD retail challenger', 'challenger'], 'CR-PD-02 Retail PD challenger', 'warn', 'Label 64%', 'Better ranking in shadow, but only 64% of outcomes are matured. Below the 80% gate.'),
      e('CR-LGD-01', ['LGD secured'], 'CR-LGD-01 Secured LGD', 'warn', 'Mix shift', 'PSI 0.19 from a shift in grade mix, not from within-grade drift.'),
      e('CR-EAD-01', ['EAD cards'], 'CR-EAD-01 Card EAD', 'alert', 'Drift', 'Within-grade drift in grades C and D; mix is stable. Recalibrate.'),
      e('RK-FRD-01', ['fraud score'], 'RK-FRD-01 Fraud score', 'ok', 'PSI 0.06', 'Stable across both bins.'),
      e('RK-AML-01', ['AML alert'], 'RK-AML-01 AML alert ranker', 'unknown', 'Labels pending', 'Investigator outcomes arrive 90 days late; maturity cannot be measured yet.', true)
    ],
    chart: {
      archetype: 'bars',
      title: 'Label maturity by model',
      subtitle: 'Share of delayed outcomes observed. Promotion needs 80% or more.',
      unit: '% matured',
      target: { value: 80, label: '80% maturity gate' },
      items: [
        { entityId: 'CR-PD-01', label: 'CR-PD-01 champion', baseline: 90, actual: 92, display: '92%', status: 'ok' },
        { entityId: 'CR-PD-02', label: 'CR-PD-02 challenger', baseline: 80, actual: 64, display: '64%', status: 'warn' },
        { entityId: 'CR-LGD-01', label: 'CR-LGD-01', baseline: 80, actual: 83, display: '83%', status: 'ok' },
        { entityId: 'CR-EAD-01', label: 'CR-EAD-01', baseline: 80, actual: 78, display: '78%', status: 'warn' },
        { entityId: 'RK-FRD-01', label: 'RK-FRD-01', baseline: 80, actual: 95, display: '95%', status: 'ok' },
        { entityId: 'RK-AML-01', label: 'RK-AML-01', baseline: 80, actual: null, display: 'Unknown', status: 'unknown' }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Drift ledger. Mix shift is the two-bin PSI; within-grade drift is the residual.',
        columns: ['Model', 'Mix-shift PSI', 'Within-grade drift', 'Label maturity (%)', 'Gate (80%)', 'Role'],
        rows: [
          ['CR-PD-01', 0.04, 0.02, 92, 'Pass', 'Champion'],
          ['CR-PD-02', 0.05, 0.03, 64, 'Fail', 'Challenger'],
          ['CR-LGD-01', 0.19, 0.03, 83, 'Pass', 'Champion'],
          ['CR-EAD-01', 0.04, 0.17, 78, 'Fail', 'Champion'],
          ['RK-FRD-01', 0.06, 0.02, 95, 'Pass', 'Champion'],
          ['RK-AML-01', 0.07, null, null, 'Unknown', 'Champion'],
          ['CR-PD-02', 0.05, 0.03, 71, 'Fail', 'Projected 2027-01-15'],
          ['CR-PD-02', 0.05, 0.03, 80, 'Pass', 'Projected 2027-02-12']
        ]
      },
      supporting: {
        caption: 'Model cards, audits and monitoring records.',
        columns: SUP_COLS,
        rows: [
          ['MC-PD-01', 'CR-PD-01', 'Model card', '2026-11-30T10:00+01:00', 'Logistic scorecard v4, trained on 2023-2025 vintages.'],
          ['MC-PD-02', 'CR-PD-02', 'Model card', '2026-12-02T11:30+01:00', 'Gradient boosted challenger, 38 features, monotone constraints.'],
          ['LLA-1207', 'CR-PD-02', 'Label-lag audit', '2026-12-07T09:00+01:00', 'Median default observation lag 11 months; 64% matured.'],
          ['PSI-1214', 'CR-LGD-01', 'PSI report', '2026-12-14T06:30+01:00', 'Grade mix moved 6 points toward grade D; PSI 0.19.'],
          ['PSI-1215', 'CR-EAD-01', 'PSI report', '2026-12-14T06:35+01:00', 'Mix stable, within-grade utilisation up 9 points in C and D.'],
          ['VAL-0991', 'CR-PD-01', 'Validation memo', '2026-10-15T14:00+01:00', 'Independent validation passed; Gini 0.62.'],
          ['LLA-1208', 'RK-AML-01', 'Label-lag audit', '2026-12-08T09:20+01:00', 'Investigation outcomes arrive after 90 days; no maturity estimate.'],
          ['CH-0031', 'CR-PD-02', 'Challenger plan', '2026-12-09T15:00+01:00', 'Shadow run 2026-10-01 to 2026-12-31, 41,200 accounts.'],
          ['INC-0442', 'RK-FRD-01', 'Monitoring note', '2026-12-12T08:10+01:00', 'Alert thresholds unchanged since 2026-09-01.']
        ]
      },
      history: {
        caption: 'Prior promotion and drift cases.',
        columns: HIS_COLS,
        rows: [
          ['MR-301', 'CR-PD-01', '2026-03-10', 'Promoted at 85% maturity, stable.', 'The 80% gate protected against early noise.'],
          ['MR-302', 'CR-LGD-01', '2026-05-22', 'Recalibrated after mix shift; no effect.', 'Mix shift needs reweighting, not retraining.'],
          ['MR-303', 'CR-EAD-01', '2026-07-08', 'Drift ignored for one quarter.', 'Within-grade drift needs recalibration.'],
          ['MR-304', 'RK-FRD-01', '2026-08-19', 'Threshold tuned, alerts down 12%.', 'Check label lag before tuning.'],
          ['MR-305', 'CR-PD-02', '2026-09-30', 'Early promotion request declined at 52%.', 'Wait for the maturity gate.'],
          ['MR-306', 'RK-AML-01', '2026-11-12', 'Proxy labels rejected by audit.', 'Do not substitute proxy labels.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'A challenger cannot be promoted below 80% label maturity. Models with unknown maturity only allow a verification action.',
      owners: ['Head of AI Risk', 'Model Validation Lead', 'Credit Risk Owner'],
      presets: [
        { id: 'promote-challenger', label: 'Promote challenger CR-PD-02', kind: 'operational', allowUnknown: false, defaultNote: 'Promote only when maturity is at least 80%.' },
        { id: 'recalibrate', label: 'Recalibrate CR-EAD-01', kind: 'operational', allowUnknown: false, defaultNote: 'Recalibrate grades C and D.' },
        { id: 'reweight-mix', label: 'Reweight CR-LGD-01 for mix shift', kind: 'operational', allowUnknown: false, defaultNote: 'Reweight to the current grade mix.' },
        { id: 'audit-labels', label: 'Audit label feed for RK-AML-01', kind: 'verification', allowUnknown: true, defaultNote: 'Request outcome feed status from investigations.' }
      ]
    }
  },

  '10': {
    id: '10',
    persona: 'Chief Operating Officer',
    mission: 'Turn the physical bed count into usable beds ward by ward, and reduce ED boarding without trusting wards whose census is incomplete.',
    stageLabels: ['1 · Census', '2 · Staffing and blocks', '3 · ED boarding', '4 · Flow decision'],
    defaultEntity: 'ED',
    entities: [
      e('ED', ['emergency', 'boarding'], 'Emergency Department', 'alert', '7 boarding', 'Seven patients boarding; median wait 4.6 h for a ward bed.'),
      e('W-MED', ['medical ward'], 'Medical Ward A', 'warn', '4 usable', '32 physical, 28 staffed, 6 blocked, 22 free to use after isolation holds.'),
      e('W-SURG', ['surgical ward'], 'Surgical Ward B', 'ok', '9 usable', '28 physical, 28 staffed, 2 blocked.'),
      e('W-ICU', ['intensive care'], 'Intensive Care', 'warn', '1 usable', '12 physical, 10 staffed, 1 blocked.'),
      e('W-CARD', ['cardiology'], 'Cardiology Ward C', 'ok', '3 usable', '20 physical, 18 staffed, 2 blocked.'),
      e('W-GER', ['geriatric', 'ward G'], 'Geriatric Ward G', 'unknown', 'Census silent', 'No census feed since 2026-12-14T06:00+01:00. Usable beds are not shown.', true)
    ],
    chart: {
      archetype: 'waterfall',
      title: 'Bed census: Physical → Staffed → Blocked → Usable',
      subtitle: 'Hospital total for wards with complete census. Geriatric Ward G is excluded.',
      unit: 'beds',
      items: [
        { entityId: 'W-MED', label: 'Physical beds', delta: 92, cumulative: 92, kind: 'start', display: '92' },
        { entityId: 'W-SURG', label: 'Unstaffed', delta: -8, cumulative: 84, kind: 'neg', display: '−8' },
        { entityId: 'W-ICU', label: 'Staffed beds', delta: 0, cumulative: 84, kind: 'total', display: '84' },
        { entityId: 'W-MED', label: 'Blocked (isolation, cleaning)', delta: -11, cumulative: 73, kind: 'neg', display: '−11' },
        { entityId: 'W-CARD', label: 'Usable beds', delta: 0, cumulative: 73, kind: 'total', display: '73' }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Ward census ledger. Hatched means the census is Unknown.',
        columns: ['Ward', 'Physical', 'Staffed', 'Blocked', 'Usable', 'Occupied'],
        rows: [
          ['W-MED', 32, 28, 6, 22, 21],
          ['W-SURG', 28, 28, 2, 26, 17],
          ['W-ICU', 12, 10, 1, 9, 8],
          ['W-CARD', 20, 18, 2, 16, 13],
          ['W-GER', 24, null, null, null, null],
          ['ED', 18, 18, 0, 18, 25],
          ['Total (complete wards)', 92, 84, 11, 73, 59],
          ['Free usable beds', null, null, null, 14, null]
        ]
      },
      supporting: {
        caption: 'Rosters, holds and flow records.',
        columns: SUP_COLS,
        rows: [
          ['ROS-1214-N', 'W-MED', 'Nurse shift roster', '2026-12-14T07:00+01:00', '5 nurses on shift against 7 planned; 4 beds unstaffed.'],
          ['ISO-0871', 'W-MED', 'Isolation hold', '2026-12-14T05:40+01:00', '3 beds blocked for norovirus cohort until 2026-12-15.'],
          ['CLN-3302', 'W-SURG', 'Cleaning queue', '2026-12-14T09:15+01:00', '2 beds awaiting terminal clean, 40 min expected.'],
          ['ROS-1214-I', 'W-ICU', 'Nurse shift roster', '2026-12-14T07:00+01:00', '10 staffed beds; 2 closed for nurse sickness.'],
          ['EDB-5521', 'ED', 'Boarding log', '2026-12-14T10:00+01:00', '7 boarding; longest wait 9.1 h.'],
          ['DIS-4410', 'W-CARD', 'Discharge plan', '2026-12-14T08:30+01:00', '4 discharges planned before 12:00.'],
          ['FEED-0006', 'W-GER', 'Feed status', '2026-12-14T06:00+01:00', 'Census interface silent since 06:00; ward not counted.'],
          ['TRF-2208', 'W-SURG', 'Transfer request', '2026-12-14T09:50+01:00', '3 ED patients accepted for surgical beds.'],
          ['OPS-1100', 'ED', 'Huddle note', '2026-12-14T10:30+01:00', 'Escalate to bed manager if boarding exceeds 8.']
        ]
      },
      history: {
        caption: 'Prior capacity cases.',
        columns: HIS_COLS,
        rows: [
          ['HC-501', 'ED', '2026-10-04', 'Boarding peaked at 12.', 'Early discharges before noon cut boarding by 30%.'],
          ['HC-502', 'W-MED', '2026-10-27', 'Isolation block removed late.', 'Review isolation holds each morning.'],
          ['HC-503', 'W-GER', '2026-11-09', 'Silent census counted as zero.', 'Never treat a silent ward as empty.'],
          ['HC-504', 'W-ICU', '2026-11-21', 'Agency nurses opened 2 beds.', 'Staffed beds drive usable beds.'],
          ['HC-505', 'W-SURG', '2026-12-02', 'Cancelled elective list unnecessarily.', 'Check usable, not physical, beds.'],
          ['HC-506', 'W-CARD', '2026-12-09', 'Transfer cut ED wait by 2.1 h.', 'Pre-agree transfer criteria.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'Geriatric Ward G has no census. Bed moves that rely on it are blocked; only a census check is allowed.',
      owners: ['Chief Operating Officer', 'Bed Manager', 'Director of Nursing'],
      presets: [
        { id: 'early-discharge', label: 'Start early discharge round', kind: 'operational', allowUnknown: false, defaultNote: 'Discharge 4 cardiology patients before 12:00.' },
        { id: 'move-ed-surg', label: 'Move 3 ED patients to Ward B', kind: 'operational', allowUnknown: false, defaultNote: 'Use usable beds on Surgical Ward B.' },
        { id: 'open-staff', label: 'Request agency nurses for Ward A', kind: 'commercial', allowUnknown: false, defaultNote: 'Open 2 more staffed beds on Medical Ward A.' },
        { id: 'verify-census', label: 'Verify Ward G census feed', kind: 'verification', allowUnknown: true, defaultNote: 'Ask the ward clerk for a manual bed count.' }
      ]
    }
  },

  '11': {
    id: '11',
    persona: 'Director Sustainment',
    mission: 'Keep every commodity above its days-of-supply floor under a convoy delay, using only receipts that are scheduled and signed.',
    stageLabels: ['1 · Stock position', '2 · Burn rate', '3 · Convoy delay', '4 · Resupply decision'],
    defaultEntity: 'LINEN',
    entities: [
      e('FUEL', ['diesel'], 'Fuel (diesel)', 'ok', '6.5 days', '84,000 L on hand, burn 12,900 L per day.'),
      e('WATER', ['potable water'], 'Potable water', 'ok', '5.2 days', '41,600 L on hand, burn 8,000 L per day.'),
      e('RATION', ['rations'], 'Field rations', 'warn', '3.8 days', '9,500 meals on hand, burn 2,500 per day.'),
      e('MED', ['medical supplies'], 'Medical supplies', 'ok', '7.0 days', 'Stock covers the plan with a Day-2 receipt scheduled.'),
      e('LINEN', ['linen'], 'Linen', 'alert', '+2 → −5 days', 'Cover is +2 days today and falls to −5 days if the convoy slips; Day-2 receipt is scheduled.'),
      e('BATT', ['batteries'], 'Batteries', 'warn', '2.4 days', '1,200 units on hand, burn 500 per day.')
    ],
    chart: {
      archetype: 'curve',
      title: 'Linen days of supply, on time against convoy delay',
      subtitle: 'Days of supply over the next 7 days. Below zero means stock-out.',
      unit: 'days of supply',
      target: { value: 0, label: 'Stock-out line' },
      xLabels: ['Day 0', 'Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6'],
      series: [
        { id: 's1', label: 'Convoy on time (Day-2 receipt)', tone: 'action', values: [2, 1, 4, 3, 2, 1, 0] },
        { id: 's2', label: 'Convoy delayed 3 days', tone: 'comparison', dashed: true, values: [2, 1, 0, -2, -4, -5, -5] }
      ],
      pins: [
        { entityId: 'LINEN', xIndex: 0, value: 2, label: '+2 days today' },
        { entityId: 'LINEN', xIndex: 2, value: 4, label: 'Day-2 receipt lands' },
        { entityId: 'LINEN', xIndex: 3, value: -2, label: 'Delay: stock-out' },
        { entityId: 'LINEN', xIndex: 5, value: -5, label: '−5 days' }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Days-of-supply ledger by commodity.',
        columns: ['Commodity', 'On hand', 'Burn per day', 'Days today', 'Days if delayed', 'Day-2 receipt'],
        rows: [
          ['FUEL', '84,000 L', '12,900 L', 6.5, 3.9, 'Scheduled'],
          ['WATER', '41,600 L', '8,000 L', 5.2, 2.6, 'Scheduled'],
          ['RATION', '9,500 meals', '2,500 meals', 3.8, 1.3, 'Scheduled'],
          ['MED', '1,400 kits', '200 kits', 7.0, 5.0, 'Scheduled'],
          ['LINEN', '600 sets', '300 sets', 2, -5, 'Scheduled'],
          ['BATT', '1,200 units', '500 units', 2.4, -0.1, 'None'],
          ['LINEN', 'Receipt qty', null, null, null, '1,500 sets'],
          ['LINEN', 'Emergency PO (EUR)', null, null, null, '18,400']
        ]
      },
      supporting: {
        caption: 'Convoy manifests and purchase orders.',
        columns: SUP_COLS,
        rows: [
          ['CVY-2201', 'LINEN', 'Convoy manifest', '2026-12-15T06:00+01:00', 'Day-2 convoy carries 1,500 linen sets, 14 t.'],
          ['CVY-2202', 'FUEL', 'Convoy manifest', '2026-12-15T06:00+01:00', '2 tankers, 30,000 L each.'],
          ['DLY-0071', 'LINEN', 'Delay notice', '2026-12-14T16:30+01:00', 'Bridge repair adds a 3-day delay on route north.'],
          ['EPO-9021', 'LINEN', 'Emergency PO', '2026-12-14T17:10+01:00', 'EUR 18,400 for 800 sets, air freight, drafted not approved.'],
          ['STK-1214', 'RATION', 'Stock count', '2026-12-14T08:00+01:00', '9,500 meals counted by two people.'],
          ['BRN-1214', 'WATER', 'Burn report', '2026-12-14T08:20+01:00', '8,000 L per day average over 7 days.'],
          ['REC-0033', 'MED', 'Receipt schedule', '2026-12-16T10:00+01:00', 'Day-2 receipt of 600 kits confirmed by depot.'],
          ['STK-1215', 'BATT', 'Stock count', '2026-12-14T08:45+01:00', '1,200 units, no scheduled receipt.'],
          ['LOG-5503', 'LINEN', 'Laundry log', '2026-12-14T12:00+01:00', 'Laundry returns 200 sets per day.']
        ]
      },
      history: {
        caption: 'Prior sustainment cases.',
        columns: HIS_COLS,
        rows: [
          ['SU-401', 'LINEN', '2026-08-12', 'Stock-out of 2 days after convoy slip.', 'Order cover for delay, not for plan.'],
          ['SU-402', 'FUEL', '2026-09-03', 'Tanker rerouted, no impact.', 'Keep 5 days of fuel as floor.'],
          ['SU-403', 'RATION', '2026-09-27', 'Emergency air drop cost EUR 31,000.', 'Act at 4 days, not at 2.'],
          ['SU-404', 'MED', '2026-10-30', 'Receipt arrived short by 15%.', 'Check the signed receipt quantity.'],
          ['SU-405', 'BATT', '2026-11-18', 'Stock-out in 3 days of exercises.', 'Add scheduled receipts for batteries.'],
          ['SU-406', 'WATER', '2026-12-05', 'Bowser breakdown, 1 day shortfall.', 'Hold a water reserve.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'Only scheduled receipts count towards days of supply. Unscheduled stock is never assumed.',
      owners: ['Director Sustainment', 'Convoy Commander', 'Depot Manager'],
      presets: [
        { id: 'air-freight-linen', label: 'Approve linen emergency PO', kind: 'commercial', allowUnknown: false, defaultNote: 'Approve EUR 18,400 for 800 sets by air freight.' },
        { id: 'reroute-convoy', label: 'Reroute convoy around bridge', kind: 'operational', allowUnknown: false, defaultNote: 'Take the southern route, adds 6 h.' },
        { id: 'ration-cut', label: 'Reduce linen change cycle', kind: 'operational', allowUnknown: false, defaultNote: 'Change linen every 5 days instead of 3.' },
        { id: 'confirm-receipt', label: 'Confirm Day-2 receipt with depot', kind: 'verification', allowUnknown: true, defaultNote: 'Depot to confirm the signed receipt quantity.' }
      ]
    }
  },

  '13': {
    id: '13',
    persona: 'Lead Investigator',
    mission: 'State what was known at 09:30 and at 10:30 CET, show what the signed correction at 10:02 changed, and refuse to rely on records from Unknown Archives.',
    stageLabels: ['1 · Recorded time', '2 · Effective time', '3 · Correction notice', '4 · Provenance gate'],
    defaultEntity: 'EV-102',
    entities: [
      e('EV-101', ['access log'], 'EV-101 Gate access log', 'ok', 'Signed', 'Recorded 2026-12-14T08:55+01:00, effective 08:50. Unchanged by the correction.'),
      e('EV-102', ['shift report', 'corrected'], 'EV-102 Shift report', 'warn', 'Corrected 10:02', 'Cut 09:30 shows 4 pallets; signed correction at 10:02 sets 6 pallets, effective 08:40.'),
      e('EV-103', ['camera'], 'EV-103 Dock camera index', 'ok', 'Signed', 'Index entry recorded 09:10, effective 08:45.'),
      e('EV-104', ['weighbridge'], 'EV-104 Weighbridge ticket', 'warn', 'Late entry', 'Recorded 10:15, effective 08:30; absent from the 09:30 cut.'),
      e('EV-105', ['customs'], 'EV-105 Customs declaration', 'ok', 'Signed', 'Recorded 09:00, effective 07:45.'),
      e('ARC-UNK', ['Unknown Archives', 'archive'], 'ARC-UNK Unknown Archives', 'unknown', 'No provenance', 'Origin and custodian cannot be shown. The record is blocked from findings.', true)
    ],
    chart: {
      archetype: 'matrix',
      title: 'Recorded Time × Effective Time',
      subtitle: 'What each evidence item said at each recorded cut. Hatched means Unknown.',
      unit: 'pallets or state',
      colLabels: ['Cut 09:30 CET', 'Cut 10:30 CET', 'Effective Status', 'Provenance Gate'],
      rows: [
        { entityId: 'EV-101', label: 'EV-101 Gate access log', cells: [{ value: 1, text: 'Present', tone: 'ok' }, { value: 1, text: 'Present', tone: 'ok' }, { value: 1, text: 'Effective 08:50', tone: 'ok' }, { value: 1, text: 'Signed', tone: 'ok' }] },
        { entityId: 'EV-102', label: 'EV-102 Shift report', cells: [{ value: 4, text: '4 pallets', tone: 'warn' }, { value: 6, text: '6 pallets', tone: 'ok' }, { value: 6, text: 'Effective 08:40', tone: 'ok' }, { value: 1, text: 'Signed 10:02', tone: 'ok' }] },
        { entityId: 'EV-103', label: 'EV-103 Dock camera index', cells: [{ value: 1, text: 'Present', tone: 'ok' }, { value: 1, text: 'Present', tone: 'ok' }, { value: 1, text: 'Effective 08:45', tone: 'ok' }, { value: 1, text: 'Signed', tone: 'ok' }] },
        { entityId: 'EV-104', label: 'EV-104 Weighbridge ticket', cells: [{ value: null, text: 'Not yet recorded', tone: 'unknown' }, { value: 1, text: 'Present', tone: 'warn' }, { value: 1, text: 'Effective 08:30', tone: 'warn' }, { value: 1, text: 'Signed', tone: 'ok' }] },
        { entityId: 'EV-105', label: 'EV-105 Customs declaration', cells: [{ value: 1, text: 'Present', tone: 'ok' }, { value: 1, text: 'Present', tone: 'ok' }, { value: 1, text: 'Effective 07:45', tone: 'ok' }, { value: 1, text: 'Signed', tone: 'ok' }] },
        { entityId: 'ARC-UNK', label: 'ARC-UNK Unknown Archives', cells: [{ value: null, text: 'Unknown', tone: 'unknown' }, { value: null, text: 'Unknown', tone: 'unknown' }, { value: null, text: 'Unknown', tone: 'unknown' }, { value: null, text: 'Blocked', tone: 'unknown' }] }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Bitemporal ledger. Recorded time is when we learned it; effective time is when it happened.',
        columns: ['Evidence', 'Recorded (CET)', 'Effective (CET)', 'Value at 09:30', 'Value at 10:30', 'Provenance'],
        rows: [
          ['EV-101', '2026-12-14T08:55+01:00', '2026-12-14T08:50+01:00', 'Present', 'Present', 'Signed'],
          ['EV-102', '2026-12-14T09:05+01:00', '2026-12-14T08:40+01:00', '4 pallets', '6 pallets', 'Signed'],
          ['EV-102', '2026-12-14T10:02+01:00', '2026-12-14T08:40+01:00', null, '6 pallets', 'Signed correction'],
          ['EV-103', '2026-12-14T09:10+01:00', '2026-12-14T08:45+01:00', 'Present', 'Present', 'Signed'],
          ['EV-104', '2026-12-14T10:15+01:00', '2026-12-14T08:30+01:00', null, 'Present', 'Signed'],
          ['EV-105', '2026-12-14T09:00+01:00', '2026-12-14T07:45+01:00', 'Present', 'Present', 'Signed'],
          ['ARC-UNK', null, null, null, null, 'Unknown Archives'],
          ['Net change', null, null, null, '+2 pallets', 'Correction only']
        ]
      },
      supporting: {
        caption: 'Signed notices and source records.',
        columns: SUP_COLS,
        rows: [
          ['SN-0901', 'EV-102', 'Signed correction notice', '2026-12-14T10:02+01:00', 'Pallet count corrected from 4 to 6, signed by dock supervisor.'],
          ['SR-0412', 'EV-102', 'Shift report', '2026-12-14T09:05+01:00', 'Original count of 4 pallets, handwritten.'],
          ['AL-7710', 'EV-101', 'Access log extract', '2026-12-14T08:55+01:00', 'Gate 2 entry at 08:50 for vehicle plate redacted.'],
          ['CM-3304', 'EV-103', 'Camera index', '2026-12-14T09:10+01:00', 'Clip 08:45 to 08:52, 1080p, hash recorded.'],
          ['WB-1182', 'EV-104', 'Weighbridge ticket', '2026-12-14T10:15+01:00', 'Gross 18,420 kg, tare 7,300 kg.'],
          ['CD-5502', 'EV-105', 'Customs declaration', '2026-12-14T09:00+01:00', 'Declaration lists 6 pallets, 1,980 kg net.'],
          ['ARC-0000', 'ARC-UNK', 'Archive scan', '2026-12-14T10:20+01:00', 'No custodian, no chain of custody, no signature.'],
          ['CUT-0930', 'EV-102', 'Cut definition', '2026-12-14T09:30+01:00', 'Includes records with recorded time up to 09:30.'],
          ['CUT-1030', 'EV-102', 'Cut definition', '2026-12-14T10:30+01:00', 'Includes records with recorded time up to 10:30.']
        ]
      },
      history: {
        caption: 'Prior evidence reviews.',
        columns: HIS_COLS,
        rows: [
          ['IV-701', 'EV-102', '2026-06-11', 'Report cited before correction.', 'State the cut time with every finding.'],
          ['IV-702', 'ARC-UNK', '2026-07-23', 'Unsourced record entered a finding.', 'Block records without provenance.'],
          ['IV-703', 'EV-104', '2026-08-30', 'Late entry misread as backdating.', 'Late recorded is not wrong effective time.'],
          ['IV-704', 'EV-101', '2026-09-16', 'Clean audit.', 'Signed logs support strong findings.'],
          ['IV-705', 'EV-103', '2026-10-28', 'Clip hash mismatch found.', 'Check hashes on every cut.'],
          ['IV-706', 'EV-105', '2026-11-25', 'Declaration amended twice.', 'Keep every version, never overwrite.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'Unknown Archives records carry no provenance and cannot support a finding. Only a provenance request is allowed.',
      owners: ['Lead Investigator', 'Evidence Custodian', 'Legal Counsel'],
      presets: [
        { id: 'issue-finding', label: 'Issue finding at the 10:30 cut', kind: 'operational', allowUnknown: false, defaultNote: 'Finding states 6 pallets, effective 08:40, recorded by 10:02.' },
        { id: 'hold-record', label: 'Hold EV-104 for review', kind: 'operational', allowUnknown: false, defaultNote: 'Weighbridge ticket reviewed before use.' },
        { id: 'seal-bundle', label: 'Seal evidence bundle', kind: 'operational', allowUnknown: false, defaultNote: 'Seal signed items with cut definitions.' },
        { id: 'request-provenance', label: 'Request archive provenance', kind: 'verification', allowUnknown: true, defaultNote: 'Ask the archive for custodian and chain of custody.' }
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
      guardrailNote: 'The requester cannot approve their own purchase. A buyer must approve the 2 pieces to buy.',
      owners: ['Maintenance Reliability Lead', 'Requester (Planner)', 'Buyer (Procurement)'],
      presets: [
        { id: 'issue-stock', label: 'Issue 2 BR-351 from stock', kind: 'operational', allowUnknown: false, defaultNote: 'Issue the 2 free bearings from NW01.' },
        { id: 'buy-two', label: 'Buy 2 BR-351', kind: 'commercial', allowUnknown: false, defaultNote: 'Buyer to approve EUR 96.00 at vendor tier 1.' },
        { id: 'approve-equivalent', label: 'Approve BR-351 as equivalent', kind: 'operational', allowUnknown: false, defaultNote: 'Record BR-351 as approved for P-04.' },
        { id: 'inspect-fit', label: 'Inspect shaft and seal fit', kind: 'verification', allowUnknown: true, defaultNote: 'Measure the shaft before installing.' }
      ]
    }
  },

  '15': {
    id: '15',
    persona: 'Production Lead',
    mission: 'Close the 28 unit gap on Finishing Line 04, treat the 13:00 hour as Unknown, and hand over to Shift B with the open kanban card.',
    stageLabels: ['1 · Output vs target', '2 · Gap cause', '3 · Kanban card', '4 · Shift handover'],
    defaultEntity: 'K-104',
    entities: [
      e('L-04', ['finishing line', 'line 04'], 'Finishing Line 04', 'alert', '672 / 700', 'Output is 672 of 700 units, a gap of −28 units.'),
      e('K-104', ['kanban card', 'tray card'], 'K-104 Tray card', 'warn', 'Blocked', 'Tray replenishment arrived late; card K-104 is blocked at the infeed.'),
      e('H-1300', ['13:00', 'stale hour'], '13:00 hour', 'unknown', 'Feed stale', 'Counter feed is stale for 13:00. Output is shown as Unknown, not as zero.', true),
      e('TUG-02', ['tugger'], 'Tugger route 2', 'warn', '1 late run', 'One tugger run was late by 22 min.'),
      e('Q-17', ['quality hold'], 'Q-17 Quality hold', 'ok', 'Open', 'Quality check for 12 units, to be closed by Shift B.'),
      e('SH-B', ['shift B', 'handover'], 'Shift A → Shift B handover', 'ok', 'Ready', 'Handover note H-104 covers P-12, K-104 and Q-17.')
    ],
    chart: {
      archetype: 'curve',
      title: 'Cumulative output against target',
      subtitle: 'Units per shift hour. The 13:00 point is a gap because the feed is stale.',
      unit: 'units',
      target: { value: 700, label: 'Shift target 700' },
      xLabels: ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00'],
      series: [
        { id: 's1', label: 'Actual cumulative output', tone: 'action', values: [100, 190, 290, 400, 520, null, 672] },
        { id: 's2', label: 'Target cumulative output', tone: 'comparison', dashed: true, values: [100, 200, 300, 400, 500, 600, 700] }
      ],
      pins: [
        { entityId: 'K-104', xIndex: 1, value: 190, label: 'K-104 blocked 09:00' },
        { entityId: 'H-1300', xIndex: 5, value: null, label: '13:00 Unknown' },
        { entityId: 'L-04', xIndex: 6, value: 672, label: '672 / 700' },
        { entityId: 'TUG-02', xIndex: 2, value: 290, label: 'Late tugger run' }
      ]
    },
    dossier: {
      ledger: {
        caption: 'Hourly output ledger. Hatched means the feed is Unknown.',
        columns: ['Hour', 'Target (cum.)', 'Actual (cum.)', 'Gap (units)', 'Feed', 'Note'],
        rows: [
          ['08:00', 100, 100, 0, 'Live', 'Start'],
          ['09:00', 200, 190, -10, 'Live', 'K-104 blocked'],
          ['10:00', 300, 290, -10, 'Live', 'Late tugger run'],
          ['11:00', 400, 400, 0, 'Live', 'Recovered'],
          ['12:00', 500, 520, 20, 'Live', 'Overtime on finishing'],
          ['13:00', 600, null, null, 'Stale', 'Unknown'],
          ['14:00', 700, 672, -28, 'Live', 'Final gap'],
          ['Shift total', 700, 672, -28, 'Mixed', '13:00 not counted separately']
        ]
      },
      supporting: {
        caption: 'Kanban loop cards, tugger logs and handover records.',
        columns: SUP_COLS,
        rows: [
          ['K-104', 'K-104', 'Kanban loop card', '2026-12-14T09:00+01:00', 'Tray card blocked; infeed buffer short by 28 pieces.'],
          ['TUG-0214', 'TUG-02', 'Tugger log', '2026-12-14T09:40+01:00', 'Route 2 departed 22 min late, delivered 10:02.'],
          ['CNT-0013', 'H-1300', 'Counter feed status', '2026-12-14T13:00+01:00', 'Counter heartbeat missing; no value for the hour.'],
          ['Q-17', 'Q-17', 'Quality hold', '2026-12-14T11:30+01:00', '12 units held for paint check.'],
          ['P-12', 'L-04', 'Product order', '2026-12-14T06:00+01:00', 'Order P-12, 700 units due by 14:00.'],
          ['H-104', 'SH-B', 'Handover note', '2026-12-14T13:45+01:00', 'Open items: K-104, Q-17, stale counter.'],
          ['K-103', 'L-04', 'Kanban loop card', '2026-12-14T07:15+01:00', 'Tray card released on time.'],
          ['MNT-0612', 'L-04', 'Maintenance note', '2026-12-14T12:20+01:00', 'Short stop of 6 min at conveyor.'],
          ['SHA-0614', 'SH-B', 'Shift roster', '2026-12-14T14:00+01:00', 'Shift B has 9 operators, 1 more than Shift A.']
        ]
      },
      history: {
        caption: 'Prior shift cases.',
        columns: HIS_COLS,
        rows: [
          ['SF-801', 'K-104', '2026-09-08', 'Late tray cost 35 units.', 'Escalate a blocked card within 15 min.'],
          ['SF-802', 'H-1300', '2026-10-01', 'Stale counter logged as zero.', 'Show Unknown, never zero.'],
          ['SF-803', 'TUG-02', '2026-10-22', 'Late run repeated 3 days.', 'Adjust the tugger timetable.'],
          ['SF-804', 'Q-17', '2026-11-03', 'Hold forgotten at handover.', 'List every hold in the note.'],
          ['SF-805', 'SH-B', '2026-11-24', 'Handover accepted without card status.', 'Include card status in handover.'],
          ['SF-806', 'L-04', '2026-12-04', 'Missed target by 20 units.', 'Check infeed before blaming the line.']
        ]
      }
    },
    decisions: {
      guardrailNote: 'The 13:00 hour is Unknown. Decisions that rely on it are blocked; only a counter check is allowed.',
      owners: ['Production Lead', 'Shift A Supervisor', 'Shift B Supervisor'],
      presets: [
        { id: 'release-k104', label: 'Release card K-104', kind: 'operational', allowUnknown: false, defaultNote: 'Material handler to refill the tray now.' },
        { id: 'send-handover', label: 'Send handover H-104 to Shift B', kind: 'operational', allowUnknown: false, defaultNote: 'Include P-12, K-104 and Q-17.' },
        { id: 'overtime', label: 'Add 30 min overtime on Line 04', kind: 'commercial', allowUnknown: false, defaultNote: 'Recover the −28 unit gap.' },
        { id: 'check-counter', label: 'Check the 13:00 counter feed', kind: 'verification', allowUnknown: true, defaultNote: 'Maintenance to restore the counter and backfill the hour.' }
      ]
    }
  }
});
