import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import samples from '../src/sample-data.mjs';
import { catalogue } from '../src/catalogue.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import { mountExecutiveTwin } from '../src/twins-enterprise.mjs';
import { unionStopMinutes } from '../src/twins-industrial.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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
    this.parentNode = null;
    this.attributes = {};
    this.dataset = {};
    this.style = { setProperty(k, v) { this[k] = v; } };
    this._listeners = {};
    this._text = '';
    this._className = '';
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
  return body;
}

function findAll(root, pred, out = []) {
  if (pred(root)) out.push(root);
  for (const c of root.childNodes) findAll(c, pred, out);
  return out;
}

function recordsFor(id) {
  if (id === '01') return [];
  const { fields, rows } = samples[id];
  return rows.map(row => Object.fromEntries(fields.map((f, i) => [f.name, row[i]])));
}

function kpiMap(root) {
  const cards = findAll(root, n => n.classList?.contains('tw-kpi'));
  return Object.fromEntries(cards.map(card => [
    card.childNodes[0]?.textContent ?? '',
    card.childNodes[1]?.textContent ?? '',
  ]));
}

afterEach(() => {
  delete globalThis.__fakeBody;
  delete globalThis.document;
  delete globalThis.window;
});

test('twins 01: all 15 experiences mount interactive 3D SVG stages and dispose cleanly', async () => {
  const body = installDom({ reducedMotion: true });
  for (const entry of catalogue) {
    const host = new FakeNode('div');
    body.appendChild(host);
    const dispose = mountSystemTwin(host, entry.id, recordsFor(entry.id));
    await new Promise(r => setImmediate(r));
    const svgs = findAll(host, n => n.tagName === 'SVG');
    assert.ok(svgs.length >= 1, `Expected 3D SVG stage for experience ${entry.id}`);
    dispose();
  }
});

test('twins 02: 01 Executive Briefing reconciles close steps, drills families and toggles 50% recovery', () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.appendChild(host);
  let picked = null;
  const dispose = mountExecutiveTwin(host, { onPickFamily: fam => { picked = fam; } });
  const kpis = kpiMap(host);
  assert.equal(kpis['Approved plan'], '€4.82 M');
  assert.equal(kpis['Consolidated actual'], '€4.61 M');
  assert.equal(kpis['Cumulative gap'], '−€206 k');
  const kpiTitles = Object.fromEntries(
    findAll(host, n => n.classList?.contains('tw-kpi')).map(card => [
      findAll(card, n => n.classList?.contains('tw-kpi-label'))[0]?.textContent,
      card.getAttribute('title'),
    ]),
  );
  assert.equal(kpiTitles['Approved plan'], '€4,820,000.00');
  assert.equal(kpiTitles['Consolidated actual'], '€4,614,000.00');
  assert.equal(kpiTitles['Cumulative gap'], '−€206,000.00');

  // Switch to unbooked 50% adverse recovery scenario
  const modeBtns = findAll(host, n => n.classList?.contains('tw-mode-btn'));
  modeBtns[1].click();
  assert.notEqual(kpiMap(host)['Cumulative gap'], '−€206 k');

  // Clicking a node row invokes onPickFamily
  const payrollBtn = findAll(host, n => n.getAttribute?.('data-node-row') === 'fam-Payroll')[0];
  payrollBtn.click();
  assert.equal(picked, 'Payroll');

  // D92: 01 Executive Briefing is a Strada multi-section dashboard (zero 3D orbit buttons);
  // 3D Orbit projection is verified on physical 3D twin 03 Root Cause Investigator.
  assert.equal(findAll(host, n => n.classList?.contains('tw-cam-btn')).length, 0);
  const dashTabs = findAll(host, n => n.classList?.contains('tw-dash-tab'));
  assert.ok(dashTabs.length >= 3, 'Expected Strada dashboard section tabs on 01');
  dashTabs[1].click();
  assert.equal(findAll(host, n => n.classList?.contains('tw-dash-tab'))[1].getAttribute('aria-selected'), 'true');
  dispose();

  const host03 = new FakeNode('div');
  body.appendChild(host03);
  const dispose03 = mountSystemTwin(host03, '03', recordsFor('03'));
  const beforePts = findAll(host03, n => n.tagName === 'POLYGON')[2].getAttribute('points');
  const camBtns = findAll(host03, n => n.classList?.contains('tw-cam-btn'));
  camBtns.find(b => b.textContent === 'Orbit 3D').click();
  const afterPts = findAll(host03, n => n.tagName === 'POLYGON')[2].getAttribute('points');
  assert.notEqual(beforePts, afterPts);
  dispose03();
});

