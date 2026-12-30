// 08 Connected Car Fleet — 3D trimetric EV mobility depot & charging canopy cutaway,
// Direct Lake replay (Vehicles + Decision) and F08_Emitter live stream viewport.
import { applySvgScaleFloor, bindEvent, createCadRig, createSpatialActions, createStressControl } from './cad3d.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';
const HOURS = [9, 10];
const THRESHOLDS = [60, 70, 80];
const DEPOT_SCOPES = ['All', 'Central', 'Airport'];
const REPLAY_VEHICLES = [
  'EV-101', 'EV-102', 'EV-103', 'EV-104',
  'EV-201', 'EV-202', 'EV-203', 'EV-204',
];
const STREAM_ENTITIES = new Set([
  'Car01', 'Car02', 'Car03', 'Car04',
  'Car05', 'Car06', 'Car07', 'Car08',
]);
const REPLAY_STATES = new Set(['Parked', 'Charging', 'Reserved', 'Stale']);
const VEHICLE_KEYS = ['Ordinal', 'Depot', 'Hour', 'Vehicle', 'Charge', 'State', 'Pickups'];
const DECISION_KEYS = [
  'ordinal', 'period', 'segment', 'entity', 'metric',
  'unit', 'baseline', 'scenario', 'evidence', 'sourcekey',
];
const DECISION_METRICS = new Set(['shortfall', 'pickups_due', 'parked_cars', 'eligible_cars']);
const DECISION_DEPOTS = new Set([
  'Harbour Road', 'Airport North', 'Central Station',
  'Lakeside', 'Eastgate', 'Old Mill',
]);
const STREAM_KEYS = [
  'EntityId', 'Metric', 'Value', 'Unit', 'Quality',
  'LastSeen', 'Events', 'SilentSec', 'State',
];
const STREAM_UNITS = new Map([
  ['battery_pct', 'pct'],
  ['pickups', 'count'],
  ['state', 'code'],
]);
const STREAM_QUALITIES = new Set(['ok', 'late', 'stale']);
const STREAM_STATES = new Set(['live', 'silent', 'unknown']);
const RUN_RE = /^S\d{8}T\d{4}Z$/;
const ISO_Z_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?Z$/;

// 3D trimetric depot coordinate calibration (960 x 610 engineering sheet).
const X0 = 156;
const W = 166;
const H = 100;
const SY = 0.085;
const DX = -52;
const DY = -38;
const UPPER_TOP = 148;
const UPPER_FLOOR = 248;
const LOWER_TOP = 392;
const LOWER_FLOOR = 492;

export const CAR_ONTOLOGY = Object.freeze({
  standard: 'Fabric Mobility Graph · Depot → ChargerBay → EVUnit → Session / Reservation',
  networkId: 'MOB-EU-08',
  depots: Object.freeze([
    Object.freeze({
      id: 'D-CENTRAL',
      name: 'Central',
      canopy: 'Canopy A · Central Hub',
      feeder: 'SUB-A · 600 kW + 250 kWh BESS',
      tier: 0,
    }),
    Object.freeze({
      id: 'D-AIRPORT',
      name: 'Airport',
      canopy: 'Canopy B · Airport Hub',
      feeder: 'SUB-B · 600 kW + 250 kWh BESS',
      tier: 1,
    }),
  ]),
  bays: Object.freeze([
    { index: 0, bayCode: 'B01', depot: 'Central', tier: 0, col: 0, chargerId: 'CH-01', chargerKw: 150, chargerKind: 'DC CCS2', replayVehicle: 'EV-101', streamVehicle: 'Car01', model: 'City 55', batteryKwh: 55 },
    { index: 1, bayCode: 'B02', depot: 'Central', tier: 0, col: 1, chargerId: 'CH-02', chargerKw: 150, chargerKind: 'DC CCS2', replayVehicle: 'EV-102', streamVehicle: 'Car02', model: 'Comfort 64', batteryKwh: 64 },
    { index: 2, bayCode: 'B03', depot: 'Central', tier: 0, col: 2, chargerId: 'CH-03', chargerKw: 22, chargerKind: 'AC Type 2', replayVehicle: 'EV-103', streamVehicle: 'Car03', model: 'Tourer 77', batteryKwh: 77 },
    { index: 3, bayCode: 'B04', depot: 'Central', tier: 0, col: 3, chargerId: 'CH-04', chargerKw: 150, chargerKind: 'DC CCS2', replayVehicle: 'EV-104', streamVehicle: 'Car04', model: 'City 55', batteryKwh: 55 },
    { index: 4, bayCode: 'B05', depot: 'Airport', tier: 1, col: 0, chargerId: 'CH-05', chargerKw: 150, chargerKind: 'DC CCS2', replayVehicle: 'EV-201', streamVehicle: 'Car05', model: 'Tourer 77', batteryKwh: 77 },
    { index: 5, bayCode: 'B06', depot: 'Airport', tier: 1, col: 1, chargerId: 'CH-06', chargerKw: 22, chargerKind: 'AC Type 2', replayVehicle: 'EV-202', streamVehicle: 'Car06', model: 'Comfort 64', batteryKwh: 64 },
    { index: 6, bayCode: 'B07', depot: 'Airport', tier: 1, col: 2, chargerId: 'CH-07', chargerKw: 150, chargerKind: 'DC CCS2', replayVehicle: 'EV-203', streamVehicle: 'Car07', model: 'City 55', batteryKwh: 55 },
    { index: 7, bayCode: 'B08', depot: 'Airport', tier: 1, col: 3, chargerId: 'CH-08', chargerKw: 22, chargerKind: 'AC Type 2', replayVehicle: 'EV-204', streamVehicle: 'Car08', model: 'Comfort 64', batteryKwh: 64 },
  ].map(b => Object.freeze({
    ...b,
    tags: Object.freeze([
      `${b.streamVehicle}.battery_pct`,
      `${b.streamVehicle}.state`,
      `${b.streamVehicle}.pickups`,
      `${b.chargerId}.session_open`,
    ]),
  }))),
});

export function resolveCarOntologyNode(identifier) {
  if (typeof identifier === 'number' && Number.isInteger(identifier)) {
    return CAR_ONTOLOGY.bays[identifier] ?? null;
  }
  const key = String(identifier ?? '').trim();
  return CAR_ONTOLOGY.bays.find(
    b => b.bayCode === key || b.replayVehicle === key || b.streamVehicle === key || b.chargerId === key,
  ) ?? null;
}

const isPlain = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const hasExactKeys = (obj, keys) => {
  const actual = Object.keys(obj);
  return actual.length === keys.length && keys.every(k => Object.hasOwn(obj, k));
};
const r1 = n => Math.round(n * 10) / 10;
const signedInt = n => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
const hourLabel = slot => `${String(HOURS[slot] ?? 9).padStart(2, '0')}:00 CET`;

// Priority order from 08-cars.md: Unknown first, then Charging / Reserved / Low charge / Driving, then Ready.
const BUCKET_PRIORITY = {
  unknown: 0,
  charging: 1,
  reserved: 2,
  low_charge: 3,
  driving: 4,
  ready: 5,
};

export function classifyCarState({ state, charge, threshold = 60, quality = 'ok', silent = false }) {
  const normState = String(state ?? '').trim();
  if (
    silent ||
    quality === 'stale' ||
    normState === 'Stale' ||
    normState === 'Silent' ||
    normState === 'Unknown' ||
    normState === 'unknown' ||
    normState === 'silent' ||
    charge === null ||
    charge === undefined ||
    !Number.isFinite(charge)
  ) {
    const isSilent = silent || normState === 'Silent' || normState === 'silent';
    return {
      bucket: 'unknown',
      eligible: false,
      unknown: true,
      displayCharge: null,
      badge: isSilent ? 'NO SIG' : 'STALE',
      reason: isSilent
        ? 'Heartbeat silent beyond window · never counted ready'
        : 'Stale telemetry · excluded as Unknown (never 0%)',
    };
  }
  if (normState === 'Charging' || normState === 'charging') {
    return {
      bucket: 'charging',
      eligible: false,
      unknown: false,
      displayCharge: Math.round(charge),
      badge: 'CHARGING',
      reason: `Open charging session (${Math.round(charge)}% SoC) · excluded until session closes`,
    };
  }
  if (normState === 'Reserved' || normState === 'reserved') {
    return {
      bucket: 'reserved',
      eligible: false,
      unknown: false,
      displayCharge: Math.round(charge),
      badge: 'RESERVED',
      reason: `Assigned to upcoming reservation (${Math.round(charge)}% SoC) · excluded`,
    };
  }
  if (normState === 'Driving' || normState === 'driving') {
    return {
      bucket: 'driving',
      eligible: false,
      unknown: false,
      displayCharge: Math.round(charge),
      badge: 'TRANSIT',
      reason: `Active trip away from depot stall (${Math.round(charge)}% SoC) · excluded`,
    };
  }
  if (charge >= threshold) {
    return {
      bucket: 'ready',
      eligible: true,
      unknown: false,
      displayCharge: Math.round(charge),
      badge: 'READY',
      reason: `Parked at depot · fresh telemetry · ${Math.round(charge)}% ≥ ${threshold}% threshold`,
    };
  }
  return {
    bucket: 'low_charge',
    eligible: false,
    unknown: false,
    displayCharge: Math.round(charge),
    badge: 'LOW SOC',
    reason: `Parked at ${Math.round(charge)}% SoC · below ${threshold}% minimum threshold`,
  };
}

