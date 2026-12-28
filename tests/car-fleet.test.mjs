import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import sampleData from '../src/sample-data.mjs';
import {
  CAR_ONTOLOGY,
  evaluateFleetWindow,
  mountCarFleet,
  resolveCarOntologyNode,
  validateCarPayload,
  validateCarStream,
} from '../src/car-fleet.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAR_SRC_PATH = path.join(ROOT_DIR, 'src', 'car-fleet.mjs');
const GALLERY_CSS_PATH = path.join(ROOT_DIR, 'src', 'gallery.css');
const ART_SRC_PATH = path.join(ROOT_DIR, 'src', 'art.mjs');

const STREAM_ENTITIES = ['Car01', 'Car02', 'Car03', 'Car04', 'Car05', 'Car06', 'Car07', 'Car08'];
const STREAM_METRICS = [
  ['battery_pct', 'pct'],
  ['pickups', 'count'],
  ['state', 'code'],
];

function validVehicleRows() {
  const { fields, rows } = sampleData['08'];
  return rows.map((values, ordinal) => {
    const rec = { Ordinal: ordinal };
    fields.forEach((field, idx) => { rec[field.name] = values[idx]; });
    return rec;
  });
}

function validDecisionRows() {
  const depots = ['Central Station', 'Airport North', 'Harbour Road', 'Lakeside', 'Eastgate', 'Old Mill'];
  const summary = [
    ['pickups_due', [25, 10, 10, 9, 9, 8], [25, 10, 10, 9, 9, 8], 'Reserved pickups 07:00-13:00 local; unchanged by the scenario.'],
    ['parked_cars', [28, 29, 27, 26, 25, 24], [28, 29, 27, 26, 25, 24], 'Cars physically at the depot, ready or not.'],
    ['eligible_cars', [14, 18, 17, 16, 15, 15], [19, 21, 20, 18, 17, 17], 'Baseline needs 50% charge, scenario 35%.'],
  ];
  const out = [];
  let ordinal = 1;
  for (let s = 0; s < 12; s++) {
    const hh = String(7 + Math.floor(s / 2)).padStart(2, '0');
    const mm = s % 2 ? '30' : '00';
    for (let d = 0; d < depots.length; d++) {
      out.push({
        ordinal: ordinal++,
        period: `2026-12-15T${hh}:${mm} local`,
        segment: 'morning pickups',
        entity: depots[d],
        metric: 'shortfall',
        unit: 'cars',
        baseline: d === 0 && s >= 6 ? 11 : 0,
        scenario: d === 0 && s >= 6 ? 6 : 0,
        evidence: 'Baseline needs 50% charge, scenario 35%. Cumulative pickups due through this slot: 25; each pickup counted once.',
        sourcekey: `depot:D${d + 1}`,
      });
    }
  }
  for (const [metric, baseVals, scenVals, note] of summary) {
    for (let d = 0; d < depots.length; d++) {
      out.push({
        ordinal: ordinal++,
        period: '2026-12-15',
        segment: 'morning pickups',
        entity: depots[d],
        metric,
        unit: 'cars',
        baseline: baseVals[d],
        scenario: scenVals[d],
        evidence: note,
        sourcekey: `depot:D${d + 1}`,
      });
    }
  }
  return out;
}

function validPayload(withDecision = true) {
  return {
    vehicles: validVehicleRows(),
    decision: withDecision ? validDecisionRows() : null,
  };
}

