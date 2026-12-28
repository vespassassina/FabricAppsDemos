import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { after, test } from 'node:test';
import { mountBuildingTwin, validateDay, validateStream } from '../src/building-twin.mjs';

const MODEL_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fabric', 'streaming', 'signals_model.py');

// D47 Building contract. validateDay(day) returns the same day unchanged or throws an Error.
// Day: domain 'building', day '2026-12-16', offset '+01:00', intervalMinutes 15, 96 frames.
// Frame: exactly {slot, rooms}; slot 0..95 in order; rooms R101 R102 R103 R201 R202 R203 in order.
// Room: exactly {id, power_kw, heating, occupied, wifi, motion, lights}.
//   power_kw: finite number >= 0. heating, motion, lights: 0 or 1. occupied: 0, 1 or null (unknown).
//   wifi: safe integer >= 0. Caps are checked before iterating so a hostile length does no work.
// mountBuildingTwin(root, {loadDay, signal}) returns exactly {onFrame, onStatus}.
// Values reach the page through textContent, never markup (as in depth-view).

const ROOMS = ['R101', 'R102', 'R103', 'R201', 'R202', 'R203'];
const ROOM_KEYS = ['id', 'power_kw', 'heating', 'occupied', 'wifi', 'motion', 'lights'];

function room(id, slot) {
  const index = ROOMS.indexOf(id);
  const working = slot >= 32 && slot <= 75; // 08:00 to 18:45
  return {
    id,
    power_kw: Number((0.2 + index * 0.1 + (working ? 1.5 : 0)).toFixed(2)),
    heating: slot >= 26 && slot <= 31 ? 1 : 0, // 06:30 to 07:45 preheat
    // The producer's occupancy outage is R202 from slot 40 to 47 (10:00 to 11:45): unknown, not vacant.
    occupied: id === 'R202' && slot >= 40 && slot < 48 ? null : working ? 1 : 0,
    wifi: working ? 12 + index : 0,
    motion: working && slot % 3 === 0 ? 1 : 0,
    lights: working ? 1 : 0,
  };
}

function validDay() {
  return {
    domain: 'building',
    day: '2026-12-16',
    offset: '+01:00',
    intervalMinutes: 15,
    frames: Array.from({ length: 96 }, (_, slot) => ({ slot, rooms: ROOMS.map(id => room(id, slot)) })),
  };
}

function mutate(change) {
  const day = validDay();
  change(day);
  return day;
}

function assertAccepts(day) {
  const before = structuredClone(day);
  const result = validateDay(day);
  assert.deepStrictEqual(result, before, 'a valid day must come back with the same content');
  assert.deepStrictEqual(day, before, 'validation must not mutate its input');
}

function assertRejects(input, why) {
  assert.throws(
    () => validateDay(input),
    error => error instanceof Error && typeof error.message === 'string' && error.message.trim().length > 0,
    `must throw an Error with a message: ${why}`,
  );
}

// The valid shape, and what it must not accept.

test('building 01: a valid 96-frame day is accepted and returned unchanged', () => {
  assertAccepts(validDay());
});

test('building 02: unknown occupancy as null is accepted, not coerced to vacant', () => {
  const day = mutate(d => { d.frames[40].rooms[5].occupied = null; });
  assert.equal(validateDay(day).frames[40].rooms[5].occupied, null);
});

test('building 03: missing, null, array and scalar days are rejected', () => {
  for (const bad of [undefined, null, [], 'day', 42, validDay().frames]) {
    assertRejects(bad, String(bad));
  }
});

test('building 04: wrong domain, date, offset or interval are rejected', () => {
  assertRejects(mutate(d => { d.domain = 'plant'; }), 'domain');
  assertRejects(mutate(d => { d.day = '2026-12-17'; }), 'day');
  assertRejects(mutate(d => { d.offset = '+02:00'; }), 'offset +02:00');
  assertRejects(mutate(d => { d.offset = 'Z'; }), 'offset Z');
  assertRejects(mutate(d => { d.intervalMinutes = 30; }), 'interval 30');
  assertRejects(mutate(d => { d.intervalMinutes = '15'; }), 'interval as text');
});

test('building 05: a missing or extra top-level key is rejected', () => {
  assertRejects(mutate(d => { delete d.offset; }), 'missing offset');
  assertRejects(mutate(d => { d.kwh = 1; }), 'extra key');
});

test('building 06: frame count must be exactly 96', () => {
  assertRejects(mutate(d => { d.frames.pop(); }), '95 frames');
  assertRejects(mutate(d => { d.frames.push({ slot: 96, rooms: validDay().frames[0].rooms }); }), '97 frames');
  assertRejects(mutate(d => { d.frames = []; }), '0 frames');
  assertRejects(mutate(d => { d.frames = { length: 96 }; }), 'frames not an array');
});

test('building 07: a hostile frame count is refused before iterating', () => {
  assertRejects(mutate(d => { d.frames = new Array(1e6); }), 'one million sparse frames');
});

