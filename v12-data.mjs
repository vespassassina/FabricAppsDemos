// D71 v1.2 domain physics and deterministic synthetic datasets for 19 Reinsurance and 20 Aviation.
// Pure zero-dependency functions. Unknown stays Unknown: never coerced to 0, Ready or On-time.

const r2 = v => Math.round((v + Number.EPSILON) * 100) / 100;
const ms = iso => Date.parse(iso);
const HOUR = 3600000;
const MIN = 60000;

// ---------------------------------------------------------------------------
// 19 CATASTROPHE REINSURANCE TOWER
// ---------------------------------------------------------------------------
export const REINS_TREATY = {
  treatyId: 'CAT-XL-2026',
  periodStartUtc: '2026-01-01T00:00:00Z',
  periodEndUtc: '2027-01-01T00:00:00Z',
  currency: 'EUR m',
  hoursClauseH: { windstorm: 168, convective: 72 },
  retentionEurM: 50,
  qsPct: 30,
  reinstatements: 1,
  reinstatementRatePct: 100,
};

export const REINS_LAYERS = [
  { id: 'L1', attachmentEurM: 50, limitEurM: 50, annualPremiumEurM: 6 },
  { id: 'L2', attachmentEurM: 100, limitEurM: 100, annualPremiumEurM: 7 },
  { id: 'L3', attachmentEurM: 200, limitEurM: 150, annualPremiumEurM: 6 },
  { id: 'L4', attachmentEurM: 350, limitEurM: 150, annualPremiumEurM: 3 },
];

export const UNVERIFIED_ZONES = ['CZ-03', 'CZ-04'];

// Four windstorm notices plus one unmodelled CZ-03 storm-surge notice (gulEurM stays null, never 0).
export const WS_EIRA_NOTICES = [
  { noticeId: 'LN-01', lossUtc: '2026-01-14T06:00:00Z', zoneId: 'CZ-01', peril: 'windstorm', subPeril: 'wind', gulEurM: 180, modelStatus: 'modelled' },
  { noticeId: 'LN-02', lossUtc: '2026-01-15T18:00:00Z', zoneId: 'CZ-02', peril: 'windstorm', subPeril: 'wind', gulEurM: 140, modelStatus: 'modelled' },
  { noticeId: 'LN-S3', lossUtc: '2026-01-15T22:00:00Z', zoneId: 'CZ-03', peril: 'windstorm', subPeril: 'surge', gulEurM: null, modelStatus: 'unmodelled' },
  { noticeId: 'LN-03', lossUtc: '2026-01-17T12:00:00Z', zoneId: 'CZ-05', peril: 'windstorm', subPeril: 'wind', gulEurM: 100, modelStatus: 'modelled' },
  { noticeId: 'LN-04', lossUtc: '2026-01-21T09:00:00Z', zoneId: 'CZ-06', peril: 'windstorm', subPeril: 'wind', gulEurM: 120, modelStatus: 'modelled' },
];

export const CRESTA_ZONES = Array.from({ length: 8 }, (_, i) => ({
  zoneId: `CZ-0${i + 1}`,
  basin: i < 4 ? 'coastal wind field' : 'flood basin',
}));

export function buildBordereau() {
  const occupancy = ['Residential', 'Commercial', 'Industrial', 'Agricultural'];
  const band = v => (v < 5 ? 'under 5 EUR m' : 'over 5 EUR m');
  const risks = Array.from({ length: 1200 }, (_, idx) => {
    const n = idx + 1;
    const zoneId = `CZ-0${Math.floor(idx / 150) + 1}`;
    const unverified = (n >= 301 && n <= 324) || (n >= 451 && n <= 462);
    const sumInsuredEurM = unverified ? (n >= 451 && n <= 454 ? 6 : 5) : 0.5 + (n % 9) * 0.5;
    return {
      riskId: `R-${String(n).padStart(6, '0')}`,
      zoneId,
      occupancy: occupancy[n % 4],
      sumInsuredBand: band(sumInsuredEurM),
      sumInsuredEurM,
      geocodeStatus: unverified ? 'unverified' : 'verified',
    };
  });
  const bad = risks.filter(r => r.geocodeStatus === 'unverified');
  return {
    risks,
    zones: CRESTA_ZONES,
    unverified: {
      count: bad.length,
      sumInsuredEurM: r2(bad.reduce((s, r) => s + r.sumInsuredEurM, 0)),
      zones: [...new Set(bad.map(r => r.zoneId))],
    },
  };
}

