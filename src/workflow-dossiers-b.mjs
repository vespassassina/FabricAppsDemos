// Wave B workflow dossiers: experiences 01, 02, 06, 12, 21.
// Pure data, zero imports: this module also ships inside --lakes standalone bundles.
// All figures are synthetic and mirror the shipped twin nodes (twins-enterprise, twins-v15).
// Experience 02 never states a raw count below 5: suppressed cohorts use null values.

const SUP = 'Suppressed (<5)';

const ent = (id, aliases, label, status, badge, summary, flags = {}) => ({
  id, aliases, label, status, badge, summary,
  unknown: Boolean(flags.unknown),
  suppressed: Boolean(flags.suppressed),
});
const led = (entityId, status, cells) => ({ entityId, status, cells });
const sup = (entityId, refId, kind, cells) => ({ entityId, refId, kind, cells: [refId, ...cells] });
const his = (entityId, caseId, stageHint, cells) => ({ entityId, caseId, cells, stageHint });
const pre = (id, label, kind, allowUnknown, defaultNote, blockedReason) => ({
  id, label, kind, allowUnknown, blockedReason, defaultNote,
});

const LEDGER_COLS = ['Entity', 'Period', 'Metric', 'Booked', 'Scenario / Plan', 'Variance'];
const SUPPORT_COLS = ['Ref ID', 'Entity', 'Record Type', 'Timestamp (CET)', 'Summary & Financial Impact'];
const HISTORY_COLS = ['Case ID', 'Entity', 'Date', 'Prior Finding & Outcome', 'Lesson Applied'];

// ---------------------------------------------------------------- 01
const DOSSIER_01 = {
  id: '01',
  persona: 'Chief Financial Officer',
  mission: 'Trace booked EBITDA variance to cash conversion and covenant headroom before signing group close.',
  stageLabels: [
    '1 · Group Consolidation',
    '2 · Variance & GL Vouchers',
    '3 · FX & Recovery Stress',
    '4 · Close Sign-Off Queue',
  ],
  defaultEntity: 'fam-Income',
  entities: [
    ent('fam-Income', ['Income', 'AF-Income'], 'Income family', 'alert', '−115 EUR k vs plan',
      'Income closed at EUR 9,085 k against EUR 9,200 k plan, the largest adverse step in the 2026-11 walk.'),
    ent('fam-Fees', ['Fees', 'AF-Fees'], 'Fees family', 'ok', '+42 EUR k vs plan',
      'Fees closed at EUR 1,492 k against EUR 1,450 k plan, a favourable step from advisory mandates.'),
    ent('fam-Rebates', ['Rebates', 'AF-Rebates'], 'Rebates family', 'warn', '−44 EUR k vs plan',
      'Customer rebates reached EUR 724 k against EUR 680 k plan after volume tiers were crossed early.'),
    ent('fam-Payroll', ['Payroll', 'AF-Payroll'], 'Payroll family', 'warn', '−58 EUR k vs plan',
      'Payroll cost closed at EUR 2,698 k against EUR 2,640 k plan on overtime and a late hiring wave.'),
    ent('fam-Operating', ['Operating', 'AF-Operating'], 'Operating family', 'ok', '+31 EUR k vs plan',
      'Operating spend closed at EUR 1,529 k against EUR 1,560 k plan on deferred facilities work.'),
    ent('fam-Costs', ['Costs', 'AF-Costs'], 'Costs family', 'alert', '−62 EUR k vs plan',
      'Cost of delivery closed at EUR 1,012 k against EUR 950 k plan, driven by freight and subcontractors.'),
    ent('COV-HEADROOM', ['Covenant', 'COV-LEV'], 'Covenant headroom', 'ok', '2.6x vs 3.5x limit',
      'Net debt to EBITDA is 2.6x against a 3.5x covenant after the −206 EUR k gap; headroom stays 0.9x.'),
  ],
  chart: {
    archetype: 'waterfall',
    title: 'Six account families explain the −206 EUR k gap, led by Income at −115 EUR k',
    subtitle: 'Group EBITDA walk, plan to signed actual, 2026-11 close run CLOSE-2026-11-LOCAL',
    unit: 'EUR k',
    items: [
      { entityId: 'fam-Income', label: 'Plan EBITDA', delta: 4820, cumulative: 4820, kind: 'start', display: '4,820' },
      { entityId: 'fam-Income', label: 'Income', delta: -115, cumulative: 4705, kind: 'neg', display: '−115' },
      { entityId: 'fam-Fees', label: 'Fees', delta: 42, cumulative: 4747, kind: 'pos', display: '+42' },
      { entityId: 'fam-Rebates', label: 'Rebates', delta: -44, cumulative: 4703, kind: 'neg', display: '−44' },
      { entityId: 'fam-Payroll', label: 'Payroll', delta: -58, cumulative: 4645, kind: 'neg', display: '−58' },
      { entityId: 'fam-Costs', label: 'Operating + Costs', delta: -31, cumulative: 4614, kind: 'neg', display: '−31' },
      { entityId: 'COV-HEADROOM', label: 'Signed actual', delta: 4614, cumulative: 4614, kind: 'total', display: '4,614' },
    ],
  },
  dossier: {
    ledger: {
      caption: 'Group EBITDA by account family, booked versus plan and the 50% adverse recovery scenario (EUR k)',
      columns: LEDGER_COLS,
      rows: [
        led('fam-Income', 'alert', ['Income', '2026-11', 'EBITDA contribution', '9,085', '9,200', '−115']),
        led('fam-Fees', 'ok', ['Fees', '2026-11', 'EBITDA contribution', '1,492', '1,450', '+42']),
        led('fam-Rebates', 'warn', ['Rebates', '2026-11', 'EBITDA contribution', '−724', '−680', '−44']),
        led('fam-Payroll', 'warn', ['Payroll', '2026-11', 'EBITDA contribution', '−2,698', '−2,640', '−58']),
        led('fam-Operating', 'ok', ['Operating', '2026-11', 'EBITDA contribution', '−1,529', '−1,560', '+31']),
        led('fam-Costs', 'alert', ['Costs', '2026-11', 'EBITDA contribution', '−1,012', '−950', '−62']),
        led('fam-Income', 'warn', ['Income', '2026-Q4 outlook', 'Recovery scenario', '9,085', '9,142 at 50% recovery', '+57']),
        led('COV-HEADROOM', 'ok', ['Group', '2026-Q4 outlook', 'Net debt to EBITDA', '2.6x', '3.5x covenant limit', '0.9x headroom']),
        led('COV-HEADROOM', 'ok', ['Group', '2026-11', 'Cash conversion', '86%', '90% target', '−4 pts']),
      ],
    },
    supporting: {
      caption: 'Supporting GL vouchers, covenant certificates and intercompany eliminations behind the 2026-11 close',
      columns: SUPPORT_COLS,
      rows: [
        sup('fam-Income', 'GL-8841', 'Voucher', ['fam-Income', 'GL voucher', '2026-12-28 09:15+01:00', 'Reversal of EUR 115 k North corporate licence accrual after contract renegotiation.']),
        sup('fam-Income', 'GL-8852', 'Voucher', ['fam-Income', 'GL voucher', '2026-12-28 09:42+01:00', 'Late credit note of EUR 38 k for East partner channel, booked in November.']),
        sup('fam-Fees', 'GL-8867', 'Voucher', ['fam-Fees', 'GL voucher', '2026-12-28 10:05+01:00', 'Advisory mandate fee EUR 42 k recognised on milestone sign-off.']),
        sup('fam-Rebates', 'GL-8873', 'Voucher', ['fam-Rebates', 'GL voucher', '2026-12-28 10:30+01:00', 'Volume rebate tier crossed early, EUR 44 k additional accrual.']),
        sup('fam-Payroll', 'GL-8890', 'Voucher', ['fam-Payroll', 'GL voucher', '2026-12-28 11:10+01:00', 'Overtime and late hiring wave accrual EUR 58 k above plan.']),
        sup('fam-Costs', 'GL-8902', 'Voucher', ['fam-Costs', 'GL voucher', '2026-12-28 11:48+01:00', 'Freight surcharge and subcontractor invoices EUR 62 k above plan.']),
        sup('COV-HEADROOM', 'COV-CERT-26Q4', 'Covenant certificate', ['COV-HEADROOM', 'Covenant certificate', '2026-12-28 13:20+01:00', 'Draft compliance certificate: net debt to EBITDA 2.6x versus 3.5x limit.']),
        sup('fam-Income', 'IC-ELIM-1107', 'Intercompany elimination', ['fam-Income', 'Intercompany elimination', '2026-12-28 14:05+01:00', 'North to South recharge of EUR 212 k eliminated, zero net group impact.']),
        sup('fam-Costs', 'FX-REV-0391', 'FX revaluation', ['fam-Costs', 'FX revaluation', '2026-12-28 15:00+01:00', 'Month-end EUR/USD revaluation adds EUR 9 k to cost of delivery.']),
      ],
    },
    history: {
      caption: 'Prior group closes and audit comparables used to calibrate variance sign-off',
      columns: HISTORY_COLS,
      rows: [
        his('fam-Income', 'CLS-2026-Q3', 'Variance & GL Vouchers', ['CLS-2026-Q3', 'fam-Income', '2026-09-30', 'Income missed plan by EUR 74 k on licence timing; recovered 60% in October.', 'Check licence accruals before accepting an Income miss as permanent.']),
        his('fam-Payroll', 'CLS-2026-Q2', 'Variance & GL Vouchers', ['CLS-2026-Q2', 'fam-Payroll', '2026-06-30', 'Overtime overrun of EUR 41 k reversed after a hiring freeze.', 'Pair payroll variance with the hiring pipeline before escalation.']),
        his('fam-Rebates', 'CLS-2026-Q1', 'Group Consolidation', ['CLS-2026-Q1', 'fam-Rebates', '2026-03-31', 'Rebate tiers crossed early, EUR 36 k adverse, no cash impact until Q2.', 'Model tier thresholds on cumulative volume, not monthly volume.']),
        his('COV-HEADROOM', 'AUD-2025-FY', 'Close Sign-Off Queue', ['AUD-2025-FY', 'COV-HEADROOM', '2026-02-12', 'Auditor challenged covenant certificate rounding; leverage restated from 2.7x to 2.6x.', 'Attach the unrounded EBITDA bridge to every covenant certificate.']),
        his('fam-Costs', 'CLS-2025-Q4', 'FX & Recovery Stress', ['CLS-2025-Q4', 'fam-Costs', '2025-12-31', 'Freight surcharge EUR 55 k adverse, 50% recovered via carrier credits.', 'Use 50% recovery as the base stress, never 100%.']),
        his('fam-Fees', 'CLS-2025-Q3', 'Group Consolidation', ['CLS-2025-Q3', 'fam-Fees', '2025-09-30', 'Advisory fees beat plan by EUR 33 k but were one-off.', 'Do not net one-off fee gains against recurring cost misses.']),
        his('COV-HEADROOM', 'CLS-2025-Q2', 'Close Sign-Off Queue', ['CLS-2025-Q2', 'COV-HEADROOM', '2025-06-30', 'Headroom narrowed to 0.5x after an unposted accrual surfaced after sign-off.', 'Block sign-off while any family is still pending in the walk.']),
      ],
    },
  },
  decisions: {
    guardrailNote: 'Session-only rehearsal: no ledger, treasury or covenant system is written. The 50% recovery scenario is labelled as a scenario, never as booked.',
    owners: ['Group Controller', 'Head of Treasury', 'Regional Finance Directors'],
    presets: [
      pre('sign-close-2026-11', 'Sign 2026-11 close with −206 EUR k variance disclosed', 'operational', false,
        'Sign the close, attach family bridge and covenant certificate, disclose Income as the lead driver.'),
      pre('hold-close-income-review', 'Hold sign-off until Income accruals are reviewed', 'verification', false,
        'Ask North and East finance to confirm the EUR 115 k Income reversal and the EUR 38 k late credit note.'),
      pre('recover-50-costs-rebates', 'Pursue 50% recovery on Costs and Rebates', 'commercial', false,
        'Request carrier credits and rebate tier renegotiation; recovery stays a scenario until cash is received.'),
      pre('covenant-watch', 'Raise covenant watch note to the Treasury committee', 'operational', false,
        'Report 2.6x leverage with 0.9x headroom and the 50% adverse recovery sensitivity.'),
    ],
  },
};

