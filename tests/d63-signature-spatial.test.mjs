import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import samples from '../src/sample-data.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import { mountBuildingTwin } from '../src/building-twin.mjs';
import { galleryAssets } from '../scripts/assets.mjs';

class FakeClassList {
  constructor(owner) {
    this._owner = owner;
    this._set = new Set();
  }
  _syncFromString(str) {
    this._set = new Set(String(str || '').split(/\s+/).filter(Boolean));
  }
  _syncToOwner() {
    this._owner._className = [...this._set].join(' ');
  }
  add(...names) {
    for (const n of names) if (n) this._set.add(n);
    this._syncToOwner();
  }
  remove(...names) {
    for (const n of names) this._set.delete(n);
    this._syncToOwner();
  }
  toggle(name, force) {
    const on = force === undefined ? !this._set.has(name) : Boolean(force);
    if (on) this._set.add(name);
    else this._set.delete(name);
    this._syncToOwner();
    return on;
  }
  contains(name) { return this._set.has(name); }
}

class FakeNode {
  constructor(tagName, ns = null) {
    this.tagName = String(tagName).toUpperCase();
    this.namespaceURI = ns;
    this.childNodes = [];
    this.children = this.childNodes;
    this.parentNode = null;
    this.attributes = {};
    this.dataset = {};
    this.style = { setProperty(k, v) { this[k] = v; } };
    this._listeners = {};
    this._text = '';
    this._className = '';
    this.hidden = false;
    this.classList = new FakeClassList(this);
  }
  get className() { return this._className; }
  set className(v) {
    this._className = String(v || '');
    this.classList._syncFromString(this._className);
  }
  get isConnected() {
    let cur = this;
    while (cur.parentNode) cur = cur.parentNode;
    return cur === globalThis.__fakeBody;
  }
  get textContent() {
    if (!this.childNodes.length) return this._text;
    return this._text + this.childNodes.map(c => c.textContent).join('');
  }
  set textContent(v) {
    this.childNodes = [];
    this._text = String(v ?? '');
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
    if (k === 'class') this.className = String(v);
  }
  getAttribute(k) { return this.attributes[k] ?? null; }
  hasAttribute(k) { return Object.hasOwn(this.attributes, k); }
  removeAttribute(k) { delete this.attributes[k]; }
  appendChild(child) {
    if (child.parentNode) {
      const idx = child.parentNode.childNodes.indexOf(child);
      if (idx >= 0) child.parentNode.childNodes.splice(idx, 1);
    }
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  append(...items) {
    for (const item of items) {
      const node = typeof item === 'string'
        ? Object.assign(new FakeNode('#text'), { _text: item })
        : item;
      this.appendChild(node);
    }
  }
  replaceChildren(...items) {
    this.childNodes = [];
    this._text = '';
    this.append(...items);
  }
  remove() {
    if (!this.parentNode) return;
    const idx = this.parentNode.childNodes.indexOf(this);
    if (idx >= 0) this.parentNode.childNodes.splice(idx, 1);
    this.parentNode = null;
  }
  addEventListener(type, fn) {
    (this._listeners[type] ??= []).push(fn);
  }
  removeEventListener(type, fn) {
    const arr = this._listeners[type];
    if (!arr) return;
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  }
  dispatch(type, extra = {}) {
    const evt = {
      type,
      target: extra.target ?? this,
      currentTarget: this,
      preventDefault() {},
      stopPropagation() {},
      ...extra,
    };
    for (const fn of [...(this._listeners[type] ?? [])]) fn(evt);
    const handler = this[`on${type}`];
    if (typeof handler === 'function') handler(evt);
  }
  click() { this.dispatch('click'); }
}

function installDom({ reducedMotion = false } = {}) {
  const body = new FakeNode('body');
  globalThis.__fakeBody = body;
  globalThis.document = {
    documentElement: new FakeNode('html'),
    createElement: tag => new FakeNode(tag),
    createElementNS: (ns, tag) => new FakeNode(tag, ns),
  };
  globalThis.window = {
    matchMedia: q => ({ matches: q.includes('reduce') ? reducedMotion : false }),
  };
  globalThis.matchMedia = globalThis.window.matchMedia;
  return body;
}

function findAll(root, pred, out = []) {
  if (pred(root)) out.push(root);
  for (const c of root.childNodes) findAll(c, pred, out);
  return out;
}

function recordsFor(id) {
  const { fields, rows } = samples[id];
  return rows.map(row => Object.fromEntries(fields.map((f, i) => [f.name, row[i]])));
}

function buildingDay() {
  const rooms = ['R101', 'R102', 'R103', 'R201', 'R202', 'R203'];
  return {
    domain: 'building',
    day: '2026-12-16',
    offset: '+01:00',
    intervalMinutes: 15,
    frames: Array.from({ length: 96 }, (_, slot) => {
      const working = slot >= 32 && slot <= 75;
      return {
        slot,
        rooms: rooms.map((id, idx) => ({
          id,
          power_kw: Number((0.4 + idx * 0.25 + (working ? 1.8 : 0)).toFixed(2)),
          heating: slot >= 26 && slot <= 34 ? 1 : 0,
          occupied: id === 'R202' && slot >= 40 && slot < 48 ? null : working ? 1 : 0,
          wifi: working ? 10 + idx * 2 : 0,
          motion: working && slot % 2 === 0 ? 1 : 0,
          lights: working ? 1 : 0,
        })),
      };
    }),
  };
}

afterEach(() => {
  delete globalThis.__fakeBody;
  delete globalThis.document;
  delete globalThis.window;
  delete globalThis.matchMedia;
});

test('D63.1a: globe.mjs is packaged in galleryAssets and splits antimeridian corridors cleanly without crossing Europe/Africa', async () => {
  const names = galleryAssets().map(([name]) => name);
  assert.ok(names.includes('globe.mjs'), 'scripts/assets.mjs must ship globe.mjs');

  const globeMod = await import('../src/globe.mjs');
  assert.equal(typeof globeMod.splitAntimeridianArc, 'function');
  assert.ok(Array.isArray(globeMod.LAND_POLYS) && globeMod.LAND_POLYS.length >= 10);

  // Pacific date-line crossing: 175°E (Auckland/Suva) -> -150°W (Honolulu)
  const segments = globeMod.splitAntimeridianArc([[170, -18], [178, -10], [-174, 4], [-150, 21]]);
  assert.equal(segments.length, 2, 'antimeridian crossing must split into two sub-polylines');
  assert.equal(segments[0].at(-1)[0], 180, 'eastbound segment terminates at +180°');
  assert.equal(segments[1][0][0], -180, 'west-hemisphere continuation resumes at -180°');
  for (const seg of segments) {
    for (const [lng] of seg) {
      assert.ok(Math.abs(lng) >= 145, `no interpolated point may sweep across prime meridian (0°), got ${lng}`);
    }
  }
});

test('D63.1b: 05 Global Logistics mounts interactive orthographic 3D globe + linked flat corridor map, volume-sized hubs, dashed S-403 unknown ETA, pause-on-select, and switchable Quay detail', () => {
  const body = installDom({ reducedMotion: true });
  const host = new FakeNode('div');
  body.appendChild(host);
  const dispose = mountSystemTwin(host, '05', recordsFor('05'));

  // Default Explore hero shows 3D corridor globe + linked flat corridor map strip
  const globeStage = findAll(host, n => n.getAttribute?.('data-globe-stage') === 'orthographic')[0];
  assert.ok(globeStage, '05 default hero must render orthographic 3D corridor globe');

  const flatMap = findAll(host, n => n.getAttribute?.('data-corridor-map') === 'equirectangular')[0];
  assert.ok(flatMap, '05 companion must render linked flat equirectangular corridor map');

  // Volume-sized hub markers: Rotterdam (3 shipments) > Singapore (1 shipment)
  const hubs = findAll(host, n => n.getAttribute?.('data-hub-name') !== null);
  const rtm = hubs.find(h => h.getAttribute('data-hub-name') === 'Rotterdam');
  const sin = hubs.find(h => h.getAttribute('data-hub-name') === 'Singapore');
  assert.ok(rtm && sin, 'Rotterdam and Singapore hub markers must render');
  assert.ok(
    Number(rtm.getAttribute('r')) > Number(sin.getAttribute('r')),
    `Rotterdam hub radius (${rtm.getAttribute('r')}) must exceed single-corridor Singapore (${sin.getAttribute('r')})`,
  );

  // Unknown-ETA S-403 stays dashed on both globe and flat map at Cut 1
  const unknownArcs = findAll(host, n => n.getAttribute?.('data-shipment-arc') === 'S-403');
  assert.ok(unknownArcs.length >= 2, 'S-403 corridor arc must appear on both 3D globe and flat map');
  for (const arc of unknownArcs) {
    assert.ok(arc.classList.contains('globe-arc-unknown'), 'S-403 unknown-ETA arc must carry dashed unknown class');
  }

  // Reduced motion defaults spin button to paused (aria-pressed="false")
  const spinBtn = findAll(host, n => n.getAttribute?.('data-globe-spin') !== null)[0];
  assert.ok(spinBtn, 'globe toolbar must expose Rotate toggle');
  assert.equal(spinBtn.getAttribute('aria-pressed'), 'false', 'prefers-reduced-motion must start globe paused');

  // Clicking Rotate starts spin, and selecting a corridor on the flat map pauses spin and syncs selection!
  spinBtn.click();
  assert.equal(spinBtn.getAttribute('aria-pressed'), 'true');
  const flatCorridorS404 = findAll(flatMap, n => n.getAttribute?.('data-corridor-select') === 'S-404')[0];
  assert.ok(flatCorridorS404, 'flat map corridors must be interactive');
  flatCorridorS404.click();
  assert.equal(spinBtn.getAttribute('aria-pressed'), 'false', 'selecting a corridor must pause globe rotation (pause-on-select)');
  const selectedRow = findAll(host, n => n.getAttribute?.('data-node-row') === 'S-404')[0];
  assert.equal(selectedRow?.getAttribute('aria-selected'), 'true', 'flat map selection syncs with node wall & inspector');

  // Switching to Origin Quay & STS Cranes detail view renders the 3D container berth & gantry trolley
  const quayBtn = findAll(host, n => n.getAttribute?.('data-logistics-view') === 'quay')[0];
  assert.ok(quayBtn, '05 must keep Origin Quay & STS Cranes accessible as detail view');
  quayBtn.click();
  assert.ok(host.textContent.includes('RTM STS-01'), 'Quay detail view renders ship-to-shore gantry cranes');

  dispose();
});

test('D63.2: 09 Building Digital Twin supports exploded axonometric floor stack separation and flattens to 2D floor plan with room polygons, intensity fill, hatched unknown R202, and shared sub-meter highlight', async () => {
  const body = installDom({ reducedMotion: true });
  const host = new FakeNode('section');
  body.appendChild(host);
  const ctrl = new AbortController();
  const api = mountBuildingTwin(host, {
    loadDay: async () => buildingDay(),
    signal: ctrl.signal,
  });
  await new Promise(r => setImmediate(r));

  // Preserve exact D47 return contract
  assert.deepStrictEqual(Object.keys(api).sort(), ['onFrame', 'onStatus']);

  // 1) Exploded axonometric floor stack shifts upper floor and roof along Z
  const upperTier = findAll(host, n => n.classList?.contains('bt-tier-upper'))[0];
  const roofTier = findAll(host, n => n.classList?.contains('bt-tier-roof'))[0];
  assert.ok(upperTier && roofTier, '09 3D scene must group upper floor and roof tiers for exploded Z separation');

  const explodeSlider = findAll(host, n => n.getAttribute?.('data-bt-explode') !== null)[0];
  assert.ok(explodeSlider, '09 must expose Explode floor stack control');
  explodeSlider.value = '100';
  explodeSlider.dispatch('input');
  assert.match(upperTier.getAttribute('transform') ?? '', /translate\(0,\s*-\d+/, 'Upper floor shifts upward when exploded');
  assert.match(roofTier.getAttribute('transform') ?? '', /translate\(0,\s*-\d+/, 'Roof plant shifts further upward when exploded');

  // 2) Scrub to slot 42 (10:30, where R202 occupancy is null/Unknown) and select Floor 2 plan
  const timeSlider = findAll(host, n => n.getAttribute?.('aria-label')?.includes('Time of day'))[0];
  timeSlider.value = '42';
  timeSlider.dispatch('input');

  const floor2Btn = findAll(host, n => n.getAttribute?.('data-bt-floor') === '2')[0];
  assert.ok(floor2Btn, '09 must expose Floor 2 2D plan selector');
  floor2Btn.click();

  const rootSec = findAll(host, n => n.classList?.contains('bt-root'))[0];
  assert.equal(rootSec.getAttribute('data-mode'), 'plan', 'Selecting Floor 2 sets data-mode="plan"');

  const planRooms = findAll(host, n => n.getAttribute?.('data-plan-room') !== null && !n.hidden);
  const planIds = planRooms.map(r => r.getAttribute('data-plan-room'));
  assert.deepEqual(planIds, ['R201', 'R202', 'R203'], 'Floor 2 2D plan displays matching room polygons R201..R203');

  // R202 has hatched unknown occupancy overlay and kWh/m2 intensity class
  const r202Plan = planRooms.find(r => r.getAttribute('data-plan-room') === 'R202');
  const r202Polys = findAll(r202Plan, n => n.tagName === 'POLYGON');
  assert.ok(
    r202Polys.some(p => /bt-plan-intensity-(low|med|high)/.test(p.className)),
    '2D plan room polygon carries kWh/m² intensity fill class',
  );
  const hatchOverlay = findAll(r202Plan, n => n.classList?.contains('bt-plan-unknown-hatch') && n.getAttribute('display') !== 'none');
  assert.equal(hatchOverlay.length, 1, 'R202 unknown occupancy at 10:30 renders diagonal hatch overlay');

  // Shared sub-meter M-201 highlights both R201 and R202
  const m201Btn = findAll(host, n => n.getAttribute?.('data-plan-meter') === 'M-201')[0];
  assert.ok(m201Btn, 'Floor 2 plan renders shared sub-meter M-201');
  m201Btn.click();
  const r201Plan = planRooms.find(r => r.getAttribute('data-plan-room') === 'R201');
  assert.ok(r201Plan.classList.contains('is-meter-linked') && r202Plan.classList.contains('is-meter-linked'),
    'Selecting shared sub-meter M-201 highlights both R201 and R202');

  api.dispose();
});
