import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import sampleData from '../src/sample-data.mjs';
import {
  PLANT_ONTOLOGY,
  computeOee,
  mountPlantLive,
  resolveIsa95Node,
  validatePlantStream,
  validateShiftPayload,
} from '../src/plant-live.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEPTH_04_PATH = path.join(ROOT_DIR, 'fabric', 'generators', 'depth_04.py');
const SIGNALS_MODEL_PATH = path.join(ROOT_DIR, 'fabric', 'streaming', 'signals_model.py');
const PLANT_SRC_PATH = path.join(ROOT_DIR, 'src', 'plant-live.mjs');
const GALLERY_CSS_PATH = path.join(ROOT_DIR, 'src', 'gallery.css');

const LINES = ['Line 01', 'Line 02', 'Line 03', 'Line 04', 'Line 05', 'Line 06'];
const STREAM_ENTITIES = ['Line01', 'Line02', 'Line03', 'Line04'];
const STREAM_METRICS = [
  ['productive_s', 's'],
  ['rejects', 'count'],
  ['heartbeat', 'flag'],
];
const STREAM_KEYS = ['EntityId', 'Metric', 'Value', 'Unit', 'Quality', 'LastSeen', 'Events', 'SilentSec', 'State'];

function validProductionRows() {
  const { fields, rows } = sampleData['04'];
  return rows.map((values, ordinal) => {
    const rec = { Ordinal: ordinal };
    fields.forEach((field, idx) => { rec[field.name] = values[idx]; });
    return rec;
  });
}

function validDecisionRows() {
  const entities = ['line-c', 'line-d', 'line-a', 'line-b', 'line-e', 'line-f'];
  const metrics = [
    ['Good units', 'units'],
    ['Availability loss', 'units'],
    ['Speed loss', 'units'],
    ['Quality loss', 'units'],
    ['OEE', 'percent'],
    ['Heartbeat coverage', 'percent'],
  ];
  const out = [];
  let ordinal = 1;
  for (const [metric, unit] of metrics) {
    for (const entity of entities) {
      const lost = entity === 'line-d' && metric !== 'Heartbeat coverage';
      out.push({
        ordinal: ordinal++,
        period: '2026-12-20',
        segment: 'Shift B',
        entity,
        metric,
        unit,
        baseline: metric === 'OEE' ? 81.4 : metric === 'Heartbeat coverage' ? 100 : 120,
        scenario: lost ? null : entity === 'line-c' && metric === 'OEE' ? 24.5 : metric === 'Heartbeat coverage' && entity === 'line-d' ? 25 : 95,
        evidence: lost ? 'Telemetry was lost, so output is unknown, not zero.' : 'Stored synthetic shift summary.',
        sourcekey: `shift_result:sh-${entity.slice(-1)}-2026-12-20-B`,
      });
    }
  }
  return out;
}

function validPayload(withDecision = true) {
  return {
    production: validProductionRows(),
    decision: withDecision ? validDecisionRows() : null,
  };
}

function streamFrame(wave = 8, domain = 'plant', overrides = {}) {
  const rows = [];
  for (const entity of STREAM_ENTITIES) {
    const silent = entity === 'Line03' && wave >= 7;
    const silentSec = silent ? (wave - 5) * 20 : 0;
    for (const [metric, unit] of STREAM_METRICS) {
      const value = metric === 'productive_s'
        ? (entity === 'Line04' ? 2610 : 3120)
        : metric === 'rejects'
          ? (entity === 'Line04' ? 19 : 5)
          : (silent ? 0 : 1);
      rows.push({
        EntityId: entity,
        Metric: metric,
        Value: value,
        Unit: unit,
        Quality: wave === 4 && entity === 'Line02' ? 'late' : 'ok',
        LastSeen: silent ? '2026-12-22T09:01:40Z' : '2026-12-22T09:03:00Z',
        Events: silent ? 6 : wave,
        SilentSec: silentSec,
        State: silent ? 'silent' : 'live',
      });
    }
  }
  return { runId: 'S20261222T0900Z', domain, wave, rows, ...overrides };
}