test('twins 03: 02 HR Reporting preserves FTE math and locks <5 sub-scopes in D30 privacy vault', () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.appendChild(host);
  const dispose = mountSystemTwin(host, '02', recordsFor('02'));
  const slider = findAll(host, n => n.classList?.contains('tw-slider'))[0];
  slider.value = '0'; // 2025-01
  slider.dispatch('input');
  const kpis = kpiMap(host);
  assert.equal(kpis['Enterprise FTE'], '2,709');
  assert.equal(kpis['External hires / exits'], '+30 / −20');
  assert.equal(kpis['Privacy gate (< 5)'], '< 5 masked');
  const hatchedVaults = findAll(host, n => n.classList?.contains('tw-hatch-veil'));
  assert.ok(hatchedVaults.length >= 1, 'Expected hatched D30 privacy vault in 3D scene');
  dispose();
});

test('twins 04: 03 Root Cause Investigator unions overlapping Filler stops to 30m (not 40m) and freezes at 0m', () => {
  const rows = recordsFor('03');
  assert.equal(unionStopMinutes(rows.filter(r => r.Line === 'Filler'), 30).minutes, 30);
  assert.equal(unionStopMinutes(rows.filter(r => r.Line === 'Packing'), 30).minutes, 22);

  const body = installDom();
  const host = new FakeNode('div');
  body.appendChild(host);
  const dispose = mountSystemTwin(host, '03', rows);
  assert.equal(kpiMap(host)['Filler unioned stop'], '30 min');
  assert.equal(kpiMap(host)['Packing unioned stop'], '22 min');
  assert.equal(kpiMap(host)['Overlap deduplicated'], '10 min');

  const onsetBtn = findAll(host, n => n.classList?.contains('tw-mode-btn'))[1];
  onsetBtn.click();
  assert.equal(kpiMap(host)['Filler unioned stop'], '0 min');
  dispose();
});

test('twins 05: 05 Global Logistics keeps S-403 missing estimate at 5/6 (83.3%) and updates to 6/6 on revised cut', () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.appendChild(host);
  const dispose = mountSystemTwin(host, '05', recordsFor('05'));
  assert.equal(kpiMap(host)['Forecast coverage'], '5 / 6 (83.3%)');
  const revBtn = findAll(host, n => n.classList?.contains('tw-mode-btn'))[1];
  revBtn.click();
  assert.equal(kpiMap(host)['Forecast coverage'], '6 / 6 (100.0%)');
  dispose();
});

test('twins 06: 06 Commodity MTM reconciles exact EUR Price+FX+Volume bridge and switches to native USD', () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.appendChild(host);
  const dispose = mountSystemTwin(host, '06', recordsFor('06'));
  const kpiTitleMap = root => {
    const out = {};
    for (const kpi of findAll(root, n => n.classList?.contains('tw-kpi'))) {
      const lbl = findAll(kpi, n => n.classList?.contains('tw-kpi-label'))[0]?.textContent;
      const valNode = findAll(kpi, n => n.classList?.contains('tw-kpi-val'))[0];
      if (lbl) out[lbl] = valNode?.getAttribute?.('title') ?? '';
    }
    return out;
  };
  // Closing EUR: Cocoa 300*400*0.95=114,000 + Sugar 600*50*0.95=28,500 + Butter 400*200*0.95=76,000 => €218,500.00 (D100.3 compact €219k)
  assert.equal(kpiMap(host)['Stage MTM (EUR)'], '€219k');
  assert.equal(kpiTitleMap(host)['Stage MTM (EUR)'], '€218,500.00');
  const usdBtn = findAll(host, n => n.classList?.contains('tw-mode-btn'))[1];
  usdBtn.click();
  // Closing USD: Cocoa 120,000 + Sugar 30,000 + Butter 80,000 = $230,000.00 (D100.3 compact $230k)
  assert.equal(kpiMap(host)['Stage MTM (USD)'], '$230k');
  assert.equal(kpiTitleMap(host)['Stage MTM (USD)'], '$230,000.00');
  dispose();
});

test('twins 07: 07 ML Fleet exposes pooled vs within-grade mix shift and enforces 80% label gate', () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.appendChild(host);
  const dispose = mountSystemTwin(host, '07', recordsFor('07'));
  assert.equal(kpiMap(host)['Drift alerts (TVD >= 0.20)'], '2 / 3');
  assert.equal(kpiMap(host)['Mature label windows'], '2 / 3');

  // Scrub to Grade A -> Sorter v3 TVD collapses from 0.30 to 0.02 and Vision v2 to 0.14 => 0 alerts!
  const slider = findAll(host, n => n.classList?.contains('tw-slider'))[0];
  slider.value = '1';
  slider.dispatch('input');
  assert.equal(kpiMap(host)['Drift alerts (TVD >= 0.20)'], '0 / 3');
  dispose();
});

