// 03 Root Cause Investigator — Visual Plant OEE Breakdown, 12-Batch Stream Explorer,
// Multi-Source Batch Snapshot Dossier (Process Logs, CMMS Slips, Parts Invoices, Past RCAs),
// and RCA + CAPA Proposal Queue. Zero raw hex colours, zero innerHTML, zero inline styles.

const STORAGE_KEY = 'fad.rcaQueue.v1';

export const PLANT_EQUIPMENT = [
  {
    id: 'AST-UTL-01',
    name: 'CIP & Air Manifold Skid',
    shortName: 'CIP & Air Manifold',
    line: 'Filler',
    zone: 'Upstream Utility',
    avail: 98.2,
    perf: 98.8,
    qual: 99.4,
    oee: 96.4,
    speed: '6.2 bar / 78 C',
    unionedStop: 4,
    status: 'Air dip -0.35 bar',
    tone: 'action',
  },
  {
    id: 'AST-FIL-01',
    name: 'Servo Starwheel Infeed',
    shortName: 'Servo Starwheel',
    line: 'Filler',
    zone: 'Filler Cell',
    avail: 91.5,
    perf: 93.4,
    qual: 98.5,
    oee: 84.2,
    speed: '348 / 400 bpm',
    unionedStop: 12,
    status: '+4.4 C bearing warm',
    tone: 'action',
  },
  {
    id: 'AST-FIL-02',
    name: '24-Head Rotary Turret Filler',
    shortName: '24-Head Turret Filler',
    line: 'Filler',
    zone: 'Filler Cell',
    avail: 81.6,
    perf: 86.2,
    qual: 92.1,
    oee: 64.8,
    speed: '312 / 400 bpm',
    unionedStop: 30,
    status: 'BOTTLENECK · 30m',
    tone: 'warn',
  },
  {
    id: 'AST-CHK-01',
    name: 'Vision & Checkweigher Gate',
    shortName: 'Vision Checkweigher',
    line: 'Filler',
    zone: 'Inline QC',
    avail: 95.4,
    perf: 96.0,
    qual: 97.3,
    oee: 89.1,
    speed: '1,420 rejects gated',
    unionedStop: 6,
    status: 'Cpk 0.86 on B-04',
    tone: 'neutral',
  },
  {
    id: 'AST-PAK-01',
    name: 'Induction Sealer & Case Packer',
    shortName: 'Induction Case Packer',
    line: 'Packing',
    zone: 'Packing Cell',
    avail: 86.8,
    perf: 91.2,
    qual: 96.2,
    oee: 76.2,
    speed: '26 / 32 cpm',
    unionedStop: 22,
    status: '22m unioned hold',
    tone: 'warn',
  },
  {
    id: 'AST-PAL-01',
    name: 'Stretch Palletiser & QA Bay',
    shortName: 'Palletiser & QA Bay',
    line: 'Packing',
    zone: 'End of Line',
    plcStatus: 'live',
    avail: 94.6,
    perf: 94.2,
    qual: 97.1,
    oee: 86.5,
    speed: '2 pallets on QA hold',
    unionedStop: 8,
    status: 'Hold cage active',
    tone: 'action',
  },
  {
    id: 'AST-FIL-2B',
    name: 'Filler 2 · Parallel Rotary Cell',
    shortName: 'Filler 2',
    line: 'Filler 2',
    zone: 'Parallel Cell',
    plcStatus: 'silent',
    avail: null,
    perf: null,
    qual: null,
    oee: null,
    speed: 'Unknown · PLC silent >90s',
    unionedStop: null,
    status: 'Unknown · Silent PLC',
    tone: 'unknown',
  },
];

export function computeHallOeeSummary(equipment = PLANT_EQUIPMENT) {
  const list = Array.isArray(equipment) ? equipment : [];
  const reporting = list.filter(eq =>
    eq && eq.plcStatus !== 'silent'
    && Number.isFinite(eq.oee)
    && Number.isFinite(eq.avail)
    && Number.isFinite(eq.perf)
    && Number.isFinite(eq.qual));
  const silent = list.filter(eq => eq && !reporting.includes(eq));
  const mean = key => (reporting.length
    ? Math.round((reporting.reduce((acc, eq) => acc + eq[key], 0) / reporting.length) * 10) / 10
    : null);
  return {
    reportingCount: reporting.length,
    silentCount: silent.length,
    silentIds: silent.map(eq => eq.id),
    silentNames: silent.map(eq => eq.shortName || eq.name),
    stationMeanOee: mean('oee'),
    hallNetOee: 73.7,
    availability: 88.6,
    performance: 90.6,
    quality: 91.8,
  };
}

export const SIX_BIG_LOSSES = [
  { label: 'Scheduled shift time', start: 0, span: 480, kind: 'base', right: '480m · 100%' },
  { label: 'Planned CIP & changeover', start: 456, span: 24, kind: 'plan', right: '-24m · Load 456m' },
  { label: '1-2 Unplanned stops', start: 404, span: 52, kind: 'warn', right: '-52m · A 88.6%' },
  { label: '3-4 Micro-stops & speed', start: 366, span: 38, kind: 'neutral', right: '-38m · P 90.6%' },
  { label: '5-6 Seal scrap & QA hold', start: 336, span: 30, kind: 'warn', right: '-30m · Q 91.8%' },
  { label: 'Valuable time (Net OEE)', start: 0, span: 336, kind: 'ok', right: '336m · OEE 73.7%' },
];