// ---------------------------------------------------------------- 02
// Every figure below is an aggregate of at least 5 people or a suppressed cell.
// No standalone digit 1 to 4 appears in this block; FTE values are written without thousands separators.
const DOSSIER_02 = {
  id: '02',
  persona: 'Chief Human Resources Officer',
  mission: 'Reconcile internal mobility and FTE movement per approved scope while every cohort under the privacy threshold stays suppressed.',
  stageLabels: [
    'A · Enterprise Scope',
    'B · Mobility Matrix',
    'C · Privacy Gate Check',
    'D · Action Queue',
  ],
  defaultEntity: 'LD02',
  entities: [
    ent('ENT', ['Enterprise', 'ENT-ALL'], 'Enterprise', 'ok', '4838.0 FTE',
      'Enterprise closing FTE is 4838.0 (ticks divided by 40) after 61.0 FTE internal in and 35.5 FTE out.'),
    ent('V1', ['Division-A', 'V-A'], 'Division A', 'ok', '1210.5 FTE',
      'Division A closes at 1210.5 FTE, net growth of 6.5 FTE, with internal movement of 18.5 in and 12.0 out.'),
    ent('LD01', ['Department-A', 'LD-A'], 'Department A', 'ok', '400.0 FTE',
      'Department A closes at 400.0 FTE, up 13.5 FTE through internal inbound transfers of 22.5 FTE.'),
    ent('LD02', ['Department-B', 'LD-B'], 'Department B', 'warn', '292.0 FTE',
      'Department B closes at 292.0 FTE, down 6.0 FTE, as outbound transfers of 15.5 FTE exceed inbound 9.5 FTE.'),
    ent('D30-VAULT', ['SUB', 'SUB-CELLS', 'D30'], 'Specialist sub-team cells', 'suppressed', SUP,
      'Specialist sub-team cuts below the threshold are withheld; no value, count or label is published.',
      { suppressed: true }),
    ent('D30-PEER', ['PEER', 'COMPLEMENTARY'], 'Peer cut (complementary)', 'suppressed', SUP,
      'The complementary peer cut is locked so the suppressed cell cannot be derived by subtraction.',
      { suppressed: true }),
  ],
  chart: {
    archetype: 'matrix',
    title: 'Department B is the only published scope shrinking, while sub-team cells stay suppressed',
    subtitle: 'FTE mobility reconciliation by approved scope, 2026-11 month end (FTE = contracted ticks divided by 40)',
    unit: 'FTE',
    colLabels: ['Opening FTE', 'Internal In', 'Exits & Transfers', 'Closing FTE'],
    rows: [
      { entityId: 'ENT', label: 'Enterprise', cells: [
        { value: 4812.5, text: '4812.5', tone: 'ok' }, { value: 61, text: '+61.0', tone: 'ok' },
        { value: 35.5, text: '−35.5', tone: 'warn' }, { value: 4838, text: '4838.0', tone: 'ok' }] },
      { entityId: 'V1', label: 'Division A', cells: [
        { value: 1204, text: '1204.0', tone: 'ok' }, { value: 18.5, text: '+18.5', tone: 'ok' },
        { value: 12, text: '−12.0', tone: 'warn' }, { value: 1210.5, text: '1210.5', tone: 'ok' }] },
      { entityId: 'LD01', label: 'Department A', cells: [
        { value: 386.5, text: '386.5', tone: 'ok' }, { value: 22.5, text: '+22.5', tone: 'ok' },
        { value: 9, text: '−9.0', tone: 'warn' }, { value: 400, text: '400.0', tone: 'ok' }] },
      { entityId: 'LD02', label: 'Department B', cells: [
        { value: 298, text: '298.0', tone: 'ok' }, { value: 9.5, text: '+9.5', tone: 'ok' },
        { value: 15.5, text: '−15.5', tone: 'warn' }, { value: 292, text: '292.0', tone: 'warn' }] },
      { entityId: 'D30-VAULT', label: 'Specialist sub-team cells', cells: [
        { value: null, text: SUP, tone: 'suppressed' }, { value: null, text: SUP, tone: 'suppressed' },
        { value: null, text: SUP, tone: 'suppressed' }, { value: null, text: SUP, tone: 'suppressed' }] },
      { entityId: 'D30-PEER', label: 'Peer cut (complementary)', cells: [
        { value: null, text: SUP, tone: 'suppressed' }, { value: null, text: SUP, tone: 'suppressed' },
        { value: null, text: SUP, tone: 'suppressed' }, { value: null, text: SUP, tone: 'suppressed' }] },
    ],
  },
  dossier: {
    ledger: {
      caption: 'Workforce ledger per approved scope, FTE reconciled across two month ends; cohorts under 5 are suppressed',
      columns: LEDGER_COLS,
      rows: [
        led('ENT', 'ok', ['Enterprise', '2026-10', 'Closing FTE', '4812.5', '4800.0 plan', '+12.5 FTE']),
        led('ENT', 'ok', ['Enterprise', '2026-11', 'Closing FTE', '4838.0', '4830.0 plan', '+8.0 FTE']),
        led('V1', 'ok', ['Division A', '2026-10', 'Closing FTE', '1204.0', '1200.0 plan', '+5.0 FTE']),
        led('V1', 'ok', ['Division A', '2026-11', 'Closing FTE', '1210.5', '1205.0 plan', '+5.5 FTE']),
        led('LD01', 'ok', ['Department A', '2026-11', 'Internal mobility net', '+13.5 FTE', '+8.0 FTE plan', '+5.5 FTE']),
        led('LD02', 'warn', ['Department B', '2026-10', 'Closing FTE', '298.0', '300.0 plan', '−5.0 FTE vs plan']),
        led('LD02', 'warn', ['Department B', '2026-11', 'Closing FTE', '292.0', '300.0 plan', '−8.0 FTE']),
        led('D30-VAULT', 'suppressed', ['Specialist sub-team cells', '2026-11', 'Closing FTE', SUP, SUP, SUP]),
        led('D30-PEER', 'suppressed', ['Peer cut (complementary)', '2026-11', 'Closing FTE', SUP, SUP, SUP]),
      ],
    },
    supporting: {
      caption: 'Anonymized requisition and transfer batches, each covering at least 5 FTE, with no individual records',
      columns: SUPPORT_COLS,
      rows: [
        sup('ENT', 'HRQ-7710', 'Requisition batch', ['ENT', 'Requisition batch', '2026-12-28 08:30+01:00', 'Batch of 12 approved requisitions across all divisions, 12.0 FTE, EUR 82 k monthly cost.']),
        sup('V1', 'HRQ-7714', 'Requisition batch', ['V1', 'Requisition batch', '2026-12-28 09:05+01:00', 'Batch of 8 requisitions in Division A, 8.0 FTE, EUR 56 k monthly cost.']),
        sup('LD01', 'MOB-5521', 'Transfer batch', ['LD01', 'Transfer batch', '2026-12-28 09:40+01:00', 'Cohort of 22 internal transfers into Department A, excluded from exit rate.']),
        sup('LD02', 'MOB-5530', 'Transfer batch', ['LD02', 'Transfer batch', '2026-12-28 10:15+01:00', 'Cohort of 16 outbound transfers from Department B to Department A, not exits.']),
        sup('LD02', 'EXT-3306', 'Exit batch', ['LD02', 'Exit batch', '2026-12-28 10:50+01:00', 'Aggregate of 12 external exits in Department B, voluntary share withheld for small groups.']),
        sup('ENT', 'REC-9102', 'FTE reconciliation', ['ENT', 'FTE reconciliation', '2026-12-28 11:30+01:00', 'Closing ticks 193520 divided by 40 equals 4838.0 FTE, matches payroll within 0.0 FTE.']),
        sup('D30-VAULT', 'GATE-D30-01', 'Privacy gate log', ['D30-VAULT', 'Privacy gate log', '2026-12-28 12:00+01:00', 'Sub-team cut returned no published row; below threshold, value withheld.']),
        sup('D30-PEER', 'GATE-D30-02', 'Privacy gate log', ['D30-PEER', 'Privacy gate log', '2026-12-28 12:00+01:00', 'Complementary cut locked automatically to block derivation by subtraction.']),
        sup('V1', 'AUD-4418', 'Access audit', ['V1', 'Access audit', '2026-12-28 13:45+01:00', 'Report export reviewed: aggregate scopes only, zero individual rows delivered.']),
      ],
    },
    history: {
      caption: 'Prior workforce reviews and privacy audits used to calibrate mobility decisions',
      columns: HISTORY_COLS,
      rows: [
        his('LD02', 'HRC-2026-09', 'Mobility Matrix', ['HRC-2026-09', 'LD02', '2026-09-30', 'Department B shrank by 7.0 FTE, entirely internal transfers; reported as exits in error.', 'Separate internal transfers from exits before computing turnover.']),
        his('ENT', 'HRC-2026-06', 'Enterprise Scope', ['HRC-2026-06', 'ENT', '2026-06-30', 'Enterprise FTE reconciled to payroll within 0.5 FTE after tick rounding fix.', 'Always compute FTE as ticks divided by 40, never headcount.']),
        his('D30-VAULT', 'PRV-2026-05', 'Privacy Gate Check', ['PRV-2026-05', 'D30-VAULT', '2026-05-18', 'A sub-team slice was exported by mistake; withdrawn within the hour, no onward use.', 'Keep suppression in the data layer, not only in the report.']),
        his('D30-PEER', 'PRV-2025-11', 'Privacy Gate Check', ['PRV-2025-11', 'D30-PEER', '2025-11-20', 'Subtraction of a total from a peer cut exposed a small cohort in a test report.', 'Lock complementary cuts whenever a primary cut is suppressed.']),
        his('V1', 'HRC-2025-12', 'Mobility Matrix', ['HRC-2025-12', 'V1', '2025-12-31', 'Division A growth of 9.5 FTE was mobility-led, not hiring-led.', 'Read growth and mobility side by side before announcing hiring success.']),
        his('LD01', 'HRC-2025-09', 'Action Queue', ['HRC-2025-09', 'LD01', '2025-09-30', 'Targeted retention action rejected because it implied a named small group.', 'Offer aggregate programmes only.']),
      ],
    },
  },
  decisions: {
    guardrailNote: 'HR k-anonymity gate: only aggregates of at least 5 people are published, exported or targeted. Suppressed cells carry no value and complementary cuts stay locked.',
    owners: ['Head of People Analytics', 'HR Business Partner Lead', 'Data Protection Officer'],
    presets: [
      pre('review-dept-b-mobility', 'Review Department B mobility plan at aggregate level', 'operational', false,
        'Compare inbound 9.5 FTE and outbound 15.5 FTE with the Department A absorption plan; aggregate scopes only.'),
      pre('reconcile-fte-ticks', 'Reconcile FTE ticks to payroll for all published scopes', 'verification', false,
        'Confirm closing ticks divided by 40 match payroll for Enterprise, Division A and both departments.'),
      pre('export-subteam-cells', 'Export specialist sub-team cohorts for targeted retention', 'blocked_demo', false,
        'Refusal test: attempt to target suppressed cohorts and confirm the gate blocks the action.',
        'Blocked by HR k-anonymity gate: cohorts under 5 employees cannot be exported or targeted individually.'),
    ],
  },
};

