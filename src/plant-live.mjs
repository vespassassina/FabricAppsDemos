// D50 Plant Live: interactive 3D trimetric manufacturing hall cutaway (createCadRig),
// ISA-95 / IEC 62264 + PackML physical asset hierarchy (Site -> 2 Areas -> 6 WorkCenters -> 24 WorkUnits),
// ranked shift status wall, exact summed-component OEE math, synchronized traces and buffered Eventhouse live stream viewport.
// Every dynamic string reaches the DOM through textContent; colours come strictly from CSS tokens.

import { applySvgScaleFloor, bindEvent, createCadRig, createSpatialActions, createStressControl } from './cad3d.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';
const HOURS = [8, 9, 10, 11];
const DEFAULT_SLOT = 2; // 10:00 CET: reveals Line 06 constrained (#1 loss) alongside Line 03 missing heartbeat
const TARGET_OEE = 0.85;
const CONSTRAINED_BELOW = 0.78;
const HOT_SEALER_C = 72;

const LINE_META = [
  { id: 'Line 01', short: 'L01', wcCode: 'WC-L01', areaCode: 'AREA-PACK', streamId: 'Line01', decisionId: 'line-a', hall: 'Upper Packaging', bay: 'Bay A–B', product: 'Carton 500 g', tier: 0, col: 0 },
  { id: 'Line 02', short: 'L02', wcCode: 'WC-L02', areaCode: 'AREA-PACK', streamId: 'Line02', decisionId: 'line-b', hall: 'Upper Packaging', bay: 'Bay B–C', product: 'Pouch 250 g', tier: 0, col: 1 },
  { id: 'Line 03', short: 'L03', wcCode: 'WC-L03', areaCode: 'AREA-PACK', streamId: 'Line03', decisionId: 'line-c', hall: 'Upper Packaging', bay: 'Bay C–D', product: 'Flowpack 1 kg', tier: 0, col: 2 },
  { id: 'Line 04', short: 'L04', wcCode: 'WC-L04', areaCode: 'AREA-CASE', streamId: 'Line04', decisionId: 'line-d', hall: 'Lower Assembly', bay: 'Bay A–B', product: 'Tray 6×200 g', tier: 1, col: 0 },
  { id: 'Line 05', short: 'L05', wcCode: 'WC-L05', areaCode: 'AREA-CASE', streamId: null, decisionId: 'line-e', hall: 'Lower Assembly', bay: 'Bay B–C', product: 'Canister 400 g', tier: 1, col: 1 },
  { id: 'Line 06', short: 'L06', wcCode: 'WC-L06', areaCode: 'AREA-CASE', streamId: null, decisionId: 'line-f', hall: 'Lower Assembly', bay: 'Bay C–D', product: 'Multipack 12×', tier: 1, col: 2 },
];

const WORK_UNIT_TEMPLATES = [
  { suffix: '01', role: 'Infeed', name: 'Rotary Depalletizer & Infeed', tagSuffixes: ['INF.SPD_PV', 'HB_ST'] },
  { suffix: '02', role: 'Dosing', name: 'Volumetric Filler / Weigher', tagSuffixes: ['FIL.CYC_PV', 'PROD_SEC'] },
  { suffix: '03', role: 'Sealing', name: 'Thermal Induction Sealer', tagSuffixes: ['SEA.TMP_PV', 'SEA.PWR_ST'] },
  { suffix: '04', role: 'Inspection', name: 'Vision Checkweigher & Reject Gate', tagSuffixes: ['CHK.REJ_CNT', 'PROD_SEC'] },
];

function deepFreeze(obj) {
  if (obj && typeof obj === 'object') {
    Object.freeze(obj);
    for (const v of Object.values(obj)) deepFreeze(v);
  }
  return obj;
}

function makeWorkCenter(meta) {
  const workUnits = WORK_UNIT_TEMPLATES.map((tpl, idx) => ({
    code: `WU-${meta.short}-${tpl.suffix}`,
    index: idx,
    role: tpl.role,
    name: tpl.name,
    line: meta.id,
    workCenter: meta.wcCode,
    tags: tpl.tagSuffixes.map(s => `NW01.${meta.short}.${s}`),
  }));
  return {
    code: meta.wcCode,
    line: meta.id,
    short: meta.short,
    name: `${meta.id} · ${meta.product}`,
    bay: meta.bay,
    product: meta.product,
    streamId: meta.streamId,
    decisionId: meta.decisionId,
    workUnits,
  };
}

export const PLANT_ONTOLOGY = deepFreeze({
  standard: 'ISA-95 / IEC 62264 + PackML',
  site: {
    code: 'SITE-NW01',
    name: 'North Works',
    hall: 'Hall B',
  },
  areas: [
    {
      code: 'AREA-PACK',
      name: 'Upper Packaging',
      level: 'Mezzanine +4.2 m',
      workCenters: LINE_META.filter(m => m.tier === 0).map(makeWorkCenter),
    },
    {
      code: 'AREA-CASE',
      name: 'Lower Assembly & Case Packing',
      level: 'Ground +0.0 m',
      workCenters: LINE_META.filter(m => m.tier === 1).map(makeWorkCenter),
    },
  ],
});

export function resolveIsa95Node(code) {
  if (typeof code !== 'string' || !code.trim()) return null;
  const key = code.trim();
  const { site, areas } = PLANT_ONTOLOGY;
  if (key === site.code) {
    return { site, area: null, workCenter: null, workUnit: null, path: site.code };
  }
  for (const area of areas) {
    if (key === area.code) {
      return { site, area, workCenter: null, workUnit: null, path: `${site.code} / ${area.code}` };
    }
    for (const wc of area.workCenters) {
      if (key === wc.code || key === wc.line) {
        return { site, area, workCenter: wc, workUnit: null, path: `${site.code} / ${area.code} / ${wc.code}` };
      }
      for (const wu of wc.workUnits) {
        if (key === wu.code) {
          return {
            site,
            area,
            workCenter: wc,
            workUnit: wu,
            path: `${site.code} / ${area.code} / ${wc.code} / ${wu.code}`,
          };
        }
      }
    }
  }
  return null;
}

function packmlForWorkUnit(reading, wuIndex) {
  if (reading.state === 'unmonitored') return { packml: 'UNMONITORED', short: 'OFF' };
  if (reading.state === 'silent') return { packml: 'NO_SIGNAL', short: 'SIG' };
  if (reading.state === 'stopped') return { packml: 'SUSPENDED', short: 'SUS' };
  const hotSealer = reading.temperatureC !== null && reading.temperatureC >= HOT_SEALER_C;
  const highRejects = (reading.rejects ?? 0) >= 15;
  if (wuIndex === 2 && (hotSealer || reading.state === 'constrained')) {
    return { packml: 'HELD', short: 'HLD' };
  }
  if (wuIndex === 3 && highRejects) {
    return { packml: 'HELD', short: 'HLD' };
  }
  if (wuIndex === 1 && reading.state === 'constrained' && !hotSealer && !highRejects) {
    return { packml: 'HELD', short: 'HLD' };
  }
  return { packml: 'EXECUTE', short: 'EXE' };
}

const LINE_NAMES = new Set(LINE_META.map(m => m.id));
const DECISION_ENTITIES = new Set(LINE_META.map(m => m.decisionId));
const DECISION_METRICS = new Map([
  ['Good units', 'units'],
  ['Availability loss', 'units'],
  ['Speed loss', 'units'],
  ['Quality loss', 'units'],
  ['OEE', 'percent'],
  ['Heartbeat coverage', 'percent'],
]);
const PROD_KEYS = ['Ordinal', 'Hour', 'Line', 'ProductiveSeconds', 'PlannedSeconds', 'Rejects', 'TemperatureC'];
const DECISION_KEYS = ['ordinal', 'period', 'segment', 'entity', 'metric', 'unit', 'baseline', 'scenario', 'evidence', 'sourcekey'];
const STREAM_ENTITIES = new Set(['Line01', 'Line02', 'Line03', 'Line04']);
const STREAM_UNITS = new Map([['productive_s', 's'], ['rejects', 'count'], ['heartbeat', 'flag']]);
const STREAM_KEYS = ['EntityId', 'Metric', 'Value', 'Unit', 'Quality', 'LastSeen', 'Events', 'SilentSec', 'State'];
const STREAM_STATES = new Set(['live', 'silent', 'unknown']);
const STREAM_QUALITIES = new Set(['ok', 'late', 'stale', 'bad']);
const RUN_RE = /^S\d{8}T\d{4}Z$/;
const ISO_Z_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

// 3D trimetric projection constants for North Works · Hall B (viewBox 0 0 980 610).
const X0 = 128;
const W = 224;
const RIGHT = X0 + 3 * W; // 800
const SY = 21 / W;        // +21 px slope per 224 px bay (5.3558 deg)
const SKEW_DEG = 5.3558;
const DX = 52;
const DY = -30;
const H = 148;
const SLAB = 16;
const PLENUM = 18;
const UPPER_TOP = 138;
const UPPER_FLOOR = UPPER_TOP + H;             // 286
const LOWER_TOP = UPPER_FLOOR + SLAB + PLENUM; // 320
const LOWER_FLOOR = LOWER_TOP + H;             // 468

const r1 = n => Math.round(n * 10) / 10;
const pts = list => list.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');

// Active 3D projection context during buildHallScene; null outside scene construction.
let active3d = null;

function evalPt(rig, spec) {
  if (spec.length === 5) return rig.pt(...spec);
  const b = rig.pt(...spec[0]);
  const z = rig.state.zoom;
  return [b[0] + spec[1] * z, b[1] + spec[2] * z];
}

function pt(ox, oy, u, v, w = 0) {
  if (!active3d) return [r1(ox + u + v * DX), r1(oy + u * SY + v * DY - w)];
  const p = active3d.rig.pt(ox, oy, u, v, w);
  const out = [r1(p[0]), r1(p[1])];
  out._3d = [ox, oy, u, v, w];
  out._id = active3d.table.push(out._3d) - 1;
  return out;
}

function screenPt3d(tx, ty, v = 0) {
  const u = tx - X0 - v * DX;
  const w = LOWER_FLOOR + u * SY + v * DY - ty;
  return pt(X0, LOWER_FLOOR, u, v, w);
}

function offPt(basePt, dx, dy) {
  if (!active3d || !basePt?._3d) return [r1(basePt[0] + dx), r1(basePt[1] + dy)];
  const z = active3d.rig.state.zoom;
  const p = [r1(basePt[0] + dx * z), r1(basePt[1] + dy * z)];
  p._off = [basePt._3d, dx, dy];
  p._id = active3d.table.push(p._off) - 1;
  return p;
}

const rect4 = (x0, y0, x1, y1, v = 0) => [
  screenPt3d(x0, y0, v),
  screenPt3d(x1, y0, v),
  screenPt3d(x1, y1, v),
  screenPt3d(x0, y1, v),
];

function isPlain(v) {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function hasExactKeys(obj, expected) {
  const keys = Object.keys(obj);
  return keys.length === expected.length && expected.every(k => Object.hasOwn(obj, k));
}

function el(tag, cls = '', text = '') {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== '') node.textContent = text;
  return node;
}

function makeAttrEl(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null && v !== false) {
      if (k === 'class') node.className = String(v);
      else node.setAttribute(k, String(v));
    }
  }
  if (text !== '') node.textContent = text;
  return node;
}