function streamFrame(wave = 10, domain = 'cars', overrides = {}) {
  const rows = [];
  for (let idx = 0; idx < STREAM_ENTITIES.length; idx++) {
    const entity = STREAM_ENTITIES[idx];
    const stale = entity === 'Car05' && wave >= 4;
    const silent = entity === 'Car07' && wave >= 10;
    const silentSec = silent ? 80 : 0;
    const stateCode = idx === 0 ? 0 : idx === 1 ? 2 : idx === 2 ? 1 : idx === 3 ? 0 : idx === 5 ? 0 : idx === 7 ? 2 : 0;
    const soc = idx === 0 ? 84 : idx === 1 ? 52 : idx === 2 ? 71 : idx === 3 ? 68 : idx === 5 ? 74 : 62;
    for (const [metric, unit] of STREAM_METRICS) {
      const metricStale = stale && (metric === 'state' || metric === 'battery_pct');
      const value = metricStale
        ? null
        : metric === 'battery_pct'
          ? soc
          : metric === 'pickups'
            ? (idx % 3) + 1
            : stateCode;
      rows.push({
        EntityId: entity,
        Metric: metric,
        Value: value,
        Unit: unit,
        Quality: metricStale ? 'stale' : wave === 4 && entity === 'Car01' ? 'late' : 'ok',
        LastSeen: silent ? '2026-12-22T09:01:40Z' : '2026-12-22T09:03:00Z',
        Events: silent ? 6 : wave,
        SilentSec: silentSec,
        State: silent ? 'silent' : metricStale ? 'unknown' : 'live',
      });
    }
  }
  return { runId: 'S20261222T0900Z', domain, wave, rows, ...overrides };
}

class FakeClassList {
  constructor(owner) { this.owner = owner; }
  _set() { return new Set(String(this.owner.className || '').split(/\s+/).filter(Boolean)); }
  _write(set) {
    const next = [...set].join(' ');
    this.owner.attrs.class = next;
    this.owner._class = next;
  }
  add(...names) { const s = this._set(); names.filter(Boolean).forEach(n => s.add(n)); this._write(s); }
  remove(...names) { const s = this._set(); names.forEach(n => s.delete(n)); this._write(s); }
  toggle(name, force) {
    const s = this._set();
    const on = force === undefined ? !s.has(name) : Boolean(force);
    if (on) s.add(name); else s.delete(name);
    this._write(s);
    return on;
  }
  contains(name) { return this._set().has(name); }
}

class FakeNode {
  constructor(tag, ns = null) {
    this.tag = String(tag).toLowerCase();
    this.namespaceURI = ns;
    this.parentNode = null;
    this.childNodes = [];
    this.attrs = {};
    this._class = '';
    this.nodeText = '';
    this.disabled = false;
    this.value = '';
    this.type = '';
    this.focused = false;
    this.dataset = {};
    this._listeners = {};
    this.style = { setProperty: (k, v) => { this.style[k] = v; } };
    this.classList = new FakeClassList(this);
  }
  get className() { return this._class; }
  set className(v) { this._class = String(v); this.attrs.class = this._class; }
  get textContent() {
    return this.nodeText + this.childNodes.map(c => c.textContent).join('');
  }
  set textContent(v) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    this.nodeText = String(v ?? '');
  }
  get isConnected() {
    let cur = this;
    while (cur.parentNode) cur = cur.parentNode;
    return cur === globalThis.__fakeBody;
  }
  append(...items) {
    for (const raw of items) {
      if (raw == null) continue;
      const node = typeof raw === 'string' ? Object.assign(new FakeNode('#text'), { nodeText: raw }) : raw;
      if (node.parentNode) {
        node.parentNode.childNodes = node.parentNode.childNodes.filter(c => c !== node);
      }
      node.parentNode = this;
      this.childNodes.push(node);
    }
  }
  replaceChildren(...items) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    this.nodeText = '';
    this.append(...items);
  }
  setAttribute(name, value) {
    const str = String(value);
    this.attrs[name] = str;
    if (name === 'class') this._class = str;
    if (name.startsWith('data-')) {
      const camel = name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      this.dataset[camel] = str;
    }
  }
  getAttribute(name) {
    return Object.hasOwn(this.attrs, name) ? this.attrs[name] : null;
  }
  removeAttribute(name) {
    delete this.attrs[name];
  }
  addEventListener(type, fn) {
    (this._listeners[type] ??= []).push(fn);
  }
  trigger(type, detail = {}) {
    const evt = { preventDefault() {}, stopPropagation() {}, target: this, currentTarget: this, ...detail };
    for (const fn of this._listeners[type] ?? []) fn(evt);
    const prop = this[`on${type}`];
    if (typeof prop === 'function') prop(evt);
  }
  click() {
    if (this.disabled) return;
    this.trigger('click');
  }
  focus() { this.focused = true; }
}