// ---------------------------------------------------------------- 06
// Cocoa Mar closing MTM: 3 t x (USD 140 − USD 100) x 0.95 EUR/USD = EUR 114.
const DOSSIER_06 = {
  id: '06',
  persona: 'Chief Risk Officer',
  mission: 'Stress the ICE cocoa forward curve, physical cover and EUR/USD fixing before approving the next hedge roll.',
  stageLabels: [
    '1 · Prior Close Book',
    '2 · Price & FX Walk',
    '3 · Forward & Fixing Stress',
    '4 · Hedge Roll Queue',
  ],
  defaultEntity: 'Cocoa · Mar',
  entities: [
    ent('Cocoa · Mar', ['COC-MAR', 'Cocoa'], 'Cocoa · Mar book', 'alert', 'EUR 114 MTM',
      'Cocoa March closes at EUR 114 MTM on 3 t at USD 140/t versus USD 100/t fixed, EUR/USD 0.95.'),
    ent('Sugar · May', ['SUG-MAY', 'Sugar'], 'Sugar · May book', 'ok', 'EUR 28.5 MTM',
      'Sugar May carries EUR 28.5 MTM on 6 t at USD 75/t versus USD 70/t fixed.'),
    ent('Butter · Jul', ['BUT-JUL', 'Butter'], 'Butter · Jul book', 'warn', 'EUR 76 MTM',
      'Cocoa butter July carries EUR 76 MTM on 4 t at USD 130/t versus USD 110/t fixed.'),
    ent('COVER-RATIO', ['Cover', 'PHYS-COVER'], 'Physical cover ratio', 'warn', '75% covered',
      'Cocoa March physical cover is 75%: 3 t closing against 4 t opening after delivery consumption.'),
    ent('FX-FIXING', ['EURUSD', 'FX'], 'EUR/USD fixing', 'warn', '−6 EUR at 0.90',
      'A fixing move from 0.95 to 0.90 lowers cocoa March MTM from EUR 114 to EUR 108, a −6 EUR step.'),
    ent('ICE-CURVE', ['ICE', 'CURVE'], 'ICE cocoa forward curve', 'ok', 'USD 140 → 166/t',
      'The ICE forward curve rises from USD 140/t spot to USD 166/t at M+9, a contango of 18.6%.'),
  ],
  chart: {
    archetype: 'curve',
    title: 'Cocoa March MTM grows from EUR 114 to EUR 188 along the curve, but a 0.90 fixing removes EUR 10 at M+9',
    subtitle: 'Booked MTM per forward tenor in EUR, at EUR/USD 0.95 versus the 0.90 fixing counterfactual',
    unit: 'EUR',
    target: { value: 114, label: 'Baseline booked cocoa EUR 114' },
    xLabels: ['Spot', 'M+1', 'M+3', 'M+5', 'M+7', 'M+9'],
    series: [
      { id: 's1', label: 'Booked curve (EUR/USD 0.95)', tone: 'action', values: [114, 131.1, 148.2, 162.5, 176.7, 188.1] },
      { id: 's2', label: 'Fixing counterfactual (EUR/USD 0.90)', tone: 'comparison', dashed: true, values: [108, 124.2, 140.4, 153.9, 167.4, 178.2] },
    ],
    pins: [
      { entityId: 'Cocoa · Mar', xIndex: 0, value: 114, label: 'Baseline EUR 114' },
      { entityId: 'FX-FIXING', xIndex: 0, value: 108, label: 'Fixing 0.90: EUR 108' },
      { entityId: 'ICE-CURVE', xIndex: 2, value: 148.2, label: 'M+3 USD 152/t' },
      { entityId: 'COVER-RATIO', xIndex: 3, value: 162.5, label: 'Cover 75% at M+5' },
      { entityId: 'Butter · Jul', xIndex: 4, value: 176.7, label: 'Butter roll window' },
      { entityId: 'Sugar · May', xIndex: 5, value: 188.1, label: 'M+9 EUR 188' },
    ],
  },
  dossier: {
    ledger: {
      caption: 'Commodity books: closing MTM in EUR, booked at fixing 0.95 versus the stressed 0.90 fixing',
      columns: LEDGER_COLS,
      rows: [
        led('Cocoa · Mar', 'alert', ['Cocoa · Mar', '2026-12', 'Closing MTM', 'EUR 114.0', 'EUR 108.0 at 0.90', '−6.0 EUR']),
        led('Cocoa · Mar', 'warn', ['Cocoa · Mar', '2027-03 (M+3)', 'Forward MTM', 'EUR 148.2', 'EUR 140.4 at 0.90', '−7.8 EUR']),
        led('Cocoa · Mar', 'warn', ['Cocoa · Mar', '2027-09 (M+9)', 'Forward MTM', 'EUR 188.1', 'EUR 178.2 at 0.90', '−9.9 EUR']),
        led('Sugar · May', 'ok', ['Sugar · May', '2026-12', 'Closing MTM', 'EUR 28.5', 'EUR 27.0 at 0.90', '−1.5 EUR']),
        led('Butter · Jul', 'warn', ['Butter · Jul', '2026-12', 'Closing MTM', 'EUR 76.0', 'EUR 72.0 at 0.90', '−4.0 EUR']),
        led('COVER-RATIO', 'warn', ['Cocoa · Mar', '2026-12', 'Physical cover ratio', '75%', '100% target', '−25 pts']),
        led('COVER-RATIO', 'ok', ['Sugar · May', '2026-12', 'Physical cover ratio', '75%', '100% target', '−25 pts']),
        led('FX-FIXING', 'warn', ['All books', '2026-12', 'Total closing MTM', 'EUR 218.5', 'EUR 207.0 at 0.90', '−11.5 EUR']),
        led('ICE-CURVE', 'ok', ['Cocoa · Mar', '2027-09 (M+9)', 'Forward mark', 'USD 166/t', 'USD 140/t spot', '+USD 26/t']),
      ],
    },
    supporting: {
      caption: 'Physical cocoa forward contracts, fixing tickets and paper-leg rehearsals behind the MTM bridge',
      columns: SUPPORT_COLS,
      rows: [
        sup('Cocoa · Mar', 'FWD-COC-2603', 'Physical forward', ['Cocoa · Mar', 'Physical forward', '2026-12-28 08:20+01:00', 'Fixed purchase 4 t at USD 100/t, delivery 2027-03; 3 t remain after December call-off.']),
        sup('Cocoa · Mar', 'CALL-COC-1207', 'Delivery call-off', ['Cocoa · Mar', 'Delivery call-off', '2026-12-07 14:10+01:00', 'One tonne consumed by the roaster; open tonnes fall from 4 to 3, no realised cash implied.']),
        sup('Sugar · May', 'FWD-SUG-2605', 'Physical forward', ['Sugar · May', 'Physical forward', '2026-12-28 08:45+01:00', 'Fixed purchase 8 t at USD 70/t, delivery 2027-05; 6 t remain open.']),
        sup('Butter · Jul', 'FWD-BUT-2607', 'Physical forward', ['Butter · Jul', 'Physical forward', '2026-12-28 09:10+01:00', 'Fixed purchase 5 t at USD 110/t, delivery 2027-07; 4 t remain open.']),
        sup('FX-FIXING', 'FXT-4410', 'FX ticket', ['FX-FIXING', 'FX ticket', '2026-12-28 09:30+01:00', 'EUR/USD fixing 0.95 booked at close; prior close 0.90.']),
        sup('FX-FIXING', 'FXT-4415', 'FX ticket', ['FX-FIXING', 'FX ticket', '2026-12-28 10:00+01:00', 'Rehearsal fixing at 0.90 reduces total book MTM by EUR 11.5.']),
        sup('ICE-CURVE', 'ICE-SNAP-1228', 'Curve snapshot', ['ICE-CURVE', 'Curve snapshot', '2026-12-28 10:30+01:00', 'ICE cocoa settlement curve captured for tenors spot to M+9, synthetic snapshot.']),
        sup('COVER-RATIO', 'COV-PHY-1228', 'Cover report', ['COVER-RATIO', 'Cover report', '2026-12-28 11:00+01:00', 'Physical cover 75% on cocoa March and sugar May; butter July at 80%.']),
        sup('Butter · Jul', 'PAPER-RH-0042', 'Paper-leg rehearsal', ['Butter · Jul', 'Paper-leg rehearsal', '2026-12-28 11:45+01:00', 'Rehearsal of +10% forward shock: EUR 7.6 MTM gain, session-only, no order sent.']),
      ],
    },
    history: {
      caption: 'Prior revaluation reviews and hedge decisions for the cocoa book',
      columns: HISTORY_COLS,
      rows: [
        his('Cocoa · Mar', 'MTM-2026-Q3', 'Price & FX Walk', ['MTM-2026-Q3', 'Cocoa · Mar', '2026-09-30', 'Price step explained EUR 80 of the EUR 96 revaluation; FX the rest.', 'Split price from FX before judging hedge performance.']),
        his('FX-FIXING', 'MTM-2026-Q2', 'Forward & Fixing Stress', ['MTM-2026-Q2', 'FX-FIXING', '2026-06-30', 'A 0.05 fixing move changed book MTM by EUR 9.', 'Stress fixing in 0.05 steps alongside price shocks.']),
        his('COVER-RATIO', 'MTM-2026-Q1', 'Hedge Roll Queue', ['MTM-2026-Q1', 'COVER-RATIO', '2026-03-31', 'Cover fell to 60% after delivery delays; late roll cost EUR 14.', 'Roll the hedge when cover drops below 70%.']),
        his('ICE-CURVE', 'MTM-2025-Q4', 'Prior Close Book', ['MTM-2025-Q4', 'ICE-CURVE', '2025-12-31', 'Curve flattened by 4% overnight; MTM gain of EUR 22 evaporated.', 'Never treat forward MTM as realised cash.']),
        his('Butter · Jul', 'MTM-2025-Q3', 'Forward & Fixing Stress', ['MTM-2025-Q3', 'Butter · Jul', '2025-09-30', 'Butter paper leg over-hedged by 1 t, loss EUR 6.', 'Size paper legs to open tonnes, not opening tonnes.']),
        his('Sugar · May', 'MTM-2025-Q2', 'Price & FX Walk', ['MTM-2025-Q2', 'Sugar · May', '2025-06-30', 'Sugar book steady; FX translation explained all movement.', 'Low price volatility books still carry FX exposure.']),
      ],
    },
  },
  decisions: {
    guardrailNote: 'Rehearsal only: no order, hedge or fixing is sent to any trading venue. MTM is revaluation, never realised cash.',
    owners: ['Head of Commodity Risk', 'Treasury FX Desk', 'Procurement Director'],
    presets: [
      pre('roll-cocoa-mar-hedge', 'Roll cocoa March hedge to restore cover above 90%', 'operational', false,
        'Roll 1 t of cover into the July window; cover returns from 75% towards 100% of open tonnes.'),
      pre('fx-hedge-fixing-095', 'Lock EUR/USD fixing at 0.95 for cocoa and butter', 'commercial', false,
        'Fix the rate for the open USD exposure; removes the −11.5 EUR sensitivity at 0.90.'),
      pre('verify-curve-snapshot', 'Re-verify ICE curve snapshot before approving roll', 'verification', false,
        'Confirm the 2026-12-28 10:30+01:00 settlement snapshot and tenor mapping.'),
      pre('hold-no-action', 'Hold and report the −6 EUR fixing sensitivity', 'operational', false,
        'Report baseline EUR 114 and the 0.90 counterfactual EUR 108 to the risk committee.'),
    ],
  },
};