export function evaluateFleetWindow(rows, threshold = 60) {
  if (!Array.isArray(rows) || !THRESHOLDS.includes(threshold)) {
    throw new Error('Invalid fleet window arguments');
  }
  const items = rows.map(row => {
    const cls = classifyCarState({
      state: row.State,
      charge: row.Charge,
      threshold,
      quality: row.Quality ?? 'ok',
      silent: Boolean(row.Silent),
    });
    return {
      vehicle: row.Vehicle,
      depot: row.Depot,
      pickups: Number.isFinite(row.Pickups) ? row.Pickups : 0,
      lastCharge: row.Charge,
      rawState: row.State,
      ...cls,
    };
  });
  const eligible = items.filter(i => i.eligible).length;
  const unknown = items.filter(i => i.unknown).length;
  const excluded = items.length - eligible - unknown;
  // Demand is defined at the depot-hour grain in sampleData['08'] (each depot's rows carry that depot's Pickups).
  const demandByDepot = new Map();
  for (const row of rows) {
    if (typeof row.Depot === 'string' && Number.isFinite(row.Pickups) && !demandByDepot.has(row.Depot)) {
      demandByDepot.set(row.Depot, row.Pickups);
    }
  }
  const demand = [...demandByDepot.values()].reduce((acc, v) => acc + v, 0);
  const gap = eligible - demand;
  const sharePct = items.length ? Math.round((eligible / items.length) * 100) : 0;
  return { items, total: items.length, eligible, excluded, unknown, demand, gap, sharePct, threshold };
}

export function validateCarPayload(payload) {
  if (!isPlain(payload) || !Array.isArray(payload.vehicles) || payload.vehicles.length !== 16) {
    throw new Error('Car fleet payload requires 16 Direct Lake Vehicles rows');
  }
  const seen = new Set();
  for (const row of payload.vehicles) {
    if (!isPlain(row) || !hasExactKeys(row, VEHICLE_KEYS)) {
      throw new Error('Malformed Direct Lake Vehicles row');
    }
    if (!Number.isSafeInteger(row.Ordinal) || row.Ordinal < 0 || row.Ordinal >= 16) {
      throw new Error('Invalid Vehicles Ordinal');
    }
    if (row.Depot !== 'Central' && row.Depot !== 'Airport') {
      throw new Error('Unexpected Vehicles Depot');
    }
    if (!HOURS.includes(row.Hour)) {
      throw new Error('Unexpected Vehicles Hour');
    }
    if (!REPLAY_VEHICLES.includes(row.Vehicle)) {
      throw new Error('Unexpected Vehicles identifier');
    }
    if (!Number.isSafeInteger(row.Charge) || row.Charge < 0 || row.Charge > 100) {
      throw new Error('Invalid Vehicles Charge percentage');
    }
    if (!REPLAY_STATES.has(row.State)) {
      throw new Error('Unexpected Vehicles State');
    }
    if (!Number.isSafeInteger(row.Pickups) || row.Pickups < 0 || row.Pickups > 200) {
      throw new Error('Invalid Vehicles Pickups');
    }
    const key = `${row.Hour}|${row.Vehicle}`;
    if (seen.has(key)) throw new Error('Duplicate Vehicles hour-vehicle row');
    seen.add(key);
  }

  if (payload.decision !== null && payload.decision !== undefined) {
    if (!Array.isArray(payload.decision) || payload.decision.length !== 90) {
      throw new Error('Decision table for 08 requires 90 rows when present');
    }
    for (let idx = 0; idx < payload.decision.length; idx++) {
      const row = payload.decision[idx];
      if (!isPlain(row) || !hasExactKeys(row, DECISION_KEYS)) {
        throw new Error('Malformed 08 Decision row');
      }
      if (row.ordinal !== idx + 1) {
        throw new Error('Decision ordinal must match 1..90 sequence');
      }
      if (row.segment !== 'morning pickups' || row.unit !== 'cars') {
        throw new Error('Unexpected 08 Decision segment or unit');
      }
      if (!DECISION_DEPOTS.has(row.entity) || !DECISION_METRICS.has(row.metric)) {
        throw new Error('Unexpected 08 Decision entity or metric');
      }
      for (const field of ['period', 'evidence', 'sourcekey']) {
        const val = row[field];
        if (typeof val !== 'string' || !val.trim() || val.length > 512 || /[<>&]/.test(val)) {
          throw new Error(`Invalid Decision ${field}`);
        }
      }
      if (typeof row.baseline !== 'number' || !Number.isFinite(row.baseline) || row.baseline < 0) {
        throw new Error('Invalid Decision baseline');
      }
      if (typeof row.scenario !== 'number' || !Number.isFinite(row.scenario) || row.scenario < 0) {
        throw new Error('Invalid Decision scenario');
      }
    }
  }
  return { vehicles: payload.vehicles, decision: payload.decision ?? null };
}

export function validateCarStream(frame) {
  if (!isPlain(frame) || !hasExactKeys(frame, ['runId', 'domain', 'wave', 'rows'])) {
    throw new Error('Invalid car stream frame envelope');
  }
  if (frame.domain !== 'cars') throw new Error('Stream frame domain must be cars');
  if (typeof frame.runId !== 'string' || !RUN_RE.test(frame.runId)) throw new Error('Invalid stream runId');
  if (!Number.isSafeInteger(frame.wave) || frame.wave < 1 || frame.wave > 10) throw new Error('Invalid stream wave');
  if (!Array.isArray(frame.rows) || frame.rows.length !== 24) {
    throw new Error('Car stream frame must contain 24 SignalLatest rows');
  }
  const seen = new Set();
  for (const row of frame.rows) {
    if (!isPlain(row) || !hasExactKeys(row, STREAM_KEYS)) throw new Error('Malformed car stream row');
    if (!STREAM_ENTITIES.has(row.EntityId)) throw new Error('Unexpected car EntityId');
    if (STREAM_UNITS.get(row.Metric) !== row.Unit) throw new Error('Unexpected car Metric or Unit');
    const pair = `${row.EntityId}|${row.Metric}`;
    if (seen.has(pair)) throw new Error('Duplicate car stream row');
    seen.add(pair);
    if (!STREAM_QUALITIES.has(row.Quality)) throw new Error('Unexpected stream Quality');
    if (!STREAM_STATES.has(row.State)) throw new Error('Unexpected stream State');
    if (typeof row.LastSeen !== 'string' || !ISO_Z_RE.test(row.LastSeen)) throw new Error('Invalid stream LastSeen');
    if (!Number.isSafeInteger(row.Events) || row.Events < 1 || row.Events > 10000) throw new Error('Invalid stream Events');
    if (!Number.isSafeInteger(row.SilentSec) || row.SilentSec < 0 || row.SilentSec > 86400) throw new Error('Invalid stream SilentSec');
    if (row.State === 'unknown') {
      if (row.Value !== null) throw new Error('Unknown car stream row must carry null Value');
    } else if (row.State === 'silent' && row.Value === null) {
      // Silent rows may retain either null or their older pre-silence reading in SignalLatest.
    } else {
      if (typeof row.Value !== 'number' || !Number.isFinite(row.Value) || row.Value < 0) {
        throw new Error('Car stream Value must be finite and non-negative');
      }
      if (row.Metric === 'battery_pct' && row.Value > 100) {
        throw new Error('Invalid stream battery_pct above 100');
      }
      if (row.Metric === 'pickups' && (!Number.isSafeInteger(row.Value) || row.Value > 10000)) {
        throw new Error('Invalid stream pickups');
      }
      if (row.Metric === 'state' && row.Value !== 0 && row.Value !== 1 && row.Value !== 2) {
        throw new Error('Invalid stream state code');
      }
    }
  }
  return frame;
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const child of children) {
    if (child !== null && child !== undefined) node.append(child);
  }
  return node;
}

function svgEl(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined && v !== false) node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child !== null && child !== undefined) node.append(child);
  }
  return node;
}

const fmtPts = pts => pts.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');

