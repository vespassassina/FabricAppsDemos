// D47/D50 Building: a day inside North Block. An interactive 3D trimetric SVG cutaway driven by the
// fixed synthetic replay day, or by verified stream frames. Nothing is generated here: a missing day is
// shown as missing, and unknown stays unknown. Values reach the page through textContent and
// attributes, never markup. The scene is built once and then updated in place.

import { applySvgScaleFloor, createCadRig, createSpatialActions, createStressControl } from './cad3d.mjs';

export const ROOM_IDS = ['R101', 'R102', 'R103', 'R201', 'R202', 'R203'];
const NAMES = {R101: 'Reception', R102: 'Studio', R103: 'Cafe', R201: 'Library', R202: 'Boardroom', R203: 'Workshop'};
const FRAMES = 96;
const MAX_ROWS = 200;
const METRICS = ['power_kw', 'heating', 'occupied', 'wifi', 'motion', 'lights'];
const sorted = keys => [...keys].sort();
const DAY_KEYS = sorted(['domain', 'day', 'offset', 'intervalMinutes', 'frames']);
const ROOM_KEYS = sorted(['id', 'power_kw', 'heating', 'occupied', 'wifi', 'motion', 'lights']);
const FRAME_KEYS = sorted(['slot', 'rooms']);
const OPEN_SLOT = 34; // 08:30
const LAST_SLOT = FRAMES - 1;
const POWER_SCALE = 3; // kW that fills a room's power bar
// Name, floor, open kW, closed kW, local schedule ID and floor area m² per room, from Rooms and
// OperatingSchedules in fabric/streaming/building.kql (total 366 m² GFA). Front 07-19, Office/Meeting 08-18.
const HOURS = {Front: [7, 19], Office: [8, 18], Meeting: [8, 18]};
const ROOM_FACTS = {R101: ['Reception', 1, 4.5, 0.6, 'Front', 54], R102: ['Studio', 1, 3.5, 0.4, 'Office', 86],
  R103: ['Cafe', 1, 4.5, 0.6, 'Front', 72], R201: ['Library', 2, 3.5, 0.4, 'Office', 48],
  R202: ['Boardroom', 2, 2.5, 0.3, 'Meeting', 40], R203: ['Workshop', 2, 2.5, 0.3, 'Meeting', 66]};
const afterHours = (id, slot) => {
  const [open, close] = HOURS[ROOM_FACTS[id][4]];
  return slot < open * 4 || slot >= close * 4;
};

const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const hasKeys = (value, keys) => {
  const own = Object.keys(value).sort();
  return own.length === keys.length && own.every((key, i) => key === keys[i]);
};
const flag = value => value === 0 || value === 1;

// Returns the day unchanged or throws. Caps are checked before any iteration.
export function validateDay(day) {
  if (!plain(day) || !hasKeys(day, DAY_KEYS)) throw Error('Building day must have exactly the five day fields');
  if (day.domain !== 'building' || day.day !== '2026-12-16' || day.offset !== '+01:00' || day.intervalMinutes !== 15) {
    throw Error('Building day must be 2026-12-16 at +01:00 in 15-minute intervals');
  }
  if (!Array.isArray(day.frames) || day.frames.length !== FRAMES) throw Error(`Building day must have exactly ${FRAMES} frames`);
  day.frames.forEach((frame, slot) => {
    if (!plain(frame) || !hasKeys(frame, FRAME_KEYS) || frame.slot !== slot) throw Error(`Frame ${slot} must be {slot, rooms} in slot order`);
    if (!Array.isArray(frame.rooms) || frame.rooms.length !== ROOM_IDS.length) throw Error(`Frame ${slot} must list the six rooms`);
    frame.rooms.forEach((room, i) => {
      if (!plain(room) || !hasKeys(room, ROOM_KEYS) || room.id !== ROOM_IDS[i]) throw Error(`Frame ${slot} room ${i + 1} must be ${ROOM_IDS[i]} with the seven room fields`);
      if (typeof room.power_kw !== 'number' || !Number.isFinite(room.power_kw) || room.power_kw < 0) throw Error(`Frame ${slot} ${room.id} power_kw must be a finite number of 0 or more`);
      if (!flag(room.heating) || !flag(room.motion) || !flag(room.lights)) throw Error(`Frame ${slot} ${room.id} heating, motion and lights must be 0 or 1`);
      if (room.occupied !== null && !flag(room.occupied)) throw Error(`Frame ${slot} ${room.id} occupied must be 0, 1 or null`);
      if (!Number.isSafeInteger(room.wifi) || room.wifi < 0) throw Error(`Frame ${slot} ${room.id} wifi must be a count of 0 or more`);
    });
  });
  return day;
}

const UNITS = {power_kw: 'kW', heating: 'flag', occupied: 'flag', wifi: 'count', motion: 'flag', lights: 'flag'};
const QUALITIES = ['ok', 'stale', 'late'];
const UTC_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,7})?Z$/;

// Milliseconds for a Fabric UTC timestamp (Z, 0 to 7 fractional digits), or null if it is anything else.
function utcMillis(text) {
  const m = typeof text === 'string' ? UTC_TIME.exec(text) : null;
  if (!m) return null;
  const [year, month, day, hour, minute, second] = m.slice(1).map(Number);
  const ms = Date.UTC(year, month - 1, day, hour, minute, second);
  const d = new Date(ms);
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day &&
    hour < 24 && minute < 60 && second < 60 ? ms : null;
}

// AfterHours as building.kql computes it in Europe/Brussels: CEST from the last Sunday of March to the
// last Sunday of October, both at 01:00 UTC. Written out so it needs no time zone data.
function afterHoursAt(id, ms) {
  const year = new Date(ms).getUTCFullYear();
  const lastSunday = month => {
    const end = new Date(Date.UTC(year, month + 1, 0));
    return Date.UTC(year, month, end.getUTCDate() - end.getUTCDay(), 1);
  };
  const local = new Date(ms + (ms >= lastSunday(2) && ms < lastSunday(9) ? 2 : 1) * 3600000);
  const [open, close] = HOURS[ROOM_FACTS[id][4]];
  return local.getUTCDay() === 0 || local.getUTCDay() === 6 || local.getUTCHours() < open || local.getUTCHours() >= close;
}

// Returns the frame unchanged or throws. Mirrors the 36-device check in fabric/streaming/emit_building.py,
// so a frame that would not have been saved is never shown, even if it reaches the app another way.
export function validateStream(frame) {
  if (!plain(frame) || frame.domain !== 'building') throw Error('Stream frame is not from the Building domain');
  if (!Array.isArray(frame.rows) || frame.rows.length > MAX_ROWS) throw Error(`Stream rows must be an array of at most ${MAX_ROWS}`);
  if (frame.rows.length !== ROOM_IDS.length * METRICS.length) throw Error('Stream frame must have exactly 36 device rows');
  const seen = new Set();
  const times = [];
  for (const row of frame.rows) {
    if (!plain(row) || !ROOM_IDS.includes(row.EntityId) || !METRICS.includes(row.Metric)) throw Error('Stream row must be one of the 36 room devices');
    const key = `${row.EntityId}:${row.Metric}`;
    if (seen.has(key)) throw Error(`Stream frame repeats ${key}`);
    seen.add(key);
    if (row.DeviceId !== key) throw Error(`${key} must carry its own device ID`);
    if (row.Unit !== UNITS[row.Metric]) throw Error(`${key} must use unit ${UNITS[row.Metric]}`);
    if (!QUALITIES.includes(row.Quality)) throw Error(`${key} has an unknown quality`);
    const value = row.Value;
    if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 ||
        (UNITS[row.Metric] === 'flag' && !flag(value)) || (row.Metric === 'wifi' && !Number.isSafeInteger(value)))) {
      throw Error(`${key} has an invalid value`);
    }
    const seenAt = utcMillis(row.LastSeen);
    if (!Number.isSafeInteger(row.Events) || row.Events < 1 || !Number.isSafeInteger(row.SilentSec) || row.SilentSec < 0 ||
        seenAt === null) throw Error(`${key} has invalid observation metadata`);
    const state = row.SilentSec > 60 ? 'silent' : value === null || row.Quality === 'stale' ? 'unknown' : 'live';
    if (row.State !== state) throw Error(`${key} state must be ${state} for its silence and quality`);
    const [name, floor, open, closed] = ROOM_FACTS[row.EntityId];
    if (row.RoomName !== name || row.Floor !== floor || typeof row.AfterHours !== 'boolean' ||
        row.AfterHours !== afterHoursAt(row.EntityId, seenAt) || row.ExpectedKW !== (row.AfterHours ? closed : open)) {
      throw Error(`${key} room context does not match the Building tables`);
    }
    times.push(seenAt);
  }
  // building.kql: SilentSec is the whole UTC seconds between the newest LastSeen and this row's.
  const newest = Math.max(...times);
  frame.rows.forEach((row, i) => {
    if (row.SilentSec !== (newest - times[i]) / 1000) throw Error(`${row.EntityId}:${row.Metric} silence must match its LastSeen against the newest row`);
  });
  return frame;
}

// ---- DOM helpers: only createElement, append, setAttribute, textContent and addEventListener.
const SVG = 'http://www.w3.org/2000/svg';
function make(svg, tag, attrs, text) {
  const node = svg && document.createElementNS ? document.createElementNS(SVG, tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(attrs ?? {})) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}
const h = (tag, attrs, text) => make(false, tag, attrs, text);
const s = (tag, attrs, text) => make(true, tag, attrs, text);
const group = (attrs, ...kids) => { const g = s('g', attrs); g.append(...kids); return g; };
const state = value => value === null || value === undefined ? 'unknown' : value ? 'on' : 'off';
const setState = (node, base, value) => node.setAttribute('class', `${base} is-${state(value)}`);
const pad = n => String(n).padStart(2, '0');
const clock = slot => `${pad(Math.floor(slot / 4))}:${pad((slot % 4) * 15)}`;
const kw = value => value === null ? 'Unknown' : `${value.toFixed(2)} kW`;
const word = (value, yes, no) => value === null ? 'Unknown' : value ? yes : no;

// ---- Geometry: true two-axis trimetric BIM projection with reactive 3D camera rig. Primary cut axis u
// steps down-right (+24 px per 186 px bay), secondary depth v recedes up-right (+116, -62), and verticals w stand plumb.
const X0 = 118, W = 186, SY_BAY = 24, SY = SY_BAY / W, H = 166, DX = 116, DY = -62;
const SLAB = 16, PLENUM = 12, ROOF_Y = 124, UPPER = ROOF_Y + SLAB + PLENUM;
const MID_SLAB = UPPER + H, GROUND = MID_SLAB + SLAB + PLENUM, RIGHT = X0 + 3 * W;
const r1 = n => Math.round(n * 10) / 10;
const pts = list => list.map(p => `${r1(p[0])},${r1(p[1])}`).join(' ');
const deco = (cls, ...kids) => group({class: `bt-deco ${cls}`, 'aria-hidden': 'true'}, ...kids);

let active3d = null;

function evalPt(rig, spec) {
  if (spec.length === 5) return rig.pt(spec[0], spec[1], spec[2], spec[3], spec[4]);
  const b = rig.pt(...spec[0]);
  const z = rig.state.zoom;
  return [b[0] + spec[1] * z, b[1] + spec[2] * z];
}

function pt(ox, oy, u, v, w) {
  if (!active3d) return [ox + u + v * DX, oy + u * SY - w + v * DY];
  const p = active3d.rig.pt(ox, oy, u, v, w);
  p._3d = [ox, oy, u, v, w];
  p._id = active3d.table.push(p._3d) - 1;
  return p;
}

// Maps a calibrated rest-screen coordinate (tx, ty) at depth v into exact 3D world space.
function screenPt3d(tx, ty, v = 0) {
  const u = tx - X0 - v * DX;
  const w = GROUND + H + u * SY + v * DY - ty;
  return pt(X0, GROUND + H, u, v, w);
}

function offPt(basePt, dx, dy) {
  if (!active3d || !basePt?._3d) return [basePt[0] + dx, basePt[1] + dy];
  const z = active3d.rig.state.zoom;
  const p = [basePt[0] + dx * z, basePt[1] + dy * z];
  p._off = [basePt._3d, dx, dy];
  p._id = active3d.table.push(p._off) - 1;
  return p;
}

const BT_PAINT = {
  'bt-earth': 'url(#bt-earth-pat)',
  'bt-glass-tint': 'url(#bt-glass-grad)',
  'bt-hatch': 'url(#bt-hatch-pat)',
  'bt-wash': 'url(#bt-wash-grad)',
  'bt-back': 'url(#bt-wall-off)',
};