// Half-open hours clause: a notice joins while lossUtc < windowStart + clauseH (exactly +clauseH starts a new occurrence).
export function assignOccurrences(notices, clauseH) {
  const sorted = [...notices].sort((a, b) => ms(a.lossUtc) - ms(b.lossUtc));
  const out = [];
  let cur = null;
  for (const n of sorted) {
    if (!cur || ms(n.lossUtc) >= cur.startMs + clauseH * HOUR) {
      cur = { seq: out.length + 1, startMs: ms(n.lossUtc), windowStartUtc: n.lossUtc, notices: [] };
      out.push(cur);
    }
    cur.notices.push(n);
  }
  return out.map(o => ({
    seq: o.seq,
    windowStartUtc: o.windowStartUtc,
    noticeIds: o.notices.map(n => n.noticeId),
    gulEurM: r2(o.notices.reduce((s, n) => s + (n.gulEurM ?? 0), 0)),
    provisional: o.notices.some(n => n.modelStatus === 'unmodelled' || UNVERIFIED_ZONES.includes(n.zoneId)),
  }));
}

export function evaluateTower({
  clauseH = 168,
  stressPct = 0,
  skipInuring = false,
  ignoreClause = false,
  notices = WS_EIRA_NOTICES,
  layers = REINS_LAYERS,
  treaty = REINS_TREATY,
} = {}) {
  const qs = skipInuring ? 0 : treaty.qsPct;
  const occs = assignOccurrences(notices, ignoreClause ? Number.MAX_SAFE_INTEGER : clauseH).map(o => {
    const gulEurM = r2(o.gulEurM * (1 + stressPct / 100));
    return { ...o, gulEurM, netSubjectEurM: r2(gulEurM * (1 - qs / 100)) };
  });
  const state = layers.map(l => ({ ...l, cum: 0, reinstated: 0, prem: 0, uncovered: 0 }));
  for (const o of occs) {
    o.ceded = state.map(l => {
      const perOcc = Math.min(Math.max(o.netSubjectEurM - l.attachmentEurM, 0), l.limitEurM);
      const aggLeft = l.limitEurM * (1 + treaty.reinstatements) - l.cum;
      const ceded = Math.min(perOcc, aggLeft);
      l.uncovered += perOcc - ceded;
      const reinstated = Math.min(ceded, l.limitEurM * treaty.reinstatements - l.reinstated);
      l.prem += (reinstated / l.limitEurM) * l.annualPremiumEurM * treaty.reinstatementRatePct / 100;
      l.cum += ceded;
      l.reinstated += reinstated;
      return r2(ceded);
    });
  }
  const provisionalOccs = occs.filter(o => o.provisional);
  const provisional = provisionalOccs.length > 0;
  const topProvisionalNet = Math.max(0, ...provisionalOccs.map(o => o.netSubjectEurM));
  const out = state.map(l => {
    const aggLimit = l.limitEurM * (1 + treaty.reinstatements);
    const cededEurM = r2(l.cum);
    const premium = r2(l.prem);
    let status = 'Attached';
    if (aggLimit - l.cum <= 1e-9 && l.cum > 0) status = 'Exhausted';
    else if (cededEurM === 0) status = provisional ? 'Unknown' : 'Not attached';
    const headroomNetEurM = status === 'Unknown' ? r2(l.attachmentEurM - topProvisionalNet) : null;
    return {
      id: l.id,
      attachmentEurM: l.attachmentEurM,
      limitEurM: l.limitEurM,
      cededEurM,
      reinstatementPremEurM: premium,
      netBenefitEurM: r2(cededEurM - premium),
      aggregateLeftEurM: r2(aggLimit - l.cum),
      reinstatementUsedEurM: r2(l.reinstated),
      uncoveredEurM: r2(l.uncovered),
      status,
      provisional: provisional && cededEurM > 0,
      headroomNetEurM,
      headroomGrossEurM: headroomNetEurM === null ? null : r2(headroomNetEurM / (1 - qs / 100)),
    };
  });
  const totalCededEurM = r2(out.reduce((s, l) => s + l.cededEurM, 0));
  const reinstatementPremEurM = r2(out.reduce((s, l) => s + l.reinstatementPremEurM, 0));
  return {
    clauseH: ignoreClause ? null : clauseH,
    occurrences: occs,
    layers: out,
    totalCededEurM,
    reinstatementPremEurM,
    netBenefitEurM: r2(totalCededEurM - reinstatementPremEurM),
    provisional,
  };
}