export const CAMPAIGN_BATCHES = [
  {
    id: 'B-2026-1217-01', short: 'B01', sku: 'OAT-BARISTA-1L', window: '18:00..19:50',
    units: 16800, quality: 96.4, fpy: 99.1, cpk: 1.54, sealN: 17.8, rejects: 148, stopMin: 0,
    disposition: 'RELEASED', asset: 'AST-FIL-01', incidentId: 'INC-301',
    lots: { product: 'LOT-SLURRY-879', seal: 'LOT-PTFE-41A', foil: 'LOT-FOIL-18B' },
    stream: {
      press: [6.2, 6.2, 6.1, 6.2, 6.2, 6.1, 6.2, 6.2, 6.1, 6.2, 6.2, 6.1, 6.2],
      temp:  [58.0, 58.2, 58.4, 58.5, 58.4, 58.6, 58.5, 58.4, 58.3, 58.5, 58.4, 58.3, 58.2],
      sigma: [1.1, 1.2, 1.1, 1.2, 1.2, 1.1, 1.3, 1.2, 1.1, 1.2, 1.1, 1.2, 1.1],
    },
  },
  {
    id: 'B-2026-1217-02', short: 'B02', sku: 'OAT-BARISTA-1L', window: '20:00..21:50',
    units: 16600, quality: 95.1, fpy: 98.8, cpk: 1.48, sealN: 17.5, rejects: 192, stopMin: 2,
    disposition: 'RELEASED', asset: 'AST-FIL-01', incidentId: 'INC-301',
    lots: { product: 'LOT-SLURRY-879', seal: 'LOT-PTFE-41A', foil: 'LOT-FOIL-18B' },
    stream: {
      press: [6.2, 6.1, 6.1, 6.2, 6.1, 6.1, 6.2, 6.1, 6.2, 6.1, 6.1, 6.2, 6.1],
      temp:  [58.4, 58.6, 58.9, 59.1, 59.0, 58.8, 58.7, 58.9, 58.8, 58.6, 58.5, 58.6, 58.4],
      sigma: [1.2, 1.2, 1.3, 1.3, 1.2, 1.3, 1.2, 1.2, 1.3, 1.2, 1.2, 1.1, 1.2],
    },
  },
  {
    id: 'B-2026-1217-03', short: 'B03', sku: 'ALMOND-UNSW-1L', window: '22:15..00:05',
    units: 16200, quality: 93.8, fpy: 98.4, cpk: 1.41, sealN: 17.1, rejects: 254, stopMin: 4,
    disposition: 'RELEASED', asset: 'AST-UTL-01', incidentId: 'INC-301',
    lots: { product: 'LOT-SLURRY-880', seal: 'LOT-PTFE-44B', foil: 'LOT-FOIL-19C' },
    stream: {
      press: [6.1, 6.1, 6.0, 6.0, 5.9, 6.0, 6.1, 6.1, 6.0, 6.1, 6.1, 6.0, 6.1],
      temp:  [58.5, 58.8, 59.2, 59.4, 59.5, 59.3, 59.0, 58.9, 58.8, 58.7, 58.8, 58.7, 58.6],
      sigma: [1.3, 1.4, 1.4, 1.5, 1.6, 1.5, 1.4, 1.3, 1.3, 1.4, 1.3, 1.3, 1.2],
    },
  },
  {
    id: 'B-2026-1218-04', short: 'B04', sku: 'OAT-BARISTA-1L', window: '09:30..10:35',
    units: 15400, quality: 68.4, fpy: 90.8, cpk: 0.86, sealN: 11.2, rejects: 1420, stopMin: 30,
    disposition: 'QA HOLD · LOW QUALITY', asset: 'AST-FIL-02', incidentId: 'INC-301',
    lots: { product: 'LOT-SLURRY-882', seal: 'LOT-PTFE-44B', foil: 'LOT-FOIL-19C' },
    stream: {
      press: [6.2, 6.2, 6.1, 6.0, 5.85, 5.75, 5.70, 5.82, 5.95, 6.05, 6.12, 6.18, 6.20],
      temp:  [58.6, 60.4, 62.8, 63.0, 62.9, 63.2, 63.8, 62.4, 61.0, 60.1, 59.5, 59.1, 58.9],
      sigma: [1.3, 1.5, 1.9, 2.4, 3.6, 4.8, 5.4, 4.9, 3.8, 2.6, 1.9, 1.5, 1.4],
    },
  },
  {
    id: 'B-2026-1218-05', short: 'B05', sku: 'OAT-BARISTA-1L', window: '10:45..12:30',
    units: 15900, quality: 84.6, fpy: 96.1, cpk: 1.18, sealN: 15.2, rejects: 618, stopMin: 8,
    disposition: 'DRIFT WATCH', asset: 'AST-FIL-02', incidentId: 'INC-301',
    lots: { product: 'LOT-SLURRY-882', seal: 'LOT-PTFE-44B', foil: 'LOT-FOIL-19C' },
    stream: {
      press: [6.0, 6.0, 5.95, 5.98, 6.02, 6.05, 6.04, 6.08, 6.10, 6.10, 6.12, 6.12, 6.14],
      temp:  [59.8, 60.2, 60.9, 61.1, 61.0, 60.8, 60.5, 60.2, 60.0, 59.8, 59.6, 59.5, 59.4],
      sigma: [2.1, 2.2, 2.4, 2.5, 2.3, 2.2, 2.0, 1.9, 1.8, 1.8, 1.7, 1.7, 1.6],
    },
  },
  {
    id: 'B-2026-1218-06', short: 'B06', sku: 'OAT-BARISTA-1L', window: '12:40..14:25',
    units: 16700, quality: 94.2, fpy: 98.6, cpk: 1.44, sealN: 17.2, rejects: 230, stopMin: 2,
    disposition: 'RELEASED', asset: 'AST-FIL-01', incidentId: 'INC-301',
    lots: { product: 'LOT-SLURRY-883', seal: 'LOT-PTFE-44B', foil: 'LOT-FOIL-19C' },
    stream: {
      press: [6.15, 6.16, 6.14, 6.15, 6.18, 6.16, 6.15, 6.17, 6.18, 6.16, 6.17, 6.18, 6.18],
      temp:  [58.8, 59.0, 59.1, 59.2, 59.1, 59.0, 58.9, 59.0, 58.9, 58.8, 58.8, 58.7, 58.7],
      sigma: [1.3, 1.3, 1.4, 1.3, 1.3, 1.2, 1.3, 1.2, 1.2, 1.3, 1.2, 1.2, 1.2],
    },
  },
  {
    id: 'B-2026-1218-07', short: 'B07', sku: 'PROTEIN-CACAO-500ML', window: '14:50..16:35',
    units: 17400, quality: 95.8, fpy: 98.9, cpk: 1.51, sealN: 17.6, rejects: 188, stopMin: 0,
    disposition: 'RELEASED', asset: 'AST-CHK-01', incidentId: 'INC-301',
    lots: { product: 'LOT-SLURRY-884', seal: 'LOT-PTFE-44B', foil: 'LOT-FOIL-19C' },
    stream: {
      press: [6.2, 6.2, 6.18, 6.2, 6.21, 6.19, 6.2, 6.2, 6.18, 6.2, 6.2, 6.19, 6.2],
      temp:  [58.4, 58.5, 58.6, 58.6, 58.7, 58.6, 58.5, 58.5, 58.4, 58.5, 58.4, 58.4, 58.3],
      sigma: [1.1, 1.2, 1.2, 1.1, 1.2, 1.2, 1.1, 1.1, 1.2, 1.1, 1.1, 1.2, 1.1],
    },
  },
  {
    id: 'B-2026-1218-08', short: 'B08', sku: 'PROTEIN-CACAO-500ML', window: '16:45..18:30',
    units: 17100, quality: 87.9, fpy: 97.0, cpk: 1.26, sealN: 15.8, rejects: 510, stopMin: 6,
    disposition: 'DRIFT WATCH', asset: 'AST-PAK-01', incidentId: 'INC-302',
    lots: { product: 'LOT-SLURRY-884', seal: 'LOT-PTFE-44B', foil: 'LOT-FOIL-19C' },
    stream: {
      press: [6.15, 6.12, 6.10, 6.08, 6.05, 6.08, 6.10, 6.12, 6.14, 6.15, 6.15, 6.16, 6.16],
      temp:  [59.0, 59.6, 60.4, 61.2, 61.8, 61.5, 61.0, 60.6, 60.2, 59.9, 59.7, 59.5, 59.4],
      sigma: [1.4, 1.6, 1.9, 2.2, 2.4, 2.3, 2.0, 1.8, 1.7, 1.6, 1.5, 1.5, 1.4],
    },
  },
  {
    id: 'B-2026-1218-09', short: 'B09', sku: 'PROTEIN-CACAO-500ML', window: '18:40..20:30',
    units: 15800, quality: 74.2, fpy: 93.4, cpk: 1.02, sealN: 12.6, rejects: 1042, stopMin: 22,
    disposition: 'REWORK · LOW QUALITY', asset: 'AST-PAK-01', incidentId: 'INC-302',
    lots: { product: 'LOT-SLURRY-885', seal: 'LOT-PTFE-44B', foil: 'LOT-FOIL-20A' },
    stream: {
      press: [6.12, 6.10, 6.06, 6.02, 5.96, 5.92, 5.90, 5.96, 6.04, 6.08, 6.12, 6.14, 6.15],
      temp:  [59.8, 61.2, 62.6, 63.9, 64.6, 64.8, 64.2, 63.1, 61.8, 60.9, 60.2, 59.8, 59.5],
      sigma: [1.6, 2.0, 2.6, 3.2, 3.9, 4.3, 4.1, 3.5, 2.8, 2.2, 1.8, 1.6, 1.5],
    },
  },
  {
    id: 'B-2026-1218-10', short: 'B10', sku: 'ALMOND-UNSW-1L', window: '20:50..22:35',
    units: 16400, quality: 92.6, fpy: 98.1, cpk: 1.38, sealN: 16.9, rejects: 310, stopMin: 3,
    disposition: 'RELEASED', asset: 'AST-PAK-01', incidentId: 'INC-302',
    lots: { product: 'LOT-SLURRY-886', seal: 'LOT-PTFE-45C', foil: 'LOT-FOIL-19C' },
    stream: {
      press: [6.18, 6.17, 6.16, 6.18, 6.17, 6.18, 6.19, 6.18, 6.17, 6.18, 6.19, 6.18, 6.19],
      temp:  [58.9, 59.1, 59.3, 59.2, 59.1, 59.0, 59.0, 58.9, 58.8, 58.9, 58.8, 58.7, 58.7],
      sigma: [1.3, 1.4, 1.4, 1.3, 1.4, 1.3, 1.3, 1.2, 1.3, 1.2, 1.2, 1.2, 1.2],
    },
  },
  {
    id: 'B-2026-1218-11', short: 'B11', sku: 'ALMOND-UNSW-1L', window: '22:45..00:30',
    units: 16900, quality: 96.1, fpy: 99.0, cpk: 1.52, sealN: 17.7, rejects: 168, stopMin: 0,
    disposition: 'RELEASED', asset: 'AST-PAL-01', incidentId: 'INC-301',
    lots: { product: 'LOT-SLURRY-886', seal: 'LOT-PTFE-45C', foil: 'LOT-FOIL-19C' },
    stream: {
      press: [6.20, 6.21, 6.19, 6.20, 6.20, 6.21, 6.20, 6.19, 6.20, 6.21, 6.20, 6.20, 6.21],
      temp:  [58.3, 58.4, 58.5, 58.5, 58.4, 58.4, 58.3, 58.4, 58.3, 58.3, 58.2, 58.3, 58.2],
      sigma: [1.1, 1.1, 1.2, 1.1, 1.1, 1.2, 1.1, 1.1, 1.1, 1.2, 1.1, 1.1, 1.1],
    },
  },
  {
    id: 'B-2026-1218-12', short: 'B12', sku: 'OAT-BARISTA-1L', window: '00:45..02:30',
    units: 17200, quality: 97.2, fpy: 99.3, cpk: 1.61, sealN: 18.1, rejects: 120, stopMin: 0,
    disposition: 'RELEASED', asset: 'AST-FIL-02', incidentId: 'INC-301',
    lots: { product: 'LOT-SLURRY-887', seal: 'LOT-PTFE-45C', foil: 'LOT-FOIL-19C' },
    stream: {
      press: [6.21, 6.20, 6.22, 6.21, 6.20, 6.21, 6.22, 6.21, 6.20, 6.21, 6.21, 6.22, 6.21],
      temp:  [58.1, 58.2, 58.2, 58.3, 58.2, 58.2, 58.1, 58.2, 58.1, 58.1, 58.2, 58.1, 58.1],
      sigma: [1.0, 1.1, 1.1, 1.0, 1.1, 1.0, 1.1, 1.0, 1.1, 1.0, 1.0, 1.1, 1.0],
    },
  },
];

const GOLDEN_CONTROL_STREAM = {
  id: 'RUN-CTRL-088',
  press: [6.20, 6.19, 6.20, 6.18, 6.19, 6.20, 6.19, 6.20, 6.18, 6.20, 6.19, 6.20, 6.20],
  temp:  [58.5, 60.1, 62.4, 62.6, 62.3, 61.8, 61.1, 60.4, 59.8, 59.3, 59.0, 58.8, 58.7],
  sigma: [1.2, 1.3, 1.3, 1.4, 1.3, 1.3, 1.2, 1.3, 1.2, 1.2, 1.2, 1.1, 1.2],
};