// ---------------------------------------------------------------- 12
const DOSSIER_12 = {
  id: '12',
  persona: 'Commercial Director',
  mission: 'Isolate omnichannel promotion contribution erosion across Store, Delivery and Collection using mature 30-day return cohorts before repeating a campaign.',
  stageLabels: [
    '1 · Omnichannel Lanes',
    '2 · Gross-to-Contribution Walk',
    '3 · Campaign & Cohort Stress',
    '4 · Commercial Action Queue',
  ],
  defaultEntity: 'Apparel-Delivery',
  entities: [
    ent('Apparel-Delivery', ['Apparel · Delivery', 'Delivery'], 'Apparel · Delivery', 'alert', '−1,300 EUR (−15.5%)',
      'Promotion Apparel · Delivery turns EUR 12,000 gross into EUR 8,400 net sales and −1,300 EUR contribution after EUR 1,800 fulfilment and EUR 600 return handling.'),
    ent('Apparel-Store', ['Apparel · Store', 'Store'], 'Apparel · Store', 'ok', '+600 EUR (+7.1%)',
      'Promotion Apparel · Store retains +600 EUR (+7.1%) contribution on EUR 8,400 net sales with EUR 300 fulfilment and EUR 200 handling.'),
    ent('Apparel-Collection', ['Apparel · Collection', 'Collection'], 'Apparel · Collection', 'ok', '+300 EUR (+3.6%)',
      'Promotion Apparel · Collection keeps +300 EUR (+3.6%) contribution after EUR 600 locker/counter fulfilment and EUR 200 handling.'),
    ent('Home-Delivery', ['Home · Delivery'], 'Home · Delivery', 'alert', '−2,200 EUR (−44.0%)',
      'Promotion Home · Delivery loses −2,200 EUR (−44.0%) on EUR 5,000 net sales due to bulky two-parcel last-mile charges.'),
    ent('Outdoor-Delivery', ['Outdoor · Delivery'], 'Outdoor · Delivery', 'warn', '−1,400 EUR (−12.7%)',
      'Promotion Outdoor · Delivery loses −1,400 EUR (−12.7%) on EUR 11,000 net sales after EUR 2,100 size-exchange refunds and EUR 600 handling.'),
    ent('Grocery-Unclosed', ['Grocery · Delivery', 'Grocery'], 'Grocery · Unclosed cohort', 'unknown', 'Unknown margin',
      '2026-12 Grocery · Delivery 30-day return and carrier surcharge window is still open; contribution is Unknown and never ranked.',
      { unknown: true }),
  ],
  chart: {
    archetype: 'waterfall',
    title: 'Promotion Apparel · Delivery drops from EUR 12,000 gross to −1,300 EUR after fulfilment and return handling',
    subtitle: 'Mature 30-day cohort gross-to-contribution walk, Apparel · Delivery (Promotion), EUR',
    unit: 'EUR',
    items: [
      { entityId: 'Apparel-Delivery', label: 'Gross sales', delta: 12000, cumulative: 12000, kind: 'start', display: '12,000' },
      { entityId: 'Apparel-Delivery', label: 'Promo discount', delta: -2400, cumulative: 9600, kind: 'neg', display: '−2,400' },
      { entityId: 'Apparel-Delivery', label: '30d refunds', delta: -1200, cumulative: 8400, kind: 'neg', display: '−1,200' },
      { entityId: 'Apparel-Store', label: 'Product cost', delta: -6700, cumulative: 1700, kind: 'neg', display: '−6,700' },
      { entityId: 'Apparel-Collection', label: 'Shared service', delta: -600, cumulative: 1100, kind: 'neg', display: '−600' },
      { entityId: 'Home-Delivery', label: 'Delivery charge', delta: -1800, cumulative: -700, kind: 'neg', display: '−1,800' },
      { entityId: 'Outdoor-Delivery', label: 'Return handling', delta: -600, cumulative: -1300, kind: 'neg', display: '−600' },
      { entityId: 'Apparel-Delivery', label: 'Contribution', delta: -1300, cumulative: -1300, kind: 'total', display: '−1,300' },
    ],
  },
  dossier: {
    ledger: {
      caption: 'Mature 30-day cohort channel profitability ledger: Promotion vs Regular campaign (EUR)',
      columns: LEDGER_COLS,
      rows: [
        led('Apparel-Delivery', 'alert', ['Apparel · Delivery', '2026-Q4 Mature', 'Channel contribution', '−1,300 (−15.5%)', '+300 Regular', '−1,600']),
        led('Apparel-Store', 'ok', ['Apparel · Store', '2026-Q4 Mature', 'Channel contribution', '+600 (+7.1%)', '+2,200 Regular', '−1,600']),
        led('Apparel-Collection', 'ok', ['Apparel · Collection', '2026-Q4 Mature', 'Channel contribution', '+300 (+3.6%)', '+1,900 Regular', '−1,600']),
        led('Home-Delivery', 'alert', ['Home · Delivery', '2026-Q4 Mature', 'Channel contribution', '−2,200 (−44.0%)', '−600 Regular', '−1,600']),
        led('Outdoor-Delivery', 'warn', ['Outdoor · Delivery', '2026-Q4 Mature', 'Channel contribution', '−1,400 (−12.7%)', '+200 Regular', '−1,600']),
        led('Grocery-Unclosed', 'unknown', ['Grocery · Delivery', '2026-12 Open', 'Channel contribution', null, null, null]),
        led('Apparel-Delivery', 'alert', ['Apparel · Delivery', '2026-Q4 Mature', 'Return + fulfilment drag', '−2,400', '−800 Collection', '−1,600']),
        led('Apparel-Collection', 'ok', ['Apparel · Collection', '2026-Q4 Mature', 'Net sales after refunds', '8,400', '10,000 Regular', '−1,600']),
      ],
    },
    supporting: {
      caption: 'Supporting carrier manifests, split-parcel allocations and returns grading slips',
      columns: SUPPORT_COLS,
      rows: [
        sup('Apparel-Delivery', 'CAR-88410', 'Carrier invoice', ['Apparel-Delivery', 'Carrier invoice', '2026-12-18 14:10+01:00', 'Split warehouse dispatch billed 2 parcels on 34% of promo baskets; EUR 1,800 allocated once by post-discount line share.']),
        sup('Apparel-Delivery', 'RET-44102', 'Returns grading', ['Apparel-Delivery', 'Returns grading', '2026-12-21 09:35+01:00', '24.8% return incidence on multi-size promo baskets; EUR 600 steam/re-bagging handling plus EUR 1,200 refunds.']),
        sup('Home-Delivery', 'CAR-88455', 'Bulky surcharge', ['Home-Delivery', 'Bulky surcharge', '2026-12-19 16:45+01:00', 'Two-person Home · Delivery surcharge pushed fulfilment + handling to EUR 2,400 against EUR 5,000 net sales.']),
        sup('Outdoor-Delivery', 'RET-44189', 'Returns grading', ['Outdoor-Delivery', 'Returns grading', '2026-12-22 11:20+01:00', 'Shell-jacket size bracketing drove EUR 2,100 refunds; 18% graded B-stock without recoverable full margin.']),
        sup('Apparel-Collection', 'COL-12004', 'Store collection', ['Apparel-Collection', 'Store collection', '2026-12-20 17:05+01:00', 'Consolidated store van drop capped fulfilment at EUR 600 and cut return handling to EUR 200 via in-store try-on.']),
        sup('Apparel-Store', 'POS-90312', 'Store POS audit', ['Apparel-Store', 'Store POS audit', '2026-12-20 19:00+01:00', '60% shared service pool (EUR 600 of EUR 1,000) allocated prior to channel filter so store margin is not overstated.']),
        sup('Grocery-Unclosed', 'COH-202612', 'Cohort lock gate', ['Grocery-Unclosed', 'Cohort lock gate', '2026-12-28 08:00+01:00', 'Carrier fuel reconciliation and 30-day claims close 2027-01-15; margin withheld as Unknown until cohort locks.']),
      ],
    },
    history: {
      caption: 'Prior promotional cohort post-mortems and fulfilment policy changes',
      columns: HISTORY_COLS,
      rows: [
        his('Apparel-Delivery', 'PRM-2026-Q2', 'Gross-to-Contribution Walk', ['PRM-2026-Q2', 'Apparel-Delivery', '2026-06-30', 'Free-delivery threshold at EUR 35 hid −14.2% contribution once 30-day size-bracketing returns settled.', 'Raise free-delivery floor to EUR 65 on promo SKUs or steer to free Store Collection.']),
        his('Home-Delivery', 'PRM-2026-Q1', 'Omnichannel Lanes', ['PRM-2026-Q1', 'Home-Delivery', '2026-03-31', 'Flat 20% sitewide code pushed bulky Home · Delivery to −2,150 EUR cohort loss.', 'Exclude two-man bulky SKUs from free-shipping promo codes.']),
        his('Apparel-Collection', 'PRM-2025-Q4', 'Campaign & Cohort Stress', ['PRM-2025-Q4', 'Apparel-Collection', '2025-12-31', 'EUR 3 Collection voucher shifted 28% of promo orders from home delivery and preserved +4.1% contribution.', 'Incentivise Collection on high-return Apparel categories.']),
        his('Outdoor-Delivery', 'PRM-2026-Q3', 'Gross-to-Contribution Walk', ['PRM-2026-Q3', 'Outdoor-Delivery', '2026-09-30', 'Fit-guide prompt cut multi-size Outdoor refunds by 4.6 percentage points.', 'Gate Outdoor promo checkout with chest/sleeve fit selector.']),
        his('Grocery-Unclosed', 'PRM-2025-Q3', 'Campaign & Cohort Stress', ['PRM-2025-Q3', 'Grocery-Unclosed', '2025-09-30', 'Early day-7 margin read overstated promo contribution by +9.4 pts before late carrier claims.', 'Never rank an unclosed return/carrier cohort; mark Unknown.']),
      ],
    },
  },
  decisions: {
    guardrailNote: 'Rehearsal only: no ERP price book, OMS shipping rule or promotional calendar is written. Unclosed cohorts stay Unknown and cannot be ranked as profitable.',
    owners: ['Commercial Director', 'Head of Omnichannel Fulfilment', 'Merchandising Finance Lead'],
    presets: [
      pre('steer-collection-apparel', 'Raise promo free-delivery threshold & incentivise Store Collection', 'commercial', false,
        'Set EUR 65 free-delivery floor on Promotion Apparel and shift baskets to +300 EUR Store Collection lane.'),
      pre('exclude-bulky-home-promo', 'Exclude bulky Home · Delivery from free-carrier promo', 'commercial', false,
        'Apply EUR 14 bulky carrier co-pay on Home · Delivery promotions to eliminate the −2,200 EUR cohort loss.'),
      pre('hold-unclosed-grocery-audit', 'Hold Grocery · Unclosed cohort until 30-day carrier lock', 'verification', true,
        'Await 2027-01-15 carrier & refund settlement before publishing Grocery · Delivery ranking; keep Unknown.'),
      pre('cap-split-parcel-routing', 'Cap split-warehouse dispatch on discounted Apparel baskets', 'operational', false,
        'Hold non-urgent promo Apparel items 12 h for single-parcel consolidation to cut EUR 1,800 delivery drag.'),
    ],
  },
};