function s(tag, attrs = {}, text = '') {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text !== '') node.textContent = text;
  return node;
}

const PL_PAINT = {
  'pl-earth': 'url(#pl-earth-pat)',
  'pl-hatch': 'url(#pl-hatch-pat)',
  'pl-silent-fill': 'url(#pl-silent-pat)',
};

function poly(cls, points) {
  const node = s('polygon', { class: cls, fill: PL_PAINT[cls], points: pts(points) });
  if (active3d && points.some(p => p._3d || p._off)) {
    const rig = active3d.rig;
    const specs = points.map(p => p._3d ?? p._off ?? null);
    const raw = points.map(p => [p[0], p[1]]);
    rig.track(() => {
      node.setAttribute('points', pts(specs.map((sp, i) => (sp ? evalPt(rig, sp) : raw[i]))));
    });
  }
  return node;
}

function line(cls, a, b) {
  const node = s('line', { class: cls, x1: r1(a[0]), y1: r1(a[1]), x2: r1(b[0]), y2: r1(b[1]) });
  if (active3d && (a._3d || a._off || b._3d || b._off)) {
    const rig = active3d.rig;
    const sa = a._3d ?? a._off ?? null;
    const sb = b._3d ?? b._off ?? null;
    const ra = [a[0], a[1]];
    const rb = [b[0], b[1]];
    rig.track(() => {
      const pa = sa ? evalPt(rig, sa) : ra;
      const pb = sb ? evalPt(rig, sb) : rb;
      node.setAttribute('x1', r1(pa[0]));
      node.setAttribute('y1', r1(pa[1]));
      node.setAttribute('x2', r1(pb[0]));
      node.setAttribute('y2', r1(pb[1]));
    });
  }
  return node;
}

function seg(a, b) {
  if (active3d && (a._id !== undefined || b._id !== undefined)) {
    const ensure = p => p._id ?? active3d.table.push([X0, LOWER_FLOOR, p[0] - X0, 0, LOWER_FLOOR + (p[0] - X0) * SY - p[1]]) - 1;
    return `\x01${ensure(a)},${ensure(b)}\x02`;
  }
  return `M${r1(a[0])},${r1(a[1])}L${r1(b[0])},${r1(b[1])}`;
}

function solid(cls, d) {
  if (active3d && d.includes('\x01')) {
    const { rig, table } = active3d;
    const node = s('path', { class: cls, d: '' });
    rig.track(() => {
      node.setAttribute('d', d.replace(/\x01(\d+),(\d+)\x02/g, (_, ia, ib) => {
        const pa = evalPt(rig, table[Number(ia)]);
        const pb = evalPt(rig, table[Number(ib)]);
        return `M${r1(pa[0])},${r1(pa[1])}L${r1(pb[0])},${r1(pb[1])}`;
      }));
    });
    return node;
  }
  return s('path', { class: cls, d });
}

function ell3d(attrs, anchor, dx, dy, rx, ry) {
  const node = s('ellipse', { ...attrs, cx: r1(anchor[0] + dx), cy: r1(anchor[1] + dy), rx: r1(rx), ry: r1(ry) });
  if (active3d && anchor._3d) {
    const rig = active3d.rig;
    const spec = anchor._3d;
    rig.track(() => {
      const p = rig.pt(...spec);
      const z = rig.state.zoom;
      node.setAttribute('cx', r1(p[0] + dx * z));
      node.setAttribute('cy', r1(p[1] + dy * z));
      node.setAttribute('rx', r1(rx * z));
      node.setAttribute('ry', r1(ry * z));
    });
  }
  return node;
}

function circ3d(attrs, anchor, dx, dy, r) {
  const node = s('circle', { ...attrs, cx: r1(anchor[0] + dx), cy: r1(anchor[1] + dy), r: r1(r) });
  if (active3d && anchor._3d) {
    const rig = active3d.rig;
    const spec = anchor._3d;
    rig.track(() => {
      const p = rig.pt(...spec);
      const z = rig.state.zoom;
      node.setAttribute('cx', r1(p[0] + dx * z));
      node.setAttribute('cy', r1(p[1] + dy * z));
      node.setAttribute('r', r1(r * z));
    });
  }
  return node;
}

function rect3d(attrs, anchor, dx, dy, width, height) {
  const node = s('rect', { ...attrs, x: r1(anchor[0] + dx), y: r1(anchor[1] + dy), width: r1(width), height: r1(height) });
  if (active3d && anchor._3d) {
    const rig = active3d.rig;
    const spec = anchor._3d;
    rig.track(() => {
      const p = rig.pt(...spec);
      const z = rig.state.zoom;
      node.setAttribute('x', r1(p[0] + dx * z));
      node.setAttribute('y', r1(p[1] + dy * z));
      node.setAttribute('width', r1(width * z));
      node.setAttribute('height', r1(height * z));
    });
  }
  return node;
}

function text3d(attrs, anchor, dx, dy, content) {
  const node = s('text', { ...attrs, x: r1(anchor[0] + dx), y: r1(anchor[1] + dy) }, content);
  if (active3d && anchor._3d) {
    const rig = active3d.rig;
    const spec = anchor._3d;
    rig.track(() => {
      const p = rig.pt(...spec);
      const z = rig.state.zoom;
      node.setAttribute('x', r1(p[0] + dx * z));
      node.setAttribute('y', r1(p[1] + dy * z));
    });
  }
  return node;
}

function group(attrs, ...children) {
  const g = s('g', attrs);
  g.append(...children);
  return g;
}

function deco(cls, ...children) {
  return group({ class: cls, 'aria-hidden': 'true' }, ...children);
}

function box(ox, oy, spec, cls) {
  if (!active3d) {
    const [u, v, w, du, dv, dw] = spec;
    const p000 = pt(ox, oy, u, v, w);
    const p100 = pt(ox, oy, u + du, v, w);
    const p110 = pt(ox, oy, u + du, v + dv, w);
    const p001 = pt(ox, oy, u, v, w + dw);
    const p101 = pt(ox, oy, u + du, v, w + dw);
    const p111 = pt(ox, oy, u + du, v + dv, w + dw);
    const p011 = pt(ox, oy, u, v + dv, w + dw);
    return deco(cls,
      poly('f', [p000, p100, p101, p001]),
      poly('r', [p100, p110, p111, p101]),
      poly('t', [p001, p101, p111, p011]));
  }
  const rig = active3d.rig;
  const pF = s('polygon', { class: 'f', points: '' });
  const pR = s('polygon', { class: 'r', points: '' });
  const pT = s('polygon', { class: 't', points: '' });
  rig.track(() => {
    const [side, front, top] = rig.boxFaces(ox, oy, spec);
    pR.setAttribute('points', pts(side));
    pF.setAttribute('points', pts(front));
    pT.setAttribute('points', pts(top));
  });
  return deco(cls, pF, pR, pT);
}

function cutConcrete(points) {
  return deco('pl-poche',
    poly('pl-concrete', points),
    poly('pl-hatch', points),
    poly('pl-cut', points));
}

// Recomputes OEE strictly from summed components; returns null when heartbeat or required counts are absent.
export function computeOee(input) {
  if (!isPlain(input)) throw new Error('OEE input must be a plain object');
  const { plannedSeconds, operatingSeconds, totalUnits, goodUnits, idealCycleSeconds, heartbeat = true } = input;
  if (typeof plannedSeconds !== 'number' || !Number.isFinite(plannedSeconds) || plannedSeconds <= 0) {
    throw new Error('plannedSeconds must be a finite positive number');
  }
  if (typeof idealCycleSeconds !== 'number' || !Number.isFinite(idealCycleSeconds) || idealCycleSeconds <= 0) {
    throw new Error('idealCycleSeconds must be a finite positive number');
  }
  if (typeof heartbeat !== 'boolean') throw new Error('heartbeat must be boolean');
  const anyNull = operatingSeconds === null || totalUnits === null || goodUnits === null;
  if (!heartbeat || anyNull) {
    if (operatingSeconds !== null && (typeof operatingSeconds !== 'number' || !Number.isFinite(operatingSeconds) || operatingSeconds < 0 || operatingSeconds > plannedSeconds)) {
      throw new Error('operatingSeconds out of range');
    }
    if (totalUnits !== null && (typeof totalUnits !== 'number' || !Number.isFinite(totalUnits) || totalUnits < 0)) {
      throw new Error('totalUnits out of range');
    }
    if (goodUnits !== null && (typeof goodUnits !== 'number' || !Number.isFinite(goodUnits) || goodUnits < 0)) {
      throw new Error('goodUnits out of range');
    }
    return null;
  }
  if (typeof operatingSeconds !== 'number' || !Number.isFinite(operatingSeconds) || operatingSeconds < 0 || operatingSeconds > plannedSeconds) {
    throw new Error('operatingSeconds must sit within 0..plannedSeconds');
  }
  if (typeof totalUnits !== 'number' || !Number.isFinite(totalUnits) || totalUnits < 0) {
    throw new Error('totalUnits must be a non-negative finite number');
  }
  if (typeof goodUnits !== 'number' || !Number.isFinite(goodUnits) || goodUnits < 0 || goodUnits > totalUnits) {
    throw new Error('goodUnits must sit within 0..totalUnits');
  }
  const availability = operatingSeconds / plannedSeconds;
  const performance = operatingSeconds > 0 ? (totalUnits * idealCycleSeconds) / operatingSeconds : 0;
  const quality = totalUnits > 0 ? goodUnits / totalUnits : 0;
  const oee = (goodUnits * idealCycleSeconds) / plannedSeconds;
  return { availability, performance, quality, oee };
}

export function validateShiftPayload(payload) {
  if (!isPlain(payload) || !hasExactKeys(payload, ['production', 'decision'])) {
    throw new Error('Shift payload must have production and decision keys');
  }
  const { production, decision } = payload;
  if (!Array.isArray(production) || production.length !== 24) {
    throw new Error('Production must contain exactly 24 line-hour rows');
  }
  const seenPairs = new Set();
  for (let i = 0; i < 24; i++) {
    const row = production[i];
    if (!isPlain(row) || !hasExactKeys(row, PROD_KEYS)) throw new Error('Malformed Production row');
    if (row.Ordinal !== i) throw new Error('Production Ordinal out of order');
    if (!HOURS.includes(row.Hour)) throw new Error('Unexpected Production Hour');
    if (!LINE_NAMES.has(row.Line)) throw new Error('Unexpected Production Line');
    const pair = `${row.Line}|${row.Hour}`;
    if (seenPairs.has(pair)) throw new Error('Duplicate Production line-hour');
    seenPairs.add(pair);
    if (!Number.isSafeInteger(row.PlannedSeconds) || row.PlannedSeconds <= 0 || row.PlannedSeconds > 86400) {
      throw new Error('Invalid PlannedSeconds');
    }
    if (row.ProductiveSeconds !== null && (!Number.isSafeInteger(row.ProductiveSeconds) || row.ProductiveSeconds < 0 || row.ProductiveSeconds > row.PlannedSeconds)) {
      throw new Error('Invalid ProductiveSeconds');
    }
    if (!Number.isSafeInteger(row.Rejects) || row.Rejects < 0 || row.Rejects > 100000) {
      throw new Error('Invalid Rejects');
    }
    if (!Number.isSafeInteger(row.TemperatureC) || row.TemperatureC < 0 || row.TemperatureC > 300) {
      throw new Error('Invalid TemperatureC');
    }
  }
  if (decision !== null) {
    if (!Array.isArray(decision) || (decision.length !== 36 && decision.length !== 72)) {
      throw new Error('Decision must be null or 36/72 shift reference rows');
    }
    const ordinals = new Set();
    const pairs = new Set();
    for (const row of decision) {
      if (!isPlain(row) || !hasExactKeys(row, DECISION_KEYS)) throw new Error('Malformed Decision row');
      if (!Number.isSafeInteger(row.ordinal) || row.ordinal < 1 || row.ordinal > decision.length || ordinals.has(row.ordinal)) {
        throw new Error('Invalid Decision ordinal');
      }
      ordinals.add(row.ordinal);
      const validCut = (row.period === '2026-12-20' && row.segment === 'Shift B')
        || (decision.length === 72 && row.period === '2026-12-19' && row.segment === 'Shift A');
      if (!validCut) throw new Error('Unexpected Decision shift cut');
      if (!DECISION_ENTITIES.has(row.entity)) throw new Error('Unexpected Decision entity');
      if (DECISION_METRICS.get(row.metric) !== row.unit) throw new Error('Unexpected Decision metric or unit');
      const key = `${row.period}|${row.segment}|${row.entity}|${row.metric}`;
      if (pairs.has(key)) throw new Error('Duplicate Decision entity-metric');
      pairs.add(key);
      for (const field of ['evidence', 'sourcekey']) {
        const val = row[field];
        if (typeof val !== 'string' || !val.trim() || val.length > 512 || /[<>&]/.test(val)) {
          throw new Error(`Invalid Decision ${field}`);
        }
      }
      if (typeof row.baseline !== 'number' || !Number.isFinite(row.baseline)) throw new Error('Invalid Decision baseline');
      if (row.scenario !== null && (typeof row.scenario !== 'number' || !Number.isFinite(row.scenario))) {
        throw new Error('Invalid Decision scenario');
      }
    }
  }
  return payload;
}