// Supporting dossier: Process & QC Logs, CMMS Maintenance Slips, Parts Invoices, and Past RCAs
export const SUPPORTING_DOSSIER = [
  {
    id: 'EV-101',
    kind: 'telemetry',
    kindLabel: 'Process Log',
    line: 'Filler',
    asset: 'AST-FIL-01',
    batches: ['B-2026-1218-04', 'ALL'],
    title: 'Heat spike (+4.4 C on infeed drive bearing)',
    detail: 'Bearing shell rose from 58.6 C to 63.0 C at 348 bpm before turret stop.',
    observed: '09:46 UTC (-14m)',
    recorded: '09:46 UTC',
    clock: 'PTP synced',
    hypothesis: 'HYP-THERM',
    stance: 'supports',
    lateRecorded: false,
  },
  {
    id: 'EV-102',
    kind: 'telemetry',
    kindLabel: 'Process Log',
    line: 'Filler',
    asset: 'AST-UTL-01',
    batches: ['B-2026-1218-04', 'B-2026-1218-05', 'ALL'],
    title: 'Supply manifold pressure drop (-0.35 bar during parallel Line-01 CIP)',
    detail: 'Header drooped from 6.15 bar to 5.70 bar when adjacent Line-01 opened CIP flush valve.',
    observed: '09:56 UTC (-4m)',
    recorded: '09:56 UTC',
    clock: 'PTP synced',
    hypothesis: 'HYP-PRESS',
    stance: 'supports',
    lateRecorded: false,
  },
  {
    id: 'EV-103',
    kind: 'telemetry',
    kindLabel: 'Process Log',
    line: 'Filler',
    asset: 'AST-FIL-02',
    batches: ['B-2026-1218-04', 'ALL'],
    title: 'Turret vacuum loss & safety interlock trip (fill sigma 5.4 g)',
    detail: 'Head #07-#11 rotary union lost nitrogen blanket seal; 1,420 cartons diverted to hold cage.',
    observed: '09:59 UTC (-1m)',
    recorded: '09:59 UTC',
    clock: 'PLC seq 4412',
    hypothesis: 'HYP-PRESS',
    stance: 'supports',
    lateRecorded: false,
  },
  {
    id: 'INSP-0950',
    kind: 'telemetry',
    kindLabel: 'QC Handheld',
    line: 'Filler',
    asset: 'AST-FIL-01',
    batches: ['B-2026-1218-04', 'ALL'],
    title: 'Manual rotary seal weep check (observed before stop, synced next shift)',
    detail: 'Operator noted micro-mist at rotary union gland 10m prior to stop; tablet uploaded offline.',
    observed: '09:50 UTC (-10m)',
    recorded: 'Next day 08:15 UTC',
    clock: 'Handheld log (late)',
    hypothesis: 'ALL',
    stance: 'supports',
    lateRecorded: true,
  },
  {
    id: 'RUN-CTRL-088',
    kind: 'telemetry',
    kindLabel: 'Control Batch',
    line: 'Filler',
    asset: 'AST-FIL-01',
    batches: ['ALL'],
    title: 'Matched normal run (same SKU & 30m duration): routine +4.1 C heat spike with 0m stop',
    detail: 'Proves starwheel bearing warm-up (+4 C) occurs on healthy 96+ quality runs without causing stops.',
    observed: 'Prior shift 02:00..02:30 UTC',
    recorded: 'Prior shift 02:31 UTC',
    clock: 'PTP synced',
    hypothesis: 'ALL',
    stance: 'contradicts',
    lateRecorded: false,
  },
  {
    id: 'MWO-8841',
    kind: 'maintenance',
    kindLabel: 'Maintenance Slip',
    line: 'Filler',
    asset: 'AST-FIL-02',
    batches: ['B-2026-1218-04', 'B-2026-1218-05', 'ALL'],
    title: 'CMMS Slip MWO-8841 · PM rotary union lip-seal swap (logged 18 Nm vs 24 Nm SOP)',
    detail: 'Night-shift PM fitted kit PN-SL-204 (LOT-PTFE-44B); digital wrench recorded 18.2 Nm gland torque instead of 24.0 Nm.',
    observed: '42h prior (2026-12-16 15:40 UTC)',
    recorded: '2026-12-16 16:05 UTC',
    clock: 'SAP PM / Wrench #TW-04',
    hypothesis: 'HYP-PRESS',
    stance: 'supports',
    lateRecorded: false,
  },
  {
    id: 'MWO-8790',
    kind: 'maintenance',
    kindLabel: 'Maintenance Slip',
    line: 'Filler',
    asset: 'AST-UTL-01',
    batches: ['B-2026-1218-04', 'B-2026-1217-03', 'ALL'],
    title: 'CMMS Slip MWO-8790 · Shared CIP header regulator calibration deferred',
    detail: 'Accumulator pre-charge measured 4.1 bar (nominal 5.0 bar); parts ordered, deferred to weekend outage.',
    observed: '5 days prior (2026-12-13)',
    recorded: '2026-12-13 11:20 UTC',
    clock: 'SAP PM',
    hypothesis: 'HYP-PRESS',
    stance: 'supports',
    lateRecorded: false,
  },
  {
    id: 'MWO-8902',
    kind: 'maintenance',
    kindLabel: 'Maintenance Slip',
    line: 'Packing',
    asset: 'AST-PAK-01',
    batches: ['B-2026-1218-09', 'B-2026-1218-08'],
    title: 'CMMS Slip MWO-8902 · Induction sealer coil cooling strainer flush',
    detail: '28% flow restriction found in closed-loop chiller strainer feeding foil sealing tunnel.',
    observed: '2026-12-18 17:10 UTC',
    recorded: '2026-12-18 17:25 UTC',
    clock: 'SAP PM',
    hypothesis: 'HYP-THERM',
    stance: 'supports',
    lateRecorded: false,
  },
  {
    id: 'INV-2026-9912',
    kind: 'invoice',
    kindLabel: 'Parts Invoice',
    line: 'Filler',
    asset: 'AST-FIL-02',
    batches: ['B-2026-1218-04', 'B-2026-1218-05', 'ALL'],
    title: 'Invoice INV-2026-9912 · SealTech GmbH · PTFE Lip Seal Kit PN-SL-204 (EUR 1,480)',
    detail: 'Lot LOT-PTFE-44B (qty 12 kits): supplier COA Shore-D hardness 68D vs engineering spec 72-75D; softer lip extrudes under pressure dip.',
    observed: 'Received 2026-12-11',
    recorded: '2026-12-11 14:02 UTC',
    clock: 'ERP AP + Incoming COA',
    hypothesis: 'HYP-PRESS',
    stance: 'supports',
    lateRecorded: false,
  },
  {
    id: 'INV-2026-9740',
    kind: 'invoice',
    kindLabel: 'Parts Invoice',
    line: 'Filler',
    asset: 'AST-UTL-01',
    batches: ['ALL'],
    title: 'Invoice INV-2026-9740 · PneumaticsPro AG · Viton Regulator Diaphragm PN-RG-112 (EUR 640)',
    detail: 'Lot LOT-VIT-09A passed 10 bar proof test; rules out diaphragm rupture on utility skid.',
    observed: 'Received 2026-12-04',
    recorded: '2026-12-04 09:45 UTC',
    clock: 'ERP AP + COA Pass',
    hypothesis: 'ALL',
    stance: 'contradicts',
    lateRecorded: false,
  },
  {
    id: 'INV-2026-9805',
    kind: 'invoice',
    kindLabel: 'Parts Invoice',
    line: 'Packing',
    asset: 'AST-PAK-01',
    batches: ['B-2026-1218-09', 'B-2026-1218-08'],
    title: 'Invoice INV-2026-9805 · FoilPack Europe · Induction Liner Reel LOT-FOIL-20A (EUR 3,920)',
    detail: 'Adhesive coat weight 22 g/m2 at upper tolerance; requires coil temp <= 62.5 C to avoid edge blister.',
    observed: 'Received 2026-12-15',
    recorded: '2026-12-15 13:18 UTC',
    clock: 'ERP AP + Lab COA',
    hypothesis: 'HYP-THERM',
    stance: 'supports',
    lateRecorded: false,
  },
];

export const EQUIPMENT_PAST_RCAS = [
  {
    id: 'RCA-2026-089',
    date: '2026-08-14',
    asset: 'AST-FIL-02',
    batch: 'B-2026-0814-07',
    title: 'Rotary turret nitrogen seal weep after uncalibrated PM torque',
    rootCause: 'Manual spanner used instead of 24 Nm digital wrench on rotary union gland.',
    capa: 'Added digital wrench TW-04 sign-off, but ERP recipe still allowed 18 Nm legacy preset.',
    outcome: '+7.8 pts Filler OEE recovered · RECURRED via legacy preset + soft LOT-PTFE-44B',
    recurrence: true,
  },
  {
    id: 'RCA-2026-104',
    date: '2026-10-03',
    asset: 'AST-UTL-01',
    batch: 'B-2026-1003-02',
    title: 'Shared CIP manifold -0.4 bar transient during Line-01 caustic flush',
    rootCause: 'Undersized bladder accumulator lost nitrogen pre-charge over 90 days.',
    capa: 'Quarterly pre-charge check added (MWO-8790 deferred 5 days before B-04).',
    outcome: '+3.2 pts Hall Availability when accumulator >= 4.8 bar',
    recurrence: true,
  },
  {
    id: 'RCA-2026-112',
    date: '2026-11-09',
    asset: 'AST-PAK-01',
    batch: 'B-2026-1109-11',
    title: 'Induction foil blister rejects at > 64 C coil temperature',
    rootCause: 'Blocked glycol return strainer raised sealer tunnel head +5.2 C.',
    capa: 'Installed differential-pressure alarm across chiller strainer; needs auto-derate link.',
    outcome: '+5.1 pts Packing Quality · Closed verified',
    recurrence: false,
  },
  {
    id: 'RCA-2026-071',
    date: '2026-06-22',
    asset: 'AST-CHK-01',
    batch: 'B-2026-0622-05',
    title: 'False underweight eject cascade from conveyor belt splice vibration',
    rootCause: 'Worn weigh-platter isolation grommets amplified 14 Hz belt harmonic.',
    capa: 'Replaced isolation mounts & enabled dynamic zero-tracking window.',
    outcome: '+2.4 pts First-Pass Yield · Closed verified',
    recurrence: false,
  },
];

const CAPA_TEMPLATES = [
  {
    id: 'CAPA-CONT-01',
    type: 'Containment (Immediate)',
    label: 'Quarantine B-2026-1218-04 (1,420 cartons) & block remaining 9 SealTech LOT-PTFE-44B kits in crib',
    owner: 'QA Shift Lead',
    due: '2h',
    oeeGain: 2.1,
  },
  {
    id: 'CAPA-CORR-02',
    type: 'Corrective (Root Cause)',
    label: 'Replace AST-FIL-02 rotary seal with verified 74D LOT-PTFE-45C & lock wrench TW-04 to 24.0 +/- 0.8 Nm',
    owner: 'Reliability Maint',
    due: 'Next CIP window (4h)',
    oeeGain: 4.8,
  },
  {
    id: 'CAPA-PREV-03',
    type: 'Preventive (Systemic Poka-Yoke)',
    label: 'Enforce COA Shore-D >= 72D gate at goods-receipt + interlock Line-01 CIP valve until accumulator >= 4.9 bar',
    owner: 'Supplier Quality + Controls',
    due: '14 days',
    oeeGain: 2.5,
  },
];