test('building 08: slots must be 0 to 95, unique and in order', () => {
  assertRejects(mutate(d => { [d.frames[0], d.frames[1]] = [d.frames[1], d.frames[0]]; }), 'out of order');
  assertRejects(mutate(d => { d.frames[1].slot = 0; }), 'duplicate slot');
  assertRejects(mutate(d => { d.frames[95].slot = 96; }), 'slot 96');
  assertRejects(mutate(d => { d.frames[0].slot = -1; }), 'slot -1');
  assertRejects(mutate(d => { d.frames[3].slot = '3'; }), 'slot as text');
});

test('building 09: a room list must be the six rooms in contract order', () => {
  assertRejects(mutate(d => { d.frames[7].rooms.pop(); }), 'five rooms');
  assertRejects(mutate(d => { d.frames[7].rooms.push({ ...room('R204', 7) }); }), 'seven rooms');
  assertRejects(mutate(d => { d.frames[7].rooms.reverse(); }), 'reversed order');
  assertRejects(mutate(d => { d.frames[7].rooms[5].id = 'R204'; }), 'unknown room R204');
  assertRejects(mutate(d => { d.frames[7].rooms[0].id = 'r101'; }), 'lower-case id');
  assertRejects(mutate(d => { d.frames[7].rooms[1].id = 'R101'; }), 'duplicate room');
});

test('building 10: a hostile room count is refused before iterating', () => {
  assertRejects(mutate(d => { d.frames[0].rooms = new Array(1000).fill(room('R101', 0)); }), '1000 rooms');
});

test('building 11: room keys are exactly the seven contract keys', () => {
  assertRejects(mutate(d => { delete d.frames[2].rooms[0].wifi; }), 'missing wifi');
  assertRejects(mutate(d => { d.frames[2].rooms[0].kwh = 0.4; }), 'legacy kwh key');
  assertRejects(mutate(d => { d.frames[2].rooms[0].extra = 1; }), 'extra key');
  assertRejects(mutate(d => { d.frames[2].rooms[0] = ['R101']; }), 'room as array');
});

test('building 12: power_kw must be a finite, non-negative number', () => {
  for (const bad of [NaN, Infinity, -Infinity, -0.1, '1.2', null, undefined]) {
    assertRejects(mutate(d => { d.frames[10].rooms[0].power_kw = bad; }), `power_kw ${String(bad)}`);
  }
});

test('building 13: zero power is a reading and is accepted', () => {
  assertAccepts(mutate(d => { d.frames[10].rooms[0].power_kw = 0; }));
});

test('building 14: heating, motion and lights accept only 0 or 1', () => {
  for (const key of ['heating', 'motion', 'lights']) {
    for (const bad of [2, -1, true, '1', 0.5, null]) {
      assertRejects(mutate(d => { d.frames[12].rooms[3][key] = bad; }), `${key} ${String(bad)}`);
    }
  }
});

test('building 15: occupied accepts only 0, 1 or null', () => {
  for (const bad of [2, -1, false, 'null', undefined, NaN]) {
    assertRejects(mutate(d => { d.frames[12].rooms[3].occupied = bad; }), `occupied ${String(bad)}`);
  }
});

test('building 16: wifi must be a safe integer count, not a float or text', () => {
  for (const bad of [-1, 1.5, NaN, '3', null, 2 ** 53]) {
    assertRejects(mutate(d => { d.frames[12].rooms[4].wifi = bad; }), `wifi ${String(bad)}`);
  }
});

test('building 17: the largest safe wifi count is accepted', () => {
  assertAccepts(mutate(d => { d.frames[12].rooms[4].wifi = Number.MAX_SAFE_INTEGER; }));
});

test('building 18: zero wifi is accepted as a reading', () => {
  assertAccepts(mutate(d => { d.frames[12].rooms[4].wifi = 0; }));
});

test('building 19: a rejected day is not mutated', () => {
  const day = mutate(d => { d.frames[12].rooms[3].occupied = 2; });
  const before = structuredClone(day);
  assert.throws(() => validateDay(day), Error);
  assert.deepStrictEqual(day, before);
});

// Mount. The fake root is a plain tree of textContent holders, enough for the boundary.

class FakeNode {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.textContent = '';
  }

  append(...nodes) {
    this.children.push(...nodes);
  }

  appendChild(node) {
    this.children.push(node);
    return node;
  }

  setAttribute() {}

  addEventListener() {}
}

function textOf(node) {
  return [node.textContent, ...node.children.map(child => (typeof child === 'string' ? child : textOf(child)))].join('\n');
}

const flush = () => new Promise(resolve => setImmediate(resolve));

globalThis.document = { createElement: tag => new FakeNode(tag) };
after(() => { delete globalThis.document; });

test('building 20: mount returns exactly the frame and status callbacks', () => {
  const view = mountBuildingTwin(new FakeNode('section'), {
    loadDay: async () => validDay(),
    signal: new AbortController().signal,
  });
  assert.deepStrictEqual(Object.keys(view).sort(), ['onFrame', 'onStatus']);
  assert.equal(typeof view.onFrame, 'function');
  assert.equal(typeof view.onStatus, 'function');
});