// ---------------------------------------------------------------------------
// 20 AIRPORT GATE TURNAROUND & DE-ICING TWIN
// ---------------------------------------------------------------------------
const DAY = '2026-12-16';
export const utcAt = hhmm => `${DAY}T${hhmm}:00Z`;
export const addMin = (iso, m) => new Date(ms(iso) + m * MIN).toISOString().replace('.000Z', 'Z');
export const diffMin = (a, b) => Math.round((ms(a) - ms(b)) / MIN);

export const SLOT_EARLY_MIN = 5;
export const SLOT_LATE_MIN = 10;
export const TAXI_OUT_MIN = 12;
export const RESPRAY_MIN = 18;
export const SILENT_AFTER_SEC = 90;

export const AVIATION_T417_TASKS = [
  { taskId: 'deboard', durationMin: 8, preds: [], gseId: 'GSE-BRG-03' },
  { taskId: 'unload', durationMin: 10, preds: [], gseId: 'GSE-BAG-02' },
  { taskId: 'potableWater', durationMin: 6, preds: [], gseId: 'GSE-WTR-01' },
  { taskId: 'fuel', durationMin: 18, preds: ['deboard'], gseId: 'GSE-FUEL-03' },
  { taskId: 'cabinClean', durationMin: 12, preds: ['deboard'], gseId: 'GSE-CLN-01' },
  { taskId: 'catering', durationMin: 19, preds: ['deboard'], gseId: 'GSE-CAT-02' },
  { taskId: 'loadBaggage', durationMin: 22, preds: ['unload'], gseId: 'GSE-BAG-02' },
  { taskId: 'board', durationMin: 15, preds: ['cabinClean', 'fuel'], gseId: 'GSE-BRG-03' },
  { taskId: 'doorsClose', durationMin: 2, preds: ['board', 'catering', 'loadBaggage', 'potableWater'], gseId: null },
];

export function slotDelta(etotUtc, ctotUtc) {
  const deltaMin = diffMin(etotUtc, ctotUtc);
  return { ctotDeltaMin: deltaMin, compliant: deltaMin >= -SLOT_EARLY_MIN && deltaMin <= SLOT_LATE_MIN };
}

// Critical path method: ready time is the longest dependency path, never a sum or average of delays.
export function computeTurnCpm({
  delays = {},
  tasks = AVIATION_T417_TASKS,
  onBlockUtc = utcAt('05:10'),
  taxiOutMin = TAXI_OUT_MIN,
  ctotUtc = utcAt('06:00'),
} = {}) {
  const byId = new Map(tasks.map(t => [t.taskId, { ...t, dur: t.durationMin + Number(delays[t.taskId] ?? 0) }]));
  const order = [];
  const seen = new Set();
  const visit = id => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const p of byId.get(id).preds) visit(p);
    order.push(id);
  };
  for (const id of byId.keys()) visit(id);
  for (const id of order) {
    const t = byId.get(id);
    t.es = Math.max(0, ...t.preds.map(p => byId.get(p).ef));
    t.ef = t.es + t.dur;
  }
  const end = Math.max(...order.map(id => byId.get(id).ef));
  for (const id of [...order].reverse()) {
    const succ = order.map(s => byId.get(s)).filter(s => s.preds.includes(id));
    const t = byId.get(id);
    t.lf = succ.length ? Math.min(...succ.map(s => s.lf - s.dur)) : end;
    t.ls = t.lf - t.dur;
    t.slack = t.ls - t.es;
  }
  const tobtUtc = addMin(onBlockUtc, end);
  const etotUtc = addMin(tobtUtc, taxiOutMin);
  return {
    efDoorsCloseMin: end,
    tobtUtc,
    etotUtc,
    ...slotDelta(etotUtc, ctotUtc),
    tasks: Object.fromEntries(order.map(id => {
      const t = byId.get(id);
      return [id, { esMin: t.es, efMin: t.ef, lsMin: t.ls, lfMin: t.lf, durationMin: t.dur, slackMin: t.slack, critical: t.slack === 0 }];
    })),
  };
}