function poly(cls, list) {
  const el = s('polygon', {class: cls, fill: BT_PAINT[cls], points: pts(list)});
  if (active3d && list.some(p => p._3d || p._off)) {
    const rig = active3d.rig;
    const specs = list.map(p => p._3d ?? p._off ?? null);
    const raw = list.map(p => [p[0], p[1]]);
    rig.track(() => {
      el.setAttribute('points', pts(specs.map((sp, i) => sp ? evalPt(rig, sp) : raw[i])));
    });
  }
  return el;
}

function line(cls, a, b) {
  const el = s('line', {class: cls, x1: r1(a[0]), y1: r1(a[1]), x2: r1(b[0]), y2: r1(b[1])});
  if (active3d && (a._3d || a._off || b._3d || b._off)) {
    const rig = active3d.rig;
    const sa = a._3d ?? a._off ?? null, sb = b._3d ?? b._off ?? null;
    const ra = [a[0], a[1]], rb = [b[0], b[1]];
    rig.track(() => {
      const pa = sa ? evalPt(rig, sa) : ra, pb = sb ? evalPt(rig, sb) : rb;
      el.setAttribute('x1', r1(pa[0])); el.setAttribute('y1', r1(pa[1]));
      el.setAttribute('x2', r1(pb[0])); el.setAttribute('y2', r1(pb[1]));
    });
  }
  return el;
}

function seg(a, b) {
  if (active3d && (a._id !== undefined || b._id !== undefined)) {
    const ensure = p => p._id ?? active3d.table.push([X0, GROUND + H, p[0] - X0, 0, GROUND + H + (p[0] - X0) * SY - p[1]]) - 1;
    return `\x01${ensure(a)},${ensure(b)}\x02`;
  }
  return `M${r1(a[0])},${r1(a[1])}L${r1(b[0])},${r1(b[1])}`;
}

function solid(cls, d) {
  if (active3d && d.includes('\x01')) {
    const {rig, table} = active3d;
    const el = s('path', {class: cls, d: ''});
    rig.track(() => {
      el.setAttribute('d', d.replace(/\x01(\d+),(\d+)\x02/g, (_, ia, ib) => {
        const pa = evalPt(rig, table[Number(ia)]), pb = evalPt(rig, table[Number(ib)]);
        return `M${r1(pa[0])},${r1(pa[1])}L${r1(pb[0])},${r1(pb[1])}`;
      }));
    });
    return el;
  }
  return s('path', {class: cls, d});
}

function ell3d(attrs, anchor, dx, dy, rx, ry) {
  const el = s('ellipse', {...attrs, cx: r1(anchor[0] + dx), cy: r1(anchor[1] + dy), rx: r1(rx), ry: r1(ry)});
  if (active3d && anchor._3d) {
    const rig = active3d.rig, spec = anchor._3d;
    rig.track(() => {
      const p = rig.pt(...spec), z = rig.state.zoom;
      el.setAttribute('cx', r1(p[0] + dx * z)); el.setAttribute('cy', r1(p[1] + dy * z));
      el.setAttribute('rx', r1(rx * z)); el.setAttribute('ry', r1(ry * z));
    });
  }
  return el;
}

function circ3d(attrs, anchor, dx, dy, r) {
  const el = s('circle', {...attrs, cx: r1(anchor[0] + dx), cy: r1(anchor[1] + dy), r: r1(r)});
  if (active3d && anchor._3d) {
    const rig = active3d.rig, spec = anchor._3d;
    rig.track(() => {
      const p = rig.pt(...spec), z = rig.state.zoom;
      el.setAttribute('cx', r1(p[0] + dx * z)); el.setAttribute('cy', r1(p[1] + dy * z));
      el.setAttribute('r', r1(r * z));
    });
  }
  return el;
}

function text3d(attrs, anchor, dx, dy, content) {
  const el = s('text', {...attrs, x: r1(anchor[0] + dx), y: r1(anchor[1] + dy)}, content);
  if (active3d && anchor._3d) {
    const rig = active3d.rig, spec = anchor._3d;
    rig.track(() => {
      const p = rig.pt(...spec), z = rig.state.zoom;
      el.setAttribute('x', r1(p[0] + dx * z)); el.setAttribute('y', r1(p[1] + dy * z));
    });
  }
  return el;
}

const rect4 = (x0, y0, x1, y1, v = 0) => [
  screenPt3d(x0, y0, v), screenPt3d(x1, y0, v), screenPt3d(x1, y1, v), screenPt3d(x0, y1, v),
];

function box(ox, oy, spec, cls = 'bt-furn') {
  if (!active3d) {
    const [u, v, w, du, dv, dh] = spec;
    const q = (a, b, c) => pt(ox, oy, a, b, c);
    return group({class: cls},
      poly('r', [q(u + du, v, w), q(u + du, v + dv, w), q(u + du, v + dv, w + dh), q(u + du, v, w + dh)]),
      poly('f', [q(u, v, w), q(u + du, v, w), q(u + du, v, w + dh), q(u, v, w + dh)]),
      poly('t', [q(u, v, w + dh), q(u + du, v, w + dh), q(u + du, v + dv, w + dh), q(u, v + dv, w + dh)]));
  }
  const rig = active3d.rig;
  const pR = s('polygon', {class: 'r', points: ''});
  const pF = s('polygon', {class: 'f', points: ''});
  const pT = s('polygon', {class: 't', points: ''});
  rig.track(() => {
    const [side, front, top] = rig.boxFaces(ox, oy, spec);
    pR.setAttribute('points', pts(side));
    pF.setAttribute('points', pts(front));
    pT.setAttribute('points', pts(top));
  });
  return group({class: cls}, pR, pF, pT);
}

// Cut concrete: high-contrast architectural poché, 45° section hatch and heavy mitered cut outline (stroke 2).
const cutConcrete = list => group({class: 'bt-cutpart'}, poly('bt-concrete', list), poly('bt-hatch', list), poly('bt-cut', list));

// Trimetric continuous structural slab across all 3 bays (+ optional 20 px right eaves overhang) and recessed MEP plenum.
function slab(y0, cls, plenum, overhang = 0) {
  const span = 3 * W + overhang;
  const q = (u, v, dDown) => pt(X0, y0, u, v, -dDown);
  const cutFace = [q(0, 0, 0), q(span, 0, 0), q(span, 0, SLAB), q(0, 0, SLAB)];
  const screed = [q(0, 0, 0), q(span, 0, 0), q(span, 0, 3), q(0, 0, 3)];
  const hatchBand = [q(0, 0, 3), q(span, 0, 3), q(span, 0, SLAB), q(0, 0, SLAB)];
  const g = group({class: cls},
    poly('t', [q(0, 0, 0), q(span, 0, 0), q(span, 1, 0), q(0, 1, 0)]),
    poly('r', [q(span, 0, 0), q(span, 1, 0), q(span, 1, SLAB), q(span, 0, SLAB)]),
    poly('bt-concrete f', cutFace),
    poly('bt-hatch', hatchBand),
    poly('bt-finish', screed),
    poly('bt-cut', cutFace));
  if (plenum) {
    const p0 = SLAB, p1 = SLAB + PLENUM;
    g.append(
      poly('bt-plenum', [q(0, 0, p0), q(3 * W, 0, p0), q(3 * W, 0, p1), q(0, 0, p1)]),
      line('bt-soffit-line', q(0, 0, p1), q(3 * W, 0, p1)),
      poly('bt-contact', [q(0, 0, p1), q(3 * W, 0, p1), q(3 * W, 0, p1 + 3), q(0, 0, p1 + 3)]));
    for (let k = 0; k < 3; k++) {
      const bu = k * W;
      const d0 = bu + 80, d1 = bu + 106;
      const dPoly = [q(d0, 0, p0 + 2), q(d1, 0, p0 + 2), q(d1, 0, p1 - 2), q(d0, 0, p1 - 2)];
      g.append(
        poly('bt-beam', [q(bu + 2, 0, p0), q(bu + 13, 0, p0), q(bu + 13, 0, p1), q(bu + 2, 0, p1)]),
        poly('bt-beam', [q(bu + W - 16, 0, p0), q(bu + W - 5, 0, p0), q(bu + W - 5, 0, p1), q(bu + W - 16, 0, p1)]),
        group({class: 'bt-duct'},
          poly('bt-duct-box', dPoly),
          solid('bt-seam', seg(dPoly[0], dPoly[2]) + seg(dPoly[3], dPoly[1]))),
        solid('bt-tray', seg(q(bu + 36, 0, p1 - 2), q(bu + 62, 0, p1 - 2)) +
          seg(q(bu + 36, 0, p1 - 5), q(bu + 36, 0, p1 - 2)) + seg(q(bu + 62, 0, p1 - 5), q(bu + 62, 0, p1 - 2))));
    }
  }
  return g;
}

