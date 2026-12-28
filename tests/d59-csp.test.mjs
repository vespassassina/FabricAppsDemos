import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

import samples from '../src/sample-data.mjs';
import { scenario } from '../src/scenarios.mjs';
import { renderChart, renderInsight } from '../src/insights.mjs';
import { mountPlantLive } from '../src/plant-live.mjs';
import { mountCarFleet } from '../src/car-fleet.mjs';
import { mountBuildingTwin } from '../src/building-twin.mjs';

const SRC_DIR = new URL('../src/', import.meta.url);
const SCENARIO_IDS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13'];

class FakeNode {
  constructor(tag, ns = null, onStyleAttr = null) {
    this.tag = String(tag).toLowerCase();
    this.tagName = this.tag.toUpperCase();
    this.namespaceURI = ns;
    this._onStyleAttr = onStyleAttr;
    this.parentNode = null;
    this.childNodes = [];
    this.children = this.childNodes;
    this.attrs = {};
    this._class = '';
    this.nodeText = '';
    this.dataset = {};
    this.style = { setProperty: (k, v) => { this.style[k] = v; } };
    this.classList = {
      add: (...names) => {
        const s = new Set(String(this._class || '').split(/\s+/).filter(Boolean));
        names.filter(Boolean).forEach(n => s.add(n));
        this._class = [...s].join(' ');
        this.attrs.class = this._class;
      },
      remove: (...names) => {
        const s = new Set(String(this._class || '').split(/\s+/).filter(Boolean));
        names.forEach(n => s.delete(n));
        this._class = [...s].join(' ');
        this.attrs.class = this._class;
      },
      toggle: (name, force) => {
        const s = new Set(String(this._class || '').split(/\s+/).filter(Boolean));
        const on = force === undefined ? !s.has(name) : Boolean(force);
        if (on) s.add(name); else s.delete(name);
        this._class = [...s].join(' ');
        this.attrs.class = this._class;
        return on;
      },
      contains: name => new Set(String(this._class || '').split(/\s+/).filter(Boolean)).has(name),
    };
  }
  get className() { return this._class; }
  set className(v) { this._class = String(v); this.attrs.class = this._class; }
  get textContent() { return this.nodeText + this.childNodes.map(c => c.textContent).join(''); }
  set textContent(v) { this.childNodes = []; this.children = this.childNodes; this.nodeText = String(v ?? ''); }
  get isConnected() { return true; }
  append(...items) {
    for (const raw of items) {
      if (raw == null) continue;
      const node = typeof raw === 'string' ? Object.assign(new FakeNode('#text'), { nodeText: raw }) : raw;
      node.parentNode = this;
      this.childNodes.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  replaceChildren(...items) { this.childNodes = []; this.children = this.childNodes; this.nodeText = ''; this.append(...items); }
  setAttribute(name, value) {
    if (String(name).toLowerCase() === 'style' && this._onStyleAttr) {
      this._onStyleAttr({ tag: this.tagName, cls: this._class, value: String(value) });
    }
    this.attrs[name] = String(value);
    if (name === 'class') this._class = String(value);
  }
  getAttribute(name) { return Object.hasOwn(this.attrs, name) ? this.attrs[name] : null; }
  removeAttribute(name) { delete this.attrs[name]; }
  addEventListener() {}
  removeEventListener() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  focus() {}
}

function validBuildingDay() {
  const rooms = ['R101', 'R102', 'R103', 'R201', 'R202', 'R203'];
  return {
    domain: 'building',
    day: '2026-12-16',
    offset: '+01:00',
    intervalMinutes: 15,
    frames: Array.from({ length: 96 }, (_, slot) => ({
      slot,
      rooms: rooms.map((id, idx) => ({
        id,
        power_kw: Number((0.4 + idx * 0.1).toFixed(2)),
        heating: slot < 30 ? 1 : 0,
        occupied: id === 'R202' && slot === 42 ? null : 1,
        wifi: 8 + idx,
        motion: 1,
        lights: 1,
      })),
    })),
  };
}

function factsFor(id) {
  const sample = samples[id];
  if (!sample) return [];
  return sample.rows.map(row => Object.fromEntries(sample.fields.map((f, i) => [f.name, row[i]])));
}

test('D59.1: renderChart and renderInsight emit zero inline style attributes across scenarios 01..13', () => {
  const violations = [];
  for (const id of SCENARIO_IDS) {
    const [calculate, ...fields] = scenario(id, factsFor(id));
    const values = fields.map(f => f.initial);
    const data = calculate(values);
    const rot = id === '05' ? { yaw: 12, pitch: 18, zoom: 1 } : 0;
    const primarySvg = renderChart(data, 0, rot);
    if (/\bstyle\s*=/i.test(primarySvg)) {
      violations.push(`${id}:primary`);
    }
    const extra = data.insight ?? data.rows?.[0]?.insight;
    if (extra) {
      const secondaryHtml = renderInsight(extra, 0);
      if (/\bstyle\s*=/i.test(secondaryHtml)) {
        violations.push(`${id}:insight`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test('D59.2: mounting 04, 08 and 09 live twins never calls setAttribute("style", ...)', async () => {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevMM = globalThis.matchMedia;
  const styleCalls = [];
  const onStyle = hit => styleCalls.push(hit);
  const mkDoc = {
    documentElement: new FakeNode('html', null, onStyle),
    body: new FakeNode('body', null, onStyle),
    createElement: tag => new FakeNode(tag, null, onStyle),
    createElementNS: (ns, tag) => new FakeNode(tag, ns, onStyle),
  };
  globalThis.document = mkDoc;
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.matchMedia = () => ({ matches: false });

  try {
    const host04 = mkDoc.createElement('div');
    const ctl04 = new AbortController();
    mountPlantLive(host04, { signal: ctl04.signal, loadShift: async () => ({ production: [], decision: null }) });
    await new Promise(r => setImmediate(r));
    ctl04.abort();

    const host08 = mkDoc.createElement('div');
    const ctl08 = new AbortController();
    mountCarFleet(host08, { signal: ctl08.signal, loadReplay: async () => ({ frames: [] }) });
    await new Promise(r => setImmediate(r));
    ctl08.abort();

    const host09 = mkDoc.createElement('div');
    const ctl09 = new AbortController();
    mountBuildingTwin(host09, { signal: ctl09.signal, loadDay: async () => validBuildingDay() });
    await new Promise(r => setImmediate(r));
    ctl09.abort();

    assert.deepEqual(styleCalls, []);
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.matchMedia = prevMM;
  }
});

test('D59.3: no shipped src/*.mjs or src/*.html file contains inline style= or setAttribute("style")', () => {
  const files = readdirSync(SRC_DIR).filter(f => f.endsWith('.mjs') || f.endsWith('.html'));
  const hits = [];
  for (const file of files) {
    const src = readFileSync(new URL(file, SRC_DIR), 'utf8');
    if (/\bstyle\s*=\s*["'`]/.test(src) || /setAttribute\(\s*['"]style['"]/.test(src)) {
      hits.push(file);
    }
  }
  assert.deepEqual(hits, []);
});

test('D59.4: studio.css and gallery.css carry the tabular-numeral and chart furniture rules without inline styles', () => {
  const studioCss = readFileSync(new URL('../src/studio.css', import.meta.url), 'utf8');
  const galleryCss = readFileSync(new URL('../src/gallery.css', import.meta.url), 'utf8');
  for (const sel of ['.chart-crosshair', '.slab-left', '.slab-right', '.fault-onset', '.downtime-bracket', '.globe-port-open']) {
    assert.ok(studioCss.includes(sel), `studio.css missing ${sel}`);
  }
  for (const sel of ['.pl-wall', '.bay-badge', '.bt-table']) {
    const idx = galleryCss.indexOf(sel);
    assert.ok(idx >= 0, `gallery.css missing ${sel}`);
  }
  assert.match(galleryCss, /\.pl-wall[^{]*\{[^}]*tabular-nums/);
  assert.match(galleryCss, /\.bay-badge[^{]*\{[^}]*tabular-nums/);
  assert.match(galleryCss, /\.bt-table\s+td[^{]*\{[^}]*tabular-nums|\.bt-table[^{]*\{[^}]*tabular-nums/);
});