// ---------------------------------------------------------------- 21
// Hold net 7,192 EUR; Reallocate 140u net 10,872 EUR; Clearance -30% net 8,688 EUR; advantage +2,184 EUR.
const DOSSIER_21 = {
  id: '21',
  persona: 'VP Merchandising',
  mission: 'Choose between reallocating 140 units and a -30% chain markdown once BOPIS and display ringfences and stale RFID counts are priced.',
  stageLabels: [
    '1 · Store-SKU Sell-Through',
    '2 · BOPIS & Display Ringfence',
    '3 · RFID Audit & Halo',
    '4 · Reallocation Queue',
  ],
  defaultEntity: 'STR-04',
  entities: [
    ent('STR-01', ['Flagship-North', 'Flagship-01'], 'Flagship-North', 'ok', '190 u exportable',
      'Flagship-North holds 220 u, ringfences 18 BOPIS plus 12 display, leaving 190 u exportable; donates 140 u.'),
    ent('STR-02', ['Hub-Central'], 'Hub-Central', 'ok', '+80 u receiving',
      'Hub-Central receives 80 u of the transfer and lifts net margin from 1,920 to 4,200 EUR.'),
    ent('STR-03', ['Store-West'], 'Store-West', 'warn', '0 u exportable',
      'Store-West holds 9 u with 6 BOPIS and 4 display ringfenced, so 0 u are exportable; it receives 60 u.'),
    ent('STR-04', ['Store-Harbor'], 'Store-Harbor', 'unknown', 'Unknown · RFID 47 d',
      'Store-Harbor RFID cycle count is 47 d old against a 30 d ceiling, so exportable stock is Unknown.',
      { unknown: true }),
    ent('STYLE-402', ['SKU-8842', 'Sibling'], 'STYLE-402 sibling', 'warn', '−1,120 EUR halo',
      'Chain markdown pulls EUR 1,120 of full-price sibling margin from STYLE-402 (cross-elasticity −0.35).'),
    ent('BOPIS-POOL', ['BOPIS'], 'BOPIS pool', 'ok', '960 EUR protected',
      'BOPIS reservations of 960 EUR are ringfenced first and are never part of the transfer or markdown base.'),
  ],
  chart: {
    archetype: 'bars',
    title: 'Reallocating 140 u beats a -30% markdown by 2,184 EUR across the three verified stores',
    subtitle: 'Net margin per store, Hold baseline versus Reallocate 140u, 2026-12 trading cut, EUR',
    unit: 'EUR',
    target: { value: 8688, label: 'Clearance -30% chain net 8,688 EUR' },
    items: [
      { entityId: 'STR-01', label: 'Flagship-North', baseline: 3840, actual: 3640, display: '3,640', status: 'ok' },
      { entityId: 'STR-02', label: 'Hub-Central', baseline: 1920, actual: 4200, display: '4,200', status: 'ok' },
      { entityId: 'STR-03', label: 'Store-West', baseline: 1432, actual: 3032, display: '3,032', status: 'warn' },
      { entityId: 'STR-04', label: 'Store-Harbor', baseline: null, actual: null, display: 'Unknown', status: 'unknown' },
      { entityId: 'STYLE-402', label: 'STYLE-402 halo', baseline: 0, actual: -1120, display: '−1,120', status: 'warn' },
    ],
  },
  dossier: {
    ledger: {
      caption: 'Store-SKU ledger for SKU-8840: on hand, ringfence, exportable units and net margin by strategy (EUR)',
      columns: LEDGER_COLS,
      rows: [
        led('STR-01', 'ok', ['Flagship-North', '2026-12', 'Net margin', '3,640', '3,840 Hold', '−200']),
        led('STR-02', 'ok', ['Hub-Central', '2026-12', 'Net margin', '4,200', '1,920 Hold', '+2,280']),
        led('STR-03', 'warn', ['Store-West', '2026-12', 'Net margin', '3,032', '1,432 Hold', '+1,600']),
        led('STR-04', 'unknown', ['Store-Harbor', '2026-12', 'Net margin', null, null, null]),
        led('STR-01', 'ok', ['Flagship-North', '2026-12', 'Exportable units', '190 u', '50 u after transfer', '−140 u']),
        led('STR-03', 'warn', ['Store-West', '2026-12', 'Exportable units', '0 u', '0 u', '0 u']),
        led('STR-04', 'unknown', ['Store-Harbor', '2026-12', 'Exportable units', null, null, null]),
        led('STR-01', 'ok', ['Chain total', '2026-12', 'Net margin vs Clearance -30%', '10,872', '8,688', '+2,184']),
        led('STR-02', 'ok', ['Chain total', '2026-12', 'Net margin vs Hold', '10,872', '7,192', '+3,680']),
      ],
    },
    supporting: {
      caption: 'RFID cycle-count and BOPIS ringfence logs behind the exportable-stock figures',
      columns: SUPPORT_COLS,
      rows: [
        sup('STR-04', 'RFID-HAR-0411', 'RFID cycle count', ['STR-04', 'RFID cycle count', '2026-11-11 06:40+01:00', 'Last verified count 47 d ago; exceeds the 30 d ceiling, stock marked Unknown.']),
        sup('STR-04', 'RFID-HAR-ALERT', 'RFID alert', ['STR-04', 'RFID alert', '2026-12-28 07:00+01:00', 'Cycle count overdue; automatic transfer picks excluded for Store-Harbor.']),
        sup('STR-01', 'RFID-FLN-1222', 'RFID cycle count', ['STR-01', 'RFID cycle count', '2026-12-22 06:30+01:00', 'Verified 6 d ago: 220 u on hand, variance 0 u.']),
        sup('STR-02', 'RFID-HUB-1224', 'RFID cycle count', ['STR-02', 'RFID cycle count', '2026-12-24 06:30+01:00', 'Verified 4 d ago: 24 u on hand before transfer.']),
        sup('STR-03', 'BOPIS-WST-1228', 'BOPIS ringfence', ['STR-03', 'BOPIS ringfence', '2026-12-28 08:10+01:00', 'Store-West reserves 6 u BOPIS plus 4 u display minimum against 9 u on hand: 0 u exportable.']),
        sup('STR-01', 'BOPIS-FLN-1228', 'BOPIS ringfence', ['STR-01', 'BOPIS ringfence', '2026-12-28 08:15+01:00', 'Flagship-North ringfences 18 u BOPIS and 12 u display before any export.']),
        sup('BOPIS-POOL', 'BOPIS-POOL-1228', 'BOPIS pool', ['BOPIS-POOL', 'BOPIS pool', '2026-12-28 08:30+01:00', 'Pool of EUR 960 margin protected from markdown and transfer.']),
        sup('STR-02', 'TRF-0140-A', 'Transfer plan', ['STR-02', 'Transfer plan', '2026-12-28 09:00+01:00', 'Move 80 u to Hub-Central; pick-pack and freight EUR 336 at EUR 2.40 per u split.']),
        sup('STR-03', 'TRF-0140-B', 'Transfer plan', ['STR-03', 'Transfer plan', '2026-12-28 09:05+01:00', 'Move 60 u to Store-West; total logistics for 140 u is EUR 588 in the margin bridge.']),
        sup('STYLE-402', 'HALO-402-1228', 'Halo estimate', ['STYLE-402', 'Halo estimate', '2026-12-28 09:30+01:00', 'A -30% markdown on STYLE-401 loses EUR 1,120 sibling margin.']),
      ],
    },
    history: {
      caption: 'Prior seasonal markdown and reallocation decisions used as comparables',
      columns: HISTORY_COLS,
      rows: [
        his('STR-01', 'MKD-2026-AUT', 'Reallocation Queue', ['MKD-2026-AUT', 'STR-01', '2026-10-31', 'Autumn reallocation of 120 u achieved 90% full-price sell-through.', 'Move stock to stores with unmet demand before discounting.']),
        his('STYLE-402', 'MKD-2026-SUM', 'RFID Audit & Halo', ['MKD-2026-SUM', 'STYLE-402', '2026-08-31', 'Chain markdown cannibalised sibling margin by EUR 980.', 'Always price the sibling halo before a chain markdown.']),
        his('STR-04', 'RFID-2026-Q3', 'RFID Audit & Halo', ['RFID-2026-Q3', 'STR-04', '2026-09-30', 'A transfer from a stale-count store found 14 u phantom stock and lost EUR 310.', 'Never export from a store with an overdue RFID count.']),
        his('STR-03', 'BOP-2026-Q2', 'BOPIS & Display Ringfence', ['BOP-2026-Q2', 'STR-03', '2026-06-30', 'Exporting through BOPIS reservations caused 11 cancelled pickups.', 'Deduct BOPIS and display minimums first.']),
        his('STR-02', 'MKD-2026-SPR', 'Store-SKU Sell-Through', ['MKD-2026-SPR', 'STR-02', '2026-04-30', 'Hub-Central stocked out for 9 d with 140 u unmet demand.', 'Rank receivers by unmet demand and weeks of supply.']),
        his('STR-01', 'MKD-2025-WIN', 'Reallocation Queue', ['MKD-2025-WIN', 'STR-01', '2025-12-31', 'Clearance of -30% returned EUR 8,100 versus EUR 9,900 for transfers.', 'Compare net contribution after logistics and returns, not gross.']),
      ],
    },
  },
  decisions: {
    guardrailNote: 'Session-only merchandising rehearsal: no POS, OMS or WMS writes. Stores with overdue RFID counts stay Unknown and are never exportable.',
    owners: ['VP Merchandising', 'Regional Store Operations', 'Inventory Control Lead'],
    presets: [
      pre('realloc-140u', 'Reallocate 140u from Flagship-North (STR-01) to Hub-Central and Store-West', 'operational', false,
        'Move 80 u to Hub-Central and 60 u to Store-West for 10,872 EUR net, +2,184 EUR over a -30% markdown.'),
      pre('markdown-20-selective', 'Apply -20% selective markdown', 'commercial', false,
        'Mark down verified stores only, keep the BOPIS pool and STYLE-402 halo priced in.'),
      pre('rfid-audit-harbor', 'Dispatch RFID cycle-count audit before markdown/export', 'verification', true,
        'Count Store-Harbor stock first; it stays Unknown and excluded until the count is verified.'),
    ],
  },
};

const deepFreeze = value => {
  if (value && typeof value == 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
};

export const WORKFLOW_DOSSIERS_B = deepFreeze({
  '01': DOSSIER_01,
  '02': DOSSIER_02,
  '06': DOSSIER_06,
  '12': DOSSIER_12,
  '21': DOSSIER_21,
});
