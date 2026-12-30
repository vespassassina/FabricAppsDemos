import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createCadRig } from '../src/cad3d.mjs';
import { createScenePainter, makeSvg } from '../src/twin-stage.mjs';
import { mountSystemTwin, hasSystemTwin } from '../src/system-twins.mjs';
import { mountPlantLive } from '../src/plant-live.mjs';
import { mountCarFleet } from '../src/car-fleet.mjs';
import { mountBuildingTwin } from '../src/building-twin.mjs';
import samples from '../src/sample-data.mjs';
import workforce from '../src/workforce.mjs';

const CODES = Array.from({ length: 18 }, (_, i) => String(i + 1).padStart(2, '0'));
const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

function makeDom() {
  class MiniElement {
    constructor(tag, ns = '') {
      this.tagName = String(tag).toUpperCase();
      this.namespaceURI = ns;
      this.children = [];
      this.parentNode = null;
      this.attributes = new Map();
      this.listeners = new Map();
      this.dataset = {};
      this.style = { setProperty(k, v) { this[k] = v; } };
      this.className = '';
      this._text = '';
      this.hidden = false;
      this.disabled = false;
      this.open = false;
      this.value = '';
      this.type = '';
      this.id = '';
      this.classList = {
        add: (...names) => {
          const set = new Set(String(this.className).split(/\s+/).filter(Boolean));
          for (const n of names) if (n) set.add(n);
          this.className = [...set].join(' ');
        },
        remove: (...names) => {
          const drop = new Set(names);
          this.className = String(this.className).split(/\s+/).filter(c => c && !drop.has(c)).join(' ');
        },
        toggle: (name, force) => {
          const has = String(this.className).split(/\s+/).includes(name);
          const next = force === undefined ? !has : Boolean(force);
          if (next) this.classList.add(name);
          else this.classList.remove(name);
          return next;
        },
        contains: name => String(this.className).split(/\s+/).includes(name),
      };
    }

    get childNodes() { return this.children; }
    get firstChild() { return this.children[0] ?? null; }
    get parentElement() { return this.parentNode; }

    get textContent() {
      return this._text + this.children.map(c => c.textContent).join('');
    }

    set textContent(v) {
      for (const c of this.children) c.parentNode = null;
      this.children = [];
      this._text = String(v ?? '');
    }

    setAttribute(k, v) {
      const val = String(v);
      this.attributes.set(k, val);
      if (k === 'class') this.className = val;
      if (k === 'id') this.id = val;
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        this.dataset[camel] = val;
      }
    }

    getAttribute(k) {
      if (k === 'class') return this.className || null;
      if (k === 'id') return this.id || null;
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        if (camel in this.dataset) return String(this.dataset[camel]);
      }
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }

    removeAttribute(k) { this.attributes.delete(k); }

    append(...nodes) {
      for (const item of nodes) {
        if (item == null) continue;
        const node = typeof item === 'string' ? Object.assign(new MiniElement('#text'), { _text: item }) : item;
        if (node.parentNode) node.parentNode.children = node.parentNode.children.filter(x => x !== node);
        node.parentNode = this;
        this.children.push(node);
      }
    }

    appendChild(node) { this.append(node); return node; }

    replaceChildren(...nodes) {
      for (const c of this.children) c.parentNode = null;
      this.children = [];
      this._text = '';
      this.append(...nodes);
    }

    remove() {
      if (!this.parentNode) return;
      this.parentNode.children = this.parentNode.children.filter(x => x !== this);
      this.parentNode = null;
    }

    addEventListener(type, fn) {
      const list = this.listeners.get(type) ?? [];
      list.push(fn);
      this.listeners.set(type, list);
    }

    removeEventListener(type, fn) {
      const list = this.listeners.get(type) ?? [];
      this.listeners.set(type, list.filter(x => x !== fn));
    }

    dispatchEvent(event) {
      const ev = event ?? { type: '' };
      if (!(ev instanceof Event)) ev.target ??= this;
      try { ev.currentTarget = this; } catch {}
      if (typeof ev.preventDefault !== 'function') ev.preventDefault = () => {};
      if (typeof ev.stopPropagation !== 'function') ev.stopPropagation = () => {};
      for (const fn of this.listeners.get(ev.type) ?? []) fn(ev);
      const handler = this[`on${ev.type}`];
      if (typeof handler === 'function') handler(ev);
      return true;
    }

    click() { this.dispatchEvent({ type: 'click' }); }
    focus() {}
    scrollIntoView() {}
    setPointerCapture() {}
    releasePointerCapture() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 520 }; }

    closest(selector) {
      let cur = this;
      while (cur) {
        if (matches(cur, selector)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }

    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }

    querySelectorAll(selector) {
      const parts = selector.split(',').map(s => s.trim()).filter(Boolean);
      const out = [];
      const visit = node => {
        for (const child of node.children) {
          if (parts.some(p => matches(child, p))) out.push(child);
          visit(child);
        }
      };
      visit(this);
      return out;
    }
  }

  function matches(node, selector) {
    if (!node || node.tagName === '#TEXT') return false;
    const tokens = selector.trim().split(/\s+/);
    if (tokens.length > 1) {
      if (!matches(node, tokens.at(-1))) return false;
      let parent = node.parentNode;
      const rest = tokens.slice(0, -1).join(' ');
      while (parent) {
        if (matches(parent, rest)) return true;
        parent = parent.parentNode;
      }
      return false;
    }
    const s = tokens[0];
    if (s.startsWith('#')) return node.id === s.slice(1);
    if (s.startsWith('.')) return node.classList.contains(s.slice(1));
    const attr = /^([a-z0-9_-]*)\[([a-z0-9_-]+)(?:="([^"]*)")?\]$/i.exec(s);
    if (attr) {
      const [, tag, key, val] = attr;
      if (tag && node.tagName !== tag.toUpperCase()) return false;
      const got = node.getAttribute(key);
      return val === undefined ? got !== null : got === val;
    }
    return node.tagName === s.toUpperCase();
  }

  const doc = new MiniElement('document');
  doc.documentElement = new MiniElement('html');
  doc.body = new MiniElement('body');
  doc.documentElement.append(doc.body);
  doc.createElement = tag => new MiniElement(tag);
  doc.createElementNS = (ns, tag) => new MiniElement(tag, ns);
  return { doc, MiniElement };
}