export function validatePlantStream(frame) {
  if (!isPlain(frame) || !hasExactKeys(frame, ['runId', 'domain', 'wave', 'rows'])) {
    throw new Error('Invalid plant stream frame envelope');
  }
  if (frame.domain !== 'plant') throw new Error('Stream frame domain must be plant');
  if (typeof frame.runId !== 'string' || !RUN_RE.test(frame.runId)) throw new Error('Invalid stream runId');
  if (!Number.isSafeInteger(frame.wave) || frame.wave < 1 || frame.wave > 10) throw new Error('Invalid stream wave');
  if (!Array.isArray(frame.rows) || frame.rows.length !== 12) {
    throw new Error('Plant stream frame must contain 12 SignalLatest rows');
  }
  const seen = new Set();
  for (const row of frame.rows) {
    if (!isPlain(row) || !hasExactKeys(row, STREAM_KEYS)) throw new Error('Malformed plant stream row');
    if (!STREAM_ENTITIES.has(row.EntityId)) throw new Error('Unexpected plant EntityId');
    if (STREAM_UNITS.get(row.Metric) !== row.Unit) throw new Error('Unexpected plant Metric or Unit');
    const pair = `${row.EntityId}|${row.Metric}`;
    if (seen.has(pair)) throw new Error('Duplicate plant stream row');
    seen.add(pair);
    if (!STREAM_QUALITIES.has(row.Quality)) throw new Error('Unexpected stream Quality');
    if (!STREAM_STATES.has(row.State)) throw new Error('Unexpected stream State');
    if (typeof row.LastSeen !== 'string' || !ISO_Z_RE.test(row.LastSeen)) throw new Error('Invalid stream LastSeen');
    if (!Number.isSafeInteger(row.Events) || row.Events < 1 || row.Events > 10000) throw new Error('Invalid stream Events');
    if (!Number.isSafeInteger(row.SilentSec) || row.SilentSec < 0 || row.SilentSec > 86400) throw new Error('Invalid stream SilentSec');
    if (row.State === 'unknown') {
      if (row.Value !== null) throw new Error('Unknown stream row must carry null Value');
    } else {
      if (typeof row.Value !== 'number' || !Number.isFinite(row.Value) || row.Value < 0) {
        throw new Error('Stream Value must be finite and non-negative');
      }
      if (row.Metric === 'productive_s' && row.Value > 3600) throw new Error('productive_s exceeds 3600');
      if (row.Metric === 'rejects' && (!Number.isSafeInteger(row.Value) || row.Value > 100000)) throw new Error('Invalid stream rejects');
      if (row.Metric === 'heartbeat' && row.Value !== 0 && row.Value !== 1) throw new Error('Invalid heartbeat flag');
    }
  }
  return frame;
}

const pct = ratio => `${(ratio * 100).toFixed(1)}%`;
const hourLabel = slot => `${String(HOURS[slot]).padStart(2, '0')}:00 CET`;
const hourSpan = slot => `${String(HOURS[slot]).padStart(2, '0')}:00–${String(HOURS[slot] + 1).padStart(2, '0')}:00 CET`;

function classifyReading({ silent, unmonitored, productiveSeconds, plannedSeconds }) {
  if (unmonitored) return { state: 'unmonitored', code: 'OFF FEED', label: 'Replay only · not on live feed', ratio: null, lossSeconds: null };
  if (silent || productiveSeconds === null) return { state: 'silent', code: 'NO SIG', label: 'No signal · Heartbeat absent', ratio: null, lossSeconds: null };
  const ratio = productiveSeconds / plannedSeconds;
  const lossSeconds = plannedSeconds - productiveSeconds;
  if (productiveSeconds === 0) return { state: 'stopped', code: 'STOP', label: 'Stopped · Counter flat', ratio: 0, lossSeconds };
  if (ratio < CONSTRAINED_BELOW) return { state: 'constrained', code: 'SLOW', label: 'Constrained · Below pace', ratio, lossSeconds };
  return { state: 'running', code: 'RUN', label: 'On pace', ratio, lossSeconds };
}