function installDom({ reducedMotion = false } = {}) {
  const body = new FakeNode('body');
  globalThis.__fakeBody = body;
  globalThis.document = {
    createElement: tag => new FakeNode(tag),
    createElementNS: (ns, tag) => new FakeNode(tag, ns),
  };
  globalThis.window = {
    matchMedia: query => ({ matches: query.includes('reduce') ? reducedMotion : false }),
  };
  return body;
}

function walk(node, visit) {
  visit(node);
  for (const child of node.childNodes) walk(child, visit);
}

function findAll(root, pred) {
  const out = [];
  walk(root, n => { if (pred(n)) out.push(n); });
  return out;
}

const settle = () => new Promise(resolve => setImmediate(resolve));

afterEach(() => {
  delete globalThis.__fakeBody;
  delete globalThis.document;
  delete globalThis.window;
});

// 1. Exact 08-cars.md eligibility, threshold toggle & stale/unknown separation.

test('cars 01: evaluateFleetWindow matches 08-cars.md proof fixture (1 eligible, 2 excluded, 1 unknown, 25% share, gap -1)', () => {
  const proof = evaluateFleetWindow([
    { Vehicle: 'EV-101', Depot: 'Central', Charge: 60, State: 'Parked', Pickups: 2 },
    { Vehicle: 'EV-102', Depot: 'Central', Charge: 90, State: 'Stale', Pickups: 2 },
    { Vehicle: 'EV-103', Depot: 'Central', Charge: 85, State: 'Reserved', Pickups: 2 },
    { Vehicle: 'EV-104', Depot: 'Central', Charge: 70, State: 'Charging', Pickups: 2 },
  ], 60);
  assert.equal(proof.eligible, 1);
  assert.equal(proof.excluded, 2);
  assert.equal(proof.unknown, 1);
  assert.equal(proof.demand, 2);
  assert.equal(proof.gap, -1);
  assert.equal(proof.sharePct, 25);
});

test('cars 02: a fresh unreserved 70% parked car qualifies at 60% baseline and is excluded as low_charge at 80%', () => {
  const fleet = [{ Vehicle: 'EV-202', Depot: 'Airport', Charge: 70, State: 'Parked', Pickups: 1 }];
  const at60 = evaluateFleetWindow(fleet, 60);
  assert.equal(at60.eligible, 1);
  assert.equal(at60.gap, 0);
  assert.equal(at60.items[0].bucket, 'ready');

  const at80 = evaluateFleetWindow(fleet, 80);
  assert.equal(at80.eligible, 0);
  assert.equal(at80.excluded, 1);
  assert.equal(at80.gap, -1);
  assert.equal(at80.items[0].bucket, 'low_charge');
});

test('cars 03: stale or silent vehicles never count as eligible or display 0% charge', () => {
  const fleet = [
    { Vehicle: 'EV-102', Depot: 'Central', Charge: 90, State: 'Stale', Pickups: 1 },
    { Vehicle: 'Car07', Depot: 'Airport', Charge: 82, State: 'Silent', Pickups: 1 },
  ];
  const res = evaluateFleetWindow(fleet, 60);
  assert.equal(res.eligible, 0);
  assert.equal(res.unknown, 2);
  assert.equal(res.items[0].displayCharge, null);
  assert.equal(res.items[1].displayCharge, null);
});

// 2. Payload & live stream validation boundaries + real Python generator integration.