function buildDepotScene(rig, onSelectBay) {
  const svg = svgEl('svg', {
    class: 'cf-svg',
    viewBox: '0 0 960 610',
    role: 'img',
    'aria-label': '3D rotatable EV mobility depot cutaway showing Central and Airport solar charging canopies and 8 vehicle stalls',
  });

  // Reusable architectural CAD patterns (diagonal concrete poché, earth hatch, silent/stale veil).
  const defs = svgEl('defs', {},
    svgEl('pattern', { id: 'cf-poche', width: '8', height: '8', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
      svgEl('rect', { width: '8', height: '8', class: 'cf-poche-bg' }),
      svgEl('line', { x1: '0', y1: '0', x2: '0', y2: '8', class: 'cf-poche-line' })),
    svgEl('pattern', { id: 'cf-earth', width: '10', height: '10', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(-35)' },
      svgEl('line', { x1: '0', y1: '0', x2: '0', y2: '10', class: 'cf-earth-line' })),
    svgEl('pattern', { id: 'cf-stale-hatch', width: '9', height: '9', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(35)' },
      svgEl('rect', { width: '9', height: '9', class: 'cf-stale-bg' }),
      svgEl('line', { x1: '0', y1: '0', x2: '0', y2: '9', class: 'cf-stale-line' })));
  svg.append(defs);

  const CF_PAINT = {
    'cf-earth-band': 'url(#cf-earth)',
    'cf-slab-poche': 'url(#cf-poche)',
    'cf-unknown-veil': 'url(#cf-stale-hatch)',
  };

  const dynPoly = (cls, ptsFn) => {
    const node = svgEl('polygon', { class: cls, fill: CF_PAINT[cls] });
    rig.track(() => node.setAttribute('points', fmtPts(ptsFn())));
    return node;
  };
  const dynLine = (cls, aFn, bFn) => {
    const node = svgEl('line', { class: cls });
    rig.track(() => {
      const [x1, y1] = aFn();
      const [x2, y2] = bFn();
      node.setAttribute('x1', r1(x1));
      node.setAttribute('y1', r1(y1));
      node.setAttribute('x2', r1(x2));
      node.setAttribute('y2', r1(y2));
    });
    return node;
  };
  const dynText = (cls, posFn, text) => {
    const node = svgEl('text', { class: cls }, text);
    const estW = String(text ?? '').length * 7 + 8;
    rig.track(() => {
      const [x, y] = posFn();
      const cx = Math.max(14, Math.min(946 - estW, x));
      const cy = Math.max(24, Math.min(596, y));
      node.setAttribute('x', r1(cx));
      node.setAttribute('y', r1(cy));
    });
    return node;
  };
  const dynBox = (ox, oy, specFn, cls) => {
    const side = svgEl('polygon', { class: `${cls} cf-face-side` });
    const front = svgEl('polygon', { class: `${cls} cf-face-front` });
    const top = svgEl('polygon', { class: `${cls} cf-face-top` });
    rig.track(() => {
      const spec = typeof specFn === 'function' ? specFn() : specFn;
      const [sPts, fPts, tPts] = rig.boxFaces(ox, oy, spec);
      side.setAttribute('points', fmtPts(sPts));
      front.setAttribute('points', fmtPts(fPts));
      top.setAttribute('points', fmtPts(tPts));
    });
    return svgEl('g', { class: `${cls}-group` }, side, front, top);
  };

  // Sheet border & CAD title block.
  const sheetFrame = svgEl('g', { class: 'cf-sheet' },
    svgEl('rect', { x: '10', y: '10', width: '940', height: '590', rx: '8', class: 'cf-sheet-border' }),
    svgEl('text', { x: '26', y: '32', class: 'cf-sheet-title' }, 'MOBILITY HUB CUTAWAY · CANOPY A (CENTRAL) & CANOPY B (AIRPORT)'),
    svgEl('text', { x: '934', y: '32', 'text-anchor': 'end', class: 'cf-sheet-meta' }, 'SCALE 1:100 · TRIMETRIC 3D · SYNTHETIC'));
  svg.append(sheetFrame);

  // Structural ground poché, circulation apron, left MV/BESS substation tower & right dispatch kiosk.
  const spanW = 4 * W;
  const subX = X0 - 82;
  const kioskX = X0 + spanW + 6;

  const infraLayer = svgEl('g', { class: 'cf-infra' },
    // Earth & concrete slab poché under lower apron edge
    dynPoly('cf-earth-band', () => [
      rig.pt(subX, LOWER_FLOOR, 0, 0, -22),
      rig.pt(kioskX, LOWER_FLOOR + spanW * SY, 58, 0, -22),
      rig.pt(kioskX, LOWER_FLOOR + spanW * SY, 58, 0, -36),
      rig.pt(subX, LOWER_FLOOR, 0, 0, -36),
    ]),
    dynPoly('cf-slab-poche', () => [
      rig.pt(subX, LOWER_FLOOR, 0, 0, 0),
      rig.pt(kioskX, LOWER_FLOOR + spanW * SY, 58, 0, 0),
      rig.pt(kioskX, LOWER_FLOOR + spanW * SY, 58, 0, -22),
      rig.pt(subX, LOWER_FLOOR, 0, 0, -22),
    ]),
    // Central circulation & transit apron between Canopy A and Canopy B
    dynPoly('cf-apron', () => [
      rig.pt(X0, UPPER_FLOOR, 0, 0, 0),
      rig.pt(X0 + spanW, UPPER_FLOOR + spanW * SY, 0, 0, 0),
      rig.pt(X0 + spanW, LOWER_FLOOR + spanW * SY, 0, 1, 0),
      rig.pt(X0, LOWER_FLOOR, 0, 1, 0),
    ]),
    dynLine('cf-apron-centerline',
      () => rig.pt(X0 + 18, (UPPER_FLOOR + LOWER_FLOOR) / 2 - 18, 0, 0.45, 0),
      () => rig.pt(X0 + spanW - 18, (UPPER_FLOOR + LOWER_FLOOR) / 2 - 18 + spanW * SY, 0, 0.45, 0)),
    // Left 3D MV 20 kV Substation & 500 kWh BESS Switchgear Tower
    dynBox(subX, LOWER_FLOOR, [0, 0.12, 0, 62, 0.78, 176], 'cf-substation'),
    dynBox(subX, UPPER_FLOOR, [8, 0.24, 18, 46, 0.54, 62], 'cf-bess-pack'),
    dynLine('cf-hv-bus',
      () => rig.pt(subX, UPPER_TOP, 62, 0.52, -6),
      () => rig.pt(X0 + spanW, UPPER_TOP + spanW * SY, 0, 0.52, -6)),
    dynLine('cf-hv-bus',
      () => rig.pt(subX, LOWER_TOP, 62, 0.52, -6),
      () => rig.pt(X0 + spanW, LOWER_TOP + spanW * SY, 0, 0.52, -6)),
    dynText('cf-infra-label', () => rig.pt(subX, LOWER_FLOOR, 8, 0.08, 78), 'MV 20kV'),
    dynText('cf-infra-sub', () => rig.pt(subX, LOWER_FLOOR, 8, 0.08, 62), 'BESS 500'),
    // Right 3D Glazed Pickup Kiosk & Departure Gate A
    dynBox(kioskX, LOWER_FLOOR + spanW * SY, [0, 0.16, 0, 54, 0.68, 96], 'cf-kiosk'),
    dynText('cf-infra-label', () => rig.pt(kioskX, LOWER_FLOOR + spanW * SY, 8, 0.14, 78), 'GATE A'),
    dynText('cf-infra-sub', () => rig.pt(kioskX, LOWER_FLOOR + spanW * SY, 8, 0.14, 62), 'PICKUPS'),
    // Left elevation datums
    svgEl('text', { x: '22', y: '146', class: 'cf-datum-label' }, 'CANOPY +5.2'),
    svgEl('text', { x: '22', y: '496', class: 'cf-datum-label' }, 'APRON 0.0'));
  svg.append(infraLayer);

  // Gull-wing solar PV canopies over Tier 0 (Central) and Tier 1 (Airport) + column grid bubbles 1..5.
  const canopyLayer = svgEl('g', { class: 'cf-canopies' });
  for (const [tier, floorY, topY, title] of [
    [0, UPPER_FLOOR, UPPER_TOP, 'CANOPY A · CENTRAL DEPOT (CH-01..04)'],
    [1, LOWER_FLOOR, LOWER_TOP, 'CANOPY B · AIRPORT DEPOT (CH-05..08)'],
  ]) {
    // Tilted solar deck
    canopyLayer.append(
      dynPoly(`cf-canopy-deck cf-canopy-${tier}`, () => [
        rig.pt(X0 - 6, topY, 0, 0.04, 8),
        rig.pt(X0 + spanW + 6, topY + spanW * SY, 0, 0.04, 8),
        rig.pt(X0 + spanW + 6, topY + spanW * SY, 0, 0.98, 22),
        rig.pt(X0 - 6, topY, 0, 0.98, 22),
      ]),
      dynPoly('cf-canopy-fascia', () => [
        rig.pt(X0 - 6, topY, 0, 0.04, 0),
        rig.pt(X0 + spanW + 6, topY + spanW * SY, 0, 0.04, 0),
        rig.pt(X0 + spanW + 6, topY + spanW * SY, 0, 0.04, 8),
        rig.pt(X0 - 6, topY, 0, 0.04, 8),
      ]),
      dynText('cf-canopy-title', () => rig.pt(X0 + 8, topY, 0, 0.04, 16), title));
    // Solar PV module divider ribs & steel Y-columns along bay gridlines 0..4
    for (let g = 0; g <= 4; g++) {
      const gx = X0 + g * W;
      const gFloor = floorY + g * W * SY;
      const gTop = topY + g * W * SY;
      canopyLayer.append(
        dynLine('cf-pv-seam', () => rig.pt(gx, gTop, 0, 0.08, 9), () => rig.pt(gx, gTop, 0, 0.95, 21)),
        dynLine('cf-pylon', () => rig.pt(gx, gFloor, 0, 0.88, 0), () => rig.pt(gx, gTop, 0, 0.88, 12)));
      if (tier === 0) {
        const bubble = svgEl('g', { class: 'cf-grid-call' });
        const cNode = svgEl('circle', { r: '9', class: 'cf-grid-circle' });
        const tNode = svgEl('text', { 'text-anchor': 'middle', dy: '3.5', class: 'cf-grid-num' }, String(g + 1));
        rig.track(() => {
          const [bx, by] = rig.pt(gx, gTop, 0, 1.0, 42);
          cNode.setAttribute('cx', r1(bx));
          cNode.setAttribute('cy', r1(by));
          tNode.setAttribute('x', r1(bx));
          tNode.setAttribute('y', r1(by));
        });
        bubble.append(cNode, tNode);
        canopyLayer.append(bubble);
      }
    }
  }

  const baysGroup = svgEl('g', { class: 'cf-bays' });
  const bayRefs = CAR_ONTOLOGY.bays.map(meta => {
    const ox = X0 + meta.col * W;
    const floorY = (meta.tier === 0 ? UPPER_FLOOR : LOWER_FLOOR) + meta.col * W * SY;
    const topY = (meta.tier === 0 ? UPPER_TOP : LOWER_TOP) + meta.col * W * SY;
    const p = (u, v, w = 0) => rig.pt(ox, floorY, u, v, w);
    const c = (u, v, w = 0) => rig.pt(ox, topY, u, v, -w);

    const stateRef = { transit: false, socRatio: 0.6 };

    const bayG = svgEl('g', {
      class: 'cf-bay',
      tabindex: '0',
      role: 'button',
      'data-bay': meta.bayCode,
      'data-node-id': meta.bayCode,
      'data-depot': meta.depot,
      'aria-label': `${meta.bayCode} ${meta.replayVehicle}`,
    });

    // 1. Bay slab, stall lines, wheel-stop kerb, overhead LED luminaire & unknown/stale hatch veil
    const stallShell = svgEl('g', { class: 'cf-stall-shell' },
      dynPoly('cf-bay-floor', () => [p(4, 0.04, 0), p(W - 4, 0.04, 0), p(W - 4, 0.94, 0), p(4, 0.94, 0)]),
      dynLine('cf-stall-line', () => p(8, 0.08, 0), () => p(8, 0.90, 0)),
      dynLine('cf-stall-line', () => p(W - 8, 0.08, 0), () => p(W - 8, 0.90, 0)),
      dynBox(ox, floorY, [36, 0.78, 0, 94, 0.06, 5], 'cf-kerb'),
      dynPoly('cf-luminaire', () => [c(44, 0.42, 2), c(122, 0.42, 2), c(122, 0.54, 2), c(44, 0.54, 2)]),
      dynPoly('cf-wash', () => [c(44, 0.48, 3), c(122, 0.48, 3), p(142, 0.84, 1), p(24, 0.84, 1)]),
      dynPoly('cf-unknown-veil', () => [p(6, 0.14, 1), p(W - 6, 0.14, 1), p(W - 6, 0.90, 68), p(6, 0.90, 68)]));

    // 2. 3D DC/AC Charger Pedestal (CH-01..CH-08) + Charging Cable Tether & Energy Chevrons
    const pedestal = svgEl('g', { class: 'cf-pedestal' },
      dynBox(ox, floorY, [14, 0.68, 0, 22, 0.18, 52], 'cf-charger-box'),
      dynPoly('cf-charger-crown', () => [p(14, 0.68, 47), p(36, 0.68, 47), p(36, 0.68, 52), p(14, 0.68, 52)]),
      dynPoly('cf-charger-screen', () => [p(18, 0.68, 26), p(32, 0.68, 26), p(32, 0.68, 38), p(18, 0.68, 38)]));

    const tether = svgEl('g', { class: 'cf-tether-group' },
      dynLine('cf-tether-cable', () => p(36, 0.72, 30), () => p(46, 0.62, 14)),
      dynLine('cf-tether-cable', () => p(46, 0.62, 14), () => p(54, 0.55, 20)),
      dynLine('cf-charge-chevron', () => p(21, 0.74, 58), () => p(25, 0.74, 65)),
      dynLine('cf-charge-chevron', () => p(25, 0.74, 65), () => p(29, 0.74, 58)),
      dynLine('cf-charge-chevron', () => p(21, 0.74, 67), () => p(25, 0.74, 74)),
      dynLine('cf-charge-chevron', () => p(25, 0.74, 74), () => p(29, 0.74, 67)));

    // 3. Sculpted 3D Electric Vehicle (proportioned by City 55 / Comfort 64 / Tourer 77)
    const bodyLen = meta.batteryKwh === 77 ? 96 : meta.batteryKwh === 64 ? 92 : 84;
    const bodyH = meta.batteryKwh === 77 ? 17 : meta.batteryKwh === 64 ? 14 : 15;
    const cabLen = meta.batteryKwh === 77 ? 58 : meta.batteryKwh === 64 ? 52 : 46;
    const cabH = meta.batteryKwh === 77 ? 14 : 12;
    const uStart = Math.round((W - bodyLen) / 2) + 8;
    const vBase = () => (stateRef.transit ? 0.14 : 0.34);

    const evGroup = svgEl('g', { class: 'cf-ev' },
      // Shadow pad on epoxy floor
      dynPoly('cf-ev-shadow', () => {
        const v0 = vBase();
        return [
          p(uStart - 2, v0 - 0.02, 0.5),
          p(uStart + bodyLen + 2, v0 - 0.02, 0.5),
          p(uStart + bodyLen + 2, v0 + 0.36, 0.5),
          p(uStart - 2, v0 + 0.36, 0.5),
        ];
      }),
      // Lower skateboard battery chassis & body shell
      dynBox(ox, floorY, () => [uStart, vBase(), 5, bodyLen, 0.34, bodyH], 'cf-ev-body'),
      // Sculpted cabin greenhouse
      dynBox(ox, floorY, () => [uStart + 16, vBase() + 0.03, 5 + bodyH, cabLen, 0.28, cabH], 'cf-ev-cabin'),
      // Front panoramic windshield & LED DRL lightbar
      dynPoly('cf-ev-windshield', () => {
        const v0 = vBase();
        return [
          p(uStart + 16, v0 + 0.04, 5 + bodyH),
          p(uStart + 16, v0 + 0.30, 5 + bodyH),
          p(uStart + 24, v0 + 0.28, 5 + bodyH + cabH - 1),
          p(uStart + 24, v0 + 0.06, 5 + bodyH + cabH - 1),
        ];
      }),
      dynPoly('cf-ev-drl', () => {
        const v0 = vBase();
        return [
          p(uStart, v0 + 0.04, 11),
          p(uStart, v0 + 0.30, 11),
          p(uStart, v0 + 0.30, 14),
          p(uStart, v0 + 0.04, 14),
        ];
      }),
      // Front & rear 3D wheel arches
      dynBox(ox, floorY, () => [uStart + 10, vBase() - 0.02, 0, 16, 0.06, 9], 'cf-ev-wheel'),
      dynBox(ox, floorY, () => [uStart + bodyLen - 26, vBase() - 0.02, 0, 16, 0.06, 9], 'cf-ev-wheel'),
      // Outbound transit motion arrow (shown when driving in live stream)
      dynLine('cf-transit-arrow', () => p(uStart - 16, 0.24, 8), () => p(uStart - 6, 0.24, 8)));

    // 4. Upright 3D bay-fascia CAD plaque (skewed at default cutaway rest; upright screen-aligned under 360° orbit)
    const plaqueW = W - 24;
    const skewDeg = r1((Math.atan(SY) * 180) / Math.PI);
    const restTransform = `translate(${r1(ox + 12)},${r1(floorY + 12 * SY - 2)}) skewY(${skewDeg})`;
    const socFillRect = svgEl('rect', { class: 'cf-tag-soc-fill', x: '6', y: '14.5', width: '50.4', height: '3.5', rx: '1.5' });
    const tagIdText = svgEl('text', { class: 'cf-tag-id', x: '6', y: '11.2' }, `${meta.bayCode} · ${meta.replayVehicle}`);
    const tagStateText = svgEl('text', {
      class: 'cf-tag-state bay-badge',
      x: String(plaqueW - 6),
      y: '11.2',
      'text-anchor': 'end',
    }, 'READY · 60%');

    const plaque = svgEl('g', { class: 'cf-tag', transform: restTransform },
      svgEl('rect', { class: 'cf-tag-bg', x: '0', y: '0', width: String(plaqueW), height: '21', rx: '2.5' }),
      svgEl('rect', { class: 'cf-tag-soc-track', x: '6', y: '14.5', width: '84', height: '3.5', rx: '1.5' }),
      socFillRect,
      tagIdText,
      tagStateText);

    rig.track(() => {
      const span = r1(Math.max(0.02, Math.min(1, stateRef.socRatio)) * 84);
      socFillRect.setAttribute('width', String(span));
      const st = rig.state;
      if (st.preset === 'cutaway' && st.yaw === 0 && st.zoom === 1 && st.panX === 0 && st.panY === 0) {
        plaque.setAttribute('transform', restTransform);
        return;
      }
      const pMid = rig.pt(ox, floorY, W * 0.5, 0.02, -8.5);
      const z = Math.max(0.72, Math.min(1.35, st.zoom));
      const tx = Math.max(12, Math.min(948 - plaqueW * z, pMid[0] - (plaqueW * 0.5) * z));
      const ty = Math.max(20, Math.min(586 - 21 * z, pMid[1] - 10.5 * z));
      plaque.setAttribute('transform', `translate(${r1(tx)},${r1(ty)}) scale(${r1(z * 1000) / 1000})`);
    });

    bayG.append(stallShell, pedestal, tether, evGroup, plaque);
    bindEvent(bayG, 'click', () => {
      if (rig.consumeDrag()) return;
      onSelectBay(meta.index);
    });
    bindEvent(bayG, 'keydown', evt => {
      if (evt.key === 'Enter' || evt.key === ' ') {
        evt.preventDefault?.();
        onSelectBay(meta.index);
      }
    });
    baysGroup.append(bayG);

    return {
      meta,
      bayG,
      tagIdText,
      tagStateText,
      stateRef,
    };
  });

  // Painter's depth sort across bays + canopies when orbiting 360 degrees.
  rig.onChange(() => {
    const sorted = [...bayRefs].sort((a, b) => {
      const oxA = X0 + a.meta.col * W;
      const oyA = (a.meta.tier === 0 ? UPPER_FLOOR : LOWER_FLOOR) + a.meta.col * W * SY;
      const oxB = X0 + b.meta.col * W;
      const oyB = (b.meta.tier === 0 ? UPPER_FLOOR : LOWER_FLOOR) + b.meta.col * W * SY;
      return rig.depthAt(oxB, oyB, W / 2, 0.5, 20) - rig.depthAt(oxA, oyA, W / 2, 0.5, 20);
    });
    for (const item of sorted) baysGroup.append(item.bayG);
  });

  svg.append(baysGroup, canopyLayer);
  return { svg, bayRefs };
}

function drawSocTrace(svg, series, slotIndex, threshold) {
  const x0 = 46;
  const x1 = 384;
  const yTop = 18;
  const yBot = 112;
  const yAt = pct => r1(yBot - (pct / 100) * (yBot - yTop));
  const xAt = idx => r1(series.length <= 1 ? (x0 + x1) / 2 : x0 + (idx / (series.length - 1)) * (x1 - x0));

  const children = [
    svgEl('line', { x1: x0, y1: yBot, x2: x1, y2: yBot, class: 'cf-axis-line' }),
    svgEl('line', { x1: x0, y1: yTop, x2: x0, y2: yBot, class: 'cf-axis-line' }),
    svgEl('line', {
      x1: x0, y1: yAt(threshold), x2: x1, y2: yAt(threshold),
      class: 'cf-threshold-line',
    }),
    svgEl('text', { x: x1, y: r1(yAt(threshold) - 4), 'text-anchor': 'end', class: 'cf-trace-note' }, `Min ${threshold}%`),
    svgEl('text', { x: x0 - 6, y: yTop + 4, 'text-anchor': 'end', class: 'cf-trace-tick' }, '100%'),
    svgEl('text', { x: x0 - 6, y: yBot, 'text-anchor': 'end', class: 'cf-trace-tick' }, '0%'),
  ];

  // Cursor line at active slot
  if (slotIndex >= 0 && slotIndex < series.length) {
    const cx = xAt(slotIndex);
    children.push(svgEl('line', { x1: cx, y1: yTop, x2: cx, y2: yBot, class: 'cf-cursor-line' }));
  }

  // Connect only contiguous known readings (never bridge across stale/silent nulls as 0%).
  for (let i = 1; i < series.length; i++) {
    if (series[i - 1].soc !== null && series[i].soc !== null) {
      children.push(svgEl('line', {
        x1: xAt(i - 1), y1: yAt(series[i - 1].soc),
        x2: xAt(i), y2: yAt(series[i].soc),
        class: 'cf-soc-line',
      }));
    }
  }
  series.forEach((pt, idx) => {
    const cx = xAt(idx);
    children.push(svgEl('text', { x: cx, y: yBot + 15, 'text-anchor': 'middle', class: 'cf-trace-tick' }, pt.label));
    if (pt.soc === null) {
      children.push(svgEl('text', { x: cx, y: r1((yTop + yBot) / 2), 'text-anchor': 'middle', class: 'cf-trace-gap' }, 'NO SIG'));
    } else {
      children.push(svgEl('circle', {
        cx, cy: yAt(pt.soc), r: idx === slotIndex ? '5' : '3.8',
        class: pt.soc >= threshold ? 'cf-dot-ready' : 'cf-dot-warn',
      }));
    }
  });

  svg.replaceChildren(...children);
  applySvgScaleFloor(svg);
}

function drawDemandTrace(svg, windows, activeIdx) {
  const x0 = 46;
  const x1 = 384;
  const yTop = 24;
  const yBot = 112;
  const maxVal = Math.max(4, ...windows.flatMap(w => [w.eligible, w.demand, w.unknown + w.excluded]));
  const hAt = v => r1((v / maxVal) * (yBot - yTop));
  const children = [
    svgEl('line', { x1: x0, y1: yBot, x2: x1, y2: yBot, class: 'cf-axis-line' }),
    svgEl('text', { x: x0 - 6, y: yTop + 4, 'text-anchor': 'end', class: 'cf-trace-tick' }, String(maxVal)),
    svgEl('text', { x: x0 - 6, y: yBot, 'text-anchor': 'end', class: 'cf-trace-tick' }, '0'),
  ];
  const groupSpan = (x1 - x0) / Math.max(1, windows.length);
  windows.forEach((w, idx) => {
    const gx = x0 + idx * groupSpan + groupSpan * 0.22;
    const bw = Math.min(26, groupSpan * 0.24);
    const hElig = hAt(w.eligible);
    const hDem = hAt(w.demand);
    const topBarY = Math.min(yBot - hElig, yBot - hDem);
    children.push(
      svgEl('rect', {
        x: r1(gx), y: r1(yBot - hElig), width: r1(bw), height: Math.max(2, hElig),
        rx: '2', class: `cf-bar-elig${idx === activeIdx ? ' is-active' : ''}`,
      }),
      svgEl('rect', {
        x: r1(gx + bw + 6), y: r1(yBot - hDem), width: r1(bw), height: Math.max(2, hDem),
        rx: '2', class: `cf-bar-demand${idx === activeIdx ? ' is-active' : ''}`,
      }),
      svgEl('text', {
        x: r1(gx + bw + 3), y: r1(Math.max(12, topBarY - 6)), 'text-anchor': 'middle', class: w.gap < 0 ? 'cf-trace-gap' : 'cf-trace-note',
      }, `Gap ${signedInt(w.gap)}`),
      svgEl('text', {
        x: r1(gx + bw + 3), y: yBot + 15, 'text-anchor': 'middle', class: 'cf-trace-tick',
      }, w.label));
  });
  svg.replaceChildren(...children);
  applySvgScaleFloor(svg);
}

export function mountCarFleet(root, { loadFleet, signal, describe } = {}) {
  const reducedMotion = Boolean(globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  const state = {
    mode: 'replay',        // 'replay' | 'live'
    depot: 'All',          // 'All' | 'Central' | 'Airport'
    threshold: 60,         // 60 | 70 | 80
    slot: 0,               // 0 -> 09:00 CET, 1 -> 10:00 CET
    selectedBay: 0,        // 0..7
    stressPickups: 0,      // counterfactual demand surge (-4..+8 pickups)
    playing: false,
    pausedLive: false,
    bufferedFrames: [],
    liveHistory: [],
    liveFrame: null,
    liveStatus: 'F08_Emitter · Ready for live stream',
    offlineReplay: false,
    payload: null,
  };

  let timer = null;
  const stopPlay = () => {
    state.playing = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    playBtn.textContent = 'Play';
    playBtn.setAttribute('aria-pressed', 'false');
  };
  signal?.addEventListener?.('abort', stopPlay, { once: true });

  const container = el('section', {
    class: 'cf-root',
    tabindex: '0',
    'aria-label': '08 Connected Car Fleet 3D EV Mobility Depot',
  });

  // Top control deck: Mode switch, Depot scope, SoC threshold, Replay / Live controls & KPI summary strip.
  const banner = el('p', { class: 'cf-banner', role: 'status' }, 'Loading Direct Lake depot snapshot…');

  const modeReplayBtn = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'true' }, 'Depot replay');
  const modeLiveBtn = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', disabled: true }, 'Live stream');

  const depotBtns = DEPOT_SCOPES.map(scope => {
    const label = scope === 'All' ? 'All depots (8)' : `${scope} (4)`;
    const btn = el('button', {
      type: 'button',
      class: 'chip',
      'data-depot': scope,
      'aria-pressed': String(scope === state.depot),
    }, label);
    bindEvent(btn, 'click', () => {
      state.depot = scope;
      render();
    });
    return btn;
  });

  const thresholdBtns = THRESHOLDS.map(th => {
    const label = th === 60 ? '60% baseline' : th === 80 ? '80% illustration' : '70%';
    const btn = el('button', {
      type: 'button',
      class: 'chip',
      'data-threshold': String(th),
      'aria-pressed': String(th === state.threshold),
    }, label);
    bindEvent(btn, 'click', () => {
      state.threshold = th;
      render();
    });
    return btn;
  });

  const playBtn = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'false' }, 'Play');
  const slider = el('input', {
    type: 'range',
    min: '0',
    max: String(HOURS.length - 1),
    step: '1',
    value: '0',
    class: 'cf-slider',
    'aria-label': 'Depot replay hour (CET)',
  });
  slider.type = 'range';
  const slotReadout = el('strong', { class: 'cf-slot-readout' }, hourLabel(0));
  const replayControls = el('div', { class: 'cf-ctrl-group cf-replay-ctrls' }, playBtn, slider, slotReadout);

  const pauseLiveBtn = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'false' }, 'Pause viewport');
  const liveReadout = el('span', { class: 'cf-live-readout' }, 'Waiting for F08_Emitter');
  const liveControls = el('div', { class: 'cf-ctrl-group cf-live-ctrls', hidden: true }, pauseLiveBtn, liveReadout);

  const controlsBar = el('div', { class: 'cf-controls' },
    el('div', { class: 'cf-ctrl-group', role: 'group', 'aria-label': 'Data source mode' }, modeReplayBtn, modeLiveBtn),
    el('div', { class: 'cf-ctrl-group', role: 'group', 'aria-label': 'Depot scope' }, ...depotBtns),
    el('div', { class: 'cf-ctrl-group', role: 'group', 'aria-label': 'Minimum SoC threshold' }, ...thresholdBtns),
    replayControls,
    liveControls);

  // Five-metric readiness & pickup gap scoreboard.
  const makeKpi = label => {
    const val = el('strong', { class: 'cf-kpi-val' }, '—');
    const sub = el('small', { class: 'cf-kpi-sub' }, '');
    return { card: el('div', { class: 'cf-kpi' }, el('span', { class: 'cf-kpi-label' }, label), val, sub), val, sub };
  };
  const kpiEligible = makeKpi('Eligible (Ready)');
  const kpiExcluded = makeKpi('Excluded');
  const kpiUnknown = makeKpi('Unknown / Stale');
  const kpiDemand = makeKpi('Open pickups');
  const kpiGap = makeKpi('Confirmed gap');
  const kpiRow = el('div', { class: 'cf-kpis' },
    kpiEligible.card, kpiExcluded.card, kpiUnknown.card, kpiDemand.card, kpiGap.card);

  // 3D CAD Stage + Interactive Camera Rig + Priority Readiness Wall.
  const rig = createCadRig({
    originX: X0,
    datumY: LOWER_FLOOR,
    sy: SY,
    dx: DX,
    dy: DY,
    pivot: [360, 48, 125],
  });
  const { svg: sceneSvg, bayRefs } = buildDepotScene(rig, idx => {
    state.selectedBay = idx;
    render();
  });
  const camBar = rig.createToolbar(el, 'cf', { svg: sceneSvg, theaterRoot: container, signal });
  rig.mountGizmo(svgEl, sceneSvg, { x: 916, y: 66, scale: 17 });
  rig.attachStage(sceneSvg);

  const stressBar = createStressControl(el, {
    label: 'Pickup surge stress',
    min: -4,
    max: 8,
    step: 1,
    initial: 0,
    formatDelta: val => (val === 0
      ? 'Baseline · 0 extra pickups'
      : `Simulated ${val > 0 ? '+' : ''}${val} open pickups (stale/silent EVs remain Unknown)`),
  }, next => {
    state.stressPickups = next;
    render();
  });

  const spatialActions = createSpatialActions(el, () => {
    const meta = CAR_ONTOLOGY.bays[state.selectedBay] ?? CAR_ONTOLOGY.bays[0];
    const veh = state.mode === 'live' ? meta.streamVehicle : meta.replayVehicle;
    return {
      id: '08',
      title: '08 Connected Car Fleet · EV Mobility Hub',
      nodeLabel: `${meta.bayCode} · ${veh} (${meta.depot})`,
      path: `${CAR_ONTOLOGY.depots[meta.tier].id} → ${meta.chargerId} → ${veh}`,
      delta: state.stressPickups === 0
        ? `Min SoC ${state.threshold}% · ${state.depot} scope`
        : `Min SoC ${state.threshold}% · Simulated ${state.stressPickups > 0 ? '+' : ''}${state.stressPickups} pickup surge`,
      guardrail: 'Stale (>30m) and silent (>60s) vehicles stay Unknown and are never counted eligible or plotted as 0%.',
      question: `For ${meta.depot} stall ${meta.bayCode} (${veh}) at ${state.threshold}% minimum SoC, explain readiness status and pickup shortfall options.`,
    };
  });

  const legend = el('div', { class: 'cf-legend' },
    el('span', { class: 'cf-leg cf-leg-ready' }, 'Ready (SoC ≥ min)'),
    el('span', { class: 'cf-leg cf-leg-warn' }, 'Charging / Reserved / Low SoC'),
    el('span', { class: 'cf-leg cf-leg-unknown' }, 'Stale / Silent (Unknown — never 0%)'),
    el('span', { class: 'cf-leg-hint' }, 'Drag to orbit 3D · Wheel to zoom · Shift+drag to pan'));

  const camDetails = el('details', { class: 'tw-compare-camera', 'data-tw-compare-camera': 'true' },
    el('summary', { class: 'chip tw-compare-camera-summary' }, 'Compare & camera'),
    el('div', { class: 'tw-compare-camera-body' }, camBar));
  const stageWrap = el('div', { class: 'cf-stage-card' }, camDetails, sceneSvg, legend);

  const wallTitle = el('h4', { class: 'cf-side-title' }, 'Depot priority board');
  const wallList = el('div', { class: 'cf-wall-list', role: 'listbox', 'aria-label': 'Vehicles ordered by operational priority' });
  const inspectorBox = el('div', { class: 'cf-inspector', 'aria-live': 'polite' });
  const sideCol = el('aside', { class: 'cf-side', 'data-tw-companion': 'true' }, wallTitle, wallList, inspectorBox);

  const workspaceGrid = el('div', { class: 'cf-workspace', 'data-tw-split': 'companion' }, stageWrap, sideCol);

  // Synchronized Dual Traces (Selected Vehicle SoC vs Threshold + Scoped Eligible vs Open Pickups).
  const socTitle = el('h4', { class: 'cf-trace-title' }, 'Selected vehicle SoC vs threshold (%)');
  const socSvg = svgEl('svg', { class: 'cf-trace-svg', viewBox: '0 0 400 132', role: 'img', 'aria-label': 'Selected vehicle state of charge trace' });
  const socNote = el('p', { class: 'cf-trace-caption' }, '');
  const demandTitle = el('h4', { class: 'cf-trace-title' }, 'Depot readiness vs open pickups');
  const demandSvg = svgEl('svg', { class: 'cf-trace-svg', viewBox: '0 0 400 132', role: 'img', 'aria-label': 'Eligible vehicles versus pickup demand trace' });
  const demandNote = el('p', { class: 'cf-trace-caption' }, '');

  const tracesGrid = el('div', { class: 'cf-traces' },
    el('div', { class: 'cf-trace-card' }, socTitle, socSvg, socNote),
    el('div', { class: 'cf-trace-card' }, demandTitle, demandSvg, demandNote));

  // Optional 6-depot morning pickup risk strip from Direct Lake Decision table (depth_08).
  const outageStrip = el('section', { class: 'cf-outage-strip', hidden: true });

  const execKicker = el('span', { class: 'tw-exec-kicker' }, 'Executive Headline · Loading depot snapshot');
  const execMetrics = el('span', { class: 'tw-exec-metrics' }, 'Eligible Ready EVs: reading Direct Lake depot snapshot');
  const execSummary = el('div', {
    class: 'tw-exec-summary',
    'data-tw-exec-summary': 'true',
    role: 'region',
    'aria-label': 'Executive KPI summary',
  }, execKicker, execMetrics);

  container.append(execSummary, banner, controlsBar, stressBar.el, kpiRow, workspaceGrid, tracesGrid, outageStrip);
  root.replaceChildren(container);

  function bayRecordsForReplay(slot) {
    if (!state.payload) return [];
    const hour = HOURS[slot] ?? 9;
    return CAR_ONTOLOGY.bays.map(meta => {
      const row = state.payload.vehicles.find(r => r.Hour === hour && r.Vehicle === meta.replayVehicle);
      return {
        meta,
        vehicleId: meta.replayVehicle,
        depot: meta.depot,
        Charge: row?.Charge ?? null,
        State: row?.State ?? 'Stale',
        Pickups: row?.Pickups ?? 0,
        Quality: row?.State === 'Stale' ? 'stale' : 'ok',
        Silent: false,
        freshness: row?.State === 'Stale' ? 'Last report >30m old (Stale)' : `Confirmed ${hourLabel(slot)}`,
      };
    });
  }

  function bayRecordsForLive(frame) {
    if (!frame) return [];
    return CAR_ONTOLOGY.bays.map(meta => {
      const entityRows = frame.rows.filter(r => r.EntityId === meta.streamVehicle);
      const batt = entityRows.find(r => r.Metric === 'battery_pct');
      const st = entityRows.find(r => r.Metric === 'state');
      const pk = entityRows.find(r => r.Metric === 'pickups');
      const silent = entityRows.some(r => r.State === 'silent');
      const stale = !silent && (batt?.State === 'unknown' || st?.State === 'unknown' || batt?.Quality === 'stale' || st?.Quality === 'stale');
      const code = st?.Value;
      const stateName = silent ? 'Silent' : stale ? 'Stale' : code === 2 ? 'Charging' : code === 1 ? 'Driving' : 'Parked';
      return {
        meta,
        vehicleId: meta.streamVehicle,
        depot: meta.depot,
        Charge: silent || stale ? null : (batt?.Value ?? null),
        State: stateName,
        Pickups: Number.isFinite(pk?.Value) ? pk.Value : 0,
        Quality: stale ? 'stale' : (batt?.Quality ?? 'ok'),
        Silent: silent,
        freshness: silent
          ? `Silent ${batt?.SilentSec ?? 0}s · wave ${frame.wave}/10`
          : stale
            ? `Stale null reading · wave ${frame.wave}/10`
            : `${state.offlineReplay ? 'Replay' : 'Live'} ${batt?.LastSeen?.slice(11, 19) ?? ''} UTC · ${batt?.Events ?? 1} events`,
      };
    });
  }

  function renderDecisionStrip() {
    const decision = state.payload?.decision;
    if (!decision || !decision.length) {
      outageStrip.hidden = true;
      return;
    }
    outageStrip.hidden = false;
    const summaryByDepot = new Map();
    for (const row of decision) {
      if (row.metric === 'shortfall') continue;
      const entry = summaryByDepot.get(row.entity) ?? { name: row.entity, sourcekey: row.sourcekey };
      entry[row.metric] = { base: row.baseline, scen: row.scenario };
      summaryByDepot.set(row.entity, entry);
    }
    const cards = [...summaryByDepot.values()].map(d => {
      const due = d.pickups_due?.base ?? 0;
      const elig = d.eligible_cars?.base ?? 0;
      const parked = d.parked_cars?.base ?? 0;
      const gap = elig - due;
      const isOutage = d.name === 'Central Station';
      return el('div', { class: `cf-net-card${gap < 0 ? ' is-shortfall' : ''}` },
        el('div', { class: 'cf-net-head' },
          el('strong', {}, d.name),
          el('span', { class: 'cf-net-gap' }, `Gap ${signedInt(gap)}`)),
        el('small', {}, `${elig} ready / ${parked} parked · ${due} pickups${isOutage ? ' · Charger outage D3' : ''}`));
    });
    outageStrip.replaceChildren(
      el('div', { class: 'cf-outage-head' },
        el('h4', { class: 'cf-trace-title' }, 'Network morning pickup horizon · 6 depots · 180 EVs (Direct Lake Decision)'),
        el('small', {}, 'Central Station charger outage leaves parked cars below ready threshold before morning reservations')),
      el('div', { class: 'cf-net-grid' }, ...cards));
  }

  function render() {
    const isLive = state.mode === 'live' && Boolean(state.liveFrame);
    modeReplayBtn.setAttribute('aria-pressed', String(!isLive));
    modeLiveBtn.textContent = state.offlineReplay ? 'Wave replay' : 'Live stream';
    modeLiveBtn.setAttribute('aria-pressed', String(isLive));
    modeLiveBtn.disabled = !state.liveFrame;
    replayControls.hidden = isLive;
    liveControls.hidden = !isLive;

    for (const btn of depotBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.depot === state.depot));
    }
    for (const btn of thresholdBtns) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.threshold) === state.threshold));
    }

    const allRecords = isLive ? bayRecordsForLive(state.liveFrame) : bayRecordsForReplay(state.slot);
    if (!allRecords.length) return;

    const scopedRecords = state.depot === 'All'
      ? allRecords
      : allRecords.filter(r => r.depot === state.depot);

    // For live stream, sum each vehicle's Pickups across the scoped bays; for replay, evaluateFleetWindow sums per-depot Pickups.
    const evalInput = isLive
      ? scopedRecords.map((r, i) => ({
          Vehicle: r.vehicleId,
          Depot: `${r.depot}-${i}`,
          Charge: r.Charge,
          State: r.State,
          Pickups: r.Pickups,
          Quality: r.Quality,
          Silent: r.Silent,
        }))
      : scopedRecords.map(r => ({
          Vehicle: r.vehicleId,
          Depot: r.depot,
          Charge: r.Charge,
          State: r.State,
          Pickups: r.Pickups,
          Quality: r.Quality,
          Silent: r.Silent,
        }));

    const summary = evaluateFleetWindow(evalInput, state.threshold);
    const adjDemand = Math.max(0, summary.demand + state.stressPickups);
    const adjGap = summary.eligible - adjDemand;

    kpiEligible.val.textContent = `${summary.eligible} / ${summary.total}`;
    kpiEligible.sub.textContent = `${summary.sharePct}% of scoped stalls ≥ ${state.threshold}%`;
    kpiExcluded.val.textContent = String(summary.excluded);
    kpiExcluded.sub.textContent = 'Charging, reserved, transit or low SoC';
    kpiUnknown.val.textContent = String(summary.unknown);
    kpiUnknown.sub.textContent = summary.unknown ? 'Excluded · never counted ready' : 'All heartbeats fresh';
    kpiDemand.val.textContent = String(adjDemand);
    kpiDemand.sub.textContent = state.stressPickups
      ? `Simulated (${summary.demand} booked ${state.stressPickups > 0 ? '+' : ''}${state.stressPickups})`
      : (isLive ? (state.offlineReplay ? 'Cumulative replay pickups' : 'Cumulative stream pickups') : `Unassigned at ${hourLabel(state.slot)}`);
    kpiGap.val.textContent = signedInt(adjGap);
    kpiGap.card.classList.toggle('is-shortfall', adjGap < 0);
    kpiGap.sub.textContent = adjGap < 0 ? 'Shortfall vs open pickups' : 'Covers current horizon';

    execKicker.textContent = `Executive Headline · ${isLive ? (state.offlineReplay ? 'Wave replay' : 'Live stream') : 'Depot replay'} · ${state.depot === 'All' ? 'All depots' : state.depot}`;
    execMetrics.textContent = `Eligible Ready EVs: ${summary.eligible}/${summary.total} · Open pickups: ${adjDemand} · Confirmed gap: ${signedInt(adjGap)} · Unknown/Stale: ${summary.unknown} (never 0%)`;

    slotReadout.textContent = hourLabel(state.slot);
    slider.value = String(state.slot);

    if (isLive) {
      const bufCount = state.bufferedFrames.length;
      pauseLiveBtn.textContent = state.pausedLive ? 'Resume viewport' : 'Pause viewport';
      pauseLiveBtn.setAttribute('aria-pressed', String(state.pausedLive));
      liveReadout.textContent = `Wave ${state.liveFrame.wave}/10 · ${state.liveFrame.runId}${bufCount ? ` · ${bufCount} wave${bufCount > 1 ? 's' : ''} buffered` : ''}`;
      const provBase = state.offlineReplay
        ? `Recorded replay (offline) · Run ${state.liveFrame.runId} · Wave ${state.liveFrame.wave}/10 · Synthetic · Not connected to Fabric`
        : state.liveStatus;
      banner.textContent = `${provBase}${state.pausedLive ? ' · Viewport paused (buffering incoming waves)' : ''}`;
    } else {
      banner.textContent = `Direct Lake · ${state.depot === 'All' ? 'Central & Airport depots' : `${state.depot} depot`} · ${hourLabel(state.slot)} · Min SoC ${state.threshold}% · Synthetic`;
    }

    // Update all 8 3D bays in the cutaway SVG.
    const classifiedAll = allRecords.map(rec => ({
      ...rec,
      cls: classifyCarState({
        state: rec.State,
        charge: rec.Charge,
        threshold: state.threshold,
        quality: rec.Quality,
        silent: rec.Silent,
      }),
    }));

    classifiedAll.forEach((item, idx) => {
      const ref = bayRefs[idx];
      const inScope = state.depot === 'All' || item.depot === state.depot;
      const selected = idx === state.selectedBay;
      ref.stateRef.transit = item.cls.bucket === 'driving';
      ref.stateRef.socRatio = item.cls.displayCharge === null ? 0 : item.cls.displayCharge / 100;

      ref.bayG.classList.toggle('is-ready', item.cls.bucket === 'ready');
      ref.bayG.classList.toggle('is-charging', item.cls.bucket === 'charging');
      ref.bayG.classList.toggle('is-reserved', item.cls.bucket === 'reserved');
      ref.bayG.classList.toggle('is-low', item.cls.bucket === 'low_charge');
      ref.bayG.classList.toggle('is-driving', item.cls.bucket === 'driving');
      ref.bayG.classList.toggle('is-unknown', item.cls.bucket === 'unknown');
      ref.bayG.classList.toggle('is-dimmed', !inScope);
      ref.bayG.classList.toggle('is-selected', selected);
      ref.bayG.setAttribute('aria-pressed', String(selected));

      ref.tagIdText.textContent = `${item.meta.bayCode} · ${item.vehicleId}`;
      ref.tagStateText.textContent = item.cls.displayCharge === null
        ? `${item.cls.badge} · —`
        : `${item.cls.badge} · ${item.cls.displayCharge}%`;
    });
    // Re-run projection trackers so transit vehicle shift & SoC bar length update immediately.
    rig.refresh();

    // Priority-ordered readiness wall (Unknown first -> Charging -> Reserved -> Low SoC -> Driving -> Ready).
    const ordered = classifiedAll
      .filter(item => state.depot === 'All' || item.depot === state.depot)
      .sort((a, b) => (BUCKET_PRIORITY[a.cls.bucket] - BUCKET_PRIORITY[b.cls.bucket]) || (a.meta.index - b.meta.index));

    wallList.replaceChildren(...ordered.map(item => {
      const selected = item.meta.index === state.selectedBay;
      const rowBtn = el('button', {
        type: 'button',
        role: 'option',
        class: `cf-wall-row is-${item.cls.bucket}${selected ? ' is-selected' : ''}`,
        'aria-selected': String(selected),
      },
        el('div', { class: 'cf-wall-top' },
          el('strong', {}, `${item.meta.bayCode} · ${item.vehicleId}`),
          el('span', { class: 'cf-wall-badge' }, item.cls.displayCharge === null ? item.cls.badge : `${item.cls.badge} · ${item.cls.displayCharge}%`)),
        el('small', { class: 'cf-wall-sub' }, `${item.depot} · ${item.meta.model} (${item.meta.batteryKwh} kWh) · ${item.cls.reason}`));
      bindEvent(rowBtn, 'click', () => {
        state.selectedBay = item.meta.index;
        render();
      });
      return rowBtn;
    }));

    // Ontology & Charger Session Inspector for selected bay.
    const sel = classifiedAll[state.selectedBay] ?? classifiedAll[0];
    if (sel) {
      const depotMeta = CAR_ONTOLOGY.depots[sel.meta.tier];
      inspectorBox.replaceChildren(
        el('h5', { class: 'cf-insp-title' }, `Ontology path · ${sel.meta.bayCode} → ${sel.vehicleId}`),
        el('p', { class: 'cf-insp-path' }, `${depotMeta.id} (${sel.depot}) → ${sel.meta.chargerId} (${sel.meta.chargerKw} kW ${sel.meta.chargerKind}) → ${sel.vehicleId} (${sel.meta.model})`),
        el('dl', { class: 'cf-insp-dl' },
          el('dt', {}, 'Eligibility'), el('dd', {}, sel.cls.eligible ? `Eligible (≥ ${state.threshold}%)` : `Excluded (${sel.cls.badge})`),
          el('dt', {}, 'Observed SoC'), el('dd', {}, sel.cls.displayCharge === null ? 'Unknown (never 0%)' : `${sel.cls.displayCharge}% of ${sel.meta.batteryKwh} kWh`),
          el('dt', {}, 'Freshness'), el('dd', {}, sel.freshness),
          el('dt', {}, 'Telemetry tags'), el('dd', {}, sel.meta.tags.join(', '))),
        spatialActions.el);
      spatialActions.refresh();
    }

    // Synchronized Dual Traces.
    const selMeta = CAR_ONTOLOGY.bays[state.selectedBay] ?? CAR_ONTOLOGY.bays[0];
    if (isLive) {
      const series = state.liveHistory.map(fr => {
        const rec = bayRecordsForLive(fr)[selMeta.index];
        return { label: `W${fr.wave}`, soc: rec?.Charge ?? null };
      });
      drawSocTrace(socSvg, series, series.length - 1, state.threshold);
      socTitle.textContent = `${selMeta.streamVehicle} (${selMeta.bayCode}) ${state.offlineReplay ? 'wave replay' : 'live'} SoC vs ${state.threshold}% (%)`;
      socNote.textContent = 'Stale or silent waves break the trace rather than plotting 0%.';

      const winSeries = state.liveHistory.slice(-4).map(fr => {
        const recs = bayRecordsForLive(fr).filter(r => state.depot === 'All' || r.depot === state.depot);
        const ev = evaluateFleetWindow(recs.map((r, i) => ({
          Vehicle: r.vehicleId, Depot: `${r.depot}-${i}`, Charge: r.Charge, State: r.State, Pickups: r.Pickups, Quality: r.Quality, Silent: r.Silent,
        })), state.threshold);
        return { label: `W${fr.wave}`, eligible: ev.eligible, demand: ev.demand, unknown: ev.unknown, excluded: ev.excluded, gap: ev.gap };
      });
      drawDemandTrace(demandSvg, winSeries, winSeries.length - 1);
      demandNote.textContent = state.offlineReplay
        ? 'Recorded wave replay eligible count vs cumulative pickups across recent waves.'
        : 'Live stream eligible count vs cumulative pickups across recent waves.';
    } else {
      const series = HOURS.map((_, sIdx) => {
        const rec = bayRecordsForReplay(sIdx)[selMeta.index];
        const cls = classifyCarState({ state: rec.State, charge: rec.Charge, threshold: state.threshold, quality: rec.Quality });
        return { label: `${String(HOURS[sIdx]).padStart(2, '0')}:00`, soc: cls.displayCharge };
      });
      drawSocTrace(socSvg, series, state.slot, state.threshold);
      socTitle.textContent = `${selMeta.replayVehicle} (${selMeta.bayCode}) replay SoC vs ${state.threshold}% (%)`;
      socNote.textContent = `${selMeta.depot} · ${selMeta.model} · Stale readings stay unplotted (Unknown) until fresh telemetry arrives.`;

      const winSeries = HOURS.map((h, sIdx) => {
        const recs = bayRecordsForReplay(sIdx).filter(r => state.depot === 'All' || r.depot === state.depot);
        const ev = evaluateFleetWindow(recs.map(r => ({
          Vehicle: r.vehicleId, Depot: r.depot, Charge: r.Charge, State: r.State, Pickups: r.Pickups, Quality: r.Quality,
        })), state.threshold);
        return { label: `${String(h).padStart(2, '0')}:00`, eligible: ev.eligible, demand: ev.demand, unknown: ev.unknown, excluded: ev.excluded, gap: ev.gap };
      });
      drawDemandTrace(demandSvg, winSeries, state.slot);
      demandNote.textContent = `Confirmed gap = eligible − open pickups at ${state.threshold}% SoC threshold.`;
    }
  }

  // Interactive event bindings.
  bindEvent(modeReplayBtn, 'click', () => {
    state.mode = 'replay';
    render();
  });
  bindEvent(modeLiveBtn, 'click', () => {
    if (!state.liveFrame) return;
    stopPlay();
    state.mode = 'live';
    render();
  });
  bindEvent(slider, 'input', () => {
    stopPlay();
    state.slot = Math.max(0, Math.min(HOURS.length - 1, Number(slider.value) || 0));
    render();
  });
  bindEvent(playBtn, 'click', () => {
    if (state.playing) {
      stopPlay();
      return;
    }
    state.mode = 'replay';
    state.playing = true;
    playBtn.textContent = 'Pause';
    playBtn.setAttribute('aria-pressed', 'true');
    if (reducedMotion) {
      state.slot = (state.slot + 1) % HOURS.length;
      stopPlay();
      render();
      return;
    }
    timer = setInterval(() => {
      if (signal?.aborted || !container.isConnected) {
        stopPlay();
        return;
      }
      state.slot = (state.slot + 1) % HOURS.length;
      render();
    }, 1100);
  });
  bindEvent(pauseLiveBtn, 'click', () => {
    state.pausedLive = !state.pausedLive;
    if (!state.pausedLive && state.bufferedFrames.length) {
      for (const fr of state.bufferedFrames) {
        state.liveHistory.push(fr);
        if (state.liveHistory.length > 10) state.liveHistory.shift();
      }
      state.liveFrame = state.bufferedFrames.at(-1);
      state.bufferedFrames = [];
    }
    render();
  });
  bindEvent(container, 'keydown', evt => {
    if (evt.key === 'ArrowRight' && state.mode === 'replay') {
      evt.preventDefault?.();
      stopPlay();
      state.slot = Math.min(HOURS.length - 1, state.slot + 1);
      render();
    } else if (evt.key === 'ArrowLeft' && state.mode === 'replay') {
      evt.preventDefault?.();
      stopPlay();
      state.slot = Math.max(0, state.slot - 1);
      render();
    } else if (evt.key === 'ArrowDown') {
      evt.preventDefault?.();
      state.selectedBay = (state.selectedBay + 1) % CAR_ONTOLOGY.bays.length;
      render();
    } else if (evt.key === 'ArrowUp') {
      evt.preventDefault?.();
      state.selectedBay = (state.selectedBay + CAR_ONTOLOGY.bays.length - 1) % CAR_ONTOLOGY.bays.length;
      render();
    }
  });

  async function hydrate() {
    if (typeof loadFleet !== 'function') return;
    banner.textContent = 'Loading Direct Lake depot snapshot…';
    try {
      const raw = await loadFleet();
      if (signal?.aborted) return;
      state.payload = validateCarPayload(raw);
      renderDecisionStrip();
      render();
    } catch (error) {
      if (signal?.aborted) return;
      const custom = describe?.(error, hydrate);
      if (custom) {
        banner.replaceChildren(custom.text ?? 'Unable to read depot snapshot.');
        if (custom.node) banner.append(custom.node);
      } else {
        banner.textContent = `Depot replay unavailable: ${error?.message ?? 'Check Direct Lake connection and retry.'}`;
      }
    }
  }
  hydrate();

  function applyCarFrame(nextFrame, replay) {
    const verified = validateCarStream(nextFrame);
    stopPlay();
    state.offlineReplay = Boolean(replay);
    state.mode = 'live';
    if (state.pausedLive && state.liveFrame) {
      state.bufferedFrames.push(verified);
    } else {
      state.liveFrame = verified;
      state.liveHistory.push(verified);
      if (state.liveHistory.length > 10) state.liveHistory.shift();
    }
    render();
  }

  return {
    dispose() {
      stopPlay();
      rig.dispose();
    },
    onFrame(nextFrame) {
      applyCarFrame(nextFrame, false);
    },
    onReplayFrame(nextFrame) {
      applyCarFrame(nextFrame, true);
    },
    onStatus(text) {
      if (typeof text === 'string' && text.trim()) {
        state.liveStatus = text;
        if (state.mode === 'live') render();
      }
    },
  };
}