const INITIAL_QUEUE = [
  {
    rcaId: 'RCA-2026-119',
    created: '2026-12-18 19:15 UTC',
    batchId: 'B-2026-1218-09',
    asset: 'AST-PAK-01',
    status: 'IN CAPA VERIFICATION',
    hypothesis: 'Clogged chiller strainer (MWO-8902) + upper-spec adhesive LOT-FOIL-20A raised coil to 64.8 C',
    evidenceIds: ['MWO-8902', 'INV-2026-9805', 'RCA-2026-112'],
    actions: [
      'Rework-inspect 1,042 blistered cartons from B-2026-1218-09 via ultrasonic seal tester',
      'Flush AST-PAK-01 glycol strainer & cap induction coil setpoint at 62.0 C for LOT-FOIL-20A',
    ],
    oeeDelta: '+4.6 pts Packing OEE',
  },
  {
    rcaId: 'RCA-2026-104-FUP',
    created: '2026-12-14 08:30 UTC',
    batchId: 'B-2026-1217-03',
    asset: 'AST-UTL-01',
    status: 'EFFECTIVENESS VERIFIED',
    hypothesis: 'CIP header accumulator pre-charge drift below 4.5 bar (MWO-8790)',
    evidenceIds: ['MWO-8790', 'RCA-2026-104'],
    actions: [
      'Re-pressurize N2 bladder accumulator to 5.0 bar & install continuous PT-204 pressure transmitter',
    ],
    oeeDelta: '+3.2 pts Hall Availability',
  },
];

function loadSavedQueue() {
  try {
    if (typeof sessionStorage === 'undefined') return [...INITIAL_QUEUE];
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [...INITIAL_QUEUE];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : [...INITIAL_QUEUE];
  } catch {
    return [...INITIAL_QUEUE];
  }
}

function persistQueue(items) {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 20)));
    }
  } catch {
    // Session storage optional in headless / sandboxed environments.
  }
}

export function createRcaWorkbenchState(incidents) {
  return {
    viewTab: 'all', // 'all' | 'oee' | 'stream' | 'dossier' | 'formulate'
    knowledgeCut: 'at-stop',
    expandUpstream: false,
    incidentId: incidents[0]?.id ?? 'INC-301',
    selectedBatchId: 'B-2026-1218-04',
    equipmentFilter: 'ALL',
    dossierKind: 'all', // 'all' | 'telemetry' | 'maintenance' | 'invoice'
    hypothesis: 'HYP-PRESS',
    stance: 'all',
    selectedActions: new Set(['CAPA-CONT-01', 'CAPA-CORR-02', 'CAPA-PREV-03']),
    pinnedEvidence: new Set(['EV-102', 'EV-103', 'MWO-8841', 'INV-2026-9912', 'RUN-CTRL-088', 'RCA-2026-089']),
    mechanism: 'Rotary seal extrusion (under-torqued MWO-8841 + 68D soft LOT-PTFE-44B) triggered by -0.35 bar CIP header dip',
    customAction: '',
    ownerRole: 'Reliability & QA Lead',
    flashMsg: '',
    queue: loadSavedQueue(),
  };
}