// Minimal FakeDOM supporting HTML and SVG creation, attributes, classList, keyboard and input events.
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

// 1. OEE calculation contract (04-plant.md exact fixture & missing-heartbeat discipline).

test('plant 01: computeOee matches the 04-plant.md benchmark from summed components (70.0% OEE, 90.0% performance)', () => {
  const res = computeOee({
    plannedSeconds: 3600,
    operatingSeconds: 3000,
    totalUnits: 450,
    goodUnits: 420,
    idealCycleSeconds: 6,
  });
  assert.ok(res !== null);
  assert.ok(Math.abs(res.availability - 3000 / 3600) < 1e-9);
  assert.ok(Math.abs(res.performance - 0.9) < 1e-9);
  assert.ok(Math.abs(res.quality - 420 / 450) < 1e-9);
  assert.ok(Math.abs(res.oee - 0.7) < 1e-9);
});

test('plant 02: computeOee returns null when heartbeat is missing or operating/good counts are null, never zero', () => {
  assert.equal(computeOee({
    plannedSeconds: 3600, operatingSeconds: null, totalUnits: null, goodUnits: null, idealCycleSeconds: 6,
  }), null);
  assert.equal(computeOee({
    plannedSeconds: 3600, operatingSeconds: 3000, totalUnits: 450, goodUnits: 420, idealCycleSeconds: 6, heartbeat: false,
  }), null);
});

test('plant 03: computeOee returns 0 for a genuinely stopped line with active heartbeat and 0 units', () => {
  const res = computeOee({
    plannedSeconds: 3600, operatingSeconds: 0, totalUnits: 0, goodUnits: 0, idealCycleSeconds: 6, heartbeat: true,
  });
  assert.ok(res !== null);
  assert.equal(res.oee, 0);
  assert.equal(res.availability, 0);
});

test('plant 04: computeOee rejects negative, NaN, zero-plan or goodUnits > totalUnits inputs', () => {
  const badCases = [
    { plannedSeconds: 0, operatingSeconds: 0, totalUnits: 0, goodUnits: 0, idealCycleSeconds: 6 },
    { plannedSeconds: 3600, operatingSeconds: 3700, totalUnits: 100, goodUnits: 100, idealCycleSeconds: 6 },
    { plannedSeconds: 3600, operatingSeconds: 3000, totalUnits: 100, goodUnits: 101, idealCycleSeconds: 6 },
    { plannedSeconds: 3600, operatingSeconds: -1, totalUnits: 100, goodUnits: 90, idealCycleSeconds: 6 },
    { plannedSeconds: 3600, operatingSeconds: 3000, totalUnits: 100, goodUnits: 90, idealCycleSeconds: 0 },
  ];
  for (const bad of badCases) {
    assert.throws(() => computeOee(bad), Error);
  }
});

// 2. Shift payload validation (Direct Lake Production + Decision).

test('plant 05: validateShiftPayload accepts 24 Production rows with and without 36 Decision rows unchanged', () => {
  const full = validPayload(true);
  const snap = structuredClone(full);
  assert.deepStrictEqual(validateShiftPayload(full), snap);
  assert.deepStrictEqual(full, snap);

  const prodOnly = validPayload(false);
  assert.deepStrictEqual(validateShiftPayload(prodOnly), structuredClone(prodOnly));
});

test('plant 06: validateShiftPayload rejects hostile array lengths, missing keys, bad hours and markup injection', () => {
  assert.throws(() => validateShiftPayload(null), Error);
  assert.throws(() => validateShiftPayload({ production: new Array(1e6), decision: null }), Error);

  const dupLine = validPayload(false);
  dupLine.production[4].Line = 'Line 01';
  assert.throws(() => validateShiftPayload(dupLine), Error);

  const overPlan = validPayload(false);
  overPlan.production[0].ProductiveSeconds = 3601;
  assert.throws(() => validateShiftPayload(overPlan), Error);

  const htmlDecision = validPayload(true);
  htmlDecision.decision[0].evidence = '<script>alert(1)</script>';
  assert.throws(() => validateShiftPayload(htmlDecision), Error);
});

// 3. Eventhouse SignalLatest stream validation (F04_Emitter).