function rowsFor(id) {
  if (id === '02') return workforce;
  const entry = samples[id];
  if (!entry) return [];
  return entry.rows.map(r => Object.fromEntries(entry.fields.map((f, i) => [f.name, r[i]])));
}

test('D53 3D CAD engine renders contact shadows, shader modes, target reticles and live 3D XYZ gizmo', () => {
  const { doc } = makeDom();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    const rig = createCadRig({ originX: 180, datumY: 280, sy: 0.24, dx: -52, dy: -28, pivot: [220, 44, 80] });
    assert.equal(rig.shader, 'cad');
    const svg = makeSvg('svg');
    rig.mountGizmo(makeSvg, svg, { x: 830, y: 84 });
    const layer = makeSvg('g');
    svg.append(layer);
    const paint = createScenePainter(rig, 180, 280);
    paint.slab(0, 0, 200, 3, 8);
    paint.box(20, 0.4, 8, 36, 0.8, 42, { tone: 'action', nodeId: 'N-1', selected: true });
    paint.cylinderV(110, 1.2, 8, 16, 0.4, 48, { tone: 'warn', nodeId: 'N-2' });
    paint.flushInto(layer, svg);

    assert.ok(svg.querySelectorAll('.cad-shadow').length >= 2, 'elevated solids cast orthographic ground shadows');
    assert.ok(svg.querySelector('.cad-reticle'), 'selected 3D solid projects a 3D spatial target reticle');
    const gizmoBefore = svg.querySelector('.cad-gizmo')?.textContent ?? '';
    assert.match(gizmoBefore, /X/);
    assert.match(gizmoBefore, /Y/);
    assert.match(gizmoBefore, /Z/);

    const xAxisBefore = svg.querySelector('.cad-gizmo [data-axis="X"]')?.getAttribute('x2');
    rig.orbitBy(0.55, -0.18);
    const xAxisAfter = svg.querySelector('.cad-gizmo [data-axis="X"]')?.getAttribute('x2');
    assert.notEqual(xAxisBefore, xAxisAfter, '3D XYZ gizmo rotates dynamically with camera yaw/pitch');

    rig.setShader('xray');
    assert.equal(rig.shader, 'xray');
    const paintXray = createScenePainter(rig, 180, 280);
    paintXray.box(20, 0.4, 8, 36, 0.8, 42, { tone: 'neutral', nodeId: 'N-1' });
    paintXray.flushInto(layer, svg);
    assert.equal(svg.getAttribute('data-shader'), 'xray');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('D53 all 18 system twins expose shader modes, theater mode, counterfactual stress levers, Fabric IQ bridge and Decision Brief', async () => {
  const { doc } = makeDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.document = doc;
  globalThis.window = { matchMedia: () => ({ matches: false }), addEventListener() {}, removeEventListener() {} };
  try {
    for (const id of CODES) {
      assert.equal(hasSystemTwin(id), true, `twin ${id} registered`);
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const iqEvents = [];
      doc.addEventListener('fabric-iq:prefill', ev => iqEvents.push(ev.detail));

      const ctl = mountSystemTwin(host, id, rowsFor(id));
      await new Promise(resolve => setImmediate(resolve));
      assert.ok(ctl && typeof ctl.dispose === 'function', `twin ${id} returns controller`);

      const root = host.querySelector('.tw-root, .pl-root, .cf-root, .bt-root');
      assert.ok(root, `twin ${id} mounts workbench`);

      // D92: Physical spatial twins (03, 04, 05, 08, 09, 14, 16, 17, 18) expose CAD/X-Ray/Variance shaders;
      // UI-driven executive & practitioner dashboards (01, 02, 06, 07, 10, 11, 12, 13, 15) expose Strada section tabs & zero 3D shaders.
      const isSpatial3d = ['03', '04', '05', '08', '09', '14', '16', '17', '18'].includes(id);
      const xrayBtn = host.querySelector('[data-shader-mode="xray"]');
      const varBtn = host.querySelector('[data-shader-mode="variance"]');
      if (isSpatial3d) {
        assert.ok(xrayBtn && varBtn, `3D twin ${id} renders shader toggles`);
        xrayBtn.click();
        assert.equal(host.querySelector('svg[data-shader]')?.getAttribute('data-shader'), 'xray', `twin ${id} switches to X-Ray`);
        varBtn.click();
        assert.equal(host.querySelector('svg[data-shader]')?.getAttribute('data-shader'), 'variance', `twin ${id} switches to Variance`);
      } else {
        assert.equal(xrayBtn, null, `UI dashboard ${id} omits 3D X-Ray shader`);
        assert.ok(host.querySelector('[data-tw-dashboard="true"]'), `UI dashboard ${id} renders Strada dashboard surface`);
      }

      // Theater mode expand & collapse
      const theaterBtn = host.querySelector('[data-theater-toggle]');
      assert.ok(theaterBtn, `twin ${id} renders Theater toggle`);
      theaterBtn.click();
      assert.equal(root.classList.contains('tw-theater'), true, `twin ${id} enters Theater mode`);
      theaterBtn.click();
      assert.equal(root.classList.contains('tw-theater'), false, `twin ${id} exits Theater mode`);

      // Counterfactual stress simulator
      const stressSlider = host.querySelector('[data-stress-slider]');
      const stressDelta = host.querySelector('[data-stress-delta]');
      assert.ok(stressSlider && stressDelta, `twin ${id} renders counterfactual stress control`);
      const beforeDelta = stressDelta.textContent;
      stressSlider.value = stressSlider.getAttribute('max') || '10';
      stressSlider.dispatchEvent({ type: 'input' });
      assert.notEqual(stressDelta.textContent, beforeDelta, `twin ${id} updates simulated stress delta`);

      // Closed-loop Ask Fabric IQ & Decision Brief
      const askIqBtn = host.querySelector('[data-ask-iq]');
      assert.ok(askIqBtn, `twin ${id} renders Ask Fabric IQ context button`);
      const prevCount = iqEvents.length;
      askIqBtn.click();
      assert.equal(iqEvents.length, prevCount + 1, `twin ${id} dispatches fabric-iq:prefill event`);
      assert.ok(iqEvents.at(-1)?.question?.length > 15, `twin ${id} supplies grounded question`);

      const briefBtn = host.querySelector('[data-decision-brief-btn]');
      assert.ok(briefBtn, `twin ${id} renders Decision Brief button`);
      briefBtn.click();
      const briefBox = host.querySelector('[data-decision-brief]');
      assert.ok(briefBox && !briefBox.hidden && briefBox.textContent.length > 40, `twin ${id} opens Decision Brief provenance snapshot`);

      ctl.dispose();
    }
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

test('D53 connected streaming twins (04, 08, 09) include X-Ray, Theater and Fabric IQ handoff', async () => {
  const { doc } = makeDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.document = doc;
  globalThis.window = { matchMedia: () => ({ matches: false }), addEventListener() {}, removeEventListener() {} };
  try {
    const validFrames = Array.from({ length: 96 }, (_, slot) => ({
      slot,
      rooms: ['R101', 'R102', 'R103', 'R201', 'R202', 'R203'].map(id => ({
        id, power_kw: 1.4, heating: 0, occupied: 1, wifi: 8, motion: 1, lights: 1,
      })),
    }));
    const cases = [
      ['04', host => mountPlantLive(host, { loadShift: async () => ({ production: rowsFor('04').map((r, Ordinal) => ({ Ordinal, ...r })), decision: null }) })],
      ['08', host => mountCarFleet(host, { loadFleet: async () => ({ vehicles: rowsFor('08').map((r, Ordinal) => ({ Ordinal, ...r })), decision: null }) })],
      ['09', host => mountBuildingTwin(host, { loadDay: async () => ({ domain: 'building', day: '2026-12-16', offset: '+01:00', intervalMinutes: 15, frames: validFrames }) })],
    ];
    for (const [label, run] of cases) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = run(host);
      await new Promise(resolve => setImmediate(resolve));
      assert.ok(host.querySelector('[data-shader-mode="xray"]'), `${label} connected twin has X-Ray toggle`);
      assert.ok(host.querySelector('[data-theater-toggle]'), `${label} connected twin has Theater toggle`);
      assert.ok(host.querySelector('[data-ask-iq]'), `${label} connected twin has Ask Fabric IQ handoff`);
      ctl?.dispose?.();
    }
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

test('D53 stylesheets maintain 100% CSS token purity, upright typography and zero thick side borders', () => {
  for (const css of ['src/gallery.css', 'src/studio.css', 'src/industry.css', 'src/rehearsal.css']) {
    const text = read(css);
    assert.doesNotMatch(text, /#[0-9a-fA-F]{3,8}\b/, `${css} must not contain raw hex colours`);
    assert.doesNotMatch(text, /\b(?:rgb|hsl)a?\s*\(/i, `${css} must not contain raw rgb/hsl colours`);
    assert.doesNotMatch(text, /font-style:\s*italic/i, `${css} must not force italic display headings`);
    assert.doesNotMatch(text, /border-(?:left|right|inline-start|inline-end)\s*:\s*(?:var\(--(?:xs|sm|md|ring)\)|[2-9]px)/i,
      `${css} must not use thick >1px side accent borders`);
  }
});