test('building 21: status text reaches the page through textContent, not markup', () => {
  const root = new FakeNode('section');
  const view = mountBuildingTwin(root, { loadDay: async () => validDay(), signal: new AbortController().signal });
  const text = 'Stream run S20261219T1100Z, wave 2 of 6 <img src=x>';
  view.onStatus(text);
  assert.ok(textOf(root).includes(text), 'status text must appear literally in the tree');
});

test('building 22: loadDay is called exactly once per mount', async () => {
  let calls = 0;
  mountBuildingTwin(new FakeNode('section'), {
    loadDay: async () => { calls += 1; return validDay(); },
    signal: new AbortController().signal,
  });
  await flush();
  assert.equal(calls, 1);
});

test('building 23: an already aborted mount does not load the day', async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  mountBuildingTwin(new FakeNode('section'), {
    loadDay: async () => { calls += 1; return validDay(); },
    signal: controller.signal,
  });
  await flush();
  assert.equal(calls, 0);
});

// The live stream delivers the Eventhouse projection from emit_signals.py: {runId, domain, wave, rows}.
// Each row carries exactly the STREAM_KEYS tuple, in the column order of the projection query in
// fabric/streaming/emit_building.py: 14 fields, including DeviceId and the room context from building.kql.
// Values are illustrative; the shape is the contract.
const STREAM_KEYS = ['EntityId', 'Metric', 'Value', 'Unit', 'Quality', 'LastSeen', 'Events', 'SilentSec', 'State',
  'DeviceId', 'RoomName', 'Floor', 'AfterHours', 'ExpectedKW'];

// Room context as the Eventhouse tables give it: name, floor, open kW and closed kW from OperatingSchedules.
const CONTEXT_OF = {
  R101: { name: 'Reception', floor: 1, open: 4.5, closed: 0.6 },
  R102: { name: 'Studio', floor: 1, open: 3.5, closed: 0.4 },
  R103: { name: 'Cafe', floor: 1, open: 4.5, closed: 0.6 },
  R201: { name: 'Library', floor: 2, open: 3.5, closed: 0.4 },
  R202: { name: 'Boardroom', floor: 2, open: 2.5, closed: 0.3 },
  R203: { name: 'Workshop', floor: 2, open: 2.5, closed: 0.3 },
};

// Wave 10 of run S20261216T0830Z: events are 20 s apart from 08:30:00, so wave 10 is 08:33:00.
// R202 stops reporting after wave 6 (08:31:40) and is silent by wave 10. R203 power is stale.
// The Units follow the producer: power_kw kW, flags and counts unitless as Python emits them.
const UNIT = { power_kw: 'kW', heating: 'flag', occupied: 'flag', wifi: 'count', motion: 'flag', lights: 'flag' };

function streamFrame(domain = 'building') {
  const rows = [];
  for (const id of ROOMS) {
    const reading = room(id, 34);
    const silent = id === 'R202';
    const metrics = ['power_kw', 'heating', 'occupied', 'wifi', 'motion', 'lights'];
    for (const metric of metrics) {
      const value = reading[metric];
      const stale = id === 'R203' && metric === 'power_kw';
      // Wave 10 is 09:33 in Europe/Brussels on a Wednesday, inside every schedule, so AfterHours is false.
      const context = CONTEXT_OF[id];
      rows.push({
        EntityId: id,
        Metric: metric,
        Value: stale ? null : value,
        Unit: UNIT[metric],
        Quality: stale ? 'stale' : 'ok',
        LastSeen: silent ? '2026-12-16T08:31:40Z' : '2026-12-16T08:33:00Z',
        Events: silent ? 6 : 10,
        SilentSec: silent ? 80 : 0,
        State: silent ? 'silent' : stale ? 'unknown' : 'live',
        DeviceId: `${id}:${metric}`,
        RoomName: context.name,
        Floor: context.floor,
        AfterHours: false,
        ExpectedKW: context.open,
      });
    }
  }
  return { runId: 'S20261216T0830Z', domain, wave: 10, rows };
}

function mountForStream() {
  return mountBuildingTwin(new FakeNode('section'), {
    loadDay: async () => validDay(),
    signal: new AbortController().signal,
  });
}

test('building 24: onFrame accepts a stream frame with the Eventhouse shape', () => {
  const view = mountForStream();
  const frame = streamFrame();
  assert.deepEqual(Object.keys(frame), ['runId', 'domain', 'wave', 'rows']);
  assert.deepEqual(Object.keys(frame.rows[0]), STREAM_KEYS);
  assert.doesNotThrow(() => view.onFrame(frame));
});

test('building 25: onFrame refuses a frame from another domain', () => {
  const view = mountForStream();
  assert.throws(
    () => view.onFrame(streamFrame('plant')),
    error => error instanceof Error && error.message.trim().length > 0,
  );
});

test('building 26: onFrame refuses a frame whose rows are not an array', () => {
  const view = mountForStream();
  const frame = streamFrame();
  frame.rows = { length: 36 };
  assert.throws(() => view.onFrame(frame), error => error instanceof Error && error.message.trim().length > 0);
});