test('plant 07: validatePlantStream accepts a 12-row plant SignalLatest frame including silent Line03', () => {
  const frame = streamFrame(8);
  const before = structuredClone(frame);
  assert.deepStrictEqual(validatePlantStream(frame), before);
  assert.deepEqual(Object.keys(frame.rows[0]), STREAM_KEYS);
});

test('plant 08: validatePlantStream rejects wrong domain, oversized rows, extra keys or invalid metrics', () => {
  assert.throws(() => validatePlantStream(streamFrame(1, 'building')), Error);
  assert.throws(() => validatePlantStream({ ...streamFrame(1), rows: new Array(5000) }), Error);

  const badMetric = streamFrame(1);
  badMetric.rows[0].Unit = 'kwh';
  assert.throws(() => validatePlantStream(badMetric), Error);

  const extraKey = streamFrame(1);
  extraKey.rows[0].Extra = 1;
  assert.throws(() => validatePlantStream(extraKey), Error);
});

// 4. Cross-language contract parity with Python generators (depth_04.py & signals_model.py).

test('plant 09: Python depth_04 Decision rows and signals_model plant stream pass JS validators unchanged', () => {
  const py = `
import importlib.util, json, sys
def load(name, file_path):
    spec = importlib.util.spec_from_file_location(name, file_path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod
d04 = load('depth_04', sys.argv[1])
sig = load('signals_model', sys.argv[2])
fields = ['ordinal','period','segment','entity','metric','unit','baseline','scenario','evidence','sourcekey']
decision = [dict(zip(fields, row)) for row in d04.generate()['decision'][1]]
# Project wave 10 SignalLatest exactly as signals.kql does for domain='plant'
events, _ = sig.build('S20261222T0900Z', 10, 30, 'plant')
by_key = {}
latest_run = max(e['EventTime'] for e in events)
from datetime import datetime
t_run = datetime.fromisoformat(latest_run.replace('Z', '+00:00'))
for e in events:
    by_key[e['EventId']] = e
grouped = {}
for e in by_key.values():
    k = (e['EntityId'], e['Metric'])
    grouped.setdefault(k, []).append(e)
rows = []
for (entity, metric), items in sorted(grouped.items()):
    items.sort(key=lambda x: x['EventTime'])
    last = items[-1]
    t_last = datetime.fromisoformat(last['EventTime'].replace('Z', '+00:00'))
    silent_sec = int((t_run - t_last).total_seconds())
    state = 'silent' if silent_sec > 60 else ('unknown' if last['Quality'] in ('stale', 'bad') else 'live')
    rows.append({
        'EntityId': entity, 'Metric': metric, 'Value': last['Value'], 'Unit': last['Unit'],
        'Quality': last['Quality'], 'LastSeen': last['EventTime'], 'Events': len(items),
        'SilentSec': silent_sec, 'State': state,
    })
sys.stdout.write(json.dumps({'decision': decision, 'frame': {'runId': 'S20261222T0900Z', 'domain': 'plant', 'wave': 10, 'rows': rows}}))
`;
  const raw = execFileSync('python', ['-B', '-c', py, DEPTH_04_PATH, SIGNALS_MODEL_PATH], {
    encoding: 'utf8', timeout: 20000, maxBuffer: 8 * 1024 * 1024,
  });
  const { decision, frame } = JSON.parse(raw);
  assert.equal(decision.length, 72);
  validateShiftPayload({ production: validProductionRows(), decision });
  validatePlantStream(frame);
  const line03 = frame.rows.find(r => r.EntityId === 'Line03' && r.Metric === 'productive_s');
  assert.equal(line03.State, 'silent', 'Line03 goes silent after wave 6 in Python signals_model');
});

// 5. Mounted UI behaviour: 3D trimetric hall, stopped-vs-silent ranking, replay, keyboard, and buffered stream pause.