// One room's 3D architectural fit-out. Primary floor furniture in bays 0 and 1 stays left of u + 116v <= 118
// so it never overlaps the rear under-sill perimeter convector (rx + 125..164), walkway pads or scale occupant.
function fitout(id, rx, base) {
  const q = (u, v, w) => pt(rx, base, u, v, w);
  const B = (spec, cls = 'bt-furn') => box(rx, base, spec, cls);
  const lw = (v, w) => q(0, v, w);
  const shade = (u, v, du, dv) => poly('bt-contact', [q(u + 3, v, 0), q(u + du + 5, v, 0), q(u + du + 5, v + dv, 0), q(u + 3, v + dv, 0)]);
  const legs = (u, v, du, dv, h) => solid('bt-leg', [[u, v], [u + du, v], [u, v + dv], [u + du, v + dv]].map(([a, b]) => seg(q(a, b, 0), q(a, b, h))).join(''));
  const table = (u, v, du, dv, h) => [shade(u, v, du, dv), legs(u + 2, v + .02, du - 4, dv - .04, h), B([u, v, h, du, dv, 2.6])];
  const chair = (u, v, faceFront = false) => [
    shade(u, v, 14, .08),
    solid('bt-leg', seg(q(u + 7, v + .04, 0), q(u + 7, v + .04, 13)) + seg(q(u + 3, v + .04, 1), q(u + 11, v + .04, 1))),
    B([u, v, 13, 14, .08, 2.4]),
    B([u + 1, faceFront ? v : v + .064, 15.4, 12, .018, 12]),
  ];
  const monitor = (u, v, w) => [
    solid('bt-leg', seg(q(u + 6.5, v + .01, w), q(u + 6.5, v + .01, w + 3.5))),
    B([u, v, w + 3.5, 13, .016, 9.5], 'bt-mon'),
  ];
  const roundTable = (u, v, rTop) => {
    const bPt = q(u, v, 0), tPt = q(u, v, 23);
    return [
      ell3d({class: 'bt-contact'}, bPt, 3, 1, rTop * .8, rTop * .26),
      ell3d({class: 'bt-top'}, bPt, 0, 0, rTop * .52, rTop * .18),
      solid('bt-leg', seg(bPt, tPt)),
      ell3d({class: 'bt-top'}, tPt, 0, 0, rTop, rTop * .32),
    ];
  };
  const stool = (u, v) => {
    const bPt = q(u, v, 0), sPt = q(u, v, 15.5);
    return [solid('bt-leg', seg(bPt, sPt)), ell3d({class: 'bt-top'}, sPt, 0, 0, 5, 2)];
  };
  const wallShelf = (v0, v1, w0, w1, rows) => {
    const dh = (w1 - w0) / rows, shelves = [], odd = [], even = [];
    for (let c = 0; c <= rows; c++) shelves.push(seg(lw(v0, w0 + c * dh), lw(v1, w0 + c * dh)));
    const count = Math.floor((v1 - v0) / .045);
    for (let c = 0; c < rows; c++) {
      for (let i = 0; i < count; i++) {
        const vv = v0 + .02 + i * .045;
        const bh = (dh - 3) * (.58 + ((i * 5 + c * 3) % 5) * .09);
        (i % 2 ? odd : even).push(seg(lw(vv, w0 + c * dh + 1), lw(vv, w0 + c * dh + 1 + bh)));
      }
    }
    return [
      poly('bt-shelf', [lw(v0, w0), lw(v1, w0), lw(v1, w1), lw(v0, w1)]),
      solid('bt-book', even.join('')), solid('bt-book alt', odd.join('')), solid('bt-seam', shelves.join('')),
    ];
  };

  const wall = [], furn = [];
  if (id === 'R101') {
    wall.push(deco('bt-wallfit',
      poly('bt-panel', [lw(.22, 60), lw(.76, 60), lw(.76, 112), lw(.22, 112)]),
      solid('bt-seam', [0.32, 0.44, 0.56, 0.68].map(v => seg(lw(v, 62), lw(v, 110))).join(''))));
    furn.push(
      shade(6, .34, 30, .12), B([6, .34, 2, 30, .12, 10]), B([6, .43, 12, 30, .03, 13]), B([6, .34, 7, 4, .12, 13]),
      solid('bt-leg', seg(q(8, .35, 0), q(8, .35, 2)) + seg(q(34, .35, 0), q(34, .35, 2))),
      ...table(12, .18, 20, .1, 11.5),
      ...chair(48, .28),
      shade(42, .14, 32, .13), B([42, .14, 0, 19, .13, 23]), B([61, .14, 0, 13, .13, 32]),
      B([40, .12, 23, 23, .16, 2.5]), B([60, .12, 32, 15, .16, 2.5]),
      solid('bt-seam', [46, 50, 54, 58].map(u => seg(q(u, .14, 2), q(u, .14, 22))).join('')),
      ...monitor(45, .18, 25.5));
  } else if (id === 'R102') {
    wall.push(deco('bt-wallfit',
      poly('bt-panel', [lw(.2, 64), lw(.78, 64), lw(.78, 110), lw(.2, 110)]),
      solid('bt-seam', seg(lw(.48, 66), lw(.48, 108)) + seg(lw(.24, 88), lw(.74, 88)))));
    furn.push(
      ...chair(10, .42), ...chair(30, .42),
      ...table(6, .31, 44, .10, 21),
      poly('bt-divider', [q(8, .36, 23.6), q(48, .36, 23.6), q(48, .36, 32), q(8, .36, 32)]),
      ...monitor(10, .34, 23.6), ...monitor(30, .34, 23.6),
      ...chair(14, .23), ...chair(40, .23),
      ...table(10, .11, 52, .11, 21),
      poly('bt-divider', [q(12, .165, 23.6), q(60, .165, 23.6), q(60, .165, 32), q(12, .165, 32)]),
      ...monitor(14, .145, 23.6), ...monitor(40, .145, 23.6));
  } else if (id === 'R103') {
    wall.push(deco('bt-wallfit', ...wallShelf(.24, .74, 70, 112, 2)));
    furn.push(
      shade(4, .36, 44, .14), B([4, .36, 0, 44, .14, 26]), B([2, .34, 26, 48, .18, 2.5]),
      solid('bt-seam', [10, 16, 22, 28, 34, 40].map(u => seg(q(u, .36, 2), q(u, .36, 25))).join('')),
      B([8, .39, 28.5, 13, .09, 10.5]), B([26, .38, 28.5, 15, .1, 8.5], 'bt-vitrine'),
      ...roundTable(30, .18, 11.5), ...stool(17, .20), ...stool(43, .17),
      ...roundTable(68, .19, 11.5), ...stool(55, .21), ...stool(81, .18),
      ...roundTable(118, .68, 11.5), ...stool(105, .70), ...stool(131, .66));
  } else if (id === 'R201') {
    wall.push(deco('bt-wallfit', ...wallShelf(.16, .86, 8, 120, 5)));
    furn.push(
      shade(6, .38, 32, .10), B([6, .38, 0, 32, .10, 35]),
      solid('bt-seam', [12, 24].map(w => seg(q(8, .38, w), q(36, .38, w))).join('')),
      ...chair(24, .30), ...chair(44, .30),
      ...table(18, .16, 46, .13, 21),
      B([28, .20, 23.6, 13, .07, 1.8]),
      solid('bt-leg', seg(q(56, .23, 23.6), q(53, .23, 33)) + seg(q(53, .23, 33), q(58, .23, 35))),
      ...chair(34, .08, true));
  } else if (id === 'R202') {
    wall.push(deco('bt-wallfit',
      poly('bt-screen', [lw(.2, 62), lw(.78, 62), lw(.78, 116), lw(.2, 116)]),
      line('bt-seam', lw(.49, 64), lw(.49, 114)),
      solid('bt-glint', seg(lw(.28, 108), lw(.42, 72)) + seg(lw(.56, 108), lw(.68, 78)))));
    furn.push(
      B([3, .26, 2, 10, .34, 17]),
      ...[14, 29, 44].flatMap(u => chair(u, .32)),
      ...table(10, .17, 54, .14, 21),
      line('bt-seam', q(18, .24, 23.6), q(56, .24, 23.6)),
      ...[16, 31, 46].flatMap(u => chair(u, .08, true)));
  } else {
    wall.push(deco('bt-wallfit',
      poly('bt-peg', [lw(.16, 66), lw(.82, 66), lw(.82, 120), lw(.16, 120)]),
      solid('bt-holes', [74, 86, 98, 110].map(w => seg(lw(.21, w), lw(.77, w))).join('')),
      solid('bt-tool', seg(lw(.28, 80), lw(.28, 104)) + seg(lw(.40, 78), lw(.40, 108)) + seg(lw(.54, 82), lw(.54, 102)) + seg(lw(.67, 84), lw(.67, 106)))));
    furn.push(
      shade(8, .18, 60, .16), legs(11, .20, 54, .12, 23),
      B([40, .19, 2, 26, .13, 20]),
      solid('bt-seam', [8, 13, 18].map(w => seg(q(42, .19, w), q(64, .19, w))).join('')),
      B([8, .18, 23, 60, .16, 3.2]),
      B([14, .21, 26.2, 8.5, .06, 5.2]), B([46, .21, 26.2, 16, .10, 13], 'bt-vitrine'),
      ...stool(24, .10),
      shade(114, .62, 32, .14), legs(116, .63, 28, .12, 46),
      B([114, .62, 15, 32, .14, 2]), B([114, .62, 30, 32, .14, 2]), B([114, .62, 45, 32, .14, 2]));
  }
  return {wall, furn: deco('bt-fit', ...furn)};
}

// Open-cut 3D dog-leg stairwell + vertical MEP riser shaft inside the left circulation tower (x = 40..118).
function stair(baseAtX0, rise) {
  const CW = 78, ox = X0 - CW, oy = baseAtX0 - CW * SY;
  const q = (u, v, w) => pt(ox, oy, u, v, w);
  const n = 7, mid = rise / 2, stepH = mid / n, run = 40 / n;
  const parts = [];
  parts.push(
    poly('bt-core-door', [q(10, .48, 0), q(28, .48, 0), q(28, .48, 60), q(10, .48, 60)]),
    poly('bt-leaf', [q(22, .48, 32), q(25, .48, 32), q(25, .48, 52), q(22, .48, 52)]));
  // MEP vertical riser shaft (u = 60..73) with insulated supply/return pipes & plenum branch takeoffs.
  parts.push(
    poly('bt-riser-box', [q(60, .30, 0), q(73, .30, 0), q(73, .30, rise), q(60, .30, rise)]),
    line('bt-pipe', q(64, .30, 0), q(64, .30, rise)),
    line('bt-pipe alt', q(69, .30, 0), q(69, .30, rise)),
    line('bt-pipe', q(64, .30, rise - 6), q(78, .30, rise - 6)));
  // Upper return flight (v = 0.27..0.42).
  parts.push(poly('bt-waist', [q(48, .28, mid - 4), q(8, .28, rise - 4), q(8, .28, rise), q(48, .28, mid)]));
  for (let i = 0; i < n; i++) {
    const u0 = 48 - (i + 1) * run, u1 = 48 - i * run, wTop = mid + (i + 1) * stepH;
    parts.push(
      poly('bt-step-riser', [q(u0, .27, wTop - stepH), q(u1, .27, wTop - stepH), q(u1, .27, wTop), q(u0, .27, wTop)]),
      poly('bt-step-top', [q(u0, .27, wTop), q(u1, .27, wTop), q(u1, .42, wTop), q(u0, .42, wTop)]));
  }
  parts.push(box(ox, oy, [46, .06, mid - 4.5, 14, .38, 4.5], 'bt-plinth'));
  // Lower foreground flight (v = 0.06..0.22) with glazed guardrail panel.
  parts.push(poly('bt-waist', [q(8, .06, 0), q(48, .06, mid - 4.5), q(48, .06, mid), q(8, .06, 3)]));
  for (let i = 0; i < n; i++) {
    const u0 = 8 + i * run, u1 = 8 + (i + 1) * run, wTop = (i + 1) * stepH;
    parts.push(
      poly('bt-step-riser', [q(u0, .06, wTop - stepH), q(u1, .06, wTop - stepH), q(u1, .06, wTop), q(u0, .06, wTop)]),
      poly('bt-step-top', [q(u0, .06, wTop), q(u1, .06, wTop), q(u1, .22, wTop), q(u0, .22, wTop)]));
  }
  parts.push(poly('bt-balustrade', [q(8, .06, 4), q(48, .06, mid + 2), q(48, .06, mid + 20), q(8, .06, 22)]));
  const posts = [
    seg(q(8, .06, 2), q(8, .06, 22)), seg(q(28, .06, mid * .5), q(28, .06, mid * .5 + 20)),
    seg(q(48, .06, mid), q(48, .06, mid + 20)), seg(q(59, .06, mid), q(59, .06, mid + 20)),
    seg(q(48, .27, mid), q(48, .27, mid + 20)), seg(q(8, .27, rise), q(8, .27, rise + 20)),
  ].join('');
  const rail = seg(q(8, .06, 22), q(48, .06, mid + 20)) + seg(q(48, .06, mid + 20), q(59, .06, mid + 20)) +
    seg(q(48, .27, mid + 20), q(8, .27, rise + 20));
  parts.push(solid('bt-seam', posts), solid('bt-rail', rail));
  return deco('bt-stair', ...parts);
}

const isoArc = (cx, cy, rx, ry) => `M${r1(cx - rx)},${r1(cy)}A${r1(rx)},${r1(ry)} 0 0 0 ${r1(cx + rx)},${r1(cy)}`;

// Sculpted architectural scale human silhouette (standing 1:65 figure, ~43 px tall, 12.4 px shoulder span).
function entouragePath(px, py, z = 1) {
  const P = (dx, dy) => `${r1(px + dx * z)},${r1(py + dy * z)}`;
  return `M${P(-5.6, -32.5)}Q${P(-2.5, -34.6)} ${P(0, -34.6)}Q${P(2.5, -34.6)} ${P(5.6, -32.5)}` +
    `L${P(6.2, -16)}L${P(4.3, -15.5)}L${P(3.3, 0)}L${P(0.9, 0)}L${P(0, -14.2)}` +
    `L${P(-0.9, 0)}L${P(-3.3, 0)}L${P(-4.3, -15.5)}L${P(-6.2, -16)}Z`;
}