test('cars 04: validateCarPayload accepts sampleData[08] + real Python depth_08 Decision and rejects malformed or XSS rows', () => {
  const pyScript = [
    'import json, sys',
    `sys.path.insert(0, ${JSON.stringify(path.join(ROOT_DIR, 'fabric', 'generators'))})`,
    'import depth_08',
    'cols = ["ordinal", "period", "segment", "entity", "metric", "unit", "baseline", "scenario", "evidence", "sourcekey"]',
    'rows = [dict(zip(cols, r)) for r in depth_08.generate()["decision"][1]]',
    'print(json.dumps(rows))',
  ].join('\n');
  const realDecision = JSON.parse(execFileSync('python', ['-c', pyScript], { encoding: 'utf8' }).trim());
  const realOk = validateCarPayload({ vehicles: validPayload(false).vehicles, decision: realDecision });
  assert.equal(realOk.decision.length, 90);

  const ok = validateCarPayload(validPayload(true));
  assert.equal(ok.vehicles.length, 16);
  assert.equal(ok.decision.length, 90);

  const withoutDecision = validateCarPayload(validPayload(false));
  assert.equal(withoutDecision.decision, null);

  const outOfBoundsCharge = validPayload(false);
  outOfBoundsCharge.vehicles[0].Charge = 105;
  assert.throws(() => validateCarPayload(outOfBoundsCharge), /Charge/);

  const xssDecision = validPayload(true);
  xssDecision.decision[0].evidence = '<script>alert(1)</script>';
  assert.throws(() => validateCarPayload(xssDecision), /evidence/);
});

test('cars 05: validateCarStream accepts 24-row F08_Emitter frames (including stale Car05 & silent Car07) and rejects bad inputs', () => {
  const ok = validateCarStream(streamFrame(10));
  assert.equal(ok.rows.length, 24);

  assert.throws(() => validateCarStream(streamFrame(10, 'plant')), /cars/);

  const badSoc = streamFrame(5);
  badSoc.rows[0].Value = 104;
  assert.throws(() => validateCarStream(badSoc), /battery_pct/);

  const badStateCode = streamFrame(5);
  badStateCode.rows.find(r => r.Metric === 'state' && r.State === 'live').Value = 9;
  assert.throws(() => validateCarStream(badStateCode), /state/);

  const nonNullUnknown = streamFrame(6);
  nonNullUnknown.rows.find(r => r.State === 'unknown').Value = 50;
  assert.throws(() => validateCarStream(nonNullUnknown), /null/);
});

test('cars 06: Python signals_model.py (domain=cars) wave 1 and wave 10 projections pass validateCarStream', () => {
  const py = [
    'import json, sys',
    'sys.path.insert(0, "fabric/streaming")',
    'import signals_model as sm',
    'rows, facts = sm.build("S20261222T0900Z", 10, 20, "cars")',
    'waves = list(sm.waves_of(rows, facts))',
    'def latest(upto):',
    '  seen = {}',
    '  flat = [r for w in waves[:upto] for r in w]',
    '  dedup = {}',
    '  for r in flat: dedup.setdefault(r["EventId"], r)',
    '  vals = list(dedup.values())',
    '  end_ms = max(sm.start_of("S20261222T0900Z").timestamp() * 1000, 0)',
    '  from datetime import datetime',
    '  ts = lambda s: int(datetime.strptime(s, "%Y-%m-%dT%H:%M:%S.000Z").timestamp())',
    '  end_s = max(ts(r["EventTime"]) for r in vals)',
    '  by_pair = {}',
    '  counts = {}',
    '  for r in vals:',
    '    k = (r["EntityId"], r["Metric"])',
    '    counts[k] = counts.get(k, 0) + 1',
    '    if k not in by_pair or ts(r["EventTime"]) >= ts(by_pair[k]["EventTime"]): by_pair[k] = r',
    '  out = []',
    '  for k in sorted(by_pair):',
    '    r = by_pair[k]',
    '    sec = end_s - ts(r["EventTime"])',
    '    st = "silent" if sec > 60 else ("unknown" if r["Value"] is None else "live")',
    '    out.append(dict(EntityId=r["EntityId"], Metric=r["Metric"], Value=r["Value"], Unit=r["Unit"], Quality=r["Quality"], LastSeen=r["EventTime"], Events=counts[k], SilentSec=sec, State=st))',
    '  return dict(runId="S20261222T0900Z", domain="cars", wave=upto, rows=out)',
    'print(json.dumps([latest(1), latest(10)]))',
  ].join('\n');
  const raw = execFileSync('python', ['-c', py], { cwd: ROOT_DIR, encoding: 'utf8' });
  const [w1, w10] = JSON.parse(raw);
  assert.equal(validateCarStream(w1).rows.length, 24);
  const v10 = validateCarStream(w10);
  assert.ok(v10.rows.some(r => r.EntityId === 'Car05' && r.State === 'unknown' && r.Quality === 'stale'));
  assert.ok(v10.rows.some(r => r.EntityId === 'Car07' && r.State === 'silent' && r.SilentSec > 60));
});