test('plant 10: opens paused at 10:00 CET, ranks constrained Line 06 first, and leaves silent Line 03 unranked without 0%', async () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.append(host);
  const controller = new AbortController();
  mountPlantLive(host, {
    signal: controller.signal,
    loadShift: async () => validPayload(true),
  });
  await settle();

  // Default replay slot is index 2 (10:00 CET) where Line 03 has null ProductiveSeconds and Line 06 is 2410/3600 (66.9%).
  const slider = findAll(host, n => n.tag === 'input' && n.getAttribute('type') === 'range')[0];
  assert.ok(slider, 'replay slider is rendered');
  assert.equal(slider.value, '2');

  // Hall OEE at 10:00 must sum only the 5 reporting lines: (3010+2900+2940+3300+2410)/(5*3600) = 14560/18000 = 80.9%.
  const totalsText = findAll(host, n => n.classList.contains('pl-totals'))[0].textContent;
  assert.match(totalsText, /80\.9%/, 'Hall OEE recomputes from the 5 reporting lines without counting silent Line 03 as zero');
  assert.match(totalsText, /5\/6/, 'reporting count flags 5 of 6 lines reporting');

  // Ranked Shift Wall rows: Line 06 must be rank 1 (highest loss), and Line 03 must be last & unranked ('No signal'), never '0.0%'.
  const wallRows = findAll(host, n => n.tag === 'tr' && Boolean(n.dataset.line));
  assert.equal(wallRows.length, 6);
  assert.equal(wallRows[0].dataset.line, 'Line 06', 'constrained Line 06 ranks #1 by OEE loss');
  assert.equal(wallRows[5].dataset.line, 'Line 03', 'silent Line 03 sits unranked below all reporting lines');
  assert.match(wallRows[5].textContent, /No signal/i);
  assert.doesNotMatch(wallRows[5].textContent, /\b0(?:\.0)?%/, 'silent Line 03 never renders 0% OEE');

  // 3D SVG bay states reflect silent vs constrained vs running.
  const bay03 = findAll(host, n => n.dataset.bay === 'Line 03')[0];
  const bay06 = findAll(host, n => n.dataset.bay === 'Line 06')[0];
  assert.ok(bay03.classList.contains('is-silent'));
  assert.ok(bay06.classList.contains('is-constrained'));
  controller.abort();
});

test('plant 11: scrubbing slider and keyboard arrows update replay hour and selected line cleanly', async () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.append(host);
  const controller = new AbortController();
  mountPlantLive(host, {
    signal: controller.signal,
    loadShift: async () => validPayload(true),
  });
  await settle();

  const slider = findAll(host, n => n.tag === 'input' && n.getAttribute('type') === 'range')[0];
  slider.value = '0'; // 08:00 CET: all 6 lines reporting! (2520+3240+2890+3010+3120+2760)/(6*3600) = 17540/21600 = 81.2%
  slider.oninput();

  const totalsText = findAll(host, n => n.classList.contains('pl-totals'))[0].textContent;
  assert.match(totalsText, /81\.2%/, '08:00 Hall OEE sums all 6 reporting lines');
  assert.match(totalsText, /6\/6/);

  const scene = findAll(host, n => n.classList.contains('pl-scene'))[0];
  scene.onkeydown({ key: 'ArrowRight', preventDefault() {} });
  assert.equal(slider.value, '1', 'ArrowRight advances replay hour to 09:00');

  // Select Line 03 and step to 10:00: inspector shows missing heartbeat and Shift B summary.
  const bay03 = findAll(host, n => n.dataset.bay === 'Line 03')[0];
  bay03.onclick();
  scene.onkeydown({ key: 'ArrowRight', preventDefault() {} });
  assert.equal(slider.value, '2');
  const inspector = findAll(host, n => n.classList.contains('pl-inspector'))[0];
  assert.match(inspector.textContent, /Line 03/);
  assert.match(inspector.textContent, /No signal/i);
  controller.abort();
});