function buildBayCell(meta, onSelect, consumeDrag) {
  const ox = X0 + meta.col * W;
  const floorBase = (meta.tier === 0 ? UPPER_FLOOR : LOWER_FLOOR) + meta.col * W * SY;
  const topBase = (meta.tier === 0 ? UPPER_TOP : LOWER_TOP) + meta.col * W * SY;
  const p = (u, v, w = 0) => pt(ox, floorBase, u, v, w);
  const c = (u, v, w = 0) => pt(ox, topBase, u, v, -w);

  // Room/bay architectural shell: acoustic back panel, depth partition, epoxy floor & overhead high-bay LED.
  const backWall = poly('pl-wall-back', [p(3, 1, 0), p(W - 3, 1, 0), p(W - 3, 1, H - 4), p(3, 1, H - 4)]);
  const sideWall = poly('pl-wall-side', [p(3, 0, 0), p(3, 1, 0), p(3, 1, H - 4), p(3, 0, H - 4)]);
  const toggleFlag = (node, cls, active) => {
    if (node.classList?.toggle) {
      node.classList.toggle(cls, active);
      return;
    }
    const cur = String(node.getAttribute?.('class') ?? '').split(/\s+/).filter(Boolean);
    const next = active ? [...new Set([...cur, cls])] : cur.filter(t => t !== cls);
    node.setAttribute?.('class', next.join(' '));
  };
  if (active3d) {
    const rig = active3d.rig;
    rig.track(() => {
      const yaw = rig.state.yaw;
      toggleFlag(backWall, 'is-backside', Math.cos(yaw) < -0.15);
      toggleFlag(sideWall, 'is-backside', Math.sin(yaw) < -0.35);
    });
  }
  const shell = deco('pl-shell',
    backWall,
    sideWall,
    poly('pl-floor pl-bay-floor', [p(3, 0, 0), p(W - 3, 0, 0), p(W - 3, 1, 0), p(3, 1, 0)]),
    poly('pl-ceiling', [c(3, 0, 0), c(W - 3, 0, 0), c(W - 3, 1, 0), c(3, 1, 0)]),
    line('pl-walkway', p(10, 0.16, 0), p(W - 10, 0.16, 0)),
    poly('pl-luminaire', [c(54, 0.42, 2), c(172, 0.42, 2), c(172, 0.56, 2), c(54, 0.56, 2)]),
    poly('pl-wash', [c(54, 0.48, 3), c(172, 0.48, 3), p(198, 0.85, 2), p(28, 0.85, 2)]));

  // Telemetry-silent diagonal hatch veil over back telemetry zone (shown only when is-silent).
  const silentVeil = deco('pl-silent-veil',
    poly('pl-silent-fill', [p(8, 0.22, 2), p(W - 8, 0.22, 2), p(W - 8, 0.94, 88), p(8, 0.94, 88)]));

  // WU-01: Rotary Depalletizer & Infeed (u = 14..52).
  const hopper = deco('pl-machine pl-wu-0',
    box(ox, floorBase, [16, 0.36, 0, 30, 0.36, 28], 'pl-equip'),
    poly('pl-hopper-cone', [p(14, 0.34, 28), p(48, 0.34, 28), p(52, 0.72, 54), p(10, 0.72, 54)]),
    poly('pl-hopper-rim', [p(10, 0.34, 54), p(52, 0.34, 54), p(52, 0.72, 54), p(10, 0.72, 54)]));

  // WU-02: Volumetric Filler / Weigher + 3D perspective roller conveyor bed (u = 46..188).
  const rollers = [60, 76, 92, 148, 164, 180].map(u => seg(p(u, 0.38, 22), p(u, 0.68, 22))).join('');
  const legs = [54, 118, 182].map(u => seg(p(u, 0.38, 0), p(u, 0.38, 20)) + seg(p(u, 0.68, 0), p(u, 0.68, 20))).join('');
  const conveyor = deco('pl-conveyor pl-wu-1',
    solid('pl-leg', legs),
    box(ox, floorBase, [46, 0.36, 18, 144, 0.34, 5], 'pl-bed'),
    poly('pl-belt', [p(48, 0.40, 23.5), p(188, 0.40, 23.5), p(188, 0.66, 23.5), p(48, 0.66, 23.5)]),
    solid('pl-roller', rollers),
    box(ox, floorBase, [62, 0.38, 24, 28, 0.30, 24], 'pl-equip'),
    box(ox, floorBase, [56, 0.43, 24, 12, 0.20, 10], 'pl-pack p1'),
    box(ox, floorBase, [92, 0.43, 24, 12, 0.20, 10], 'pl-pack p2'),
    box(ox, floorBase, [152, 0.43, 24, 14, 0.22, 11], 'pl-pack p3'));

  // WU-03: Thermal Induction Sealer tunnel arch (u = 100..142) + 3D heat chevrons.
  const hAnchor = p(121, 0.54, 58);
  const heatD = [-10, -2, 6].map((dx, i) => {
    const dy = i === 1 ? -2 : 0;
    return seg(offPt(hAnchor, dx, dy), offPt(hAnchor, dx + 4, dy - 5)) +
      seg(offPt(hAnchor, dx + 4, dy - 5), offPt(hAnchor, dx + 8, dy));
  }).join('');
  const sealer = deco('pl-sealer pl-wu-2',
    box(ox, floorBase, [100, 0.32, 22, 42, 0.42, 30], 'pl-hood'),
    poly('pl-tunnel-mouth', [p(100, 0.38, 23), p(100, 0.66, 23), p(100, 0.66, 39), p(100, 0.38, 39)]),
    poly('pl-sealer-band', [p(104, 0.32, 43), p(138, 0.32, 43), p(138, 0.32, 48), p(104, 0.32, 48)]),
    deco('pl-heat', solid('pl-wave', heatD)));

  // WU-04: Vision Checkweigher & Reject Gate (u = 166..188).
  const rejectGate = deco('pl-reject pl-wu-3',
    line('pl-sensor-arch', p(170, 0.34, 23), p(170, 0.34, 42)),
    line('pl-sensor-arch', p(170, 0.34, 42), p(170, 0.70, 42)),
    box(ox, floorBase, [168, 0.16, 0, 20, 0.18, 15], 'pl-reject-bin'));

  // 5. 3D Andon stack-light beacon tower (u = 200, v = 0.56).
  const bBase = p(200, 0.56, 0);
  const bTop = p(200, 0.56, 58);
  const beacon = deco('pl-beacon',
    line('pl-mast', bBase, bTop),
    circ3d({ class: 'pl-flare' }, bTop, 0, -8, 15),
    rect3d({ class: 'pl-lens-top', rx: 2.5 }, bTop, -5.5, -20, 11, 9),
    rect3d({ class: 'pl-lens-mid', rx: 2.5 }, bTop, -5.5, -10, 11, 9),
    rect3d({ class: 'pl-lens-bot', rx: 2 }, bTop, -5.5, 0, 11, 8),
    text3d({ class: 'pl-no-sig-mark', 'text-anchor': 'middle' }, bTop, 0, -25, '?'));

  // 6. Sculpted shopfloor operator silhouette on front walkway (u = 74, v = 0.18).
  const opAnchor = p(74, 0.18, 0);
  const opBody = s('path', { class: 'pl-op-body', d: '' });
  const opHelm = s('path', { class: 'pl-op-helm', d: '' });
  const updateOp = (px, py, z) => {
    opBody.setAttribute('d', `M${r1(px - 4.5 * z)},${r1(py)}L${r1(px - 5.5 * z)},${r1(py - 15 * z)}Q${r1(px)},${r1(py - 21 * z)} ${r1(px + 5.5 * z)},${r1(py - 15 * z)}L${r1(px + 4.5 * z)},${r1(py)}Z`);
    opHelm.setAttribute('d', `M${r1(px - 5.2 * z)},${r1(py - 24.5 * z)}Q${r1(px)},${r1(py - 30.5 * z)} ${r1(px + 5.2 * z)},${r1(py - 24.5 * z)}Z`);
  };
  updateOp(opAnchor[0], opAnchor[1], 1);
  if (active3d && opAnchor._3d) {
    const rig = active3d.rig;
    const spec = opAnchor._3d;
    rig.track(() => {
      const q = rig.pt(...spec);
      updateOp(q[0], q[1], rig.state.zoom);
    });
  }
  const operator = deco('pl-operator',
    ell3d({ class: 'pl-op-shadow' }, opAnchor, 0, 0, 7, 2.6),
    opBody,
    circ3d({ class: 'pl-op-head' }, opAnchor, 0, -23.5, 4.2),
    opHelm);

  // 7. Skewed 3D kerb-fascia plaque inside the 16 px structural slab thickness, tracking 3D orbit/zoom.
  const plaqueW = W - 12;
  const barFull = 72;
  const codeText = s('text', { class: 'pl-plaque-code', x: 42, y: 11 }, 'RUN');
  const barFill = s('rect', { class: 'pl-bar-fill', x: 92, y: 4.5, width: barFull, height: 6, rx: 2 });
  const valText = s('text', { class: 'pl-plaque-val', x: plaqueW - 6, y: 11, 'text-anchor': 'end' }, '—');
  const restTransform = `translate(${r1(ox + 6)},${r1(floorBase + 0.5)}) skewY(${SKEW_DEG})`;
  const plaque = group({
    class: 'pl-plaque',
    transform: restTransform,
  },
  s('rect', { class: 'pl-tag', x: 0, y: 0, width: plaqueW, height: 15, rx: 2.5 }),
  s('text', { class: 'pl-plaque-id', x: 6, y: 11 }, meta.short),
  codeText,
  s('rect', { class: 'pl-bar-track', x: 92, y: 4.5, width: barFull, height: 6, rx: 2 }),
  barFill,
  valText);
  if (active3d) {
    const rig = active3d.rig;
    rig.track(() => {
      const st = rig.state;
      if (st.preset === 'cutaway' && st.yaw === 0 && st.zoom === 1 && st.panX === 0 && st.panY === 0) {
        plaque.setAttribute('transform', restTransform);
        return;
      }
      const pMid = rig.pt(ox, floorBase, W * 0.5, 0, -6);
      const z = Math.max(0.72, Math.min(1.35, st.zoom));
      const tx = Math.max(12, Math.min(948 - plaqueW * z, pMid[0] - (plaqueW * 0.5) * z));
      const ty = Math.max(20, Math.min(580 - 15 * z, pMid[1] - 7.5 * z));
      plaque.setAttribute('transform', `translate(${r1(tx)},${r1(ty)}) scale(${r1(z * 1000) / 1000})`);
    });
  }

  // Interactive hit frame and selection ring.
  const hitPoly = [p(2, 0, -SLAB), p(W - 2, 0, -SLAB), p(W - 2, 0, H), p(W - 2, 1, H), p(2, 1, H), p(2, 0, -SLAB)];
  const selOutline = poly('pl-sel', [p(3, 0, 0), p(W - 3, 0, 0), p(W - 3, 0, H - 3), p(3, 0, H - 3)]);
  const wuGroups = [hopper, conveyor, sealer, rejectGate];
  const cell = group({
    class: 'pl-bay is-running',
    'data-bay': meta.id,
    'data-node-id': meta.id,
    role: 'button',
    tabindex: '0',
    'aria-label': `${meta.id}, ${meta.hall}`,
  }, shell, silentVeil, hopper, conveyor, sealer, rejectGate, beacon, operator, plaque, selOutline,
  poly('pl-hit', hitPoly));

  cell.onclick = () => {
    if (consumeDrag?.()) return;
    onSelect(meta.id);
  };
  cell.onkeydown = ev => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault?.();
      onSelect(meta.id);
    }
  };

  return {
    meta,
    cell,
    wuGroups,
    selOutline,
    codeText,
    barFill,
    valText,
    barFull,
  };
}