// One furnished room in 3D trimetric projection. Returns its group and dynamic telemetry targets.
function buildRoom(id, index) {
  const col = index % 3;
  const rx = X0 + col * W, ry = (index < 3 ? GROUND : UPPER) + col * SY_BAY, base = ry + H;
  const q = (u, v, w) => pt(rx, base, u, v, w);
  const zoneKind = ROOM_FACTS[id][4].toLowerCase(), areaM2 = ROOM_FACTS[id][5];
  const g = s('g', {class: 'bt-room', 'data-room': id, 'data-node-id': id, role: 'button', tabindex: '0', 'aria-pressed': 'false'});

  // Perspective architectural floor & acoustic ceiling grids.
  const stepsU = zoneKind === 'front' ? [37, 74, 111, 148] : [46, 93, 140];
  const floorGrid = [0.25, 0.5, 0.75].map(v => seg(q(0, v, 0), q(W, v, 0))).join('') +
    stepsU.map(u => seg(q(u, 0, 0), q(u, 1, 0))).join('');
  const ceilH = H - 5;
  const ceil = deco('bt-ceil-wrap',
    poly('bt-ceil', [q(0, 0, ceilH), q(W, 0, ceilH), q(W, 1, ceilH), q(0, 1, ceilH)]),
    solid('bt-ceil-grid', [0.33, 0.67].map(v => seg(q(0, v, ceilH), q(W, v, ceilH))).join('') +
      [62, 124].map(u => seg(q(u, 0, ceilH), q(u, 1, ceilH))).join('')));

  // Continuous rear ribbon window with 3D sill, mullions and real area m² BIM stamp on rear wall.
  const win = poly('bt-window', [q(8, 1, 48), q(166, 1, 48), q(166, 1, 120), q(8, 1, 120)]);
  const mPt = q(164, 1, 136);
  const winFrame = deco('bt-winframe',
    box(rx, base, [6, .94, 45, 162, .06, 3], 'bt-sill'),
    solid('bt-mullion-in', [48, 88, 128].map(u => seg(q(u, 1, 48), q(u, 1, 120))).join('') + seg(q(8, 1, 96), q(166, 1, 96))),
    solid('bt-glint', seg(q(18, 1, 112), q(34, 1, 58)) + seg(q(60, 1, 112), q(76, 1, 62))),
    text3d({class: 'bt-zone-meta bt-sec', 'text-anchor': 'end'}, mPt, 0, 0, `${areaM2} m²`));

  // Sleek low-profile 3D perimeter trench/finned convector under rear sill (u = 42..72), with clean upward
  // BIM thermal chevron plumes clear of primary floor furniture.
  const radiator = group({class: 'bt-rad'},
    poly('bt-rad-top', [q(42, .92, 19), q(72, .92, 19), q(72, .99, 19), q(42, .99, 19)]),
    poly('bt-rad-side', [q(72, .92, 5), q(72, .99, 5), q(72, .99, 19), q(72, .92, 19)]),
    poly('bt-rad-body', [q(42, .92, 5), q(72, .92, 5), q(72, .92, 19), q(42, .92, 19)]));
  for (const u of [47, 52, 57, 62, 67]) radiator.append(line('bt-fin', q(u, .92, 6.5), q(u, .92, 17.5)));
  const waves = group({class: 'bt-waves'});
  for (const u of [46, 55, 64]) {
    const wAnchor = q(u, .95, 24);
    const wavePath = s('path', {d: ''});
    const setWave = ([wx, wy], z = 1) => wavePath.setAttribute('d',
      `M${r1(wx - 3 * z)},${r1(wy)}L${r1(wx)},${r1(wy - 4.5 * z)}L${r1(wx + 3 * z)},${r1(wy)}` +
      `M${r1(wx - 3 * z)},${r1(wy - 7 * z)}L${r1(wx)},${r1(wy - 11.5 * z)}L${r1(wx + 3 * z)},${r1(wy - 7 * z)}`);
    if (active3d && wAnchor._3d) {
      const rig = active3d.rig, spec = wAnchor._3d;
      rig.track(() => setWave(rig.pt(...spec), rig.state.zoom));
    } else setWave(wAnchor, 1);
    waves.append(wavePath);
  }
  radiator.append(waves);

  // Perspective 3D suspended architectural linear LED blade luminaire + volumetric warm light cone.
  const l0 = q(48, .28, ceilH - 13), l1 = q(110, .28, ceilH - 13);
  const s0 = q(56, .28, ceilH), s1 = q(102, .28, ceilH);
  const bPt = q(79, .28, ceilH - 14);
  const [w0, w1, w2, w3] = [q(40, .28, ceilH - 14), q(118, .28, ceilH - 14), q(154, .46, 4), q(8, .18, 4)];
  const lamp = group({class: 'bt-lamp'},
    poly('bt-wash', [w0, w1, w2, w3]),
    ell3d({class: 'bt-glow'}, bPt, 0, 6, 34, 14),
    line('bt-wire', s0, offPt(l0, 8, -2)),
    line('bt-wire', s1, offPt(l1, -8, -2)),
    box(rx, base, [48, .26, ceilH - 15, 62, .04, 3.2], 'bt-troffer-box'),
    poly('bt-troffer', [l0, l1, offPt(l1, 0, 2.4), offPt(l0, 0, 2.4)]),
    circ3d({class: 'bt-bulb'}, bPt, 0, 0, 2.8));

  // Perspective ceiling-mounted enterprise Wi-Fi AP puck + isometric ceiling-plane RF propagation rings.
  const aPt = q(26, .24, ceilH - 3);
  const apDisk = poly('bt-ap', [q(19, .20, ceilH - 3), q(33, .20, ceilH - 3), q(33, .28, ceilH - 3), q(19, .28, ceilH - 3)]);
  const arcs = [[10, 4], [16, 6.4], [22, 8.8]].map(([arx, ary]) => {
    const arcEl = s('path', {d: isoArc(aPt[0], aPt[1] + 2.5, arx, ary)});
    if (active3d && aPt._3d) {
      const rig = active3d.rig, spec = aPt._3d;
      rig.track(() => {
        const pa = rig.pt(...spec), z = rig.state.zoom;
        arcEl.setAttribute('d', isoArc(pa[0], pa[1] + 2.5 * z, arx * z, ary * z));
      });
    }
    return arcEl;
  });
  const wifi = group({class: 'bt-wifi'}, apDisk, ...arcs);

  // Sculpted architectural scale human figure + perspective floor motion pads in clear foreground walkway.
  const pPt = q(110, .38, 0);
  const bodyEl = s('path', {class: 'bt-p-body', d: entouragePath(pPt[0], pPt[1])});
  if (active3d && pPt._3d) {
    const rig = active3d.rig, spec = pPt._3d;
    rig.track(() => {
      const pa = rig.pt(...spec);
      bodyEl.setAttribute('d', entouragePath(pa[0], pa[1], rig.state.zoom));
    });
  }
  const person = group({class: 'bt-person'},
    ell3d({class: 'bt-p-shadow'}, pPt, 2, .8, 8.5, 2.5),
    bodyEl,
    circ3d({class: 'bt-p-head'}, pPt, 0, -40.2, 4.5),
    text3d({class: 'bt-q', 'text-anchor': 'middle'}, pPt, 0, -16, '?'));
  const f1 = q(66, .44, 0), f2 = q(78, .38, 0);
  const steps = group({class: 'bt-steps'},
    ell3d({}, f1, 0, 0, 4.2, 2),
    ell3d({}, f2, 0, 0, 4.2, 2));

  // CAD room callout plaque skewed to match the 3D trimetric slab angle (atan2(24,186) = 7.3524°), fitting
  // inside the 16 px structural slab thickness and riding the 3D front slab edge under camera orbit/zoom.
  const tagY = base + .5;
  const barFill = s('rect', {class: 'bt-bar-fill', x: rx + 13, y: tagY + 11.5, width: 0, height: 2.4, rx: 1.2});
  const power = s('text', {class: 'bt-power', x: rx + 167, y: tagY + 9.8, 'text-anchor': 'end'}, '');
  const restPlaqueTransform = `translate(${rx},0) skewY(7.3524) translate(${-rx},0)`;
  const plaque = group({class: 'bt-plaque', transform: restPlaqueTransform},
    s('rect', {class: 'bt-tag', x: rx + 8, y: tagY, width: 164, height: 15, rx: 2.5}),
    s('text', {class: 'bt-name', x: rx + 13, y: tagY + 9.8}, `${id} ${NAMES[id]}`),
    power,
    s('rect', {class: 'bt-bar', x: rx + 13, y: tagY + 11.5, width: 154, height: 2.4, rx: 1.2}),
    barFill);
  if (active3d) {
    const rig = active3d.rig;
    rig.track(() => {
      const st = rig.state;
      if (st.preset === 'cutaway' && st.yaw === 0 && st.zoom === 1 && st.panX === 0 && st.panY === 0) {
        plaque.setAttribute('transform', restPlaqueTransform);
        return;
      }
      const pMid = rig.pt(rx, base, W * 0.5, 0, -6);
      const z = Math.max(0.72, Math.min(1.35, st.zoom));
      const rawTx = pMid[0] - (rx + 90) * z;
      const rawTy = pMid[1] - (tagY + 7.5) * z;
      const minTx = 12 - (rx + 8) * z;
      const maxTx = 952 - (rx + 172) * z;
      const minTy = 30 - tagY * z;
      const maxTy = 656 - (tagY + 15) * z;
      const tx = Math.max(minTx, Math.min(maxTx, rawTx));
      const ty = Math.max(minTy, Math.min(maxTy, rawTy));
      plaque.setAttribute('transform', `translate(${r1(tx)},${r1(ty)}) scale(${r1(z * 1000) / 1000})`);
    });
  }
  const outline = poly('bt-sel', [q(2, 0, H - 2), q(W - 8, 0, H - 2), q(W - 8, 0, 2), q(2, 0, 2)]);
  const fit = fitout(id, rx, base);

  const back = poly('bt-back', [q(0, 1, 0), q(W, 1, 0), q(W, 1, H), q(0, 1, H)]);
  const lwall = poly('bt-lwall', [q(0, 0, H), q(0, 1, H), q(0, 1, 0), q(0, 0, 0)]);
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
      toggleFlag(back, 'is-backside', Math.cos(yaw) < -0.15);
      toggleFlag(lwall, 'is-backside', Math.sin(yaw) < -0.35);
    });
  }
  const shell = group({class: `bt-shell bt-zone-${zoneKind} is-off`},
    poly('bt-floor', [q(0, 0, 0), q(W, 0, 0), q(W, 1, 0), q(0, 1, 0)]),
    deco('bt-fgrid', solid('bt-floor-grid', floorGrid)),
    back,
    lwall,
    deco('bt-skirt', solid('bt-seam', seg(q(0, 0, 5), q(0, 1, 5)) + seg(q(0, 1, 5), q(W, 1, 5)))),
    ceil,
    ...fit.wall,
    win, winFrame,
    fit.furn);

  g.append(
    shell,
    lamp, wifi, radiator, steps, person,
    plaque, outline);
  return {g, shell, back, win, radiator, lamp, wifi, arcs, person, steps, barFill, power, outline, floorOf: index < 3 ? 'Ground floor' : 'First floor'};
}

// Faceted architectural CAD scale tree on the exterior plaza, anchored in 3D plaza space.
function cadTree(tx, ty, scale = 1, v = .2) {
  const k = scale;
  const base = screenPt3d(tx, ty, v);
  const P = (dx, dy) => offPt(base, dx, dy);
  return deco('bt-tree',
    ell3d({class: 'bt-shadow'}, base, 8 * k, 2, 18 * k, 6 * k),
    line('bt-trunk', P(0, 1), P(0, -28 * k)),
    line('bt-seam', P(0, -16 * k), P(-6 * k, -23 * k)),
    line('bt-seam', P(0, -19 * k), P(6 * k, -26 * k)),
    poly('bt-canopy-shade', [P(-16 * k, -18 * k), P(17 * k, -18 * k), P(12 * k, -34 * k), P(-12 * k, -34 * k)]),
    poly('bt-canopy-lit', [P(-13 * k, -30 * k), P(13 * k, -30 * k), P(6 * k, -48 * k), P(-6 * k, -48 * k)]),
    line('bt-seam', P(-13 * k, -24 * k), P(13 * k, -24 * k)));
}