// Illustrative synthetic holdover floors shaped like published guidance; never operational guidance.
export const HOLDOVER_TABLE = [
  { fluidType: 'IV', oatBand: '0 to -3', precip: 'light-snow', hotFloorMin: 35 },
  { fluidType: 'IV', oatBand: '0 to -3', precip: 'moderate-snow', hotFloorMin: 20 },
  { fluidType: 'IV', oatBand: '0 to -3', precip: 'freezing-drizzle', hotFloorMin: 25 },
  { fluidType: 'I', oatBand: '0 to -3', precip: 'light-snow', hotFloorMin: 9 },
  { fluidType: 'I', oatBand: '0 to -3', precip: 'moderate-snow', hotFloorMin: 5 },
  { fluidType: 'I', oatBand: '0 to -3', precip: 'freezing-drizzle', hotFloorMin: 6 },
];

export const oatBandFor = oatC => (Number.isFinite(oatC) && oatC <= 0 && oatC >= -3 ? '0 to -3' : null);

export function holdoverFloorMin({ fluidType, oatC, precip }) {
  const band = oatBandFor(oatC);
  const cell = HOLDOVER_TABLE.find(c => c.fluidType === fluidType && c.oatBand === band && c.precip === precip);
  return cell ? cell.hotFloorMin : null;
}

export function evaluateHoldover({ fluidType, oatC, precip, finalStepStartUtc, ctotUtc, etotUtc, queueMin = 0 }) {
  const floorMin = holdoverFloorMin({ fluidType, oatC, precip });
  const queuedEtot = addMin(etotUtc, queueMin);
  if (floorMin === null) {
    return { floorMin: null, elapsedMin: null, expired: null, state: 'Unknown', etotUtc: queuedEtot, ...slotDelta(queuedEtot, ctotUtc), slotLost: null, resprayMin: 0, expiresAtUtc: null };
  }
  const elapsedMin = diffMin(queuedEtot, finalStepStartUtc);
  const expired = elapsedMin > floorMin;
  const finalEtot = expired ? addMin(queuedEtot, RESPRAY_MIN) : queuedEtot;
  const slot = slotDelta(finalEtot, ctotUtc);
  return {
    floorMin,
    elapsedMin,
    expired,
    state: expired ? 'Expired' : 'Protected',
    resprayMin: expired ? RESPRAY_MIN : 0,
    etotUtc: finalEtot,
    expiresAtUtc: addMin(finalStepStartUtc, floorMin),
    ...slot,
    slotLost: !slot.compliant,
  };
}

export const AIRCRAFT_TYPES = [
  { typeId: 'NB-C', spanM: 35.8 },
  { typeId: 'WB-E', spanM: 64.8 },
];

const standRows = [
  ['G-A01', 'A', 36.0], ['G-A02', 'A', 36.0], ['G-A03', 'A', 36.0], ['G-A04', 'A', 36.0], ['G-A05', 'A', 36.0], ['G-A06', 'A', 36.0],
  ['G-B01', 'B', 36.0], ['G-B02', 'B', 36.0], ['G-B03', 'B', 36.0], ['G-B04', 'B', 36.0], ['G-B05', 'B', 65.0], ['G-B06', 'B', 65.0],
];

const gseRows = [
  ['GSE-FUEL-03', 'fuel', 12], ['GSE-FUEL-05', 'fuel', 9], ['GSE-FUEL-07', 'fuel', 142], ['GSE-BAG-02', 'baggage', 7], ['GSE-BAG-04', 'baggage', 15],
  ['GSE-CAT-02', 'catering', 22], ['GSE-CAT-04', 'catering', 31], ['GSE-CLN-01', 'cleaning', 18], ['GSE-WTR-01', 'water', 11], ['GSE-BRG-03', 'bridge', 5],
  ['GSE-BRG-05', 'bridge', 8], ['GSE-BRG-06', 'bridge', 14], ['GSE-DEI-01', 'deice', 10], ['GSE-DEI-02', 'deice', 27],
];

const turnIds = ['T-401', 'T-405', 'T-409', 'T-413', 'T-417', 'T-421', 'T-425', 'T-429', 'T-433', 'T-438', 'T-442', 'T-446', 'T-450', 'T-454', 'T-458', 'T-462', 'T-466', 'T-470'];