export function renderRcaWorkbench({
  host,
  makeEl,
  makeSvg,
  state,
  deskState,
  incidents,
  pickNode,
  requestRender,
}) {
  let wrap = host.firstElementChild ?? host.childNodes?.[0];
  if (!wrap || wrap.getAttribute?.('data-rca-desk') !== 'investigation') {
    wrap = makeEl('section', {
      class: 'tw-companion-card tw-rca-desk rca-wb',
      'data-rca-desk': 'investigation',
      'aria-label': 'Root cause investigation and Plant OEE workbench',
    });
    host.replaceChildren(wrap);
  } else {
    wrap.replaceChildren();
  }

  const selectedBatch = CAMPAIGN_BATCHES.find(b => b.id === deskState.selectedBatchId) ?? CAMPAIGN_BATCHES[3];
  const scrollSvg = svg => {
    const box = makeEl('div', { class: 'rca-svg-scroll' });
    box.append(svg);
    return box;
  };

  // Top Header + Guided 4-Step Flow Switcher + Knowledge Cut
  const head = makeEl('div', { class: 'tw-companion-head rca-wb-head' });
  const titleStack = makeEl('div', { class: 'rca-wb-title-stack' });
  titleStack.append(
    makeEl('strong', {}, 'Root Cause & Plant OEE Workbench · Stream \u2192 Low-Quality Batch \u2192 Snapshot Dossier \u2192 CAPA Queue'),
    makeEl('span', { class: 'tw-companion-hint' }, 'Read-only forensic snapshot: correlate OEE losses, sensor streams, CMMS slips, parts COAs & past RCAs into queued CAPAs'),
  );
  head.append(titleStack);
  wrap.append(head);

  const navBar = makeEl('div', { class: 'tw-desk-toolbar rca-wb-toolbar' });
  const flowGroup = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'RCA workflow view' });
  [
    ['all', 'Full Guided Flow (1-4)'],
    ['oee', '1. Plant OEE Breakdown'],
    ['stream', '2. Stream & 12 Batches'],
    ['dossier', '3. Snapshot & Supporting Dossier'],
    ['formulate', `4. Formulate RCA & Queue (${deskState.queue.length})`],
  ].forEach(([id, label]) => {
    const active = deskState.viewTab === id;
    const btn = makeEl('button', {
      type: 'button',
      class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
      'data-rca-step-tab': id,
      'aria-pressed': active ? 'true' : 'false',
    }, label);
    btn.addEventListener('click', () => {
      deskState.viewTab = id;
      requestRender();
    });
    flowGroup.append(btn);
  });

  const cutGroup = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Knowledge cut' });
  [
    ['at-stop', 'At stop (10:00 UTC)'],
    ['at-review', 'At review (Next-day snapshot)'],
  ].forEach(([id, label]) => {
    const active = deskState.knowledgeCut === id;
    const btn = makeEl('button', {
      type: 'button',
      class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
      'data-rca-cut': id,
      'aria-pressed': active ? 'true' : 'false',
    }, label);
    btn.addEventListener('click', () => {
      deskState.knowledgeCut = id;
      requestRender();
    });
    cutGroup.append(btn);
  });

  const hopBtn = makeEl('button', {
    type: 'button',
    class: `chip tw-desk-btn${deskState.expandUpstream ? ' is-active' : ''}`,
    'data-rca-expand-hop': 'upstream',
    'aria-pressed': deskState.expandUpstream ? 'true' : 'false',
  }, deskState.expandUpstream ? 'Upstream manifold expanded (1 hop)' : 'Expand 1-hop upstream');
  hopBtn.addEventListener('click', () => {
    deskState.expandUpstream = !deskState.expandUpstream;
    requestRender();
  });

  navBar.append(flowGroup, cutGroup, hopBtn);
  wrap.append(navBar);

  const showOee = deskState.viewTab === 'all' || deskState.viewTab === 'oee';
  const showStream = deskState.viewTab === 'all' || deskState.viewTab === 'stream';
  const showDossier = deskState.viewTab === 'all' || deskState.viewTab === 'dossier';
  const showFormulate = deskState.viewTab === 'all' || deskState.viewTab === 'formulate';

  // =========================================================================
  // STAGE 1: VISUAL PLANT OEE BREAKDOWN (Availability x Performance x Quality)
  // =========================================================================
  if (showOee) {
    const oeeSummary = computeHallOeeSummary(PLANT_EQUIPMENT);
    const sec1 = makeEl('section', {
      class: 'rca-stage-card',
      'data-rca-oee': 'plant',
      'data-rca-silent-plc': oeeSummary.silentIds.join(','),
      'aria-label': 'Plant OEE visual breakdown',
    });
    const secHead = makeEl('div', { class: 'rca-stage-head' });
    secHead.append(
      makeEl('div', { class: 'rca-stage-step' }, 'STAGE 1 · PLANT OEE & SIX BIG LOSSES'),
      makeEl('span', { class: 'rca-stage-sub' },
        `Hall B Packaging Shift · OEE = Availability (88.6%) x Performance (90.6%) x Quality (91.8%) = 73.7% vs 85.0% Target · ${oeeSummary.reportingCount} reporting, Filler 2 Unknown (silent PLC >90s, uncoerced)`),
    );
    sec1.append(secHead);

    // Visual KPI formula strip
    const formulaStrip = makeEl('div', { class: 'rca-oee-strip' });
    [
      { label: 'Plant Net OEE', val: '73.7%', sub: 'Target 85.0% · Filler 2 Unknown', mod: 'is-warn' },
      { label: 'Availability', val: '88.6%', sub: '404 / 456m · 52m unioned stops', mod: 'is-warn' },
      { label: 'Performance', val: '90.6%', sub: '366 / 404m · 312/400 bpm turret', mod: 'is-neutral' },
      { label: 'Quality Yield', val: '91.8%', sub: '336 / 366m · 2,462 hold/rework', mod: 'is-warn' },
    ].forEach(k => {
      const pill = makeEl('div', { class: `rca-oee-pill ${k.mod}` });
      pill.append(
        makeEl('span', { class: 'rca-oee-pill-label' }, k.label),
        makeEl('strong', { class: 'rca-oee-pill-val' }, k.val),
        makeEl('span', { class: 'rca-oee-pill-sub' }, k.sub),
      );
      formulaStrip.append(pill);
    });
    sec1.append(formulaStrip);

    const oeeGrid = makeEl('div', { class: 'rca-two-col' });

    // Left: Interactive Plant Floor Equipment OEE Schematic SVG
    const mapPane = makeEl('div', { class: 'tw-desk-pane' });
    mapPane.append(makeEl('h4', { class: 'tw-desk-title' }, 'Interactive Plant Floor OEE Schematic (click equipment to filter history)'));
    const mapSvg = makeSvg('svg', {
      class: 'tw-desk-svg rca-oee-svg',
      viewBox: '0 0 560 366',
      role: 'img',
      'aria-label': 'Plant floor equipment layout with Availability, Performance, Quality, OEE and silent-PLC Unknown guard per cell',
    });
    mapSvg.append(
      makeSvg('text', { x: 14, y: 18, class: 'tw-desk-gsub' }, 'HALL B · FILLER & PACKING OEE MAP'),
      makeSvg('text', { x: 546, y: 18, 'text-anchor': 'end', class: 'tw-desk-gsub' },
        deskState.equipmentFilter === 'ALL' ? 'ALL ASSETS' : `ASSET: ${deskState.equipmentFilter}`),
      // Flow connectors between equipment cells
      makeSvg('line', { x1: 180, y1: 78, x2: 197, y2: 78, class: 'tw-desk-edge' }),
      makeSvg('line', { x1: 363, y1: 78, x2: 380, y2: 78, class: 'tw-desk-edge is-alert' }),
      makeSvg('path', { d: 'M 463 126 L 463 137 L 97 137 L 97 150', class: 'tw-desk-edge is-dashed' }),
      makeSvg('line', { x1: 180, y1: 194, x2: 197, y2: 194, class: 'tw-desk-edge is-alert' }),
      makeSvg('line', { x1: 363, y1: 194, x2: 380, y2: 194, class: 'tw-desk-edge' }),
      makeSvg('path', { d: 'M 97 242 L 97 310 L 197 310', class: 'tw-desk-edge is-dashed' }),
      makeSvg('text', { x: 380, y: 294, class: 'tw-desk-gtext' }, 'Silent PLC Guard'),
      makeSvg('text', { x: 380, y: 314, class: 'tw-desk-gsub' }, `${oeeSummary.reportingCount} reporting · ${oeeSummary.silentCount} Unknown`),
      makeSvg('text', { x: 380, y: 334, class: 'tw-desk-gsub' }, 'Never coerced to 0%'),
    );

    const cellCoords = [
      [14, 34],   // AST-UTL-01
      [197, 34],  // AST-FIL-01
      [380, 34],  // AST-FIL-02
      [14, 150],  // AST-CHK-01
      [197, 150], // AST-PAK-01
      [380, 150], // AST-PAL-01
      [197, 264], // AST-FIL-2B (Filler 2 · Silent PLC Unknown)
    ];
    PLANT_EQUIPMENT.forEach((eq, idx) => {
      const [cx, cy] = cellCoords[idx];
      const isSelected = deskState.equipmentFilter === eq.id;
      const isUnknown = eq.plcStatus === 'silent' || eq.oee === null;
      const mod = isUnknown ? 'is-unknown' : eq.oee < 70 ? 'is-warn' : eq.oee < 85 ? 'is-active' : 'is-ok';
      const g = makeSvg('g', {
        class: `rca-eq-node ${mod}${isSelected ? ' is-picked' : ''}`,
        'data-rca-eq-map': eq.id,
        'data-rca-eq-state': isUnknown ? 'unknown' : 'reporting',
      });
      g.append(
        makeSvg('rect', { x: cx, y: cy, width: 166, height: 92, rx: 8, class: 'rca-eq-card' }),
        makeSvg('text', { x: cx + 10, y: cy + 20, class: 'tw-desk-gtext' }, eq.id),
        makeSvg('text', { x: cx + 156, y: cy + 20, 'text-anchor': 'end', class: 'rca-eq-oee-num' },
          isUnknown ? 'Unknown' : `${eq.oee.toFixed(1)}%`),
        makeSvg('text', { x: cx + 10, y: cy + 38, class: 'tw-desk-gsub' }, eq.shortName),
        makeSvg('text', { x: cx + 10, y: cy + 56, class: 'tw-desk-gsub' },
          isUnknown ? 'A / P / Q: Unknown' : `A${Math.round(eq.avail)} P${Math.round(eq.perf)} Q${Math.round(eq.qual)}%`),
        makeSvg('rect', { x: cx + 10, y: cy + 64, width: 146, height: 7, rx: 3.5, class: 'rca-bar-track' }),
      );
      if (!isUnknown) {
        g.append(makeSvg('rect', {
          x: cx + 10,
          y: cy + 64,
          width: Math.max(10, Math.round((eq.oee / 100) * 146)),
          height: 7,
          rx: 3.5,
          class: eq.oee < 78 ? 'rca-bar-fill is-warn' : 'rca-bar-fill is-ok',
        }));
      }
      g.append(makeSvg('text', { x: cx + 10, y: cy + 85, class: 'tw-desk-gsub' }, eq.status));
      g.addEventListener('click', () => {
        deskState.equipmentFilter = deskState.equipmentFilter === eq.id ? 'ALL' : eq.id;
        if (!isUnknown) pickNode(`line-${eq.line}`);
        requestRender();
      });
      mapSvg.append(g);
    });
    mapPane.append(scrollSvg(mapSvg));

    // Right: Six Big Losses Waterfall SVG
    const wfPane = makeEl('div', { class: 'tw-desk-pane' });
    wfPane.append(makeEl('h4', { class: 'tw-desk-title' }, 'Six Big Losses Shift Waterfall (480 min scheduled \u2192 336 min valuable)'));
    const wfSvg = makeSvg('svg', {
      class: 'tw-desk-svg rca-wf-svg',
      viewBox: '0 0 560 256',
      role: 'img',
      'aria-label': 'Six Big Losses waterfall chart from 480 scheduled minutes to 336 valuable minutes (73.7% OEE)',
    });
    wfSvg.append(
      makeSvg('text', { x: 12, y: 18, class: 'tw-desk-gsub' }, 'LOSS CATEGORY'),
      makeSvg('text', { x: 236, y: 18, class: 'tw-desk-gsub' }, 'WATERFALL (MIN)'),
      makeSvg('text', { x: 548, y: 18, 'text-anchor': 'end', class: 'tw-desk-gsub' }, 'NET'),
    );
    const barOriginX = 236;
    const barFullW = 180;
    SIX_BIG_LOSSES.forEach((row, i) => {
      const ry = 36 + i * 36;
      const bx = barOriginX + Math.round((row.start / 480) * barFullW);
      const bw = Math.max(6, Math.round((row.span / 480) * barFullW));
      wfSvg.append(
        makeSvg('text', { x: 12, y: ry + 15, class: i === 5 ? 'tw-desk-gtext' : 'tw-desk-gsub' }, row.label),
        makeSvg('rect', { x: barOriginX, y: ry + 4, width: barFullW, height: 15, rx: 4, class: 'rca-bar-track' }),
        makeSvg('rect', { x: bx, y: ry + 4, width: bw, height: 15, rx: 4, class: `rca-wf-bar is-${row.kind}` }),
        makeSvg('text', { x: 548, y: ry + 15, 'text-anchor': 'end', class: i === 5 ? 'tw-desk-gtext' : 'tw-desk-gsub' }, row.right),
      );
    });
    wfPane.append(scrollSvg(wfSvg));

    oeeGrid.append(mapPane, wfPane);
    sec1.append(oeeGrid);
    wrap.append(sec1);
  }

  // =========================================================================
  // STAGE 2: STREAM & 12-BATCH QUALITY SCORE EXPLORER
  // =========================================================================
  if (showStream) {
    const sec2 = makeEl('section', {
      class: 'rca-stage-card',
      'data-rca-stream': 'batches',
      'aria-label': 'Campaign batches and synchronized sensor stream',
    });
    const secHead = makeEl('div', { class: 'rca-stage-head' });
    secHead.append(
      makeEl('div', { class: 'rca-stage-step' }, 'STAGE 2 · STREAM & CAMPAIGN BATCH QUALITY EXPLORER'),
      makeEl('span', { class: 'rca-stage-sub' }, '12 consecutive batches (196,400 units) · Select a low-quality batch (B04 = 68.4 QA Hold, B09 = 74.2 Rework) to inspect its stream & snapshot'),
    );
    sec2.append(secHead);

    const streamGrid = makeEl('div', { class: 'rca-two-col' });

    // Left: 12-Batch Quality Bar Chart + Clickable Batch Strip
    const batchPane = makeEl('div', { class: 'tw-desk-pane' });
    batchPane.append(makeEl('h4', { class: 'tw-desk-title' }, 'Campaign Batch Quality Scores (click any bar or low-quality batch pill)'));
    const bSvg = makeSvg('svg', {
      class: 'tw-desk-svg rca-batch-svg',
      viewBox: '0 0 560 188',
      role: 'img',
      'aria-label': '12 campaign batches plotted by quality score from 0 to 100 with 85 target threshold',
    });
    const yScore = s => Math.round(152 - ((s - 50) / 50) * 112);
    bSvg.append(
      makeSvg('text', { x: 12, y: 18, class: 'tw-desk-gsub' }, 'QUALITY SCORE (SPEC >= 85.0)'),
      makeSvg('text', { x: 548, y: 18, 'text-anchor': 'end', class: 'tw-desk-gsub' }, `ACTIVE: ${selectedBatch.id} (${selectedBatch.quality})`),
      makeSvg('line', { x1: 24, y1: yScore(85), x2: 544, y2: yScore(85), class: 'tw-desk-datum' }),
      makeSvg('line', { x1: 24, y1: 152, x2: 544, y2: 152, class: 'tw-desk-rail' }),
    );
    CAMPAIGN_BATCHES.forEach((b, idx) => {
      const bx = 30 + idx * 43;
      const topY = yScore(b.quality);
      const bh = Math.max(8, 152 - topY);
      const picked = b.id === selectedBatch.id;
      const cls = b.quality < 80 ? 'is-warn' : b.quality < 89 ? 'is-neutral' : 'is-ok';
      const g = makeSvg('g', {
        class: `rca-batch-bar ${cls}${picked ? ' is-picked' : ''}`,
        'data-rca-batch': b.id,
      });
      g.append(
        makeSvg('rect', { x: bx, y: topY, width: 30, height: bh, rx: 4, class: `rca-wf-bar ${cls}` }),
        makeSvg('text', { x: bx + 15, y: topY - 6, 'text-anchor': 'middle', class: 'tw-desk-gsub' }, `${Math.round(b.quality)}`),
        makeSvg('text', { x: bx + 15, y: 172, 'text-anchor': 'middle', class: picked ? 'tw-desk-gtext' : 'tw-desk-gsub' }, b.short),
      );
      g.addEventListener('click', () => {
        deskState.selectedBatchId = b.id;
        deskState.incidentId = b.incidentId;
        pickNode(`line-${b.asset.includes('PAK') || b.asset.includes('PAL') ? 'Packing' : 'Filler'}`);
        requestRender();
      });
      bSvg.append(g);
    });
    batchPane.append(scrollSvg(bSvg));

    const lowRow = makeEl('div', { class: 'rca-batch-pills' });
    for (const b of CAMPAIGN_BATCHES) {
      if (b.quality >= 90 && b.id !== selectedBatch.id && b.short !== 'B01' && b.short !== 'B12') continue;
      const active = b.id === selectedBatch.id;
      const btn = makeEl('button', {
        type: 'button',
        class: `chip tw-desk-btn${active ? ' is-active' : ''}${b.quality < 80 ? ' rca-pill-alert' : ''}`,
        'data-rca-batch-pill': b.id,
        'aria-pressed': active ? 'true' : 'false',
      }, `${b.short} · Q ${b.quality} · ${b.disposition}`);
      btn.addEventListener('click', () => {
        deskState.selectedBatchId = b.id;
        deskState.incidentId = b.incidentId;
        requestRender();
      });
      lowRow.append(btn);
    }
    batchPane.append(lowRow);

    // Right: Multi-Sensor Telemetry Stream for Selected Batch vs Golden Control RUN-CTRL-088
    const tracePane = makeEl('div', { class: 'tw-desk-pane' });
    tracePane.append(makeEl('h4', { class: 'tw-desk-title' },
      `Synchronized Telemetry Stream · ${selectedBatch.id} vs Control ${GOLDEN_CONTROL_STREAM.id}`));
    const sSvg = makeSvg('svg', {
      class: 'tw-desk-svg rca-stream-svg',
      viewBox: '0 0 560 188',
      role: 'img',
      'aria-label': `Multi-sensor telemetry stream for ${selectedBatch.id} showing manifold pressure, temperature and fill weight sigma`,
    });
    const xPt = i => Math.round(44 + (i / 12) * 494);
    const yPress = v => Math.round(74 - ((v - 5.6) / 0.75) * 34);
    const yTemp = v => Math.round(116 - ((v - 57.5) / 8.0) * 34);
    const ySigma = v => Math.round(154 - ((v - 0.8) / 5.0) * 32);
    const polyPts = (arr, fn) => arr.map((v, i) => `${xPt(i)},${fn(v)}`).join(' ');

    const stopX = xPt(4); // index 4 corresponds to 0m onset
    sSvg.append(
      makeSvg('text', { x: 12, y: 18, class: 'tw-desk-gsub' }, 'SOLID = SELECTED BATCH · DASHED = GOLDEN CONTROL'),
      makeSvg('text', { x: 548, y: 18, 'text-anchor': 'end', class: 'tw-desk-gsub' }, `CPK ${selectedBatch.cpk.toFixed(2)} · SEAL ${selectedBatch.sealN}N`),
      makeSvg('line', { x1: stopX, y1: 30, x2: stopX, y2: 158, class: 'tw-desk-datum' }),
      makeSvg('text', { x: 12, y: 58, class: 'tw-desk-gsub' }, 'Bar'),
      makeSvg('text', { x: 12, y: 102, class: 'tw-desk-gsub' }, 'DegC'),
      makeSvg('text', { x: 12, y: 144, class: 'tw-desk-gsub' }, 'Sig g'),
      makeSvg('polyline', { fill: 'none', points: polyPts(GOLDEN_CONTROL_STREAM.press, yPress), class: 'rca-trace-ctrl' }),
      makeSvg('polyline', { fill: 'none', points: polyPts(selectedBatch.stream.press, yPress), class: 'rca-trace-press' }),
      makeSvg('polyline', { fill: 'none', points: polyPts(GOLDEN_CONTROL_STREAM.temp, yTemp), class: 'rca-trace-ctrl' }),
      makeSvg('polyline', { fill: 'none', points: polyPts(selectedBatch.stream.temp, yTemp), class: 'rca-trace-temp' }),
      makeSvg('polyline', { fill: 'none', points: polyPts(GOLDEN_CONTROL_STREAM.sigma, ySigma), class: 'rca-trace-ctrl' }),
      makeSvg('polyline', { fill: 'none', points: polyPts(selectedBatch.stream.sigma, ySigma), class: 'rca-trace-sigma' }),
      makeSvg('text', { x: xPt(0), y: 176, class: 'tw-desk-gsub' }, '-15m'),
      makeSvg('text', { x: stopX - 18, y: 176, class: 'tw-desk-gtext' }, '0m onset'),
      makeSvg('text', { x: xPt(8), y: 176, class: 'tw-desk-gsub' }, '+15m'),
      makeSvg('text', { x: xPt(12) - 34, y: 176, class: 'tw-desk-gsub' }, '+30m'),
    );
    tracePane.append(scrollSvg(sSvg));

    const snapFacts = makeEl('div', { class: 'rca-snap-strip' });
    [
      ['Batch Snapshot', `${selectedBatch.id} (${selectedBatch.sku})`],
      ['Quality / Yield', `${selectedBatch.quality} / 100 · FPY ${selectedBatch.fpy}%`],
      ['Quarantine / Stop', `${selectedBatch.rejects.toLocaleString('en-US')} units · ${selectedBatch.stopMin}m stop`],
      ['Material Genealogy', `${selectedBatch.lots.seal} · ${selectedBatch.lots.foil}`],
    ].forEach(([k, v]) => {
      const cell = makeEl('div', { class: 'rca-snap-cell' });
      cell.append(makeEl('span', { class: 'rca-snap-k' }, k), makeEl('strong', { class: 'rca-snap-v' }, v));
      snapFacts.append(cell);
    });
    tracePane.append(snapFacts);

    streamGrid.append(batchPane, tracePane);
    sec2.append(streamGrid);
    wrap.append(sec2);
  }

  // =========================================================================
  // STAGE 3: SNAPSHOT CAUSAL TOPOLOGY, SUPPORTING DOSSIER & EQUIPMENT HISTORY
  // =========================================================================
  if (showDossier) {
    const sec3 = makeEl('section', {
      class: 'rca-stage-card',
      'data-rca-dossier': 'supporting',
      'aria-label': 'Batch snapshot causal topology and supporting dossier',
    });
    const secHead = makeEl('div', { class: 'rca-stage-head' });
    secHead.append(
      makeEl('div', { class: 'rca-stage-step' }, 'STAGE 3 · BATCH SNAPSHOT, SUPPORTING DOSSIER & EQUIPMENT PAST RCAs'),
      makeEl('span', { class: 'rca-stage-sub' },
        `Frozen batch context for ${selectedBatch.id} · Knowledge cut: ${deskState.knowledgeCut === 'at-stop' ? '10:00 UTC stop onset (late logs withheld)' : 'Next-day review snapshot (all synced records)'}`),
    );
    sec3.append(secHead);

    const grid = makeEl('div', { class: 'tw-desk-grid' });

    // Col 1: Incident Queue + Past RCAs Connected to Equipment
    const queueCol = makeEl('div', { class: 'tw-desk-pane' });
    queueCol.append(makeEl('h4', { class: 'tw-desk-title' }, 'Incident Windows & Equipment Past RCAs'));
    for (const inc of incidents) {
      const active = deskState.incidentId === inc.id;
      const card = makeEl('button', {
        type: 'button',
        class: `tw-desk-item${active ? ' is-selected' : ''}`,
        'data-incident-id': inc.id,
        'aria-pressed': active ? 'true' : 'false',
      });
      card.append(
        makeEl('strong', {}, `${inc.id} · ${inc.line}`),
        makeEl('span', { class: 'tw-desk-meta' }, `${inc.asset} · ${inc.window}`),
        makeEl('span', { class: 'tw-desk-sub' }, inc.raw),
      );
      card.addEventListener('click', () => {
        deskState.incidentId = inc.id;
        pickNode(`line-${inc.line}`);
      });
      queueCol.append(card);
    }

    const eqBar = makeEl('div', { class: 'tw-ctrl-group rca-eq-filter-bar', role: 'group', 'aria-label': 'Equipment past RCA filter' });
    ['ALL', 'AST-FIL-02', 'AST-FIL-2B', 'AST-UTL-01', 'AST-PAK-01', 'AST-CHK-01'].forEach(eqId => {
      const active = deskState.equipmentFilter === eqId;
      const btn = makeEl('button', {
        type: 'button',
        class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
        'data-rca-eq-filter': eqId,
        'aria-pressed': active ? 'true' : 'false',
      }, eqId === 'ALL' ? 'All Assets' : eqId === 'AST-FIL-2B' ? 'FIL-2B (Unknown)' : eqId.replace('AST-', ''));
      btn.addEventListener('click', () => {
        deskState.equipmentFilter = eqId;
        requestRender();
      });
      eqBar.append(btn);
    });
    queueCol.append(makeEl('h4', { class: 'tw-desk-title rca-subhead' }, 'Past RCAs Connected to Equipment'), eqBar);

    const histBox = makeEl('div', { class: 'tw-desk-list', 'data-rca-history': 'equipment' });
    const pastList = EQUIPMENT_PAST_RCAS.filter(r => deskState.equipmentFilter === 'ALL' || r.asset === deskState.equipmentFilter);
    if (pastList.length === 0) {
      const emptyCard = makeEl('div', { class: 'tw-desk-ev is-neutral', 'data-past-rca-empty': deskState.equipmentFilter });
      emptyCard.append(
        makeEl('strong', {}, `${deskState.equipmentFilter} · Filler 2 Silent PLC (>90s)`),
        makeEl('span', { class: 'tw-desk-meta' }, 'OEE / Availability / Performance / Quality held as Unknown: never coerced to 0%.'),
        makeEl('span', { class: 'tw-desk-sub' }, 'No linked historical RCAs in the current campaign cut; verify PLC network heartbeat before attributing stop time.'),
      );
      histBox.append(emptyCard);
    }
    for (const rca of pastList) {
      const card = makeEl('div', {
        class: `tw-desk-ev ${rca.recurrence ? 'is-contradicts' : 'is-supports'}`,
        'data-past-rca-id': rca.id,
      });
      card.append(
        makeEl('strong', {}, `${rca.id} · ${rca.asset} (${rca.date})${rca.recurrence ? ' · RECURRING' : ''}`),
        makeEl('span', { class: 'tw-desk-meta' }, rca.title),
        makeEl('span', { class: 'tw-desk-sub' }, `Prior CAPA: ${rca.capa} \u2192 ${rca.outcome}`),
      );
      histBox.append(card);
    }
    queueCol.append(histBox);

    // Col 2: Directed Asset Topology + Relative-Minute Event Lanes
    const graphCol = makeEl('div', { class: 'tw-desk-pane' });
    graphCol.append(makeEl('h4', { class: 'tw-desk-title' }, 'Directed Asset Topology & Unioned Stop Lanes'));
    const gSvg = makeSvg('svg', {
      class: 'tw-desk-svg',
      viewBox: '0 0 460 168',
      role: 'img',
      'aria-label': 'Directed equipment topology and valid links at active knowledge cut',
      'data-rca-graph': 'causal',
    });
    gSvg.append(
      makeSvg('line', { x1: 136, y1: 36, x2: 168, y2: 36, class: 'tw-desk-edge' }),
      makeSvg('line', { x1: 292, y1: 36, x2: 324, y2: 36, class: 'tw-desk-edge is-alert' }),
      makeSvg('line', { x1: 386, y1: 54, x2: 386, y2: 96, class: 'tw-desk-edge' }),
      makeSvg('path', {
        d: 'M 324 114 C 260 114 230 88 230 54',
        class: 'tw-desk-edge is-dashed',
        'data-edge-cycle': 'visited-cap',
      }),
    );
    const drawGraphNode = (x, y, code, sub, mod = '') => {
      const g = makeSvg('g', { class: `tw-desk-gnode ${mod}`.trim() });
      g.append(
        makeSvg('rect', { x, y, width: 124, height: 36, rx: 6, class: 'tw-desk-gbox' }),
        makeSvg('text', { x: x + 62, y: y + 23, 'text-anchor': 'middle', class: 'tw-desk-gtext' }, code),
      );
      if (sub) g.setAttribute('aria-label', `${code}: ${sub}`);
      gSvg.append(g);
    };
    drawGraphNode(12, 18, deskState.expandUpstream ? 'AST-UTL-01' : '+1 Upstream', 'Manifold', deskState.expandUpstream ? 'is-active' : 'is-muted');
    drawGraphNode(168, 18, 'AST-FIL-01', 'Infeed Drive', 'is-active');
    drawGraphNode(324, 18, 'AST-FIL-02', 'Rotary Turret', 'is-warn');
    drawGraphNode(324, 96, 'AST-PAK-01', 'Case Packer', 'is-warn');
    if (deskState.knowledgeCut === 'at-review') {
      gSvg.append(makeSvg('line', { x1: 136, y1: 114, x2: 196, y2: 54, class: 'tw-desk-edge is-dashed' }));
      drawGraphNode(12, 96, 'INSP-0950', 'Late seal log', 'is-muted');
    } else {
      gSvg.append(makeSvg('text', { x: 18, y: 120, class: 'tw-desk-gsub' }, 'Cut = 10:00 UTC (stop)'));
    }
    gSvg.append(makeSvg('text', { x: 18, y: 156, class: 'tw-desk-gsub' }, 'Cycle return capped at 1 visit · Lot genealogy linked'));
    graphCol.append(gSvg);

    const tSvg = makeSvg('svg', {
      class: 'tw-desk-svg',
      viewBox: '0 0 460 148',
      role: 'img',
      'aria-label': 'Relative-minute precursor ticks and unioned stop intervals by line',
      'data-rca-timeline': 'lanes',
    });
    const xMin = m => Math.round(108 + ((m + 15) / 45) * 332);
    tSvg.append(
      makeSvg('line', { x1: xMin(0), y1: 28, x2: xMin(0), y2: 134, class: 'tw-desk-datum' }),
      makeSvg('text', { x: xMin(-15), y: 20, class: 'tw-desk-gsub' }, '-15m'),
      makeSvg('text', { x: xMin(0) - 10, y: 20, class: 'tw-desk-gtext' }, '0m'),
      makeSvg('text', { x: xMin(30) - 34, y: 20, class: 'tw-desk-gsub' }, '+30m'),
      makeSvg('text', { x: 12, y: 66, class: 'tw-desk-gtext' }, 'Filler'),
      makeSvg('text', { x: 12, y: 114, class: 'tw-desk-gtext' }, 'Packing'),
      makeSvg('line', { x1: xMin(-15), y1: 60, x2: xMin(30), y2: 60, class: 'tw-desk-rail' }),
      makeSvg('line', { x1: xMin(-15), y1: 108, x2: xMin(30), y2: 108, class: 'tw-desk-rail' }),
    );
    for (const m of [-14, -4, -1]) {
      tSvg.append(makeSvg('circle', { cx: xMin(m), cy: 60, r: 4.5, class: 'tw-desk-tick' }));
    }
    for (const m of [-9, -2]) {
      tSvg.append(makeSvg('circle', { cx: xMin(m), cy: 108, r: 4.5, class: 'tw-desk-tick' }));
    }
    const fillerMerged = state?.lines?.[0]?.mergedSpans ?? [[0, 30]];
    for (const [s, e] of fillerMerged) {
      tSvg.append(makeSvg('rect', {
        x: xMin(s),
        y: 48,
        width: Math.max(6, xMin(e) - xMin(s)),
        height: 22,
        rx: 4,
        class: 'tw-desk-stopbar',
      }));
    }
    const packingMerged = state?.lines?.[1]?.mergedSpans ?? [[0, 12], [16, 26]];
    for (const [s, e] of packingMerged) {
      tSvg.append(makeSvg('rect', {
        x: xMin(s),
        y: 96,
        width: Math.max(6, xMin(e) - xMin(s)),
        height: 22,
        rx: 4,
        class: 'tw-desk-stopbar',
      }));
    }
    graphCol.append(tSvg);

    // Col 3: Multi-Source Supporting Evidence Dossier (Logs, CMMS Slips, Invoices, Contradictions)
    const noteCol = makeEl('div', { class: 'tw-desk-pane' });
    noteCol.append(makeEl('h4', { class: 'tw-desk-title' }, 'Supporting Dossier (Process Logs, CMMS Slips & Parts Invoices)'));

    const sourceRow = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Supporting dossier source' });
    [
      ['all', 'All Dossier'],
      ['telemetry', 'Process & QC'],
      ['maintenance', 'Maint Slips'],
      ['invoice', 'Parts Invoices'],
    ].forEach(([id, label]) => {
      const active = deskState.dossierKind === id;
      const btn = makeEl('button', {
        type: 'button',
        class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
        'data-rca-dossier-kind': id,
        'aria-pressed': active ? 'true' : 'false',
      }, label);
      btn.addEventListener('click', () => {
        deskState.dossierKind = id;
        requestRender();
      });
      sourceRow.append(btn);
    });

    const hypRow = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Hypothesis' });
    [
      ['HYP-PRESS', 'Seal + Manifold Droop'],
      ['HYP-THERM', 'Thermal Excursion'],
    ].forEach(([id, label]) => {
      const active = deskState.hypothesis === id;
      const btn = makeEl('button', {
        type: 'button',
        class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
        'data-rca-hypothesis': id,
        'aria-pressed': active ? 'true' : 'false',
      }, label);
      btn.addEventListener('click', () => {
        deskState.hypothesis = id;
        requestRender();
      });
      hypRow.append(btn);
    });

    const stanceRow = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Assessment stance' });
    [
      ['all', 'All'],
      ['supports', 'Supports'],
      ['contradicts', 'Contradicts'],
    ].forEach(([id, label]) => {
      const active = deskState.stance === id;
      const btn = makeEl('button', {
        type: 'button',
        class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
        'data-rca-stance': id,
        'aria-pressed': active ? 'true' : 'false',
      }, label);
      btn.addEventListener('click', () => {
        deskState.stance = id;
        requestRender();
      });
      stanceRow.append(btn);
    });
    noteCol.append(sourceRow, hypRow, stanceRow);

    const visibleEvidence = SUPPORTING_DOSSIER.filter(ev => {
      if (ev.lateRecorded && deskState.knowledgeCut === 'at-stop') return false;
      if (deskState.dossierKind !== 'all' && ev.kind !== deskState.dossierKind) return false;
      if (deskState.equipmentFilter !== 'ALL' && ev.asset !== deskState.equipmentFilter && ev.stance !== 'contradicts') return false;
      if (ev.hypothesis !== 'ALL' && ev.hypothesis !== deskState.hypothesis && deskState.stance !== 'all') return false;
      if (deskState.stance !== 'all' && ev.stance !== deskState.stance) return false;
      return true;
    });

    const evList = makeEl('div', { class: 'tw-desk-list rca-dossier-scroll' });
    for (const ev of visibleEvidence) {
      const pinned = deskState.pinnedEvidence.has(ev.id);
      const item = makeEl('div', {
        class: `tw-desk-ev is-${ev.stance}`,
        'data-evidence-id': ev.id,
      });
      const topLine = makeEl('div', { class: 'rca-ev-head' });
      topLine.append(
        makeEl('strong', {}, `${ev.id} · ${ev.kindLabel} · ${ev.stance === 'contradicts' ? 'Contradicts' : 'Supports'}`),
      );
      const pinBtn = makeEl('button', {
        type: 'button',
        class: `chip tw-desk-btn rca-pin-btn${pinned ? ' is-active' : ''}`,
        'data-rca-pin': ev.id,
        'aria-pressed': pinned ? 'true' : 'false',
      }, pinned ? 'Pinned to RCA' : '+ Pin');
      pinBtn.addEventListener('click', () => {
        if (deskState.pinnedEvidence.has(ev.id)) deskState.pinnedEvidence.delete(ev.id);
        else deskState.pinnedEvidence.add(ev.id);
        requestRender();
      });
      topLine.append(pinBtn);

      item.append(
        topLine,
        makeEl('span', { class: 'tw-desk-meta' }, ev.title),
        makeEl('span', { class: 'tw-desk-sub' }, ev.detail),
        makeEl('span', { class: 'tw-desk-sub' }, `${ev.asset} · Observed ${ev.observed} · Recorded ${ev.recorded} (${ev.clock})`),
      );
      evList.append(item);
    }
    noteCol.append(evList);

    grid.append(queueCol, graphCol, noteCol);
    sec3.append(grid);
    wrap.append(sec3);
  }

  // =========================================================================
  // STAGE 4: FORMULATE RCA, CAPA PROPOSALS & RELIABILITY REVIEW QUEUE
  // =========================================================================
  if (showFormulate) {
    const sec4 = makeEl('section', {
      class: 'rca-stage-card',
      'data-rca-builder': 'form',
      'aria-label': 'Formulate RCA and CAPA review queue',
    });
    const secHead = makeEl('div', { class: 'rca-stage-head' });
    secHead.append(
      makeEl('div', { class: 'rca-stage-step' }, 'STAGE 4 · FORMULATE RCA, CAPA PROPOSALS & SAVE TO QUEUE'),
      makeEl('span', { class: 'rca-stage-sub' },
        'What is an RCA used for? Turning verified root causes into Containment (protect customers now), Corrective (fix broken mechanism), and Preventive Poka-Yoke actions queued for QA & Reliability sign-off.'),
    );
    sec4.append(secHead);

    const formGrid = makeEl('div', { class: 'rca-two-col' });

    // Left: RCA & CAPA Proposal Builder
    const builderPane = makeEl('div', { class: 'tw-desk-pane' });
    builderPane.append(makeEl('h4', { class: 'tw-desk-title' },
      `Draft 8D / CAPA Package · Batch ${selectedBatch.id} · Primary Asset ${selectedBatch.asset}`));

    const mechGroup = makeEl('div', { class: 'rca-field-block' });
    mechGroup.append(makeEl('span', { class: 'rca-field-label' }, '1. Verified Root-Cause Statement (select template or refine below)'));
    const presetRow = makeEl('div', { class: 'tw-ctrl-group' });
    [
      [
        'Seal + Manifold',
        'Rotary seal extrusion (under-torqued MWO-8841 + 68D soft LOT-PTFE-44B) triggered by -0.35 bar CIP header dip',
      ],
      [
        'Sealer Coil Blister',
        'Blocked glycol chiller strainer (MWO-8902) + high-coat LOT-FOIL-20A pushed induction tunnel to 64.8 C',
      ],
    ].forEach(([shortLabel, fullText]) => {
      const btn = makeEl('button', {
        type: 'button',
        class: `chip tw-desk-btn${deskState.mechanism === fullText ? ' is-active' : ''}`,
      }, shortLabel);
      btn.addEventListener('click', () => {
        deskState.mechanism = fullText;
        requestRender();
      });
      presetRow.append(btn);
    });
    const mechInput = makeEl('input', {
      type: 'text',
      class: 'rca-text-input',
      'data-rca-input': 'mechanism',
      'aria-label': 'Root cause statement',
      value: deskState.mechanism,
    });
    mechInput.addEventListener('input', e => {
      deskState.mechanism = String(e.target?.value ?? '').slice(0, 280);
    });
    mechGroup.append(presetRow, mechInput);
    builderPane.append(mechGroup);

    // Pinned evidence summary
    const pinSummary = makeEl('div', { class: 'rca-field-block' });
    const safePins = [...deskState.pinnedEvidence].filter(id => !(id === 'INSP-0950' && deskState.knowledgeCut === 'at-stop'));
    pinSummary.append(
      makeEl('span', { class: 'rca-field-label' }, `2. Linked Dossier Evidence (${safePins.length} items attached)`),
      makeEl('div', { class: 'rca-pin-readout' }, safePins.join(' · ') || 'Pin evidence in Stage 3'),
    );
    builderPane.append(pinSummary);

    // Checkable Containment / Corrective / Preventive Proposals
    const capaBlock = makeEl('div', { class: 'rca-field-block' });
    capaBlock.append(makeEl('span', { class: 'rca-field-label' }, '3. Proposed Solutions & CAPA Actions (Containment + Corrective + Preventive)'));
    let projectedGain = 0;
    for (const tpl of CAPA_TEMPLATES) {
      const checked = deskState.selectedActions.has(tpl.id);
      if (checked) projectedGain += tpl.oeeGain;
      const row = makeEl('button', {
        type: 'button',
        class: `rca-capa-option${checked ? ' is-selected' : ''}`,
        'data-rca-capa-toggle': tpl.id,
        'aria-pressed': checked ? 'true' : 'false',
      });
      row.append(
        makeEl('strong', {}, `${checked ? '[x]' : '[ ]'} ${tpl.type} · +${tpl.oeeGain.toFixed(1)} pts OEE`),
        makeEl('span', { class: 'tw-desk-meta' }, tpl.label),
        makeEl('span', { class: 'tw-desk-sub' }, `Owner: ${tpl.owner} · Target due: ${tpl.due}`),
      );
      row.addEventListener('click', () => {
        if (deskState.selectedActions.has(tpl.id)) deskState.selectedActions.delete(tpl.id);
        else deskState.selectedActions.add(tpl.id);
        requestRender();
      });
      capaBlock.append(row);
    }

    const customInput = makeEl('input', {
      type: 'text',
      class: 'rca-text-input',
      'data-rca-input': 'custom-capa',
      'aria-label': 'Additional custom CAPA proposal',
      placeholder: 'Optional additional proposal (e.g. update SAP PM torque limit or supplier audit)...',
      value: deskState.customAction,
    });
    customInput.addEventListener('input', e => {
      deskState.customAction = String(e.target?.value ?? '').slice(0, 240);
    });
    capaBlock.append(customInput);
    builderPane.append(capaBlock);

    const submitBar = makeEl('div', { class: 'rca-submit-bar' });
    submitBar.append(
      makeEl('span', { class: 'rca-gain-badge' }, `Projected recovery: +${projectedGain.toFixed(1)} pts Filler OEE`),
    );
    const saveBtn = makeEl('button', {
      type: 'button',
      class: 'chip tw-desk-btn is-active rca-save-btn',
      'data-rca-submit': 'queue',
    }, 'Save RCA & Proposals to Queue');
    saveBtn.addEventListener('click', () => {
      const chosen = CAPA_TEMPLATES
        .filter(t => deskState.selectedActions.has(t.id))
        .map(t => `${t.type}: ${t.label}`);
      const extra = deskState.customAction.trim();
      if (extra) chosen.push(`Custom Proposal: ${extra}`);
      if (!chosen.length) {
        deskState.flashMsg = 'Select at least one Containment/Corrective/Preventive proposal before queueing.';
        requestRender();
        return;
      }
      const nextNum = 120 + deskState.queue.length;
      const entry = {
        rcaId: `RCA-2026-${nextNum}`,
        created: 'Just queued · Snapshot cut ' + (deskState.knowledgeCut === 'at-stop' ? '10:00 UTC' : 'Next-day'),
        batchId: selectedBatch.id,
        asset: selectedBatch.asset,
        status: 'QUEUED FOR QA & RELIABILITY SIGN-OFF',
        hypothesis: (deskState.mechanism || 'Unspecified root-cause hypothesis').trim(),
        evidenceIds: safePins,
        actions: chosen,
        oeeDelta: `+${projectedGain.toFixed(1)} pts OEE est.`,
      };
      deskState.queue = [entry, ...deskState.queue];
      deskState.customAction = '';
      deskState.flashMsg = `Queued ${entry.rcaId} for ${entry.batchId} (${entry.asset}) with ${chosen.length} CAPA proposals.`;
      persistQueue(deskState.queue);
      requestRender();
    });
    submitBar.append(saveBtn);
    builderPane.append(submitBar);

    if (deskState.flashMsg) {
      builderPane.append(makeEl('div', { class: 'rca-flash-msg', role: 'status' }, deskState.flashMsg));
    }

    // Right: Saved RCA & CAPA Review Queue
    const queuePane = makeEl('div', { class: 'tw-desk-pane', 'data-rca-queue': 'list' });
    queuePane.append(makeEl('h4', { class: 'tw-desk-title' },
      `RCA & CAPA Governance Queue (${deskState.queue.length} records · read-only plant boundary)`));

    const qList = makeEl('div', { class: 'tw-desk-list rca-queue-scroll' });
    deskState.queue.forEach((item, idx) => {
      const card = makeEl('div', {
        class: 'tw-desk-ev is-supports rca-queue-card',
        'data-rca-queued-id': item.rcaId,
      });
      const qHead = makeEl('div', { class: 'rca-ev-head' });
      qHead.append(
        makeEl('strong', {}, `${item.rcaId} · ${item.batchId} · ${item.asset}`),
        makeEl('span', { class: 'rca-status-pill' }, item.status),
      );
      card.append(
        qHead,
        makeEl('span', { class: 'tw-desk-meta' }, item.hypothesis),
        makeEl('span', { class: 'tw-desk-sub' }, `Evidence: ${(item.evidenceIds || []).join(', ') || 'None'} · Impact: ${item.oeeDelta}`),
      );
      const actUl = makeEl('div', { class: 'rca-queue-actions' });
      for (const act of item.actions || []) {
        actUl.append(makeEl('span', { class: 'tw-desk-sub' }, `• ${act}`));
      }
      card.append(actUl);

      const foot = makeEl('div', { class: 'rca-ev-head' });
      foot.append(makeEl('span', { class: 'tw-desk-sub' }, item.created));
      if (idx === 0 && item.rcaId.startsWith('RCA-2026-12')) {
        const rmBtn = makeEl('button', {
          type: 'button',
          class: 'chip tw-desk-btn rca-pin-btn',
          'data-rca-remove': item.rcaId,
        }, 'Undo');
        rmBtn.addEventListener('click', () => {
          deskState.queue = deskState.queue.filter(q => q.rcaId !== item.rcaId);
          deskState.flashMsg = `Removed draft ${item.rcaId} from queue.`;
          persistQueue(deskState.queue);
          requestRender();
        });
        foot.append(rmBtn);
      }
      card.append(foot);
      qList.append(card);
    });
    queuePane.append(qList);

    formGrid.append(builderPane, queuePane);
    sec4.append(formGrid);
    wrap.append(sec4);
  }
}