function buildScene(rooms) {
  const svg = s('svg', {class: 'bt-scene', viewBox: '0 18 964 654', role: 'group', 'aria-label': 'North Block cutaway, ground and first floor, six rooms'});
  const r = (u, v, w) => pt(X0, ROOF_Y, u, v, w);
  const floor0At = u => GROUND + H + u * SY;
  const floorRight = floor0At(3 * W);
  const roofRight = ROOF_Y + 3 * W * SY;
  const midRight = MID_SLAB + 3 * W * SY;
  const upperRight = UPPER + 3 * W * SY;
  const groundRight = GROUND + 3 * W * SY;

  // Unitized curtain-wall facade on right return: responds dynamically to R103/R203 interior lighting.
  const glass = (topR, cls) => {
    const at = (a, b) => pt(X0, topR - 3 * W * SY, 3 * W, a, -H * b);
    const pane = poly(`bt-glass ${cls} is-off`, [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]);
    const g = group({class: 'bt-facade'},
      pane,
      poly('bt-glass-tint', [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]));
    for (let k = 1; k < 8; k++) g.append(line('bt-mullion', at(k / 8, 0), at(k / 8, 1)));
    g.append(
      line('bt-mullion', at(0, .28), at(1, .28)),
      line('bt-mullion', at(0, .76), at(1, .76)),
      solid('bt-mullion-in', [1, 2, 3, 4, 5, 6, 7].map(k => seg(at(k / 8 + .012, 0), at(k / 8 + .012, 1))).join('')),
      solid('bt-glint', seg(at(.08, .92), at(.32, .12)) + seg(at(.16, .92), at(.40, .12)) + seg(at(.58, .88), at(.82, .18))));
    return {g, pane};
  };
  const spAt = (y, a) => pt(X0, y - 3 * W * SY, 3 * W, a, 0);
  const spandrel = (y0, y1) => deco('bt-spandrel',
    poly('bt-spandrel-face', [spAt(y0, 0), spAt(y0, 1), spAt(y1, 1), spAt(y1, 0)]),
    solid('bt-seam', [1, 2, 3, 4, 5, 6, 7].map(k => seg(spAt(y0, k / 8), spAt(y1, k / 8))).join('')));

  // Double glass entrance doors, stainless pull handles, tie-rod cantilevered canopy & stepped stone plaza.
  const D = (a, h) => pt(X0, GROUND + H, 3 * W, a, h);
  const door = [D(.36, 102), D(.64, 102), D(.64, 0), D(.36, 0)];
  const leaf = (a0, a1) => poly('bt-leaf', [D(a0, 96), D(a1, 96), D(a1, 3), D(a0, 3)]);
  const cL = D(.28, 108), cR = D(.72, 108);
  const canopy = [
    line('bt-wire', D(.34, 128), offPt(cL, 22, 5)),
    line('bt-wire', D(.66, 128), offPt(cR, 22, 5)),
    poly('bt-canopy-top', [cL, cR, offPt(cR, 30, 7), offPt(cL, 30, 7)]),
    poly('bt-canopy-edge', [offPt(cL, 30, 7), offPt(cR, 30, 7), offPt(cR, 30, 11), offPt(cL, 30, 11)]),
  ];

  const column = u => {
    const x = X0 + u, yTop = ROOF_Y + u * SY, yBot = floor0At(u) + SLAB;
    return cutConcrete(rect4(x - 6, yTop, x, yBot));
  };
  const footing = u => {
    const x = X0 + u, yTop = floor0At(u) + SLAB;
    return cutConcrete(rect4(x - 14, yTop, x + 8, yTop + 13));
  };
  const gridAxis = (u, label) => {
    const x = X0 + u - 3, yBot = floor0At(u) + SLAB + 20;
    const topAnchor = screenPt3d(x, 43, 0);
    return deco('bt-grid bt-sec',
      line('bt-grid-axis', screenPt3d(x, 54, 0), screenPt3d(x, yBot, 0)),
      circ3d({class: 'bt-grid-bubble'}, topAnchor, 0, 0, 9),
      text3d({class: 'bt-grid-id', 'text-anchor': 'middle'}, topAnchor, 0, 4, label));
  };
  const plinth = (u, v, du, dv) => box(X0, ROOF_Y, [u - 4, v - .02, 0, du + 8, dv + .04, 5], 'bt-plinth');
  const datum = (y, label) => deco('bt-datum',
    line('bt-datum-line', [12, y], [32, y]),
    poly('bt-datum-mark', [[22, y], [17, y - 7], [27, y - 7]]),
    s('text', {class: 'bt-note bt-sec', x: 12, y: y - 10}, label));

  // Token-driven SVG patterns and warm/cool lighting gradients (zero hardcoded colours, zero blur filters).
  const defs = s('defs');
  const vpClip = s('clipPath', {id: 'bt-vp-clip'});
  vpClip.append(s('rect', {x: 10, y: -76, width: 944, height: 708}));
  const sheetPat = s('pattern', {id: 'bt-sheet-pat', width: 24, height: 24, patternUnits: 'userSpaceOnUse'});
  sheetPat.append(s('path', {class: 'bt-sheet-line', d: 'M24,0H0V24'}));
  const hatch = s('pattern', {id: 'bt-hatch-pat', width: 6.5, height: 6.5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)'});
  hatch.append(s('line', {class: 'bt-hatch-line', x1: 0, y1: 0, x2: 0, y2: 6.5}));
  const earth = s('pattern', {id: 'bt-earth-pat', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(-45)'});
  earth.append(s('line', {class: 'bt-earth-line', x1: 0, y1: 0, x2: 0, y2: 6}), s('line', {class: 'bt-earth-line', x1: 2.5, y1: 0, x2: 2.5, y2: 6}));
  const glassGrad = s('linearGradient', {id: 'bt-glass-grad', x1: '0', y1: '0', x2: '1', y2: '1'});
  glassGrad.append(s('stop', {class: 'bt-g-sky', offset: '0%'}), s('stop', {class: 'bt-g-mid', offset: '52%'}), s('stop', {class: 'bt-g-hi', offset: '100%'}));
  const wallLit = s('linearGradient', {id: 'bt-wall-lit', x1: '0.2', y1: '0', x2: '0.8', y2: '1'});
  wallLit.append(s('stop', {class: 'bt-wl-top', offset: '0%'}), s('stop', {class: 'bt-wl-bot', offset: '100%'}));
  const wallOff = s('linearGradient', {id: 'bt-wall-off', x1: '0', y1: '0', x2: '0.8', y2: '1'});
  wallOff.append(s('stop', {class: 'bt-wo-top', offset: '0%'}), s('stop', {class: 'bt-wo-bot', offset: '100%'}));
  const washGrad = s('linearGradient', {id: 'bt-wash-grad', x1: '0', y1: '0', x2: '0', y2: '1'});
  washGrad.append(s('stop', {class: 'bt-l-top', offset: '0%'}), s('stop', {class: 'bt-l-bot', offset: '100%'}));
  defs.append(vpClip, sheetPat, hatch, earth, glassGrad, wallLit, wallOff, washGrad);

  // Stepped concrete circulation & MEP core tower on left (x = 40..118), rising 34 px above ROOF_Y.
  const CW = 78, cox = X0 - CW, coy = floor0At(0) - CW * SY;
  const cq = (u, v, w) => pt(cox, coy, u, v, w);
  const coreH = floor0At(0) - ROOF_Y + 34;
  const coreShell = deco('bt-core-shell',
    poly('bt-core-back', [cq(0, .52, 0), cq(CW, .52, 0), cq(CW, .52, coreH), cq(0, .52, coreH)]),
    poly('bt-core-side', [cq(0, 0, 0), cq(0, .52, 0), cq(0, .52, coreH), cq(0, 0, coreH)]),
    box(cox - 4, coy - coreH, [0, 0, 0, CW + 6, .54, 9], 'bt-plinth'),
    cutConcrete(rect4(cox - 5, coy - coreH, cox + 1, coy + SLAB)),
    cutConcrete(rect4(cox - 12, coy + SLAB, cox + 8, coy + SLAB + 13)));

  // Rooftop tilted photovoltaic solar array across Bays 1 & 2 (2 collector banks × 6 crystalline panels).
  const pvRack = (v0, dv) => {
    const u0 = 16, u1 = 352, wLo = 6, wHi = 19;
    const surf = [r(u0, v0, wLo), r(u1, v0, wLo), r(u1, v0 + dv, wHi), r(u0, v0 + dv, wHi)];
    const cells = [];
    for (let k = 1; k < 6; k++) {
      const uk = u0 + (u1 - u0) * k / 6;
      cells.push(seg(r(uk, v0, wLo), r(uk, v0 + dv, wHi)));
    }
    cells.push(seg(r(u0, v0 + dv * .5, (wLo + wHi) * .5), r(u1, v0 + dv * .5, (wLo + wHi) * .5)));
    const struts = [24, 184, 344].map(uk => seg(r(uk, v0 + dv, 0), r(uk, v0 + dv, wHi)) + seg(r(uk, v0, 0), r(uk, v0, wLo))).join('');
    return deco('bt-pv',
      solid('bt-leg', struts),
      poly('bt-pv-panel', surf),
      solid('bt-pv-grid', cells.join('')),
      line('bt-glint', r(u0 + 18, v0 + dv * .82, wLo + (wHi - wLo) * .82), r(u0 + 62, v0 + dv * .18, wLo + (wHi - wLo) * .18)));
  };

  const f1Pt = r(438, .50, 41), f2Pt = r(484, .50, 41);
  const fanCowl = cPt => [
    ell3d({class: 'bt-fan'}, cPt, 0, 0, 15.5, 6),
    ell3d({class: 'bt-grille'}, cPt, 0, 0, 9.5, 3.5),
    solid('bt-grille', seg(offPt(cPt, -15.5, 0), offPt(cPt, 15.5, 0)) + seg(offPt(cPt, 0, -6), offPt(cPt, 0, 6)) +
      seg(offPt(cPt, -10.5, -4), offPt(cPt, 10.5, 4)) + seg(offPt(cPt, -10.5, 4), offPt(cPt, 10.5, -4))),
  ];

  const gGround = glass(groundRight, 'g-ground');
  const gUpper = glass(upperRight, 'g-upper');

  // Stepped stone entrance plaza, subgrade earth cut & faceted architectural scale trees.
  const pQ = (du, a, dz = 0) => pt(X0, GROUND + H, 3 * W + du, a, du * SY * .65 - dz);
  const earthPts = [
    screenPt3d(cox - 16, coy + SLAB, 0),
    screenPt3d(RIGHT + 72, floorRight + SLAB + 6, 0),
    screenPt3d(RIGHT + 72, floorRight + SLAB + 24, 0),
    screenPt3d(cox - 16, coy + SLAB + 22, 0),
  ];
  const plaza = deco('bt-plaza',
    poly('bt-plaza-top', [pQ(0, 0, 0), pQ(68, 0, 6), pQ(68, 1.05, 6), pQ(0, 1.05, 0)]),
    poly('bt-step-riser', [pQ(68, 0, 6), pQ(68, 1.05, 6), pQ(68, 1.05, 13), pQ(68, 0, 13)]),
    poly('bt-plaza-lower', [pQ(68, 0, 13), pQ(148, 0, 18), pQ(148, 1.05, 18), pQ(68, 1.05, 13)]),
    solid('bt-seam', [0.25, 0.5, 0.75].map(a => seg(pQ(0, a, 0), pQ(68, a, 6)) + seg(pQ(68, a, 13), pQ(148, a, 18))).join('')),
    box(RIGHT + 84, floorRight + 14, [0, .14, 0, 38, .24, 9], 'bt-plinth'),
    poly('bt-earth', earthPts),
    line('bt-grade', earthPts[0], earthPts[1]));

  // Chained structural bay ticks along top datum line.
  const dimTicks = deco('bt-dims bt-sec',
    line('bt-datum-line', [X0 - 3, 60], [RIGHT - 3, 60]),
    ...[0, 1, 2, 3].map(k => line('bt-rail', [X0 + k * W - 7, 64], [X0 + k * W + 1, 56])),
    ...[0, 1, 2].map(k => s('text', {class: 'bt-note', x: X0 + k * W + W / 2 - 3, y: 56, 'text-anchor': 'middle'}, `BAY ${k + 1}`)));

  const shadowPts = [
    screenPt3d(28, coy + SLAB + 16, 0),
    screenPt3d(RIGHT + 148, floorRight + 32, 0),
    screenPt3d(RIGHT + DX + 154, floorRight + DY + 22, 1),
    screenPt3d(X0 + DX, coy + DY + 8, 1),
  ];

  const louvre = [11, 16, 21, 26, 31].map(w => seg(r(410, .32, w + 4), r(468, .32, w + 4))).join('');
  const groundTier = group({class: 'bt-tier-ground'},
    stair(floor0At(0), floor0At(0) - MID_SLAB),
    slab(floor0At(0), 'bt-slab', false),
    ...rooms.slice(0, 3).map(room => room.g),
    gGround.g,
    spandrel(midRight, groundRight));
  const upperTier = group({class: 'bt-tier-upper', transform: 'translate(0, 0)'},
    stair(MID_SLAB, MID_SLAB - ROOF_Y),
    slab(MID_SLAB, 'bt-slab', true),
    ...rooms.slice(3).map(room => room.g),
    gUpper.g,
    spandrel(roofRight, upperRight));
  const roofTier = group({class: 'bt-tier-roof', transform: 'translate(0, 0)'},
    slab(ROOF_Y, 'bt-slab', true, 20),
    poly('bt-parapet-b', [r(0, 1, 0), r(3 * W + 20, 1, 0), r(3 * W + 20, 1, 14), r(0, 1, 14)]),
    poly('bt-coping', [r(0, 1, 14), r(3 * W + 20, 1, 14), r(3 * W + 20, .96, 15), r(0, .96, 15)]),
    poly('bt-roof-deck', [r(0, 0, 0), r(3 * W + 20, 0, 0), r(3 * W + 20, 1, 0), r(0, 1, 0)]),
    pvRack(.58, .22),
    pvRack(.22, .22),
    plinth(408, .76, 52, .14),
    box(X0, ROOF_Y, [408, .76, 5, 52, .14, 22], 'bt-plant'),
    box(X0, ROOF_Y, [540, .56, 5, 10, .10, 44], 'bt-plant'),
    plinth(404, .32, 114, .36), plinth(526, .40, 22, .18),
    box(X0, ROOF_Y, [404, .32, 5, 114, .36, 36], 'bt-plant'),
    solid('bt-louvre', louvre),
    line('bt-seam', r(474, .32, 7), r(474, .32, 39)),
    line('bt-seam', r(496, .32, 7), r(496, .32, 39)),
    ...fanCowl(f1Pt), ...fanCowl(f2Pt),
    box(X0, ROOF_Y, [518, .42, 22, 18, .14, 12], 'bt-plant'),
    box(X0, ROOF_Y, [528, .42, 5, 14, .14, 29], 'bt-plant'),
    poly('bt-parapet', [r(0, 0, 0), r(3 * W + 20, 0, 0), r(3 * W + 20, 0, 13), r(0, 0, 13)]),
    poly('bt-parapet-r', [r(3 * W + 20, 0, 0), r(3 * W + 20, 1, 0), r(3 * W + 20, 1, 14), r(3 * W + 20, 0, 13)]),
    poly('bt-coping', [r(-4, 0, 13), r(3 * W + 22, 0, 13), r(3 * W + 22, .05, 15), r(-4, .05, 15)]));

  const world = group({class: 'bt-world', 'clip-path': 'url(#bt-vp-clip)'},
    ...[0, 1, 2, 3].map(k => gridAxis(k * W, String(k + 1))),
    poly('bt-shadow', shadowPts),
    plaza,
    coreShell,
    deco('bt-frame',
      ...[0, 1, 2, 3].flatMap(k => [column(k * W), footing(k * W)])),
    groundTier,
    deco('bt-entry',
      poly('bt-door', door), leaf(.375, .492), leaf(.508, .625),
      line('bt-mullion', D(.5, 0), D(.5, 102)),
      solid('bt-rail', seg(D(.472, 40), D(.472, 56)) + seg(D(.528, 40), D(.528, 56))),
      ...canopy),
    cadTree(RIGHT + 104, floorRight + 8, 1.05, .18),
    cadTree(RIGHT + 196, floorRight - 36, .88, .82),
    upperTier,
    roofTier);

  const callouts = deco('bt-callouts bt-sec',
    datum(floor0At(0), 'GF'), datum(MID_SLAB, 'FF'), datum(ROOF_Y, 'RF'),
    s('text', {class: 'bt-note', x: 102, y: 74, 'text-anchor': 'end'}, 'Stair & MEP core'),
    deco('bt-lead bt-sec', solid('bt-leader', 'M58,78V86'), s('circle', {class: 'bt-dot', cx: 58, cy: 86, r: 2})),
    s('text', {class: 'bt-note', x: RIGHT + 74, y: floorRight + 50}, 'Entrance plaza'),
    deco('bt-lead bt-sec', solid('bt-leader', `M${RIGHT + 70},${r1(floorRight + 46)}H${RIGHT + 46}V${r1(floorRight - 24)}H${RIGHT + 66}`),
      s('circle', {class: 'bt-dot', cx: RIGHT + 66, cy: r1(floorRight - 24), r: 2})),
    s('text', {class: 'bt-note', x: X0 + 444, y: 80}, 'AHU & condenser plant'),
    deco('bt-lead bt-sec', solid('bt-leader', `M${r1(f1Pt[0])},${r1(f1Pt[1] - 8)}V84H${X0 + 440}`), s('circle', {class: 'bt-dot', cx: r1(f1Pt[0]), cy: r1(f1Pt[1] - 8), r: 2})));

  svg.append(
    s('desc', {}, 'Shaded 3D trimetric BIM section-axonometric cutaway of North Block: structural grid 1 to 4, high-contrast cut concrete ' +
      'slabs, columns, pad footings and recessed MEP ceiling plenums, a taller open-section stair and riser tower, rooftop solar PV array ' +
      'and acoustic AHU plant, unitized glazed curtain wall with entrance canopy, plaza terrace and scale trees, and six rooms with warm/cool lighting and BIM sensors.'),
    defs,
    // Technical CAD drafting sheet ground, hairline border and corner registration ticks.
    s('rect', {class: 'bt-sheet-bg', fill: 'url(#bt-sheet-pat)', x: 6, y: 22, width: 952, height: 644, rx: 6}),
    deco('bt-sheet-frame bt-sec',
      s('rect', {class: 'bt-sheet-border', x: 10, y: 26, width: 944, height: 636, rx: 4}),
      solid('bt-leader', 'M10,42H22M10,646H22M942,42H954M942,646H954')),
    dimTicks,
    world,
    callouts,
    // Bottom CAD engineering title bar.
    deco('bt-titlebar',
      line('bt-datum-line', [18, 634], [946, 634]),
      s('text', {class: 'bt-caption', x: 22, y: 651}, 'NORTH BLOCK · SECTION AXONOMETRIC A–A · 366 m² GFA · NOT TO SCALE'),
      s('text', {class: 'bt-caption bt-sec', x: 942, y: 651, 'text-anchor': 'end'}, 'BIM TELEMETRY · DWG 09-A1')));
  return {svg, glassGround: gGround.pane, glassUpper: gUpper.pane, callouts, upperTier, roofTier};
}

const SUB_METERS = [
  {id: 'M-101', floor: 1, label: 'M-101 · Front bus (R101 + R103)', rooms: ['R101', 'R103']},
  {id: 'M-102', floor: 1, label: 'M-102 · Studio riser (R102)', rooms: ['R102']},
  {id: 'M-201', floor: 2, label: 'M-201 · West sub-meter (R201 + R202)', rooms: ['R201', 'R202']},
  {id: 'M-202', floor: 2, label: 'M-202 · Workshop bench (R203)', rooms: ['R203']},
];
const ROOM_METER = {R101: 'M-101', R102: 'M-102', R103: 'M-101', R201: 'M-201', R202: 'M-201', R203: 'M-202'};

function buildPlanScene() {
  const wrap = h('div', {class: 'bt-plan-wrap'});
  wrap.hidden = true;
  const meterBar = h('div', {class: 'chips bt-meter-bar', role: 'group', 'aria-label': 'Sub-meter circuits'});
  const meterButtons = SUB_METERS.map(m => {
    const btn = h('button', {
      type: 'button',
      class: 'chip bt-meter-chip',
      'data-plan-meter': m.id,
      'aria-pressed': 'false',
    }, m.label);
    meterBar.append(btn);
    return {...m, btn};
  });

  const planSvg = s('svg', {class: 'bt-plan-svg', viewBox: '0 0 960 420', role: 'group', 'aria-label': 'North Block 2D architectural floor plan'});
  const defs = s('defs');
  const hatch = s('pattern', {id: 'bt-plan-hatch', width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)'});
  hatch.append(s('line', {class: 'bt-hatch-line', x1: 0, y1: 0, x2: 0, y2: 8}));
  defs.append(hatch);

  const planTitle = s('text', {class: 'bt-caption', x: 28, y: 40}, 'NORTH BLOCK · FLOOR 1 PLAN · GROUND LEVEL');
  const planLegend = s('text', {class: 'bt-note', x: 932, y: 40, 'text-anchor': 'end'}, 'W/m² intensity fill · Diagonal hatch = Unknown occupancy');

  const coreGroup = group({class: 'bt-plan-core'},
    s('rect', {class: 'bt-plan-shell', x: 28, y: 60, width: 112, height: 298, rx: 4}),
    ...[0, 1, 2, 3, 4, 5].map(k => s('line', {class: 'bt-seam', x1: 42, y1: 88 + k * 24, x2: 126, y2: 88 + k * 24})),
    s('text', {class: 'bt-note', x: 84, y: 266, 'text-anchor': 'middle'}, 'STAIR &'),
    s('text', {class: 'bt-note', x: 84, y: 286, 'text-anchor': 'middle'}, 'MEP CORE'));

  const corridor = group({class: 'bt-plan-corridor'},
    s('rect', {class: 'bt-plan-corridor-rect', x: 148, y: 310, width: 784, height: 48, rx: 3}),
    s('text', {class: 'bt-note', x: 540, y: 339, 'text-anchor': 'middle'}, 'CIRCULATION SPINE & SUB-METERED BUSWAY'));

  const planRooms = ROOM_IDS.map((id, idx) => {
    const [name, floor, , , sched, area] = ROOM_FACTS[id];
    const bay = idx % 3;
    const x0 = 152 + bay * 262;
    const x1 = x0 + 248;
    const y0 = 60;
    const y1 = 298;
    const cx = Math.round((x0 + x1) / 2);
    const polyPts = `${x0},${y0} ${x1},${y0} ${x1},${y1} ${x0},${y1}`;
    const roomPoly = s('polygon', {class: 'bt-plan-poly bt-plan-intensity-low', points: polyPts});
    const hatchOverlay = s('polygon', {class: 'bt-plan-unknown-hatch', points: polyPts, fill: 'url(#bt-plan-hatch)', display: 'none'});
    const doorGap = s('rect', {class: 'bt-plan-door', x: cx - 18, y: y1 - 3, width: 36, height: 8});
    const labelText = s('text', {class: 'bt-plan-title', x: cx, y: 108, 'text-anchor': 'middle'}, `${id} · ${name}`);
    const intensityText = s('text', {class: 'bt-plan-sub', x: cx, y: 142, 'text-anchor': 'middle'}, `${area} m² · -- W/m²`);
    const occText = s('text', {class: 'bt-plan-sub', x: cx, y: 176, 'text-anchor': 'middle'}, 'Occupancy --');
    const envText = s('text', {class: 'bt-plan-sub', x: cx, y: 210, 'text-anchor': 'middle'}, `${sched} schedule`);
    const meterTag = s('text', {class: 'bt-plan-meter-label', x: cx, y: 254, 'text-anchor': 'middle'}, `Meter ${ROOM_METER[id]}`);
    const g = group({
      class: 'bt-plan-room',
      'data-plan-room': id,
      role: 'button',
      tabindex: '0',
      'aria-pressed': 'false',
    }, roomPoly, hatchOverlay, doorGap, labelText, intensityText, occText, envText, meterTag);
    return {id, floor, area, sched, g, roomPoly, hatchOverlay, intensityText, occText, envText};
  });

  planSvg.append(
    s('rect', {class: 'bt-plan-sheet-bg', x: 8, y: 10, width: 944, height: 400, rx: 6}),
    s('rect', {class: 'bt-sheet-border', x: 14, y: 16, width: 932, height: 388, rx: 4}),
    defs,
    planTitle,
    planLegend,
    coreGroup,
    corridor,
    ...planRooms.map(pr => pr.g));

  wrap.append(meterBar, planSvg);
  return {wrap, planSvg, planTitle, planRooms, meterButtons};
}

function readingOfDay(room) {
  return {power: room.power_kw, heating: room.heating, occupied: room.occupied, wifi: room.wifi,
    motion: room.motion, lights: room.lights, source: 'Replay'};
}
const UNKNOWN = note => ({power: null, heating: null, occupied: null, wifi: null, motion: null, lights: null, source: note});

// A stream value counts only when its row is live and well formed; otherwise it stays unknown.
function readingsOfStream(frame) {
  const by = new Map(ROOM_IDS.map(id => [id, new Map()]));
  for (const row of frame.rows) {
    if (plain(row) && by.has(row.EntityId) && METRICS.includes(row.Metric)) by.get(row.EntityId).set(row.Metric, row);
  }
  return ROOM_IDS.map(id => {
    const rows = by.get(id);
    if (!rows.size) return UNKNOWN('Silent: no events received');
    const value = (metric, ok) => {
      const row = rows.get(metric);
      return row && row.State === 'live' && ok(row.Value) ? row.Value : null;
    };
    const quality = [...new Set([...rows.values()].map(row => row.State === 'silent' ? 'Silent' : String(row.Quality ?? '')).filter(q => q && q !== 'ok'))];
    const seen = [...rows.values()].map(row => String(row.LastSeen ?? '')).sort().at(-1) ?? '';
    return {
      power: value('power_kw', v => typeof v === 'number' && Number.isFinite(v) && v >= 0),
      heating: value('heating', flag), occupied: value('occupied', flag),
      wifi: value('wifi', v => Number.isSafeInteger(v) && v >= 0),
      motion: value('motion', flag), lights: value('lights', flag),
      source: `${quality.length ? quality.join(', ') : 'ok'} · last ${seen.slice(0, 32) || 'unknown'}`,
    };
  });
}

export function mountBuildingTwin(root, {loadDay, signal, describe}) {
  const rig = createCadRig({
    originX: X0,
    datumY: GROUND + H,
    sy: SY,
    dx: DX,
    dy: DY,
    pivot: [279, Math.hypot(DX, DY) * 0.5, 194],
  });
  let rooms, sceneOut;
  active3d = {rig, table: []};
  try {
    rooms = ROOM_IDS.map(buildRoom);
    sceneOut = buildScene(rooms);
  } finally {
    active3d = null;
  }
  const {svg: sceneSvg, glassGround, glassUpper, callouts, upperTier, roofTier} = sceneOut;
  const planView = buildPlanScene();
  rig.onChange(st => {
    const isDefault = st.preset === 'cutaway' && st.yaw === 0 && st.zoom === 1 && st.panX === 0 && st.panY === 0;
    callouts.setAttribute('opacity', isDefault ? '1' : '0');
  });
  const section = h('section', {class: 'bt bt-root', 'data-mode': 'stack', 'aria-labelledby': 'bt-title'});
  const title = h('h2', {id: 'bt-title'}, 'North Block, a day inside');
  const dayButton = h('button', {type: 'button', class: 'chip', 'aria-pressed': 'true'}, 'Day replay');
  const streamButton = h('button', {type: 'button', class: 'chip', 'aria-pressed': 'false'}, 'Stream');
  const stackBtn = h('button', {type: 'button', class: 'chip', 'data-bt-floor': 'stack', 'aria-pressed': 'true'}, '3D Stack');
  const floor1Btn = h('button', {type: 'button', class: 'chip', 'data-bt-floor': '1', 'aria-pressed': 'false'}, 'Floor 1 Plan');
  const floor2Btn = h('button', {type: 'button', class: 'chip', 'data-bt-floor': '2', 'aria-pressed': 'false'}, 'Floor 2 Plan');
  const modes = h('div', {class: 'chips', role: 'group', 'aria-label': 'Data source and spatial mode'});
  modes.append(dayButton, streamButton, stackBtn, floor1Btn, floor2Btn);
  const totals = h('p', {class: 'bt-totals'}, '');
  const alerts = h('p', {class: 'bt-alerts'}, '');
  const status = h('p', {class: 'bt-status', role: 'status'}, 'Reading the replay day from Fabric…');
  const note = h('p', {class: 'bt-stream-note'}, '');

  const play = h('button', {type: 'button'}, 'Play');
  const slider = h('input', {type: 'range', min: 0, max: LAST_SLOT, step: 1, 'aria-label': 'Time of day, Wednesday 2026-12-16'});
  slider.value = String(OPEN_SLOT);
  const time = h('output', {class: 'bt-time'}, clock(OPEN_SLOT));
  const trace = s('svg', {class: 'bt-trace', viewBox: '0 0 960 120', role: 'img', 'aria-label': 'Building power across the day in kW, with the selected time'});
  const traceArea = s('polygon', {class: 'bt-trace-area', points: ''});
  const traceLine = s('polyline', {class: 'bt-trace-line', points: ''});
  const cursor = s('line', {class: 'bt-cursor', x1: 12, y1: 8, x2: 12, y2: 104});
  trace.append(
    s('line', {class: 'bt-axis bt-axis-mid', x1: 12, y1: 58, x2: 948, y2: 58}),
    s('line', {class: 'bt-axis', x1: 12, y1: 104, x2: 948, y2: 104}),
    traceArea, traceLine, cursor);
  for (const hour of [0, 6, 12, 18, 24]) {
    trace.append(s('text', {class: 'bt-tick', x: 12 + hour * 4 * 936 / LAST_SLOT, y: 118, 'text-anchor': hour === 24 ? 'end' : hour ? 'middle' : 'start'}, `${hour === 24 ? 24 : pad(hour)}:00`));
  }
  const traceMax = s('text', {class: 'bt-tick', x: 16, y: 18}, '');
  trace.append(traceMax);
  const replay = h('div', {class: 'bt-replay'});
  const controls = h('div', {class: 'row bt-controls'});
  controls.append(play, slider, time);
  replay.append(controls, trace);
  const retry = h('button', {type: 'button'}, 'Retry replay');
  retry.hidden = true;
  const streamLine = h('p', {class: 'bt-stream-line'}, '');
  const streamPanel = h('div', {class: 'bt-stream'});
  streamPanel.append(streamLine, note);
  streamPanel.hidden = true;

  const inspector = h('section', {class: 'bt-inspector', 'aria-label': 'Room inspector'});
  const inspectTitle = h('h3', {}, '');
  const list = h('dl', {class: 'bt-readings'});
  const cells = METRICS.map(() => h('dd', {}, ''));
  ['Power (kW)', 'Heating', 'Occupied', 'Wi-Fi devices', 'Motion', 'Lights'].forEach((label, i) => list.append(h('dt', {}, label), cells[i]));
  const sourceLine = h('p', {class: 'bt-source'}, '');
  inspector.append(inspectTitle, list, sourceLine);

  const table = h('table', {class: 'bt-table'});
  table.append(h('caption', {}, 'Sensor table'));
  const head = h('tr');
  for (const label of ['Room', 'Power (kW)', 'Heating', 'Occupied', 'Wi-Fi devices', 'Motion', 'Lights', 'Source']) head.append(h('th', {scope: 'col'}, label));
  const thead = h('thead');
  thead.append(head);
  const body = h('tbody');
  table.append(thead, body);
  const rowCells = ROOM_IDS.map(id => {
    const tr = h('tr');
    const pick = h('button', {type: 'button', 'aria-pressed': 'false'}, `${id} ${NAMES[id]}`);
    const first = h('th', {scope: 'row'});
    first.append(pick);
    const data = Array.from({length: 7}, () => h('td', {}, ''));
    tr.append(first, ...data);
    body.append(tr);
    return {pick, data};
  });
  const tableWrap = h('div', {class: 'bt-table-wrap', role: 'region', tabindex: '0', 'aria-label': 'Sensor table, scrollable'});
  tableWrap.append(table);

  let day;
  let slot = OPEN_SLOT;
  let mode = 'day';
  let floorMode = 'stack'; // 'stack' | 1 | 2
  let explodePct = 0;
  let activeMeter = null;
  let selected = 0;
  let trimDeg = 0;
  let timer;
  let stream;
  let runLine = '';
  let failed = false;

  let offlineReplay = false;
  const spatialActions = createSpatialActions(h, () => {
    const rid = ROOM_IDS[selected];
    const [rName, floor, , , sched, area] = ROOM_FACTS[rid];
    return {
      id: '09',
      title: '09 Building Digital Twin · North Block',
      nodeLabel: `${rid} · ${rName} (Floor ${floor}, ${area} m²)`,
      path: `NORTH-BLOCK → FLOOR-0${floor} → ${rid} (${sched} schedule)`,
      delta: trimDeg === 0
        ? `${mode === 'day' ? clock(slot) : (offlineReplay ? 'Recorded wave replay' : 'Live stream')} · Setpoint baseline`
        : `Simulated ${trimDeg > 0 ? '+' : ''}${trimDeg}°C HVAC trim (${(trimDeg * 8).toFixed(0)}% heating load shift)`,
      guardrail: 'Unknown or silent room sensors remain Unknown (?) and never synthesize 0 kW or empty occupancy.',
      question: `In North Block room ${rid} (${rName}, Floor ${floor}), review ${mode === 'day' ? clock(slot) : 'stream'} power, occupancy and after-hours lighting status.`,
    };
  });
  inspector.append(spatialActions.el);

  const stressBar = createStressControl(h, {
    label: 'HVAC setpoint trim (°C)',
    min: -3,
    max: 3,
    step: 1,
    initial: 0,
    formatDelta: val => (val === 0
      ? 'Baseline · 0°C setpoint shift'
      : `Simulated ${val > 0 ? '+' : ''}${val}°C trim (${val > 0 ? '+' : ''}${val * 8}% HVAC thermal demand; unknown rooms unscaled)`),
  }, next => {
    trimDeg = next;
    render();
  });

  const camBar = rig.createToolbar(h, 'bt', { svg: sceneSvg, theaterRoot: section, signal });
  const explodeWrap = h('label', {class: 'bt-explode-ctl'}, 'Explode floor stack ');
  const explodeSlider = h('input', {
    type: 'range',
    min: 0,
    max: 100,
    step: 5,
    value: '0',
    'data-bt-explode': 'stack',
    'aria-label': 'Explode 3D floor stack along Z',
  });
  explodeSlider.value = '0';
  explodeWrap.append(explodeSlider);
  stressBar.el.append(explodeWrap);
  rig.mountGizmo(s, sceneSvg, { x: 916, y: 66, scale: 16 });
  const stage = h('div', {class: 'bt-stage'});
  const camDetails = h('details', {class: 'tw-compare-camera', 'data-tw-compare-camera': 'true'});
  const camBody = h('div', {class: 'tw-compare-camera-body'});
  camBody.append(camBar);
  camDetails.append(h('summary', {class: 'chip tw-compare-camera-summary'}, 'Compare & camera'), camBody);
  stage.append(camDetails, sceneSvg, planView.wrap);
  rig.attachStage(stage);
  const key = h('small', {class: 'bt-key'}, 'Lit interior and luminaire: lights on. Thermal chevrons: heating. Scale figure: occupied, dashed with ? when unknown. Ceiling rings: Wi-Fi devices. Floor pads: motion. Bar: power.');
  const dateLine = h('p', {}, 'Synthetic day for North Block, Wednesday 2026-12-16, UTC+01:00. Not live.');
  const execKicker = h('span', {class: 'tw-exec-kicker'}, 'Executive Headline · North Block');
  const execMetrics = h('span', {class: 'tw-exec-metrics'}, 'Reading the replay day from Fabric…');
  const execSummary = h('div', {class: 'tw-exec-summary', 'data-tw-exec-summary': 'true', role: 'region', 'aria-label': 'Executive KPI summary'});
  execSummary.append(execKicker, execMetrics);
  const main = h('div', {class: 'bt-main'});
  main.append(stage, key, totals, alerts, replay, streamPanel, stressBar.el);
  const side = h('aside', {class: 'bt-side', 'data-tw-companion': 'true'});
  side.append(inspector, tableWrap);
  const workspace = h('div', {class: 'bt-workspace', 'data-tw-split': 'companion'});
  workspace.append(main, side);
  section.append(title, dateLine, execSummary, modes, status, retry, workspace);
  root.append(section);
  // Replay chrome belongs to Day only, so a pending or failed day never shows over a stream.
  const showReplayChrome = () => {
    dateLine.hidden = status.hidden = mode !== 'day';
    retry.hidden = mode !== 'day' || !failed;
  };
  showReplayChrome();

  const stop = () => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
    play.textContent = 'Play';
  };
  signal?.addEventListener?.('abort', stop, {once: true});

  function current() {
    if (mode === 'day') return day ? day.frames[slot].rooms.map(readingOfDay) : ROOM_IDS.map(() => UNKNOWN('Replay not loaded'));
    return stream ? readingsOfStream(stream) : ROOM_IDS.map(() => UNKNOWN('No verified stream frame'));
  }

  function render() {
    const readings = current();
    readings.forEach((r, i) => {
      const room = rooms[i], id = ROOM_IDS[i], zoneKind = ROOM_FACTS[id][4].toLowerCase();
      setState(room.shell, `bt-shell bt-zone-${zoneKind}`, r.lights);
      room.back.setAttribute('fill', r.lights ? 'url(#bt-wall-lit)' : 'url(#bt-wall-off)');
      setState(room.win, 'bt-window', r.lights);
      setState(room.lamp, 'bt-lamp', r.lights);
      setState(room.radiator, 'bt-rad', r.heating);
      setState(room.person, 'bt-person', r.occupied);
      setState(room.steps, 'bt-steps', r.motion);
      const level = r.wifi === null ? null : r.wifi >= 12 ? 3 : r.wifi >= 6 ? 2 : r.wifi >= 1 ? 1 : 0;
      room.wifi.setAttribute('class', `bt-wifi is-${level === null ? 'unknown' : level ? 'on' : 'off'}`);
      room.arcs.forEach((arcNode, k) => arcNode.setAttribute('class', level !== null && k < level ? 'lit' : 'dim'));
      room.power.textContent = kw(r.power);
      room.barFill.setAttribute('width', r.power === null ? 0 : Math.round(154 * Math.min(1, r.power / POWER_SCALE)));
      room.g.setAttribute('aria-label', `${id} ${NAMES[id]}, ${room.floorOf}. Power ${kw(r.power)}. Heating ${word(r.heating, 'on', 'off')}. ` +
        `Occupied ${word(r.occupied, 'yes', 'no')}. Wi-Fi ${r.wifi === null ? 'unknown' : `${r.wifi} devices`}. ` +
        `Motion ${word(r.motion, 'yes', 'no')}. Lights ${word(r.lights, 'on', 'off')}.`);
      room.g.setAttribute('aria-pressed', String(i === selected));
      room.outline.setAttribute('class', i === selected ? 'bt-sel is-selected' : 'bt-sel');
      const texts = [kw(r.power), word(r.heating, 'On', 'Off'), word(r.occupied, 'Occupied', 'Empty'),
        r.wifi === null ? 'Unknown' : String(r.wifi), word(r.motion, 'Motion', 'None'), word(r.lights, 'On', 'Off'), r.source];
      rowCells[i].data.forEach((cell, k) => { cell.textContent = texts[k]; });
      rowCells[i].pick.setAttribute('aria-pressed', String(i === selected));

      // Update corresponding 2D floor-plan room polygon, intensity fill, unknown hatch, and sub-meter highlight
      const pr = planView.planRooms[i];
      const wPerM2 = r.power === null ? null : (r.power * 1000) / pr.area;
      const intensityBand = wPerM2 === null ? 'unknown' : wPerM2 >= 36 ? 'high' : wPerM2 >= 16 ? 'med' : 'low';
      pr.roomPoly.setAttribute('class', `bt-plan-poly bt-plan-intensity-${intensityBand}`);
      pr.hatchOverlay.setAttribute('display', r.occupied === null ? 'inline' : 'none');
      pr.intensityText.textContent = wPerM2 === null ? `${pr.area} m² · Unknown W/m²` : `${pr.area} m² · ${wPerM2.toFixed(1)} W/m²`;
      pr.occText.textContent = `${r.occupied === null ? 'Occ: Unknown (?)' : r.occupied ? 'Occupied' : 'Vacant'} · Lights ${word(r.lights, 'On', 'Off')}`;
      pr.envText.textContent = `Wi-Fi ${r.wifi === null ? 'Unknown' : r.wifi} · Heating ${word(r.heating, 'On', 'Off')}`;
      const meterLinked = activeMeter !== null && ROOM_METER[id] === activeMeter;
      const roomSelected = i === selected;
      pr.g.setAttribute('class', `bt-plan-room${roomSelected ? ' is-selected' : ''}${meterLinked ? ' is-meter-linked' : ''}`);
      pr.g.setAttribute('aria-pressed', String(roomSelected));
      const showOnPlan = floorMode !== 'stack' && pr.floor === floorMode;
      pr.g.hidden = !showOnPlan;
      pr.g.setAttribute('data-plan-hidden', String(!showOnPlan));
      pr.g.setAttribute('display', showOnPlan ? 'inline' : 'none');
    });
    const dzUpper = Math.round(explodePct * 0.42);
    const dzRoof = Math.round(explodePct * 0.84);
    upperTier.setAttribute('transform', `translate(0, -${dzUpper})`);
    roofTier.setAttribute('transform', `translate(0, -${dzRoof})`);
    sceneSvg.setAttribute('viewBox', explodePct > 0 ? '0 -66 964 738' : '0 18 964 654');
    const isPlan = floorMode !== 'stack';
    section.setAttribute('data-mode', isPlan ? 'plan' : 'stack');
    camBar.hidden = isPlan;
    camDetails.hidden = isPlan;
    sceneSvg.hidden = isPlan;
    sceneSvg.setAttribute('display', isPlan ? 'none' : 'block');
    planView.wrap.hidden = !isPlan;
    if (isPlan) {
      planView.planTitle.textContent = floorMode === 1
        ? 'NORTH BLOCK · FLOOR 1 PLAN · GROUND LEVEL (212 m²)'
        : 'NORTH BLOCK · FLOOR 2 PLAN · FIRST LEVEL (154 m²)';
      planView.meterButtons.forEach(mb => {
        mb.btn.hidden = mb.floor !== floorMode;
        mb.btn.setAttribute('aria-pressed', String(activeMeter === mb.id));
      });
    }
    setState(glassGround, 'bt-glass g-ground', readings[2].lights);
    setState(glassUpper, 'bt-glass g-upper', readings[5].lights);
    const known = readings.filter(r => r.power !== null);
    const sum = known.reduce((total, r) => total + r.power, 0);
    const occupied = readings.filter(r => r.occupied === 1).length;
    const unknown = readings.filter(r => r.occupied === null).length;
    totals.textContent = `${mode === 'day' ? clock(slot) : 'Stream'} · Power ${known.length ? `${sum.toFixed(2)} kW` : 'unknown'}` +
      `${known.length && known.length < ROOM_IDS.length ? ` (${known.length} of 6 rooms known)` : ''} · ${occupied} of 6 rooms occupied` +
      `${unknown ? ` · ${unknown} unknown` : ''}`;
    const forgotten = mode === 'day'
      ? readings.flatMap((r, i) => r.lights === 1 && r.occupied === 0 && afterHours(ROOM_IDS[i], slot) ? [`${ROOM_IDS[i]} ${NAMES[ROOM_IDS[i]]}`] : []) : [];
    alerts.textContent = forgotten.length ? `After hours: lights left on in ${forgotten.join(', ')}.` : '';
    execKicker.textContent = `Executive Headline · North Block · ${mode === 'day' ? `Replay ${clock(slot)}` : (offlineReplay ? 'Wave replay' : 'Live stream')}`;
    execMetrics.textContent = `Power: ${known.length ? `${sum.toFixed(2)} kW` : 'unknown'} · Occupied: ${occupied} of 6 rooms · After-hours alerts: ${forgotten.length}${unknown ? ` · Unknown rooms: ${unknown} (?)` : ''}`;
    const r = readings[selected], id = ROOM_IDS[selected];
    inspectTitle.textContent = `${id} · ${NAMES[id]} · ${rooms[selected].floorOf} · ${ROOM_FACTS[id][5]} m²`;
    [kw(r.power), word(r.heating, 'On', 'Off'), word(r.occupied, 'Occupied', 'Empty'), r.wifi === null ? 'Unknown' : `${r.wifi} devices`,
      word(r.motion, 'Motion', 'No motion'), word(r.lights, 'On', 'Off')].forEach((text, k) => { cells[k].textContent = text; });
    sourceLine.textContent = `Source: ${r.source}${trimDeg ? ` · Counterfactual ${trimDeg > 0 ? '+' : ''}${trimDeg}°C trim (${r.power !== null ? `${Math.max(0.1, r.power * (1 + trimDeg * 0.08)).toFixed(2)} kW est.` : 'unknown unscaled'})` : ''}`;
    spatialActions.refresh();
    if (day) {
      slider.value = String(slot);
      slider.setAttribute('aria-valuetext', clock(slot));
      time.textContent = clock(slot);
      const x = 12 + slot * 936 / LAST_SLOT;
      cursor.setAttribute('x1', x);
      cursor.setAttribute('x2', x);
    }
  }

  function drawTrace() {
    const sums = day.frames.map(f => f.rooms.reduce((total, r) => total + r.power_kw, 0));
    const max = Math.max(1, Math.ceil(Math.max(...sums)));
    const coords = sums.map((v, i) => `${r1(12 + i * 936 / LAST_SLOT)},${r1(104 - v / max * 92)}`);
    traceLine.setAttribute('points', coords.join(' '));
    traceArea.setAttribute('points', `12,104 ${coords.join(' ')} 948,104`);
    traceMax.textContent = `${max} kW`;
  }

  function setMode(next) {
    mode = next;
    stop();
    dayButton.setAttribute('aria-pressed', String(next === 'day'));
    streamButton.setAttribute('aria-pressed', String(next === 'stream'));
    replay.hidden = next !== 'day';
    streamPanel.hidden = next !== 'stream';
    showReplayChrome();
    if (!stream) note.textContent = 'No verified stream frame yet. Start telemetry above. Nothing is simulated.';
    render();
  }
  dayButton.addEventListener('click', () => setMode('day'));
  streamButton.addEventListener('click', () => setMode('stream'));

  function setFloorMode(next) {
    floorMode = next;
    if (next === 'stack') activeMeter = null;
    else if (ROOM_FACTS[ROOM_IDS[selected]][1] !== next) {
      selected = next === 1 ? 0 : 3;
    }
    stackBtn.setAttribute('aria-pressed', String(next === 'stack'));
    floor1Btn.setAttribute('aria-pressed', String(next === 1));
    floor2Btn.setAttribute('aria-pressed', String(next === 2));
    render();
    if (next !== 'stack') applySvgScaleFloor(planView.planSvg);
  }
  stackBtn.addEventListener('click', () => setFloorMode('stack'));
  floor1Btn.addEventListener('click', () => setFloorMode(1));
  floor2Btn.addEventListener('click', () => setFloorMode(2));
  explodeSlider.addEventListener('input', () => {
    explodePct = Math.max(0, Math.min(100, Number(explodeSlider.value) || 0));
    render();
  });
  planView.meterButtons.forEach(mb => {
    mb.btn.addEventListener('click', () => {
      activeMeter = activeMeter === mb.id ? null : mb.id;
      render();
    });
  });
  planView.planRooms.forEach((pr, idx) => {
    pr.g.addEventListener('click', () => select(idx));
  });

  play.addEventListener('click', () => {
    if (!day) return;
    if (timer !== undefined) return stop();
    if (slot >= LAST_SLOT) slot = 0;
    play.textContent = 'Pause';
    render();
    timer = setInterval(() => {
      slot = Math.min(LAST_SLOT, slot + 1);
      if (slot >= LAST_SLOT) stop();
      render();
    }, 500);
  });
  slider.addEventListener('input', () => {
    stop();
    slot = Math.min(LAST_SLOT, Math.max(0, Number(slider.value) || 0));
    render();
  });

  const select = (i, focus) => {
    selected = (i + rooms.length) % rooms.length;
    render();
    if (focus) rooms[selected].g.focus?.();
  };
  rooms.forEach((room, i) => {
    room.g.addEventListener('click', () => {
      if (rig.consumeDrag()) return;
      select(i);
    });
    room.g.addEventListener('keydown', event => {
      const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[event.key];
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault?.();
        select(i);
      } else if (step) {
        event.preventDefault?.();
        select(i + step, true);
      }
    });
    rowCells[i].pick.addEventListener('click', () => select(i));
  });

  async function load() {
    failed = false;
    showReplayChrome();
    status.textContent = 'Reading the replay day from Fabric…';
    try {
      const loaded = validateDay(await loadDay());
      if (signal?.aborted) return;
      day = loaded;
      status.textContent = 'Replay day loaded. Opens paused at 08:30.';
      drawTrace();
      applySvgScaleFloor(trace);
      render();
    } catch (error) {
      if (signal?.aborted) return;
      const shown = describe?.(error, load);
      status.textContent = shown?.text ?? 'The replay day could not be read. Check the Fabric sign-in and Building access, then retry. No values are generated.';
      if (shown?.node) status.append(shown.node);
      failed = true;
      showReplayChrome();
    }
  }
  retry.addEventListener('click', load);
  render();
  if (!signal?.aborted) load();

  const api = {
    onFrame(frame) {
      offlineReplay = false;
      stream = validateStream(frame);
      runLine = `Run ${String(frame.runId ?? '').slice(0, 32)} · wave ${Number.isSafeInteger(frame.wave) ? frame.wave : '?'}`;
      streamLine.textContent = runLine;
      if (mode === 'stream') render();
    },
    onStatus(text) {
      note.textContent = String(text).slice(0, 400);
    },
  };
  Object.defineProperty(api, 'onReplayFrame', {
    value(frame) {
      offlineReplay = true;
      stream = validateStream(frame);
      runLine = `Recorded replay (offline) · Run ${String(frame.runId ?? '').slice(0, 32)} · wave ${Number.isSafeInteger(frame.wave) ? frame.wave : '?'}`;
      streamLine.textContent = runLine;
      note.textContent = 'Recorded replay (offline) · Synthetic · Not connected to Fabric';
      if (mode !== 'stream') setMode('stream');
      else render();
    },
  });
  Object.defineProperty(api, 'dispose', {
    value() {
      stop();
      rig.dispose();
    },
    enumerable: false,
  });
  return api;
}