// 3. Mounted 3D EV Depot Twin UI, camera rig, threshold/depot filters, replay & live stream pause buffer.

test('cars 07: mountCarFleet renders 8 3D depot bays, camera toolbar, ontology inspector, threshold toggle and depot scopes', async () => {
  const body = installDom({ reducedMotion: true });
  const host = new FakeNode('div');
  body.append(host);

  const controller = new AbortController();
  const twin = mountCarFleet(host, {
    signal: controller.signal,
    loadFleet: async () => validPayload(true),
  });
  await settle();

  const bays = findAll(host, n => n.tag === 'g' && n.classList.contains('cf-bay'));
  assert.equal(bays.length, 8, 'expected 8 3D EV charging stalls across Central and Airport canopies');

  const camBar = findAll(host, n => n.classList.contains('cf-cam-bar'));
  assert.equal(camBar.length, 1, 'expected 3D viewport camera toolbar');

  // Default: All depots, 09:00 CET, 60% threshold -> Eligible 3/8, Open pickups 4, Gap -1, Unknown 1 (EV-102).
  assert.match(host.textContent, /3\s*\/\s*8/);
  assert.match(host.textContent, /−1|-1/);

  // Scope to Central -> Eligible 1/4, Open pickups 2, Gap -1, Unknown 1.
  const centralBtn = findAll(host, n => n.tag === 'button' && n.dataset.depot === 'Central')[0];
  assert.ok(centralBtn, 'expected Central depot scope button');
  centralBtn.click();
  assert.match(host.textContent, /1\s*\/\s*4/);

  // Switch threshold to 80% -> EV-101 (60%) drops out of Ready -> Eligible 0/4, Gap -2.
  const btn80 = findAll(host, n => n.tag === 'button' && n.dataset.threshold === '80')[0];
  assert.ok(btn80, 'expected 80% SoC threshold button');
  btn80.click();
  assert.match(host.textContent, /0\s*\/\s*4/);
  assert.match(host.textContent, /−2|-2/);

  // Step replay slider to 10:00 CET and reset threshold to 60% -> Central EV-101 (60%), EV-102 (75%), EV-104 (68%) are all Ready (3/4, Pickups 3, Gap 0).
  const btn60 = findAll(host, n => n.tag === 'button' && n.dataset.threshold === '60')[0];
  btn60.click();
  const slider = findAll(host, n => n.tag === 'input' && n.type === 'range')[0];
  assert.ok(slider, 'expected replay hour range slider');
  slider.value = '1';
  slider.trigger('input');
  assert.match(host.textContent, /3\s*\/\s*4/);
  assert.match(host.textContent, /10:00 CET/);

  // 3D camera orbit preset & zoom update SVG coordinates cleanly.
  const polyBefore = findAll(host, n => n.tag === 'polygon' && typeof n.attrs.points === 'string')[0].attrs.points;
  const isoBtn = findAll(host, n => n.tag === 'button' && n.textContent === 'Orbit 3D')[0];
  assert.ok(isoBtn, 'expected Orbit 3D camera preset button');
  isoBtn.click();
  const polyAfter = findAll(host, n => n.tag === 'polygon' && typeof n.attrs.points === 'string')[0].attrs.points;
  assert.notEqual(polyBefore, polyAfter, '3D camera orbit must reproject depot polygon coordinates');

  // Keyboard navigation selects bays and steps replay hours.
  const section = findAll(host, n => n.classList.contains('cf-root'))[0];
  section.trigger('keydown', { key: 'ArrowDown' });
  section.trigger('keydown', { key: 'ArrowLeft' });
  assert.match(host.textContent, /09:00 CET/);

  assert.ok(CAR_ONTOLOGY.depots.length === 2);
  assert.equal(resolveCarOntologyNode('EV-102').bayCode, 'B02');

  controller.abort();
  assert.ok(twin && typeof twin.onFrame === 'function' && typeof twin.onStatus === 'function');
});