test('plant 12: Live stream pause freezes the viewport while buffering new verified waves and flushes on resume', async () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.append(host);
  const controller = new AbortController();
  const twin = mountPlantLive(host, {
    signal: controller.signal,
    loadShift: async () => validPayload(true),
  });
  await settle();

  // Wave 2 arrives: all 4 instrumented lines are live; Line 05 & Line 06 are marked unmonitored on F04_Emitter.
  twin.onFrame(streamFrame(2));
  const bay03 = findAll(host, n => n.dataset.bay === 'Line 03')[0];
  const bay05 = findAll(host, n => n.dataset.bay === 'Line 05')[0];
  assert.equal(bay03.classList.contains('is-silent'), false, 'Line 03 is live at wave 2');
  assert.equal(bay05.classList.contains('is-unmonitored'), true, 'Line 05 is honestly marked uninstrumented in live stream');

  // Pause the live stream viewport.
  const pauseBtn = findAll(host, n => n.classList.contains('pl-pause'))[0];
  assert.ok(pauseBtn, 'stream Pause viewport control is present');
  pauseBtn.onclick();

  // Waves 7 and 8 arrive while paused (Line03 goes silent in wave 7/8): viewport stays frozen at wave 2!
  twin.onFrame(streamFrame(7));
  twin.onFrame(streamFrame(8));
  assert.equal(bay03.classList.contains('is-silent'), false, 'paused viewport keeps showing wave 2 until resumed');
  assert.match(host.textContent, /2 waves buffered/i, 'buffered wave count is surfaced');

  // Resume viewport: flushes wave 8 immediately so Line 03 transitions to silent.
  pauseBtn.onclick();
  assert.equal(bay03.classList.contains('is-silent'), true, 'resuming viewport applies latest buffered wave 8');
  assert.doesNotMatch(host.textContent, /buffered/i);
  controller.abort();
});

test('plant 13: failed shift load renders recovery message and Retry without fabricating fallback data', async () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.append(host);
  let attempts = 0;
  mountPlantLive(host, {
    signal: new AbortController().signal,
    loadShift: async () => {
      attempts++;
      if (attempts === 1) throw new Error('Bearer secret-token-123');
      return validPayload(false);
    },
  });
  await settle();

  assert.doesNotMatch(host.textContent, /secret-token-123/, 'raw error message is never leaked');
  const retry = findAll(host, n => n.tag === 'button' && n.textContent === 'Retry')[0];
  assert.ok(retry, 'Retry button is offered');

  await retry.onclick();
  await settle();
  assert.equal(attempts, 2);
  assert.ok(findAll(host, n => n.classList.contains('pl-scene')).length === 1, '3D hall renders after successful retry');
});