test('twins 08: 10 Hospital, 11 Sustainment, 12 Retail, 13 Palafabric, 14 Parts and 15 Kanban enforce domain proofs', () => {
  const body = installDom();

  // 10 Hospital: 08:00 usable = 83.1%, 09:00 North null withholds campus %
  const h10 = new FakeNode('div');
  body.appendChild(h10);
  const off10 = mountSystemTwin(h10, '10', recordsFor('10'));
  assert.equal(kpiMap(h10)['Campus occupancy (usable)'], '83.1%');
  const s10 = findAll(h10, n => n.classList?.contains('tw-slider'))[0];
  s10.value = '1';
  s10.dispatch('input');
  assert.equal(kpiMap(h10)['Campus occupancy (usable)'], 'Withheld (3/4 wards)');
  off10();

  // 11 Sustainment: Linen +200 with Day-2 receipt, -500 without
  const h11 = new FakeNode('div');
  body.appendChild(h11);
  const off11 = mountSystemTwin(h11, '11', recordsFor('11'));
  assert.equal(kpiMap(h11)['Linen balance'], '200 units');
  findAll(h11, n => n.classList?.contains('tw-mode-btn'))[1].click();
  assert.equal(kpiMap(h11)['Linen balance'], '-500 units');
  off11();

  // 12 Retail: Apparel · Delivery · Promotion = −€13,000.00 (D100.3 −€13.0k) vs Regular = €3,000.00 (D100.3 €3,000)
  const h12 = new FakeNode('div');
  body.appendChild(h12);
  const off12 = mountSystemTwin(h12, '12', recordsFor('12'));
  const contribValNode = () => {
    const kpi = findAll(h12, n => n.classList?.contains('tw-kpi'))
      .find(n => findAll(n, c => c.classList?.contains('tw-kpi-label'))[0]?.textContent === 'Contribution');
    return kpi ? findAll(kpi, c => c.classList?.contains('tw-kpi-val'))[0] : null;
  };
  assert.equal(kpiMap(h12)['Contribution'], '−€13.0k');
  assert.equal(contribValNode()?.getAttribute('title'), '−€13,000.00');
  findAll(h12, n => n.classList?.contains('tw-mode-btn'))[1].click();
  assert.equal(kpiMap(h12)['Contribution'], '€3,000');
  assert.equal(contribValNode()?.getAttribute('title'), '€3,000.00');
  off12();

  // 13 Palafabric: 09:30 has 4 offers & Reading room Conflicting; 10:30 has 2 offers & Open
  const h13 = new FakeNode('div');
  body.appendChild(h13);
  const off13 = mountSystemTwin(h13, '13', recordsFor('13'));
  assert.equal(kpiMap(h13)['Offers to review'], '4');
  assert.equal(kpiMap(h13)['Reading room'], 'Conflicting');
  const s13 = findAll(h13, n => n.classList?.contains('tw-slider'))[0];
  s13.value = '1';
  s13.dispatch('input');
  assert.equal(kpiMap(h13)['Offers to review'], '2');
  assert.equal(kpiMap(h13)['Reading room'], 'Open');
  off13();

  // 14 Parts: BR-351 (2RS), 2 free, 2 to buy (€96.00) for qty 4
  const h14 = new FakeNode('div');
  body.appendChild(h14);
  const off14 = mountSystemTwin(h14, '14', recordsFor('14'));
  assert.equal(kpiMap(h14)['Qualified part'], 'BR-351 (2RS)');
  assert.equal(kpiMap(h14)['NW01 free stock'], '2 units');
  assert.equal(kpiMap(h14)['Net to buy (qty 4)'], '2 units');
  off14();

  // 15 Kanban: 13:05 feed = 672 / 700 (96.0%) vs 14:00 close = 776 / 800 (97.0%)
  const h15 = new FakeNode('div');
  body.appendChild(h15);
  const off15 = mountSystemTwin(h15, '15', recordsFor('15'));
  assert.equal(kpiMap(h15)['Counted output'], '672 / 700');
  assert.equal(kpiMap(h15)['Shift attainment'], '96.0%');
  findAll(h15, n => n.classList?.contains('tw-mode-btn'))[1].click();
  assert.equal(kpiMap(h15)['Counted output'], '776 / 800');
  assert.equal(kpiMap(h15)['Shift attainment'], '97.0%');
  off15();
});

test('twins 09: D52 3D twin modules and .tw-* CSS contain zero raw colors and zero innerHTML sinks', () => {
  const jsFiles = [
    'src/twin-stage.mjs',
    'src/twins-enterprise.mjs',
    'src/twins-industrial.mjs',
    'src/twins-operations.mjs',
    'src/system-twins.mjs',
  ];
  for (const rel of jsFiles) {
    const src = readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    assert.doesNotMatch(src, /innerHTML\s*=/, `${rel} must not use innerHTML`);
    assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/, `${rel} must not contain raw hex colors`);
    assert.doesNotMatch(src, /\b(?:rgb|hsl)a?\s*\(/, `${rel} must not contain raw rgb/hsl colors`);
  }
  const css = readFileSync(path.join(ROOT_DIR, 'src/gallery.css'), 'utf8');
  const twCss = css.slice(css.indexOf('/* D52: Shared 3D CAD System Twin Workbench'));
  assert.ok(twCss.length > 500);
  assert.doesNotMatch(twCss, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(twCss, /\b(?:rgb|hsl)a?\s*\(/);
});