function seedTurn(turnId, i) {
  const standId = standRows[i % 12][0];
  const onBlockUtc = turnId === 'T-417' ? utcAt('05:10') : addMin(utcAt('05:00'), Math.round((i * 220) / 17));
  const tasks = AVIATION_T417_TASKS.map(t => ({
    taskId: t.taskId,
    durationMin: t.durationMin,
    gseId: turnId === 'T-438' && t.taskId === 'fuel' ? 'GSE-FUEL-07' : t.gseId,
    state: turnId === 'T-438' && t.taskId === 'fuel' ? 'active' : i < 4 ? 'done' : 'planned',
  }));
  return { turnId, flightId: `DEP-${turnId.slice(2)}`, standId, onBlockUtc, ctotUtc: addMin(onBlockUtc, 50), tasks };
}

export const AVIATION_SEED = {
  aircraftTypes: AIRCRAFT_TYPES,
  stands: standRows.map(([standId, pierId, maxSpanExclusiveM]) => ({
    standId,
    pierId,
    maxSpanExclusiveM,
    marsHalves: standId === 'G-B06' ? ['G-B06L', 'G-B06R'] : null,
    sensor: standId === 'G-B02' ? 'silent' : 'live',
    occupied: standId === 'G-A02' ? [{ fromUtc: utcAt('06:50'), toUtc: utcAt('08:10'), typeId: 'NB-C' }] : [],
  })),
  halfOccupancy: { 'G-B06R': [{ fromUtc: utcAt('07:00'), toUtc: utcAt('08:30'), typeId: 'NB-C' }] },
  pad: { padId: 'PAD-W1', bays: 2 },
  inbound: { flightId: 'ARR-731', typeId: 'WB-E', onBlockUtc: utcAt('07:40') },
  assets: gseRows.map(([assetId, kind, silentSec]) => ({ assetId, kind, silentSec })),
  turns: turnIds.map(seedTurn),
  deice: { flightId: 'DEP-522', padId: 'PAD-W1', fluidType: 'IV', oatC: -3, precip: 'light-snow', finalStepStartUtc: utcAt('06:30'), ctotUtc: utcAt('07:05'), etotUtc: utcAt('07:02') },
};

const overlaps = (list, fromUtc, toUtc) => list.some(o => ms(o.fromUtc) < ms(toUtc) && ms(fromUtc) < ms(o.toUtc));

export function evaluateStandFit({ aircraft, fromUtc, toUtc, seed = AVIATION_SEED }) {
  return seed.stands.map(s => {
    if (aircraft.spanM >= s.maxSpanExclusiveM) {
      return { standId: s.standId, status: 'Rejected', reason: `Span ${aircraft.spanM.toFixed(1)} m is not below the ${s.maxSpanExclusiveM.toFixed(1)} m limit` };
    }
    if (s.sensor === 'silent') return { standId: s.standId, status: 'Unknown', reason: 'Occupancy Unknown: stand sensor silent' };
    if (overlaps(s.occupied, fromUtc, toUtc)) return { standId: s.standId, status: 'Rejected', reason: 'Occupied across the requested interval' };
    for (const half of s.marsHalves ?? []) {
      if (overlaps(seed.halfOccupancy[half] ?? [], fromUtc, toUtc)) {
        return { standId: s.standId, status: 'Rejected', reason: `MARS half ${half} is occupied` };
      }
    }
    return { standId: s.standId, status: 'Fits', reason: `Span ${aircraft.spanM.toFixed(1)} m below ${s.maxSpanExclusiveM.toFixed(1)} m and free` };
  });
}

export function isSilentAsset({ lastPulseUtc, nowUtc, silentSec } = {}) {
  const sec = silentSec ?? (ms(nowUtc) - ms(lastPulseUtc)) / 1000;
  return sec > SILENT_AFTER_SEC;
}

export function turnTobtState(turn, silentAssetIds = new Set()) {
  const blocker = turn.tasks.find(t => t.state !== 'done' && t.gseId && silentAssetIds.has(t.gseId));
  return blocker
    ? { state: 'Unknown', reason: `${blocker.gseId} silent while ${blocker.taskId} is unfinished` }
    : { state: 'Known', reason: 'All unfinished tasks have live equipment' };
}

export const silentAssetIds = (seed = AVIATION_SEED) => new Set(seed.assets.filter(a => isSilentAsset({ silentSec: a.silentSec })).map(a => a.assetId));