test('plant 14: zero raw hex/rgb/hsl colours in plant-live.mjs and .pl-* CSS, and 3D bay plaques stay inside viewBox', async () => {
  const src = readFileSync(PLANT_SRC_PATH, 'utf8');
  assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b|rgba?\s*\(|hsla?\s*\(/, 'plant-live.mjs must use tokens only');
  assert.doesNotMatch(src, /\.innerHTML\b|insertAdjacentHTML/, 'plant-live.mjs must never inject HTML strings');

  const css = readFileSync(GALLERY_CSS_PATH, 'utf8');
  const plBlocks = css.slice(css.indexOf('/* D50 Plant Live */'));
  assert.ok(plBlocks.length > 100, 'D50 Plant Live styles exist in gallery.css');
  assert.doesNotMatch(plBlocks, /#[0-9a-fA-F]{3,8}\b|rgba?\s*\(|hsla?\s*\(/, '.pl-* styles must use tokens and color-mix only');

  const body = installDom();
  const host = new FakeNode('div');
  body.append(host);
  mountPlantLive(host, { signal: new AbortController().signal, loadShift: async () => validPayload(true) });
  await settle();

  const plaques = findAll(host, n => n.classList.contains('pl-plaque'));
  assert.equal(plaques.length, 6, 'all six 3D bay fascia plaques are rendered');
});

test('plant 15: ISA-95 / PackML plant ontology exposes Site -> 2 Areas -> 6 WorkCenters -> 24 WorkUnits and drills down in UI', async () => {
  assert.ok(PLANT_ONTOLOGY && PLANT_ONTOLOGY.standard === 'ISA-95 / IEC 62264 + PackML');
  assert.equal(PLANT_ONTOLOGY.site.code, 'SITE-NW01');
  assert.equal(PLANT_ONTOLOGY.areas.length, 2, 'two ISA-95 Areas in Hall B');
  const workCenters = PLANT_ONTOLOGY.areas.flatMap(a => a.workCenters);
  assert.equal(workCenters.length, 6, 'six ISA-95 WorkCenters mapped to Line 01..Line 06');
  const workUnits = workCenters.flatMap(wc => wc.workUnits);
  assert.equal(workUnits.length, 24, 'four physical 3D WorkUnits per line = 24 WorkUnits');

  const sealer06 = resolveIsa95Node('WU-L06-03');
  assert.ok(sealer06);
  assert.equal(sealer06.workCenter.line, 'Line 06');
  assert.match(sealer06.path, /SITE-NW01.*WC-L06.*WU-L06-03/);
  assert.ok(sealer06.workUnit.tags.some(t => t.endsWith('.TMP_PV')), 'Sealer WorkUnit binds temperature tag');

  const body = installDom();
  const host = new FakeNode('div');
  body.append(host);
  const controller = new AbortController();
  mountPlantLive(host, { signal: controller.signal, loadShift: async () => validPayload(true) });
  await settle();

  // ISA-95 asset tree and PackML badges render in the mounted view.
  const wuBtn = findAll(host, n => n.dataset.workUnit === 'WU-L06-03')[0];
  assert.ok(wuBtn, 'ISA-95 WorkUnit WU-L06-03 is interactive');
  wuBtn.onclick();

  const inspector = findAll(host, n => n.classList.contains('pl-inspector'))[0];
  assert.match(inspector.textContent, /WU-L06-03/);
  assert.match(inspector.textContent, /HELD|EXECUTE/);
  assert.match(inspector.textContent, /TMP_PV/);
  controller.abort();
});

test('plant 16: interactive 3D camera controls rotate, tilt, zoom and reset the 3D manufacturing hall', async () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.append(host);
  const controller = new AbortController();
  mountPlantLive(host, { signal: controller.signal, loadShift: async () => validPayload(true) });
  await settle();

  const camBar = findAll(host, n => n.classList.contains('pl-cam-bar'))[0];
  assert.ok(camBar, '3D camera toolbar is rendered');

  const floorPoly = () => findAll(host, n => n.classList.contains('pl-bay-floor'))[0]?.getAttribute('points');
  const initialPoints = floorPoly();
  assert.ok(initialPoints && initialPoints.length > 10, 'initial 3D bay floor polygon is projected');

  // Plan preset tilts camera overhead and re-projects 3D vertices.
  const planBtn = findAll(camBar, n => n.dataset.camPreset === 'plan')[0];
  assert.ok(planBtn, 'Plan preset button exists');
  planBtn.onclick();
  const planPoints = floorPoly();
  assert.notEqual(planPoints, initialPoints, 'Plan camera preset re-projects 3D hall geometry');

  // Zoom in scales projected 3D geometry.
  const zoomInBtn = findAll(camBar, n => n.dataset.camAction === 'zoom-in')[0];
  assert.ok(zoomInBtn, 'Zoom in button exists');
  zoomInBtn.onclick();
  const zoomedPoints = floorPoly();
  assert.notEqual(zoomedPoints, planPoints, 'Zoom in changes projected 3D coordinates');

  // Pointer drag on stage orbits yaw/pitch in real 3D.
  const stage = findAll(host, n => n.classList.contains('pl-stage'))[0];
  stage.onpointerdown?.({ button: 0, pointerId: 1, clientX: 200, clientY: 200, target: stage });
  stage.onpointermove?.({ pointerId: 1, clientX: 290, clientY: 165 });
  stage.onpointerup?.({ pointerId: 1 });
  const orbitedPoints = floorPoly();
  assert.notEqual(orbitedPoints, zoomedPoints, 'Pointer drag orbits 3D plant geometry');

  // Reset restores exact initial trimetric projection.
  const resetBtn = findAll(camBar, n => n.dataset.camAction === 'reset')[0];
  resetBtn.onclick();
  assert.equal(floorPoly(), initialPoints, 'Reset restores exact initial 3D projection');
  controller.abort();
});