function buildHallScene(onSelect, rig) {
  active3d = { rig, table: [] };
  try {
    const svg = s('svg', {
      class: 'pl-scene',
      viewBox: '0 0 980 610',
      role: 'group',
      tabindex: '0',
      'aria-label': 'North Works Hall B 3D trimetric cutaway, six packaging and assembly lines',
    });

    // Token-driven SVG patterns, viewport clip & lighting washes (zero raw hex/rgb/hsl, zero blur filters).
    const defs = s('defs');
    const vpClip = s('clipPath', { id: 'pl-vp-clip' });
    vpClip.append(s('rect', { x: 10, y: 12, width: 960, height: 550 }));
    const gridPat = s('pattern', { id: 'pl-grid-pat', width: 24, height: 24, patternUnits: 'userSpaceOnUse' });
    gridPat.append(s('path', { class: 'pl-sheet-line', d: 'M24,0H0V24' }));
    const hatchPat = s('pattern', { id: 'pl-hatch-pat', width: 6.5, height: 6.5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    hatchPat.append(s('line', { class: 'pl-hatch-line', x1: 0, y1: 0, x2: 0, y2: 6.5 }));
    const earthPat = s('pattern', { id: 'pl-earth-pat', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(-45)' });
    earthPat.append(
      s('line', { class: 'pl-earth-line', x1: 0, y1: 0, x2: 0, y2: 6 }),
      s('line', { class: 'pl-earth-line', x1: 2.5, y1: 0, x2: 2.5, y2: 6 }));
    const silentPat = s('pattern', { id: 'pl-silent-pat', width: 9, height: 9, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(-35)' });
    silentPat.append(s('line', { class: 'pl-silent-line', x1: 0, y1: 0, x2: 0, y2: 9 }));
    defs.append(vpClip, gridPat, hatchPat, earthPat, silentPat);

    // Sheet background & crop marks
    const sheet = deco('pl-sheet-bg',
      s('rect', { class: 'pl-sheet-fill', x: 8, y: 8, width: 964, height: 594, rx: 6 }),
      s('rect', { class: 'pl-sheet-grid pl-sec', fill: 'url(#pl-grid-pat)', x: 8, y: 8, width: 964, height: 594, rx: 6 }),
      solid('pl-crop', 'M18,28V18H28 M962,28V18H952 M18,582V592H28 M962,582V592H952'));

    // Sawtooth north-light factory roof bays (3 pitched clerestory sawtooths across A-B, B-C, C-D).
    const sawtooths = [];
    for (let b = 0; b < 3; b++) {
      const ox = X0 + b * W;
      const oy = UPPER_TOP + b * W * SY;
      const r = (u, v, w = 0) => pt(ox, oy, u, v, w);
      const peakW = 42;
      const ridgeU = 46;
      const seams = [0.2, 0.4, 0.6, 0.8].map(v => seg(r(ridgeU, v, peakW), r(W, v, 6))).join('');
      const trussWeb = [36, 78, 120, 162, 200].map((u, idx) =>
        seg(r(u, 0.04, 0), r(Math.min(W - 8, u + 22), 0.04, idx % 2 === 0 ? 14 : 6))).join('');
      sawtooths.push(deco('pl-sawtooth',
        poly('pl-roof-gable', [r(0, 0, 6), r(ridgeU, 0, peakW), r(W, 0, 6)]),
        poly('pl-skylight', [r(0, 0, 6), r(ridgeU, 0, peakW), r(ridgeU, 1, peakW), r(0, 1, 6)]),
        line('pl-glint', r(12, 0.22, 16), r(36, 0.78, 34)),
        poly('pl-roof-slope', [r(ridgeU, 0, peakW), r(W, 0, 6), r(W, 1, 6), r(ridgeU, 1, peakW)]),
        solid('pl-seam', seams),
        solid('pl-truss', trussWeb)));
    }

    // Rooftop cyclone / heat-recovery exhaust stacks on Bay C-D
    const stackOx = X0 + 2 * W;
    const stackOy = UPPER_TOP + 2 * W * SY;
    const sr = (u, v, w) => pt(stackOx, stackOy, u, v, w);
    const stacks = deco('pl-stacks',
      box(stackOx, stackOy, [132, 0.56, 14, 24, 0.26, 38], 'pl-equip'),
      box(stackOx, stackOy, [168, 0.56, 10, 20, 0.24, 32], 'pl-equip'),
      ell3d({ class: 'pl-stack-cap' }, sr(144, 0.69, 53), 0, 0, 11, 4),
      ell3d({ class: 'pl-stack-cap' }, sr(178, 0.68, 43), 0, 0, 9, 3.4));

    // Left SCADA / Switchgear Riser Gallery (x = 62..128, clear of left elevation datums at x = 12..54)
    const CW = 66;
    const cox = X0 - CW;
    const coy = LOWER_FLOOR - CW * SY;
    const cq = (u, v, w = 0) => pt(cox, coy, u, v, w);
    const towerH = LOWER_FLOOR - UPPER_TOP + 28;
    const scadaTop = cq(6, 0, towerH + 6);
    const scadaTower = deco('pl-tower',
      poly('pl-tower-back', [cq(0, 0.62, 0), cq(CW, 0.62, 0), cq(CW, 0.62, towerH), cq(0, 0.62, towerH)]),
      poly('pl-tower-side', [cq(0, 0, 0), cq(0, 0.62, 0), cq(0, 0.62, towerH), cq(0, 0, towerH)]),
      poly('pl-floor', [cq(2, 0, 0), cq(CW, 0, 0), cq(CW, 0.62, 0), cq(2, 0.62, 0)]),
      poly('pl-floor', [cq(2, 0, LOWER_FLOOR - UPPER_FLOOR), cq(CW, 0, LOWER_FLOOR - UPPER_FLOOR), cq(CW, 0.62, LOWER_FLOOR - UPPER_FLOOR), cq(2, 0.62, LOWER_FLOOR - UPPER_FLOOR)]),
      box(cox, coy, [14, 0.18, LOWER_FLOOR - UPPER_FLOOR + 6, 44, 0.32, 74], 'pl-scada-rack'),
      box(cox, coy, [14, 0.18, 6, 46, 0.34, 86], 'pl-equip'),
      solid('pl-busbar', seg(cq(64, 0.44, 18), cq(64, 0.44, towerH - 22)) + seg(cq(70, 0.44, 18), cq(70, 0.44, towerH - 22))),
      cutConcrete(rect4(cox - 5, coy - towerH, cox + 1, coy + SLAB)),
      cutConcrete(rect4(cox - 12, coy + SLAB, cox + 8, coy + SLAB + 12)),
      text3d({ class: 'pl-note pl-sec' }, scadaTop, 0, 0, 'SCADA · PLC'));

    // Suspended HV Busbar & Compressed-Air Plenum between Upper & Lower Halls
    const midPlenum = deco('pl-plenum',
      poly('pl-plenum-void', [
        pt(X0, UPPER_FLOOR + SLAB, 0, 0, 0),
        pt(X0, UPPER_FLOOR + SLAB, 3 * W, 0, 0),
        pt(X0, UPPER_FLOOR + SLAB + PLENUM, 3 * W, 1, 0),
        pt(X0, UPPER_FLOOR + SLAB + PLENUM, 0, 1, 0),
      ]),
      line('pl-busbar-main', screenPt3d(cox + 64, UPPER_FLOOR + SLAB + 7, 0.25), screenPt3d(RIGHT + 20, UPPER_FLOOR + SLAB + 7 + 3 * W * SY - 10, 0.25)),
      line('pl-air-pipe', screenPt3d(cox + 64, UPPER_FLOOR + SLAB + 13, 0.35), screenPt3d(RIGHT + 20, UPPER_FLOOR + SLAB + 13 + 3 * W * SY - 10, 0.35)));

    // Right Dispatch & AGV Loading Dock (x = 800..944)
    const floorR = LOWER_FLOOR + 3 * W * SY;
    const midR = UPPER_FLOOR + 3 * W * SY;
    const topR = UPPER_TOP + 3 * W * SY;
    const dQ = (du, a, dz = 0) => pt(X0, LOWER_FLOOR, 3 * W + du, a, du * SY * 0.65 - dz);
    const dockAt = (a, h) => pt(X0, LOWER_FLOOR, 3 * W, a, h);
    const dockPanels = [24, 48, 72, 96].map(h => seg(dockAt(0.20, h), dockAt(0.84, h))).join('');
    const cL = dockAt(0.14, 118);
    const cR = dockAt(0.90, 118);
    const dispatchDock = deco('pl-dock',
      poly('pl-facade-upper', [pt(X0, UPPER_TOP, 3 * W, 0, 0), pt(X0, UPPER_TOP, 3 * W, 1, 0), pt(X0, UPPER_FLOOR, 3 * W, 1, 0), pt(X0, UPPER_FLOOR, 3 * W, 0, 0)]),
      poly('pl-facade-lower', [pt(X0, UPPER_FLOOR + SLAB, 3 * W, 0, 0), pt(X0, UPPER_FLOOR + SLAB, 3 * W, 1, 0), pt(X0, LOWER_FLOOR, 3 * W, 1, 0), pt(X0, LOWER_FLOOR, 3 * W, 0, 0)]),
      poly('pl-dock-door', [dockAt(0.20, 112), dockAt(0.84, 112), dockAt(0.84, 0), dockAt(0.20, 0)]),
      solid('pl-seam', dockPanels),
      poly('pl-canopy', [cL, cR, offPt(cR, 28, 6), offPt(cL, 28, 6)]),
      poly('pl-apron', [dQ(0, 0, 0), dQ(92, 0, 8), dQ(92, 1.02, 8), dQ(0, 1.02, 0)]),
      box(RIGHT + 26, floorR + 4, [0, 0.26, 0, 26, 0.28, 18], 'pl-pack'),
      box(RIGHT + 56, floorR + 7, [0, 0.52, 0, 24, 0.26, 14], 'pl-equip'));

    // Build all 6 3D production cells
    const bays = LINE_META.map(meta => buildBayCell(meta, onSelect, () => rig.consumeDrag()));

    // Foreground structural section poché: slabs, columns A..D, pad footings & subgrade earth hatch
    const earthPts = [
      screenPt3d(cox - 14, coy + SLAB, 0),
      screenPt3d(RIGHT + 92, floorR + SLAB + 8, 0),
      screenPt3d(RIGHT + 92, floorR + SLAB + 24, 0),
      screenPt3d(cox - 14, coy + SLAB + 22, 0),
    ];
    const earth = deco('pl-subgrade',
      poly('pl-earth', earthPts),
      line('pl-grade', earthPts[0], earthPts[1]));

    const slabs = deco('pl-slabs',
      cutConcrete([
        screenPt3d(cox, coy - (LOWER_FLOOR - UPPER_FLOOR), 0),
        screenPt3d(RIGHT, midR, 0),
        screenPt3d(RIGHT, midR + SLAB, 0),
        screenPt3d(cox, coy - (LOWER_FLOOR - UPPER_FLOOR) + SLAB, 0),
      ]),
      cutConcrete([
        screenPt3d(cox, coy, 0),
        screenPt3d(RIGHT, floorR, 0),
        screenPt3d(RIGHT, floorR + SLAB, 0),
        screenPt3d(cox, coy + SLAB, 0),
      ]),
      cutConcrete([
        screenPt3d(X0 - 4, UPPER_TOP - 6, 0),
        screenPt3d(RIGHT + 4, topR - 6, 0),
        screenPt3d(RIGHT + 4, topR, 0),
        screenPt3d(X0 - 4, UPPER_TOP, 0),
      ]));

    const colsAndGrid = ['A', 'B', 'C', 'D'].map((label, i) => {
      const u = i * W;
      const x = X0 + u;
      const yTop = UPPER_TOP + u * SY - 6;
      const yBot = LOWER_FLOOR + u * SY + SLAB;
      const bAnchor = screenPt3d(x - 3, 35, 0);
      return deco('pl-col-group',
        line('pl-grid-axis pl-sec', screenPt3d(x - 3, 46, 0), screenPt3d(x - 3, yBot + 16, 0)),
        circ3d({ class: 'pl-grid-bubble pl-sec' }, bAnchor, 0, 0, 9),
        text3d({ class: 'pl-grid-id pl-sec', 'text-anchor': 'middle' }, bAnchor, 0, 4, label),
        cutConcrete(rect4(x - 6, yTop, x, yBot)),
        cutConcrete(rect4(x - 13, yBot, x + 7, yBot + 12)));
    });

    const world = group({ class: 'pl-world', 'clip-path': 'url(#pl-vp-clip)' },
      earth,
      scadaTower,
      midPlenum,
      ...sawtooths,
      stacks,
      dispatchDock,
      ...bays.map(b => b.cell),
      slabs,
      ...colsAndGrid);

    // Static sheet elevation datums on left + orientation triad in top-right + CAD sheet title block at bottom
    const datum = (y, text) => deco('pl-datum pl-sec',
      s('line', { class: 'pl-datum-line', x1: 12, y1: y, x2: 34, y2: y }),
      s('polygon', { class: 'pl-datum-mark', points: `22,${y} 17,${y - 6} 27,${y - 6}` }),
      s('text', { class: 'pl-note', x: 12, y: y - 9 }, text));

    const callouts = deco('pl-callouts',
      datum(UPPER_TOP, 'EAVE +8.4'),
      datum(UPPER_FLOOR, 'MEZZ +4.2'),
      datum(LOWER_FLOOR, 'FLOOR 0.0'));

    const titleBlock = deco('pl-titleblock',
      s('line', { class: 'pl-datum-line', x1: 18, y1: 564, x2: 962, y2: 564 }),
      s('text', { class: 'pl-sheet-title', x: 24, y: 583 }, 'NORTH WORKS · HALL B · ISA-95 LINES 01–06 · 3D TRIMETRIC SECTION B–B'),
      s('text', { class: 'pl-note pl-sec', x: 956, y: 583, 'text-anchor': 'end' }, 'ACTION = ON PACE · AMBER = HELD · HATCH = NO SIGNAL · DRAG TO ORBIT 3D'));

    svg.append(defs, sheet, world, callouts, titleBlock);
    return { svg, callouts, bays: new Map(bays.map(b => [b.meta.id, b])) };
  } finally {
    active3d = null;
  }
}

function buildTracesSvg(onPickSlot) {
  const svg = s('svg', {
    class: 'pl-traces',
    viewBox: '0 0 620 156',
    role: 'group',
    'aria-label': 'Synchronized productive pace and sealer temperature across replay hours',
  });
  const xAt = slot => 92 + slot * 156;
  // Top band: Productive pace 50%..100% -> y 16..68; Target 85% -> y = 68 - ((0.85-0.5)/0.5)*52 = 31.6
  const yPace = ratio => r1(68 - Math.max(0, Math.min(1, (ratio - 0.5) / 0.5)) * 52);
  // Bottom band: Sealer temp 60..80 C -> y 96..136
  const yTemp = tempC => r1(136 - Math.max(0, Math.min(1, (tempC - 60) / 20)) * 40);

  const bg = deco('pl-trace-grid',
    line('pl-trace-axis', [72, 68], [584, 68]),
    line('pl-trace-target', [72, yPace(TARGET_OEE)], [584, yPace(TARGET_OEE)]),
    line('pl-trace-axis', [72, 136], [584, 136]),
    s('text', { class: 'pl-trace-label', x: 10, y: 28 }, 'Pace %'),
    s('text', { class: 'pl-trace-sub', x: 10, y: 42 }, '85% target'),
    s('text', { class: 'pl-trace-label', x: 10, y: 108 }, 'Sealer °C'),
    s('text', { class: 'pl-trace-sub', x: 10, y: 122 }, 'Rejects'));

  const slotLabels = HOURS.map((h, i) => s('text', {
    class: 'pl-trace-hour',
    x: xAt(i),
    y: 151,
    'text-anchor': 'middle',
  }, `${String(h).padStart(2, '0')}:00`));

  const cursor = line('pl-cursor', [xAt(DEFAULT_SLOT), 12], [xAt(DEFAULT_SLOT), 140]);
  const pacePath = solid('pl-pace-line', '');
  const tempPath = solid('pl-temp-line', '');
  const markers = s('g', { class: 'pl-trace-points' });

  const hits = HOURS.map((h, idx) => {
    const rect = s('rect', {
      class: 'pl-trace-hit',
      x: xAt(idx) - 64,
      y: 8,
      width: 128,
      height: 144,
    });
    rect.onclick = () => onPickSlot(idx);
    return rect;
  });

  svg.append(bg, ...slotLabels, pacePath, tempPath, cursor, markers, ...hits);

  function render(series, currentSlot) {
    cursor.setAttribute('x1', String(xAt(currentSlot)));
    cursor.setAttribute('x2', String(xAt(currentSlot)));

    // Build segmented path for Pace so a null (missing heartbeat) leaves an honest gap instead of 0%!
    let dPace = '';
    let penDown = false;
    for (let i = 0; i < series.length; i++) {
      const item = series[i];
      if (item.ProductiveSeconds === null) {
        penDown = false;
      } else {
        const x = xAt(i);
        const y = yPace(item.ProductiveSeconds / item.PlannedSeconds);
        dPace += `${penDown ? 'L' : 'M'}${x},${y}`;
        penDown = true;
      }
    }
    pacePath.setAttribute('d', dPace);

    const dTemp = series.map((item, i) => `${i === 0 ? 'M' : 'L'}${xAt(i)},${yTemp(item.TemperatureC)}`).join('');
    tempPath.setAttribute('d', dTemp);

    const dots = [];
    series.forEach((item, i) => {
      const x = xAt(i);
      if (item.ProductiveSeconds === null) {
        dots.push(
          s('circle', { class: 'pl-dot-silent', cx: x, cy: 42, r: 5 }),
          s('text', { class: 'pl-trace-gap', x, y: 24, 'text-anchor': 'middle' }, 'NO SIG'));
      } else {
        const ratio = item.ProductiveSeconds / item.PlannedSeconds;
        dots.push(s('circle', {
          class: ratio < CONSTRAINED_BELOW ? 'pl-dot-warn' : 'pl-dot-ok',
          cx: x,
          cy: yPace(ratio),
          r: i === currentSlot ? 4.8 : 3.4,
        }));
      }
      dots.push(
        s('circle', {
          class: item.TemperatureC >= HOT_SEALER_C ? 'pl-dot-warn' : 'pl-dot-temp',
          cx: x,
          cy: yTemp(item.TemperatureC),
          r: i === currentSlot ? 4.2 : 3,
        }),
        s('text', { class: 'pl-trace-rej', x, y: yTemp(item.TemperatureC) - 7, 'text-anchor': 'middle' }, `${item.Rejects}r`));
    });
    markers.replaceChildren(...dots);
  }

  return { svg, render };
}

export function mountPlantLive(root, options = {}) {
  const { loadShift, signal, describe } = options;
  const reducedMotion = Boolean(globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  const wrap = el('section', 'pl pl-root' + (reducedMotion ? ' reduced' : ''));
  const execSummary = el('div', 'tw-exec-summary');
  execSummary.setAttribute('data-tw-exec-summary', 'true');
  execSummary.setAttribute('role', 'region');
  execSummary.setAttribute('aria-label', 'Executive KPI summary');
  const execKicker = el('span', 'tw-exec-kicker', 'Executive Headline · Loading shift replay');
  const execMetrics = el('span', 'tw-exec-metrics', 'Hall OEE: reading North Works Hall B from Direct Lake');
  execSummary.append(execKicker, execMetrics);
  const statusRow = el('div', 'pl-banner');
  const statusMsg = el('p', 'pl-status', 'Loading North Works Hall B shift replay…');
  statusMsg.setAttribute('role', 'status');
  statusRow.append(statusMsg);
  wrap.append(execSummary, statusRow);
  root.replaceChildren(wrap);

  let shiftData = null;
  let mode = 'replay'; // 'replay' | 'stream'
  let slot = DEFAULT_SLOT;
  let selectedId = 'Line 06';
  let selectedWuCode = 'WU-L06-03';
  let stressPct = 0;
  let timer = null;
  let displayedStream = null;
  let streamPaused = false;
  let bufferedWaves = [];
  let streamNote = '';
  let offlineReplay = false;
  let mountedUi = null;

  function selectLine(lineId, preferredWu = null) {
    selectedId = lineId;
    if (preferredWu) {
      selectedWuCode = preferredWu;
    } else {
      const wc = resolveIsa95Node(lineId)?.workCenter;
      if (wc && !wc.workUnits.some(wu => wu.code === selectedWuCode)) {
        selectedWuCode = wc.workUnits[2].code; // default focus on Sealing station
      }
    }
  }

  function stopPlayback() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    if (mountedUi) mountedUi.playBtn.textContent = 'Play shift';
  }

  signal?.addEventListener('abort', () => { stopPlayback(); }, { once: true });

  function buildUi() {
    if (mountedUi) return mountedUi;

    // Header bar: title + provenance + Replay / Stream switch + Stream Pause viewport control
    const head = el('header', 'pl-head');
    const titleWrap = el('div', 'pl-title-wrap');
    const heading = el('h3', 'pl-heading', 'North Works · Hall B · SITE-NW01');
    const prov = el('p', 'pl-prov', '');
    titleWrap.append(heading, prov);

    const actions = el('div', 'pl-actions');
    const replayBtn = el('button', 'pl-mode-btn', 'Shift replay');
    replayBtn.type = 'button';
    const streamBtn = el('button', 'pl-mode-btn', 'Live stream');
    streamBtn.type = 'button';
    const pauseBtn = el('button', 'pl-pause', 'Pause viewport');
    pauseBtn.type = 'button';
    actions.append(replayBtn, streamBtn, pauseBtn);
    head.append(titleWrap, actions);

    // Summed Hall KPI strip (dl.pl-totals)
    const totals = el('dl', 'pl-totals');
    const makeStat = label => {
      const boxEl = el('div', 'pl-stat');
      const dt = el('dt', '', label);
      const dd = el('dd', '', '—');
      boxEl.append(dt, dd);
      totals.append(boxEl);
      return dd;
    };
    const kpiOee = makeStat('Hall OEE (summed)');
    const kpiReporting = makeStat('Telemetry coverage');
    const kpiTopLoss = makeStat('Primary constraint');
    const kpiThermal = makeStat('Rejects · Peak sealer');

    // Main two-column operational workspace: Left = 3D Stage + Transport + Dual Traces; Right = Inspector + ISA-95 Tree + Ranked Shift Wall
    const grid = el('div', 'pl-grid');
    grid.setAttribute('data-tw-split', 'companion');
    const leftCol = el('div', 'pl-main');
    const rightCol = el('aside', 'pl-side');
    rightCol.setAttribute('data-tw-companion', 'true');

    const rig = createCadRig({
      originX: X0,
      datumY: LOWER_FLOOR,
      sy: SY,
      dx: DX,
      dy: DY,
      pivot: [336, Math.hypot(DX, DY) * 0.5, 165],
    });

    const { svg: sceneSvg, callouts, bays } = buildHallScene(lineId => {
      selectLine(lineId);
      render();
    }, rig);

    rig.onChange(st => {
      const isDefault = st.preset === 'cutaway' && st.yaw === 0 && st.zoom === 1 && st.panX === 0 && st.panY === 0;
      callouts.setAttribute('opacity', isDefault ? '1' : '0');
    });

    const camBar = rig.createToolbar(makeAttrEl, 'pl', { svg: sceneSvg, theaterRoot: wrap, signal });
    rig.mountGizmo(s, sceneSvg, { x: 938, y: 54, scale: 17 });
    const stage = el('div', 'pl-stage');
    const camDetails = el('details', 'tw-compare-camera');
    camDetails.setAttribute('data-tw-compare-camera', 'true');
    const camSummary = el('summary', 'chip tw-compare-camera-summary', 'Compare & camera');
    const camBody = el('div', 'tw-compare-camera-body');
    camBody.append(camBar);
    camDetails.append(camSummary, camBody);
    stage.append(camDetails, sceneSvg);
    rig.attachStage(stage);

    const stressBar = createStressControl(makeAttrEl, {
      label: 'Infeed buffer stress',
      min: -20,
      max: 25,
      step: 5,
      initial: 0,
      formatDelta: val => (val === 0
        ? 'Baseline · 0% shift'
        : `Simulated ${val > 0 ? '+' : ''}${val}% pace (${val >= 0 ? '+' : ''}${(val * 0.42).toFixed(1)} pts Hall OEE; silent lines stay uncounted)`),
    }, next => {
      stressPct = next;
      render();
    });

    // Replay transport bar
    const controls = el('div', 'pl-controls');
    const playBtn = el('button', 'pl-play', 'Play shift');
    playBtn.type = 'button';
    const slider = el('input', 'pl-slider');
    slider.type = 'range';
    slider.setAttribute('type', 'range');
    slider.min = '0';
    slider.max = String(HOURS.length - 1);
    slider.step = '1';
    slider.value = String(slot);
    slider.setAttribute('aria-label', 'Shift replay hour (08:00 to 11:00 CET)');
    const clock = el('output', 'pl-clock', hourSpan(slot));
    controls.append(playBtn, slider, clock);

    // Synchronized dual traces
    const tracesWrap = el('div', 'pl-traces-wrap');
    const tracesTitle = el('p', 'pl-traces-title', '');
    const traces = buildTracesSvg(picked => {
      stopPlayback();
      mode = 'replay';
      slot = picked;
      slider.value = String(slot);
      render();
    });
    tracesWrap.append(tracesTitle, traces.svg);

    leftCol.append(stage, controls, stressBar.el, tracesWrap);

    // Selected Line & ISA-95 WorkUnit Inspector
    const inspector = el('section', 'pl-inspector');
    inspector.setAttribute('aria-label', 'Selected production line and ISA-95 WorkUnit inspector');
    const inspHead = el('div', 'pl-insp-head');
    const inspTitle = el('h4', 'pl-insp-title', '');
    const inspBadge = el('span', 'pl-badge', '');
    inspHead.append(inspTitle, inspBadge);
    const inspSub = el('p', 'pl-insp-sub', '');
    const inspWuCard = el('div', 'pl-wu-card');
    const inspFacts = el('dl', 'pl-facts');
    const inspDecision = el('div', 'pl-decision-box');
    const spatialActions = createSpatialActions(makeAttrEl, () => {
      const node = resolveIsa95Node(selectedId);
      const wu = node?.workCenter?.workUnits?.find(w => w.code === selectedWuCode);
      return {
        id: '04',
        title: '04 Plant Twin · North Works Hall B',
        nodeLabel: `${selectedId} · ${selectedWuCode} (${wu?.role ?? 'WorkUnit'})`,
        path: `SITE-NW01 → ${node?.area?.code ?? 'AREA'} → ${node?.workCenter?.code ?? selectedId} → ${selectedWuCode}`,
        delta: stressPct === 0 ? `Observed ${mode} (${hourSpan(slot)})` : `Simulated ${stressPct > 0 ? '+' : ''}${stressPct}% infeed buffer shift`,
        guardrail: 'Silent lines (missing heartbeat) remain No signal and are never counted as 0% OEE.',
        question: `In North Works Hall B, inspect ${selectedId} WorkUnit ${selectedWuCode} (${wu?.name ?? ''}) during ${mode === 'stream' ? (offlineReplay ? 'recorded wave replay' : 'live stream') : hourSpan(slot)} and explain its primary OEE constraint.`,
      };
    });
    inspector.append(inspHead, inspSub, inspWuCard, inspFacts, inspDecision, spatialActions.el);

    // ISA-95 / PackML Physical Equipment Hierarchy (Site -> 2 Areas -> 6 WorkCenters -> 24 WorkUnits)
    const ontoSection = el('section', 'pl-ontology');
    ontoSection.setAttribute('aria-label', 'ISA-95 equipment taxonomy and PackML states');
    const ontoHead = el('div', 'pl-onto-head');
    ontoHead.append(
      el('h4', 'pl-wall-title', 'ISA-95 equipment taxonomy · 24 WorkUnits'),
      el('span', 'pl-onto-std', PLANT_ONTOLOGY.standard),
    );
    const wuButtons = new Map();
    const areaBlocks = PLANT_ONTOLOGY.areas.map(area => {
      const areaEl = el('div', 'pl-area-group');
      areaEl.append(el('p', 'pl-area-title', `${area.code} · ${area.name} (${area.level})`));
      for (const wc of area.workCenters) {
        const wcRow = el('div', 'pl-wc-row');
        wcRow.setAttribute('data-work-center', wc.code);
        const wcLabel = el('span', 'pl-wc-code', `${wc.code} · ${wc.short}`);
        const wuStrip = el('div', 'pl-wu-strip');
        for (const wu of wc.workUnits) {
          const btn = el('button', 'pl-wu-btn');
          btn.type = 'button';
          btn.setAttribute('data-work-unit', wu.code);
          btn.setAttribute('aria-pressed', 'false');
          const roleSpan = el('span', 'pl-wu-role', `${wu.code.slice(-2)} ${wu.role}`);
          const stateSpan = el('span', 'pl-wu-packml', 'EXE');
          btn.append(roleSpan, stateSpan);
          btn.onclick = () => {
            selectLine(wc.line, wu.code);
            render();
          };
          wuButtons.set(wu.code, { btn, stateSpan, wu, wc });
          wuStrip.append(btn);
        }
        wcRow.append(wcLabel, wuStrip);
        areaEl.append(wcRow);
      }
      return areaEl;
    });
    ontoSection.append(ontoHead);
    const ontoDrawer = el('details', 'pl-onto-drawer');
    ontoDrawer.setAttribute('data-pl-onto-drawer', 'true');
    ontoDrawer.append(el('summary', 'chip', 'ISA-95 WorkUnits (24)'), ...areaBlocks);
    ontoSection.append(ontoDrawer);

    // Ranked Shift Status Wall
    const wallSection = el('section', 'pl-wall-wrap');
    const wallHead = el('h4', 'pl-wall-title', 'Shift status wall · Ranked by OEE loss');
    const wallTable = el('table', 'pl-wall');
    const thead = el('thead');
    const hr = el('tr');
    for (const col of ['Rank', 'Line', 'Status', 'OEE', 'Loss / Signal']) {
      hr.append(el('th', '', col));
    }
    thead.append(hr);
    const tbody = el('tbody');
    wallTable.append(thead, tbody);
    wallSection.append(wallHead, wallTable);

    rightCol.append(inspector, wallSection, ontoSection);
    grid.append(leftCol, rightCol);

    // Interactions
    replayBtn.onclick = () => {
      mode = 'replay';
      render();
    };
    streamBtn.onclick = () => {
      stopPlayback();
      mode = 'stream';
      render();
    };
    pauseBtn.onclick = () => {
      if (!streamPaused) {
        streamPaused = true;
        bufferedWaves = [];
      } else {
        streamPaused = false;
        if (bufferedWaves.length > 0) {
          displayedStream = bufferedWaves[bufferedWaves.length - 1];
          bufferedWaves = [];
        }
      }
      render();
    };
    playBtn.onclick = () => {
      mode = 'replay';
      if (timer !== null) {
        stopPlayback();
        return;
      }
      if (slot >= HOURS.length - 1) slot = 0;
      playBtn.textContent = 'Pause';
      timer = setInterval(() => {
        if (signal?.aborted) {
          stopPlayback();
          return;
        }
        if (slot < HOURS.length - 1) {
          slot++;
          slider.value = String(slot);
          render();
        } else {
          stopPlayback();
        }
      }, 900);
      render();
    };
    slider.oninput = () => {
      stopPlayback();
      mode = 'replay';
      const next = Number(slider.value);
      if (Number.isInteger(next) && next >= 0 && next < HOURS.length) {
        slot = next;
        render();
      }
    };

    const handleKeys = ev => {
      const idx = LINE_META.findIndex(m => m.id === selectedId);
      if (ev.key === 'ArrowLeft' && mode === 'replay') {
        ev.preventDefault?.();
        stopPlayback();
        slot = Math.max(0, slot - 1);
        slider.value = String(slot);
        render();
      } else if (ev.key === 'ArrowRight' && mode === 'replay') {
        ev.preventDefault?.();
        stopPlayback();
        slot = Math.min(HOURS.length - 1, slot + 1);
        slider.value = String(slot);
        render();
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault?.();
        selectLine(LINE_META[(idx + LINE_META.length - 1) % LINE_META.length].id);
        render();
      } else if (ev.key === 'ArrowDown') {
        ev.preventDefault?.();
        selectLine(LINE_META[(idx + 1) % LINE_META.length].id);
        render();
      }
    };
    sceneSvg.onkeydown = handleKeys;
    traces.svg.onkeydown = handleKeys;

    mountedUi = {
      head, totals, grid, prov, replayBtn, streamBtn, pauseBtn,
      kpiOee, kpiReporting, kpiTopLoss, kpiThermal,
      stage, bays, controls, playBtn, slider, clock, tracesTitle, traces,
      inspTitle, inspBadge, inspSub, inspWuCard, inspFacts, inspDecision, spatialActions, rig, wuButtons, tbody,
    };
    wrap.replaceChildren(execSummary, head, totals, grid);
    applySvgScaleFloor(wrap);
    return mountedUi;
  }

  function currentLineReadings() {
    if (mode === 'stream') {
      if (!displayedStream) {
        return LINE_META.map(meta => ({
          meta,
          productiveSeconds: null,
          plannedSeconds: 3600,
          rejects: null,
          temperatureC: null,
          silentSec: null,
          quality: null,
          lastSeen: null,
          events: null,
          ...classifyReading({ silent: true, unmonitored: meta.streamId === null, productiveSeconds: null, plannedSeconds: 3600 }),
        }));
      }
      return LINE_META.map(meta => {
        if (!meta.streamId) {
          return {
            meta,
            productiveSeconds: null,
            plannedSeconds: 3600,
            rejects: null,
            temperatureC: null,
            silentSec: null,
            quality: null,
            lastSeen: null,
            events: null,
            ...classifyReading({ silent: false, unmonitored: true, productiveSeconds: null, plannedSeconds: 3600 }),
          };
        }
        const prodRow = displayedStream.rows.find(r => r.EntityId === meta.streamId && r.Metric === 'productive_s');
        const rejRow = displayedStream.rows.find(r => r.EntityId === meta.streamId && r.Metric === 'rejects');
        const hbRow = displayedStream.rows.find(r => r.EntityId === meta.streamId && r.Metric === 'heartbeat');
        const isSilent = prodRow.State !== 'live' || hbRow.State !== 'live' || hbRow.Value === 0;
        const productiveSeconds = isSilent ? null : prodRow.Value;
        return {
          meta,
          productiveSeconds,
          plannedSeconds: 3600,
          rejects: isSilent ? null : rejRow.Value,
          temperatureC: null,
          silentSec: prodRow.SilentSec,
          quality: prodRow.Quality,
          lastSeen: prodRow.LastSeen,
          events: prodRow.Events,
          ...classifyReading({ silent: isSilent, unmonitored: false, productiveSeconds, plannedSeconds: 3600 }),
        };
      });
    }

    // Replay mode: exact hour slice from Direct Lake Production
    const hour = HOURS[slot];
    return LINE_META.map(meta => {
      const row = shiftData.production.find(r => r.Line === meta.id && r.Hour === hour);
      const silent = row.ProductiveSeconds === null;
      return {
        meta,
        productiveSeconds: row.ProductiveSeconds,
        plannedSeconds: row.PlannedSeconds,
        rejects: row.Rejects,
        temperatureC: row.TemperatureC,
        silentSec: null,
        quality: silent ? 'missing' : 'ok',
        lastSeen: hourLabel(slot),
        events: null,
        ...classifyReading({ silent, unmonitored: false, productiveSeconds: row.ProductiveSeconds, plannedSeconds: row.PlannedSeconds }),
      };
    });
  }

  function render() {
    if (!shiftData && !displayedStream) return;
    const ui = buildUi();

    ui.replayBtn.setAttribute('aria-pressed', String(mode === 'replay'));
    ui.streamBtn.textContent = offlineReplay ? 'Wave replay' : 'Live stream';
    ui.streamBtn.setAttribute('aria-pressed', String(mode === 'stream'));
    ui.controls.hidden = mode !== 'replay';
    ui.traces.svg.parentNode.hidden = mode !== 'replay' || !shiftData;
    ui.pauseBtn.hidden = mode !== 'stream' && !displayedStream;
    ui.pauseBtn.textContent = streamPaused ? 'Resume viewport' : 'Pause viewport';
    ui.pauseBtn.setAttribute('aria-pressed', String(streamPaused));

    if (mode === 'stream') {
      const bufText = streamPaused
        ? ` · Viewport paused${bufferedWaves.length ? ` (${bufferedWaves.length} wave${bufferedWaves.length === 1 ? '' : 's'} buffered)` : ''}`
        : '';
      ui.prov.textContent = displayedStream
        ? (offlineReplay
            ? `Recorded replay (offline) · Run ${displayedStream.runId} · Wave ${displayedStream.wave}/10${bufText} · Synthetic · Not connected to Fabric`
            : `F04_Events Eventhouse · Run ${displayedStream.runId} · Wave ${displayedStream.wave}/10${bufText}${streamNote ? ` · ${streamNote}` : ''}`)
        : 'F04_Events Eventhouse · Start telemetry below to stream live waves · Synthetic';
    } else {
      ui.prov.textContent = `04 Measures Direct Lake · ${hourSpan(slot)} · Stored synthetic replay, not live`;
      ui.clock.textContent = hourSpan(slot);
      ui.slider.value = String(slot);
    }

    const readings = currentLineReadings();
    const reporting = readings.filter(r => r.ratio !== null);
    const silentCount = readings.filter(r => r.state === 'silent').length;
    const unmonCount = readings.filter(r => r.state === 'unmonitored').length;

    // Hall OEE strictly recomputed from summed ProductiveSeconds / summed PlannedSeconds of reporting lines!
    const sumProd = reporting.reduce((acc, r) => acc + r.productiveSeconds, 0);
    const sumPlan = reporting.reduce((acc, r) => acc + r.plannedSeconds, 0);
    ui.kpiOee.textContent = sumPlan > 0 ? pct(sumProd / sumPlan) : 'No signal';
    ui.kpiReporting.textContent = mode === 'stream'
      ? `${reporting.length}/4 ${offlineReplay ? 'reporting' : 'live'}${silentCount ? ` · ${silentCount} silent` : ''}${unmonCount ? ` · ${unmonCount} replay-only` : ''}`
      : `${reporting.length}/6 reporting${silentCount ? ` · ${silentCount} no signal` : ''}`;

    // Ranked by OEE loss among reporting lines; silent/unmonitored lines sit unranked at bottom
    const rankedReporting = [...reporting].sort((a, b) => b.lossSeconds - a.lossSeconds || a.meta.id.localeCompare(b.meta.id));
    const nonReporting = readings.filter(r => r.ratio === null);
    const ordered = [...rankedReporting, ...nonReporting];

    if (rankedReporting.length > 0) {
      const worst = rankedReporting[0];
      ui.kpiTopLoss.textContent = `${worst.meta.id} · ${pct(worst.ratio)} (−${worst.lossSeconds}s)`;
    } else {
      ui.kpiTopLoss.textContent = 'Awaiting telemetry';
    }

    // Executive headline repeats the three practitioner answers from the same producer state.
    execKicker.textContent = `Executive Headline · ${mode === 'stream'
      ? (displayedStream ? `${offlineReplay ? 'Recorded replay' : 'Live stream'} wave ${displayedStream.wave}/10` : 'Live stream waiting')
      : hourSpan(slot)}`;
    execMetrics.textContent = `Hall OEE: ${ui.kpiOee.textContent} · Coverage: ${ui.kpiReporting.textContent} · Constraint: ${ui.kpiTopLoss.textContent}`;

    const sumRejects = reporting.reduce((acc, r) => acc + (r.rejects ?? 0), 0);
    const temps = readings.map(r => r.temperatureC).filter(t => t !== null);
    ui.kpiThermal.textContent = temps.length > 0
      ? `${sumRejects} rejects · ${Math.max(...temps)} °C max`
      : reporting.length > 0 ? `${sumRejects} rejects · stream feed` : '—';

    // Update all 6 3D manufacturing bays & highlight active 3D WorkUnit
    const resolvedWu = resolveIsa95Node(selectedWuCode);
    for (const r of readings) {
      const bay = ui.bays.get(r.meta.id);
      bay.cell.setAttribute(
        'class',
        `pl-bay is-${r.state}${r.temperatureC !== null && r.temperatureC >= HOT_SEALER_C ? ' is-hot' : ''}${(r.rejects ?? 0) >= 15 ? ' is-rejecting' : ''}`,
      );
      const isSelected = r.meta.id === selectedId;
      bay.selOutline.setAttribute('class', isSelected ? 'pl-sel is-selected' : 'pl-sel');
      bay.cell.setAttribute('aria-pressed', String(isSelected));
      bay.codeText.textContent = r.code;
      bay.valText.textContent = r.ratio !== null ? pct(r.ratio) : '—';
      bay.barFill.setAttribute('width', String(r.ratio !== null ? r1(Math.max(3, bay.barFull * r.ratio)) : 0));
      bay.wuGroups.forEach((wg, idx) => {
        const picked = isSelected && resolvedWu?.workUnit?.index === idx;
        wg.setAttribute('class', `pl-wu-${idx}${picked ? ' is-wu-picked' : ''}`);
      });
    }

    // Update ISA-95 24-WorkUnit buttons & PackML states
    const readingByLine = new Map(readings.map(r => [r.meta.id, r]));
    for (const [code, entry] of ui.wuButtons) {
      const lineReading = readingByLine.get(entry.wc.line);
      const pState = packmlForWorkUnit(lineReading, entry.wu.index);
      const isPicked = code === selectedWuCode;
      entry.btn.className = `pl-wu-btn is-${pState.packml.toLowerCase()}${isPicked ? ' is-picked' : ''}`;
      entry.btn.setAttribute('aria-pressed', String(isPicked));
      entry.stateSpan.textContent = pState.short;
    }

    // Update dual synchronized traces in Replay mode
    if (mode === 'replay' && shiftData) {
      const series = HOURS.map(h => shiftData.production.find(r => r.Line === selectedId && r.Hour === h));
      ui.tracesTitle.textContent = `${selectedId} synchronized trace · Click an hour or press Left/Right arrows`;
      ui.traces.render(series, slot);
    }

    // Update Selected Line & ISA-95 WorkUnit Inspector
    const sel = readings.find(r => r.meta.id === selectedId) ?? readings[0];
    const activeNode = resolveIsa95Node(selectedWuCode)?.workCenter?.line === sel.meta.id
      ? resolveIsa95Node(selectedWuCode)
      : resolveIsa95Node(`WU-${sel.meta.short}-03`);
    const activeWu = activeNode.workUnit;
    const activePackml = packmlForWorkUnit(sel, activeWu.index);

    ui.inspTitle.textContent = `${sel.meta.id} · ${sel.meta.product}`;
    ui.inspBadge.className = `pl-badge is-${sel.state}`;
    ui.inspBadge.textContent = sel.label;
    ui.inspSub.textContent = `${activeNode.area.code} · ${sel.meta.hall} · ${sel.meta.wcCode} (${sel.meta.bay})`;

    const wuHead = el('div', 'pl-wu-head');
    wuHead.append(
      el('strong', 'pl-wu-title', `${activeWu.code} · ${activeWu.name}`),
      el('span', `pl-packml-pill is-${activePackml.packml.toLowerCase()}`, `PackML ${activePackml.packml}`),
    );
    const wuPath = el('p', 'pl-wu-path', activeNode.path);
    const wuTags = el('p', 'pl-wu-tags', `Tags: ${activeWu.tags.join(' · ')}`);
    ui.inspWuCard.replaceChildren(wuHead, wuPath, wuTags);

    const factPairs = [
      ['OEE / Pace', sel.ratio !== null ? pct(sel.ratio) : 'Unknown (no signal)'],
      ['Productive time', sel.productiveSeconds !== null ? `${sel.productiveSeconds.toLocaleString('en-GB')} / ${sel.plannedSeconds.toLocaleString('en-GB')} s` : 'No counter reading'],
      ['Pace loss', sel.lossSeconds !== null ? `${sel.lossSeconds.toLocaleString('en-GB')} s` : 'Excluded while silent'],
      ['Rejected units', sel.rejects !== null ? `${sel.rejects} units` : 'Unknown'],
      ['Sealer tunnel', sel.temperatureC !== null ? `${sel.temperatureC} °C` : 'Not on stream'],
      ['Heartbeat', sel.state === 'unmonitored'
        ? 'Not wired to live telemetry feed'
        : sel.silentSec !== null
          ? (sel.state === 'silent' ? `Silent for ${sel.silentSec} s (${sel.lastSeen})` : `${offlineReplay ? 'Replay' : 'Live'} · ${sel.silentSec} s age · ${sel.quality}`)
          : (sel.state === 'silent' ? `Missing at ${hourLabel(slot)}` : `Active at ${hourLabel(slot)}`)],
    ];
    ui.inspFacts.replaceChildren(...factPairs.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)]));

    // Optional Shift B 8-hour loss decomposition from Direct Lake Decision table
    if (shiftData?.decision) {
      const dRows = shiftData.decision.filter(
        d => d.entity === sel.meta.decisionId && d.period === '2026-12-20' && d.segment === 'Shift B',
      );
      if (dRows.length > 0) {
        const byMetric = new Map(dRows.map(d => [d.metric, d]));
        const oeeRow = byMetric.get('OEE');
        const hbRow = byMetric.get('Heartbeat coverage');
        const avRow = byMetric.get('Availability loss');
        const spRow = byMetric.get('Speed loss');
        const qlRow = byMetric.get('Quality loss');
        const cap = el('p', 'pl-decision-title', `Shift B 8h reference (${sel.meta.decisionId} · 2026-12-20)`);
        const summary = el('p', 'pl-decision-copy',
          oeeRow?.scenario === null
            ? `Telemetry lost after 2 h (${hbRow ? `${hbRow.scenario.toFixed(0)}%` : 'partial'} heartbeat coverage) — Shift B output is unknown, never zero.`
            : `Shift B OEE ${oeeRow.scenario.toFixed(1)}% (baseline ${oeeRow.baseline.toFixed(1)}%) · Losses: Availability ${avRow.scenario.toFixed(0)} u, Speed ${spRow.scenario.toFixed(0)} u, Quality ${qlRow.scenario.toFixed(0)} u.`);
        ui.inspDecision.replaceChildren(cap, summary);
      } else {
        ui.inspDecision.replaceChildren();
      }
    } else {
      ui.inspDecision.replaceChildren();
    }

    // Update Ranked Shift Wall table
    let rankNum = 1;
    const trs = ordered.map(r => {
      const tr = el('tr', `pl-wall-row is-${r.state}${r.meta.id === selectedId ? ' is-selected' : ''}`);
      tr.setAttribute('data-line', r.meta.id);
      tr.tabIndex = 0;
      const rankText = r.ratio !== null ? `#${rankNum++}` : '—';
      const oeeText = r.ratio !== null ? pct(r.ratio) : '—';
      const detailText = r.ratio !== null
        ? `−${r.lossSeconds}s · ${r.rejects ?? 0} rej`
        : r.state === 'unmonitored'
          ? 'Replay only'
          : r.silentSec !== null ? `No signal (${r.silentSec}s)` : 'No signal';
      tr.append(
        el('td', 'pl-col-rank', rankText),
        el('td', 'pl-col-line', r.meta.id),
        el('td', 'pl-col-state', r.state === 'silent' ? 'No signal' : r.code),
        el('td', 'pl-col-oee', oeeText),
        el('td', 'pl-col-loss', detailText),
      );
      tr.onclick = () => {
        selectLine(r.meta.id);
        render();
      };
      tr.onkeydown = ev => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault?.();
          selectLine(r.meta.id);
          render();
        }
      };
      return tr;
    });
    ui.tbody.replaceChildren(...trs);
    ui.spatialActions.refresh();
  }

  async function load() {
    if (typeof loadShift !== 'function') return;
    statusMsg.textContent = 'Reading 04 Measures Direct Lake shift replay…';
    statusRow.replaceChildren(statusMsg);
    wrap.replaceChildren(execSummary, statusRow);
    try {
      const raw = await loadShift();
      if (signal?.aborted) return;
      shiftData = validateShiftPayload(raw);
      render();
    } catch (error) {
      if (signal?.aborted) return;
      const custom = typeof describe === 'function' ? describe(error, load) : null;
      if (custom) {
        statusMsg.textContent = custom.text;
        statusRow.replaceChildren(statusMsg);
        if (custom.node) statusRow.append(custom.node);
      } else {
        statusMsg.textContent = 'Cannot load the 04 Measures shift replay. Check Fabric sign-in and model access, then retry.';
        const retryBtn = el('button', '', 'Retry');
        retryBtn.type = 'button';
        retryBtn.onclick = () => load();
        statusRow.replaceChildren(statusMsg, retryBtn);
      }
      if (!mountedUi) wrap.replaceChildren(execSummary, statusRow);
    }
  }

  load();

  function applyFrame(frame, replay) {
    const valid = validatePlantStream(frame);
    if (signal?.aborted) return;
    stopPlayback();
    offlineReplay = Boolean(replay);
    mode = 'stream';
    streamNote = '';
    if (streamPaused && displayedStream !== null) {
      bufferedWaves.push(valid);
    } else {
      displayedStream = valid;
    }
    render();
  }

  return {
    dispose() {
      stopPlayback();
      mountedUi?.rig?.dispose?.();
    },
    onFrame(frame) {
      applyFrame(frame, false);
    },
    onReplayFrame(frame) {
      applyFrame(frame, true);
    },
    onStatus(text) {
      if (signal?.aborted || typeof text !== 'string') return;
      if (/interrupted|Retained data is not live|Final snapshot|stopped/i.test(text)) {
        streamNote = text.includes('Final snapshot') ? 'Final snapshot (not live)' : 'Retained snapshot (not live)';
        if (mountedUi) render();
      }
    },
  };
}