// Cross-language: the Python producer's real output must pass the JS validator unchanged.
// No golden is hand-written; the day is generated by the same Python file the app loads.
const PY_DUMP = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('signals_model_cross', sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
sys.stdout.write(json.dumps(module.building_day(), separators=(',', ':')))
`;

function pythonDay() {
  const text = execFileSync('python', ['-B', '-c', PY_DUMP, MODEL_PATH], {
    encoding: 'utf8',
    timeout: 20000,
    maxBuffer: 8 * 1024 * 1024,
  });
  return JSON.parse(text);
}

test('cross 01: the Python day has 96 frames and passes validateDay unchanged', () => {
  const day = pythonDay();
  assert.equal(day.frames.length, 96);
  assertAccepts(day);
});

test('cross 02: the Python day is identical across two processes', () => {
  assert.deepStrictEqual(pythonDay(), pythonDay());
});

test('cross 03: a Python day with one room removed is refused by validateDay', () => {
  const day = pythonDay();
  day.frames[40].rooms.pop();
  assertRejects(day, 'five rooms in slot 40 from the Python producer');
});

test('cross 04: a Python day with a string power value is refused by validateDay', () => {
  const day = pythonDay();
  day.frames[34].rooms[0].power_kw = '1.5';
  assertRejects(day, 'string power_kw from the Python producer');
});

// D47 finding 1 (twin side). A bad stream frame must be refused before it replaces the wave on screen.
function recordingDocument(run) {
  const previous = globalThis.document;
  globalThis.document = { createElement: tag => new RecNode(tag), createElementNS: (ns, tag) => new RecNode(tag) };
  try {
    return run();
  } finally {
    globalThis.document = previous;
  }
}

class RecNode {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this.textContent = '';
    this.hidden = false;
    this.value = '';
  }

  append(...nodes) { this.children.push(...nodes); }

  appendChild(node) { this.children.push(node); return node; }

  setAttribute(key, value) { this.attrs[key] = String(value); }

  getAttribute(key) { return this.attrs[key]; }

  addEventListener(type, listener) { (this.listeners[type] ??= []).push(listener); }

  dispatch(type, init = {}) { for (const listener of this.listeners[type] ?? []) listener({ target: this, ...init }); }

  focus() {}
}

function walk(node, found = []) {
  found.push(node);
  for (const child of node.children) if (child && typeof child === 'object') walk(child, found);
  return found;
}

const byClass = (root, cls) => walk(root).filter(node => node.attrs?.class === cls || node.attrs?.class?.split(' ').includes(cls));

function mountRecorded(loadDay = async () => validDay()) {
  const root = new RecNode('section');
  const view = recordingDocument(() => mountBuildingTwin(root, { loadDay, signal: new AbortController().signal }));
  return { root, view };
}

test('building 27: a stream frame with a wrong unit is refused and the wave on screen is kept', () => {
  const { root, view } = mountRecorded();
  view.onFrame(streamFrame());
  const line = byClass(root, 'bt-stream-line')[0];
  const before = line.textContent;
  const bad = streamFrame();
  bad.rows.find(r => r.EntityId === 'R101' && r.Metric === 'power_kw').Unit = 'W';
  assert.throws(() => view.onFrame(bad), error => error instanceof Error);
  assert.equal(line.textContent, before, 'the previous wave stays on screen');
});

test('building 28: a stream frame with fewer than 36 device rows is refused', () => {
  const { view } = mountRecorded();
  const bad = streamFrame();
  bad.rows.length = 35;
  assert.throws(() => view.onFrame(bad), error => error instanceof Error);
});

test('building 29: a stream row marked live with a stale or null value is refused', () => {
  const { view } = mountRecorded();
  const bad = streamFrame();
  const row = bad.rows.find(r => r.EntityId === 'R203' && r.Metric === 'power_kw');
  row.Quality = 'stale';
  row.Value = null;
  row.State = 'live';
  assert.throws(() => view.onFrame(bad), error => error instanceof Error);
});

test('building 30: a stream row whose State contradicts its SilentSec is refused', () => {
  const { view } = mountRecorded();
  const bad = streamFrame();
  const row = bad.rows.find(r => r.EntityId === 'R202' && r.Metric === 'occupied');
  row.SilentSec = 300;
  row.State = 'live';
  assert.throws(() => view.onFrame(bad), error => error instanceof Error);
});

test('building 31: a stream row whose EntityId is not one of the six rooms is refused', () => {
  const { view } = mountRecorded();
  const bad = streamFrame();
  bad.rows[0].EntityId = 'R999';
  assert.throws(() => view.onFrame(bad), error => error instanceof Error);
});

test('building 32: a stream row whose Metric is not a device metric is refused', () => {
  const { view } = mountRecorded();
  const bad = streamFrame();
  bad.rows[0].Metric = 'productive_s';
  assert.throws(() => view.onFrame(bad), error => error instanceof Error);
});

// D47 finding 2: a lamp or Wi-Fi access point must project inside its own bay column, or the
// adjacent room's opaque partition wall hides it. Each room's bay spans 186 px from its left wall.
test('building 33: each lamp bulb and Wi-Fi access point projects inside its own room bay clear of columns', async () => {
  const { root } = mountRecorded();
  await flush();
  const offenders = [];
  for (const room of byClass(root, 'bt-room')) {
    const left = Number(byClass(room, 'bt-lwall')[0].attrs.points.split(' ')[0].split(',')[0]);
    const bulb = Number(byClass(room, 'bt-bulb')[0].attrs.cx);
    const ap = boundsOf(byClass(room, 'bt-ap')[0]);
    const apCentre = (ap.x0 + ap.x1) / 2;
    for (const [name, x] of [['lamp', bulb], ['wifi', apCentre]]) {
      if (x < left + 8 || x > left + 178) offenders.push(`${name} at ${x - left} px from its room edge`);
    }
  }
  assert.deepEqual(offenders, []);
});

// D49 review: footprints hid under the label, and furniture painted over the radiator.
test('building 33b: footprints sit above an opaque label and the radiator paints after furniture inside the visible wall', async () => {
  const { root } = mountRecorded();
  await flush();
  assert.match(readFileSync(new URL('../src/gallery.css', import.meta.url), 'utf8'), /\.bt-tag\s*\{[^}]*opacity:\s*1\s*;/);
  for (const room of byClass(root, 'bt-room')) {
    const tag = byClass(room, 'bt-tag')[0].attrs;
    for (const foot of byClass(room, 'bt-steps')[0].children) {
      const fb = boundsOf(foot);
      assert.ok(fb.y1 <= Number(tag.y), `foot bottom ${fb.y1} must end above label top ${tag.y}`);
    }
    const kids = room.children;
    const fitGroup = byClass(room, 'bt-shell')[0] ?? byClass(room, 'bt-fit')[0];
    assert.ok(kids.indexOf(byClass(room, 'bt-rad')[0]) > kids.indexOf(fitGroup), 'radiator after room shell and furniture');
    const left = Number(byClass(room, 'bt-lwall')[0].attrs.points.split(' ')[0].split(',')[0]);
    const rad = boundsOf(byClass(room, 'bt-rad-body')[0]);
    assert.ok(rad.x1 <= left + 186, 'radiator must clear the neighbour wall');
    // The next bay's 6 px column covers room-relative x 180 to 186, so the radiator ends left of it.
    assert.ok(rad.x1 <= left + 176, 'radiator must clear the column');
    for (const fin of byClass(room, 'bt-fin')) {
      assert.ok(boundsOf(fin).x1 <= left + 176, 'fins must clear the column');
    }
    for (const wave of byClass(room, 'bt-waves')[0].children) {
      assert.ok(boundsOf(wave).x1 <= left + 176, 'waves must clear the column');
    }
    // Each footprint's x extent must stay clear of the sculpted occupant silhouette.
    const personBody = boundsOf(byClass(room, 'bt-p-body')[0] ?? byClass(room, 'bt-person')[0].children[0]);
    for (const foot of byClass(room, 'bt-steps')[0].children) {
      const fb = boundsOf(foot);
      assert.ok(fb.x0 > left + 6 && fb.x1 < left + 180, 'projected footprints must clear both cut columns');
      assert.ok(fb.x1 < personBody.x0 || fb.x0 > personBody.x1, `footprint ${fb.x0}-${fb.x1} overlaps person ${personBody.x0}-${personBody.x1}`);
    }
  }
});

// D47 finding 4: R102 Studio is an Office closing at 18:00 (slot 72). The Python day leaves its lights
// on from 17:30 with nobody present, so the after-hours alert must name it at slot 72.
async function alertAt(slot) {
  const { root, view } = mountRecorded(async () => pythonDay());
  await flush();
  const slider = walk(root).find(node => node.tag === 'input' && node.attrs.type === 'range');
  slider.value = String(slot);
  slider.dispatch('input');
  return byClass(root, 'bt-alerts')[0].textContent;
}

test('building 34: R102 at 17:45, slot 71, is still open and raises no after-hours alert', async () => {
  assert.equal(await alertAt(71), '');
});

test('building 35: R102 at 18:00, slot 72, is after its Office close and names R102 Studio', async () => {
  assert.equal(await alertAt(72), 'After hours: lights left on in R102 Studio.');
});

// The path of ancestors from root down to target, or null when target is not under root.
function ancestorsOf(root, target, path = []) {
  if (root === target) return path;
  for (const child of root.children) {
    if (!child || typeof child !== 'object') continue;
    const found = ancestorsOf(child, target, [...path, root]);
    if (found) return found;
  }
  return null;
}
// A node is hidden for the user when it or any ancestor has the hidden attribute.
const hiddenFor = (root, node) => [...ancestorsOf(root, node), node].some(item => item.hidden);
const dateLine = root => walk(root).find(node => node.tag === 'p' && node.textContent.startsWith('Synthetic day for North Block'));
const retryButton = root => walk(root).find(node => node.tag === 'button' && node.textContent === 'Retry replay');
const modeButton = (root, label) => walk(root).find(node => node.tag === 'button' && node.textContent === label);

// D47 finding 3 (corrected). Stream mode hides the replay status, Retry and the date line, including while the
// day is pending or after it fails. Day replay brings the status and date back; Retry only shows after a failure.
test('building 36: in Stream mode the status, Retry and date line are hidden during a pending or failed load, and return on Day', async () => {
  // Pending: the day never settles while Stream is selected.
  const pending = mountRecorded(() => new Promise(() => {}));
  await flush();
  modeButton(pending.root, 'Stream').dispatch('click');
  assert.equal(hiddenFor(pending.root, byClass(pending.root, 'bt-status')[0]), true, 'status hidden in Stream while pending');
  assert.equal(hiddenFor(pending.root, retryButton(pending.root)), true, 'Retry hidden in Stream while pending');
  assert.equal(hiddenFor(pending.root, dateLine(pending.root)), true, 'date line hidden in Stream while pending');
  modeButton(pending.root, 'Day replay').dispatch('click');
  assert.equal(hiddenFor(pending.root, byClass(pending.root, 'bt-status')[0]), false, 'status visible again on Day');
  assert.equal(hiddenFor(pending.root, dateLine(pending.root)), false, 'date line visible again on Day');
  assert.equal(hiddenFor(pending.root, retryButton(pending.root)), true, 'Retry stays hidden while the load is only pending');

  // Failed: the load fails after Stream is selected, so its status and Retry must stay hidden until Day.
  const failed = mountRecorded(async () => { throw Error('Fabric read failed'); });
  modeButton(failed.root, 'Stream').dispatch('click');
  await flush();
  const failedStatus = byClass(failed.root, 'bt-status')[0];
  assert.match(failedStatus.textContent, /could not be read/, 'the failure is recorded in the status');
  assert.equal(hiddenFor(failed.root, failedStatus), true, 'failed status hidden in Stream');
  assert.equal(hiddenFor(failed.root, retryButton(failed.root)), true, 'Retry hidden in Stream after a failure');
  assert.equal(hiddenFor(failed.root, dateLine(failed.root)), true, 'date line hidden in Stream after a failure');
  modeButton(failed.root, 'Day replay').dispatch('click');
  assert.equal(hiddenFor(failed.root, failedStatus), false, 'failed status visible again on Day');
  assert.equal(hiddenFor(failed.root, retryButton(failed.root)), false, 'Retry visible again on Day after a failure');
  assert.equal(hiddenFor(failed.root, dateLine(failed.root)), false, 'date line visible again on Day');
});

// D47 red cases for the 14-field stream row. Each frame is otherwise valid and carries one named fault.
// The projection in emit_building.py only keeps DeviceKnown rows, so each field is always present there.
test('building 37: a stream row without a device ID is refused', () => {
  const { view } = mountRecorded();
  const bad = streamFrame();
  delete bad.rows.find(r => r.EntityId === 'R101' && r.Metric === 'power_kw').DeviceId;
  assert.throws(() => view.onFrame(bad), error => error instanceof Error);
});

test('building 38: a stream row without room context is refused', () => {
  const { view } = mountRecorded();
  const bad = streamFrame();
  const row = bad.rows.find(r => r.EntityId === 'R102' && r.Metric === 'heating');
  row.RoomName = null;
  row.Floor = null;
  assert.throws(() => view.onFrame(bad), error => error instanceof Error);
});

test('building 39: a stream row whose ExpectedKW is the open figure while AfterHours is true is refused', () => {
  const { view } = mountRecorded();
  const bad = streamFrame();
  const row = bad.rows.find(r => r.EntityId === 'R101' && r.Metric === 'power_kw');
  row.AfterHours = true;
  row.ExpectedKW = CONTEXT_OF.R101.open; // after hours the expected figure is the closed 0.6 kW
  assert.throws(() => view.onFrame(bad), error => error instanceof Error);
});

test('building 40: a stream row with a LastSeen that is not a timestamp is refused', () => {
  const { view } = mountRecorded();
  const bad = streamFrame();
  bad.rows.find(r => r.EntityId === 'R103' && r.Metric === 'lights').LastSeen = 'not-a-time';
  assert.throws(() => view.onFrame(bad), error => error instanceof Error);
});

test('building 41: a final-wave R202 occupied row that claims live with SilentSec 0 but LastSeen 80 s old is refused', () => {
  // LastSeen 08:31:40Z is 80 s before the newest 08:33:00Z, so SilentSec must be 80 and State silent.
  const bad = streamFrame();
  const row = bad.rows.find(r => r.EntityId === 'R202' && r.Metric === 'occupied');
  row.Value = 1;
  row.Quality = 'ok';
  row.SilentSec = 0;
  row.State = 'live';
  assert.throws(() => validateStream(bad), error => error instanceof Error);
});

test('building 42: the consistent final-wave R202 frame, with SilentSec 80 and State silent, is accepted', () => {
  assert.doesNotThrow(() => validateStream(streamFrame()));
});

// D49 regression. The architectural scene is a section/cutaway drawing; its SVG <desc> must tell assistive
// technology what the drawing shows. Wording is not fixed: the desc must name the view and carry architectural
// information (drafting, materials or building elements).
test('building 43: the scene SVG has one desc that names the section or cutaway and its architectural content', async () => {
  const { root } = mountRecorded();
  await flush();
  const [scene] = byClass(root, 'bt-scene');
  const descs = walk(scene).filter(node => node.tag === 'desc');
  assert.equal(descs.length, 1, 'the architectural scene needs exactly one SVG desc for assistive technology');
  const text = descs[0].textContent.trim();
  assert.notEqual(text, '', 'the SVG desc must not be empty');
  assert.match(text, /\b(section|cutaway)\b/i, `the desc must name the section or cutaway view: "${text}"`);
  assert.match(text, /\b(drafting|material|materials|architect\w*|floor|wall|roof|slab)\b/i,
    `the desc must describe architectural drafting or material information: "${text}"`);
});

// D49 regression. Decorative hatch definitions and linework must not become focusable. Exactly six room
// groups are keyboard-operable, and changing the replay slot shows the producer's real values for that slot.
const isFocusable = node => (node.attrs.tabindex !== undefined && node.attrs.tabindex !== '-1')
  || ['button', 'link'].includes(node.attrs.role) || ['a', 'button', 'input', 'select', 'textarea'].includes(node.tag);

test('building 44: decorative hatch and linework add no focusable room; replay keeps six controls and real sensor values', async () => {
  const { root } = mountRecorded();
  await flush();
  const [scene] = byClass(root, 'bt-scene');
  const nodes = walk(scene);
  const focusable = nodes.filter(isFocusable);
  assert.deepEqual(focusable.map(node => node.attrs.class), Array(6).fill('bt-room'),
    'the scene must expose exactly six keyboard-operable room controls and nothing else');
  const decorative = nodes.filter(node => node.tag === 'pattern' || node.tag === 'defs' || /hatch/.test(node.attrs.class ?? ''));
  assert.deepEqual(decorative.filter(isFocusable), [], 'hatch definitions and linework must not be focusable');
  assert.equal(nodes.filter(node => (node.attrs.class ?? '').split(' ').includes('bt-room')).length, 6,
    'exactly six room groups may exist, so linework cannot be mistaken for a room');

  const slider = walk(root).find(node => node.tag === 'input' && node.attrs.type === 'range');
  const day = validDay();
  for (const slot of [10, 50, 72]) {
    slider.value = String(slot);
    slider.dispatch('input');
    for (const [index, id] of ROOMS.entries()) {
      const reading = day.frames[slot].rooms[index];
      const label = focusable.find(node => node.attrs['aria-label']?.startsWith(`${id} `)).attrs['aria-label'];
      assert.ok(label.includes(`Power ${reading.power_kw.toFixed(2)} kW.`), `slot ${slot} ${id} power in "${label}"`);
      assert.ok(label.includes(`Wi-Fi ${reading.wifi} devices.`), `slot ${slot} ${id} Wi-Fi in "${label}"`);
      assert.ok(label.includes(`Lights ${reading.lights ? 'on' : 'off'}.`), `slot ${slot} ${id} lights in "${label}"`);
    }
  }
});

// D49 CAD spatial clarity: occupant figures must stand above the front plaque and clear both structural columns,
// and under-sill convectors must occupy a distinct screen zone rather than overlapping left/centre furniture.
function boundsOf(node) {
  const xs = [], ys = [];
  for (const item of walk(node)) {
    const a = item.attrs ?? {};
    if (a.points) {
      for (const pair of a.points.trim().split(/\s+/)) {
        const [x, y] = pair.split(',').map(Number);
        if (Number.isFinite(x) && Number.isFinite(y)) { xs.push(x); ys.push(y); }
      }
    }
    if (a.x !== undefined && a.width !== undefined) {
      xs.push(Number(a.x), Number(a.x) + Number(a.width));
      ys.push(Number(a.y), Number(a.y) + Number(a.height));
    }
    if (a.x1 !== undefined && a.x2 !== undefined) {
      xs.push(Number(a.x1), Number(a.x2));
      ys.push(Number(a.y1), Number(a.y2));
    }
    if (a.cx !== undefined) {
      const rx = Number(a.rx ?? a.r ?? 0), ry = Number(a.ry ?? a.r ?? 0);
      xs.push(Number(a.cx) - rx, Number(a.cx) + rx);
      ys.push(Number(a.cy) - ry, Number(a.cy) + ry);
    }
    if (a.d) {
      for (const m of a.d.matchAll(/[MLCQST](-?[\d.]+),(-?[\d.]+)/g)) {
        xs.push(Number(m[1]));
        ys.push(Number(m[2]));
      }
      for (const m of a.d.matchAll(/H(-?[\d.]+)/g)) xs.push(Number(m[1]));
      for (const m of a.d.matchAll(/V(-?[\d.]+)/g)) ys.push(Number(m[1]));
    }
  }
  return xs.length ? { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } : null;
}

test('building 45: occupant figures clear both cut columns and stand above the room plaque, and convectors clear primary room furniture', async () => {
  const { root } = mountRecorded();
  await flush();
  const rooms = byClass(root, 'bt-room');
  for (const [index, room] of rooms.entries()) {
    const left = Number(byClass(room, 'bt-lwall')[0].attrs.points.split(' ')[0].split(',')[0]);
    const tagY = Number(byClass(room, 'bt-tag')[0].attrs.y);
    const body = boundsOf(byClass(room, 'bt-p-body')[0] ?? byClass(room, 'bt-person')[0].children[0]);
    assert.ok(body.x0 >= left + 8 && body.x1 <= left + 178, `room ${index} person ${body.x0}-${body.x1} must clear cut columns around ${left}..${left + 180}`);
    assert.ok(body.y1 <= tagY, `room ${index} person base ${body.y1} must sit at or above plaque top ${tagY}`);

    const rad = boundsOf(byClass(room, 'bt-rad-body')[0]);
    // Primary floor furniture in bays 1 and 2 stays left of the rear under-sill convector so the radiator never floats over desks.
    if (index % 3 < 2) {
      const fit = boundsOf(byClass(room, 'bt-fit')[0]);
      const xOverlap = Math.min(fit.x1, rad.x1) - Math.max(fit.x0, rad.x0);
      const yOverlap = Math.min(fit.y1, rad.y1) - Math.max(fit.y0, rad.y0);
      assert.ok(xOverlap <= 0 || yOverlap <= 0, `room ${index} furniture (${fit.x0}..${fit.x1}) overlaps convector (${rad.x0}..${rad.x1})`);
    }
  }
  const [scene] = byClass(root, 'bt-scene');
  assert.equal(byClass(scene, 'bt-grid-bubble').length, 4, 'scene must carry four column grid bubbles 1..4');
  assert.equal(byClass(scene, 'bt-duct').length, 6, 'scene must show sectioned MEP supply ducts in all six bays');
});

test('building 46: true 3D trimetric projection angles the front cut plane, and room shells plus facade glass respond to lights', async () => {
  const { root } = mountRecorded();
  await flush();
  const rooms = byClass(root, 'bt-room');
  const frontY = rooms.slice(0, 3).map(r => Number(byClass(r, 'bt-floor')[0].attrs.points.split(' ')[0].split(',')[1]));
  assert.ok(frontY[0] < frontY[1] && frontY[1] < frontY[2], `front section cut must angle in 3D trimetric space: ${frontY.join(', ')}`);

  const [scene] = byClass(root, 'bt-scene');
  assert.ok(byClass(scene, 'bt-pv').length >= 1, 'rooftop solar PV array must be present');
  assert.ok(byClass(scene, 'bt-tree').length >= 2, 'plaza architectural scale trees must be present');

  const slider = walk(root).find(node => node.tag === 'input' && node.attrs.type === 'range');
  // Slot 34 (08:30): working=true -> all 6 rooms lit. Slot 10 (02:30): working=false -> all 6 rooms dark.
  for (const [slot, expected] of [[34, 'is-on'], [10, 'is-off']]) {
    slider.value = String(slot);
    slider.dispatch('input');
    for (const r of rooms) {
      const [shell] = byClass(r, 'bt-shell');
      assert.ok(shell?.attrs.class.includes(expected), `slot ${slot} room shell must carry ${expected}`);
    }
    assert.ok(byClass(scene, 'g-ground')[0].attrs.class.includes(expected), `slot ${slot} ground curtain wall must carry ${expected}`);
    assert.ok(byClass(scene, 'g-upper')[0].attrs.class.includes(expected), `slot ${slot} upper curtain wall must carry ${expected}`);
  }
});

test('building 47: interactive 3D camera bar sits outside bt-scene, orbits/tilts/zooms 3D geometry, and resets cleanly', async () => {
  const { root } = mountRecorded();
  await flush();
  const [camBar] = byClass(root, 'bt-cam-bar');
  assert.ok(camBar, 'North Block 3D camera toolbar is rendered');
  const [scene] = byClass(root, 'bt-scene');
  assert.equal(byClass(scene, 'bt-cam-bar').length, 0, 'camera toolbar stays outside svg.bt-scene so room focusables stay pure');

  const samplePoints = () => byClass(root, 'bt-floor')[0].attrs.points;
  const baseline = samplePoints();

  const buttons = walk(camBar).filter(n => n.tag === 'button');
  const planBtn = buttons.find(b => b.attrs['data-cam-preset'] === 'plan');
  const zoomInBtn = buttons.find(b => b.attrs['data-cam-action'] === 'zoom-in');
  const resetBtn = buttons.find(b => b.attrs['data-cam-action'] === 'reset');
  assert.ok(planBtn && zoomInBtn && resetBtn, 'Plan, Zoom +, and Reset controls exist');

  planBtn.dispatch('click');
  const afterPlan = samplePoints();
  assert.notEqual(afterPlan, baseline, 'Plan preset tilts North Block in 3D');

  zoomInBtn.dispatch('click');
  const afterZoom = samplePoints();
  assert.notEqual(afterZoom, afterPlan, 'Zoom + scales 3D North Block projection');

  const [stage] = byClass(root, 'bt-stage');
  stage.dispatch('pointerdown', { button: 0, pointerId: 1, clientX: 300, clientY: 260, target: scene });
  stage.dispatch('pointermove', { pointerId: 1, clientX: 380, clientY: 220 });
  stage.dispatch('pointerup', { pointerId: 1 });
  const afterOrbit = samplePoints();
  assert.notEqual(afterOrbit, afterZoom, 'Pointer drag orbits North Block in 3D');

  resetBtn.dispatch('click');
  assert.equal(samplePoints(), baseline, 'Reset restores exact Cutaway 3D coordinates');
});