test('cars 08: live stream mode renders Car01..Car08, flags stale Car05 & silent Car07 as Unknown, and buffers waves while paused', async () => {
  const body = installDom({ reducedMotion: true });
  const host = new FakeNode('div');
  body.append(host);

  const twin = mountCarFleet(host, {
    signal: new AbortController().signal,
    loadFleet: async () => validPayload(false),
  });
  await settle();

  twin.onFrame(streamFrame(4));
  twin.onStatus('S20261222T0900Z · Eventhouse wave 4/10');
  assert.match(host.textContent, /Wave 4\/10/i);
  assert.match(host.textContent, /Car05/);

  // Pause viewport, push wave 10 (where Car07 goes silent), confirm buffered until Resume viewport!
  const pauseBtn = findAll(host, n => n.tag === 'button' && /Pause viewport/i.test(n.textContent))[0];
  assert.ok(pauseBtn, 'expected Pause viewport button in live stream mode');
  pauseBtn.click();

  twin.onFrame(streamFrame(10));
  assert.match(host.textContent, /1 wave buffered/i);
  assert.match(host.textContent, /Wave 4\/10/i);

  pauseBtn.click(); // Resume viewport
  assert.match(host.textContent, /Wave 10\/10/i);
  const silentBays = findAll(host, n => n.tag === 'g' && n.classList.contains('cf-bay') && n.classList.contains('is-unknown'));
  assert.ok(silentBays.length >= 2, 'both stale Car05 and silent Car07 must carry is-unknown class');
});

test('cars 09: car-fleet.mjs, gallery.css (.cf-*) and art.mjs contain zero raw hex/rgb/hsl colors and no innerHTML sinks', () => {
  const js = readFileSync(CAR_SRC_PATH, 'utf8');
  const css = readFileSync(GALLERY_CSS_PATH, 'utf8');
  const art = readFileSync(ART_SRC_PATH, 'utf8');

  assert.doesNotMatch(js, /#[0-9a-fA-F]{3,8}\b|rgba?\s*\(|hsla?\s*\(/);
  assert.doesNotMatch(js, /\.innerHTML\b|insertAdjacentHTML/);
  const cfCss = css.slice(css.indexOf('/* D51 Car Fleet'));
  assert.ok(cfCss.length > 100, 'expected D51 Car Fleet CSS section in gallery.css');
  assert.doesNotMatch(cfCss, /#[0-9a-fA-F]{3,8}\b|rgba?\s*\(|hsla?\s*\(/);
  assert.doesNotMatch(art, /#[0-9a-fA-F]{3,8}\b|rgba?\s*\(|hsla?\s*\(/);
});
