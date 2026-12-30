import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { art } from '../src/art.mjs';
import { catalogue } from '../src/catalogue.mjs';
import samples from '../src/sample-data.mjs';
import { scenario } from '../src/scenarios.mjs';
import { pages } from '../src/industry-pages.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import { mountExecutiveTwin } from '../src/twins-enterprise.mjs';
import * as shell from '../src/shell.mjs';
import * as cad3d from '../src/cad3d.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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
    this._listeners = {};
    this._text = '';
    this._className = '';
    this._rectWidth = 0;
    this.style = {
      _props: {},
      setProperty(k, v) { this._props[k] = String(v); },
      getPropertyValue(k) { return this._props[k] ?? ''; },
    };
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
  removeAttribute(k) {
    delete this.attributes[k];
  }
  getAttribute(k) { return this.attributes[k] ?? null; }
  getBoundingClientRect() {
    return { width: this._rectWidth || 334, height: 180, top: 0, left: 0 };
  }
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
  querySelectorAll(sel) {
    if (sel === 'svg') return findAll(this, n => n.tagName === 'SVG');
    if (sel === '.tw-hatch-veil') return findAll(this, n => n.classList?.contains('tw-hatch-veil'));
    return [];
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
    const evt = { type, target: this, preventDefault() {}, stopPropagation() {}, ...extra };
    for (const fn of [...(this._listeners[type] ?? [])]) fn(evt);
    if (typeof this[`on${type}`] === 'function') this[`on${type}`](evt);
  }
  click() { this.dispatch('click'); }
}

function findAll(root, pred, out = []) {
  if (pred(root)) out.push(root);
  for (const c of root.childNodes) findAll(c, pred, out);
  return out;
}

function installDom({ innerWidth = 1366 } = {}) {
  const body = new FakeNode('body');
  globalThis.__fakeBody = body;
  globalThis.innerWidth = innerWidth;
  globalThis.document = {
    documentElement: new FakeNode('html'),
    createElement: tag => new FakeNode(tag),
    createElementNS: (ns, tag) => new FakeNode(tag, ns),
  };
  globalThis.window = {
    innerWidth,
    matchMedia: () => ({ matches: false }),
  };
  return body;
}

function recordsFor(id) {
  if (id === '01') return [];
  const { fields, rows } = samples[id];
  return rows.map(row => Object.fromEntries(fields.map((f, i) => [f.name, row[i]])));
}

afterEach(() => {
  delete globalThis.__fakeBody;
  delete globalThis.innerWidth;
  delete globalThis.document;
  delete globalThis.window;
});

test('D60.1: CSS interactive controls enforce >= 2.25rem (36px) desktop height, ::before 44px hit inset, and 44px mobile floor', () => {
  const galleryCss = readFileSync(path.join(ROOT, 'src/gallery.css'), 'utf8');
  const industryCss = readFileSync(path.join(ROOT, 'src/industry.css'), 'utf8');

  // No interactive button, chip, slider, or cam button may set min-height under 2.25rem (e.g. 1.5rem, 1.75rem, 1.85rem, 2rem, 2.15rem)
  const forbiddenSub36 = /min-height:\s*(?:1\.\d+|2(?:\.0+|\.15)?)rem\b/;
  assert.doesNotMatch(galleryCss, forbiddenSub36, 'gallery.css must not drop interactive control min-height below 2.25rem');
  assert.doesNotMatch(industryCss, forbiddenSub36, 'industry.css must not drop interactive control min-height below 2.25rem');

  // Compact controls use ::before hit-target expansion and mobile @media (width < 640px) sets var(--target)
  assert.match(galleryCss, /::before\s*\{[^}]*inset:\s*-4px/s, 'Expected ::before -4px hit-box expansion in gallery.css');
  assert.match(industryCss, /\.ip-pill\s*\{[^}]*min-width:\s*var\(--target\)/s, 'Expected .ip-pill min-width: var(--target)');
});

test('D60.2: mountTwinWorkbench renders crisp HTML pin overlays on 3D twins via CSS custom properties and zero SVG <text> inside .tw-pin', () => {
  const body = installDom({ innerWidth: 1366 });
  const host = new FakeNode('div');
  body.appendChild(host);
  const dispose = mountSystemTwin(host, '03', samples['03'].rows);

  const pinLayer = findAll(host, n => n.classList?.contains('tw-pin-layer'))[0];
  assert.ok(pinLayer, 'Expected .tw-pin-layer HTML overlay host inside 3D twin viewport');

  const htmlPins = findAll(pinLayer, n => n.classList?.contains('tw-pin-chip'));
  assert.ok(htmlPins.length >= 5, 'Expected HTML pin chips rendered for 3D badges');

  // Every HTML pin uses --pin-x / --pin-y CSSOM custom properties (no inline style attribute)
  for (const chip of htmlPins) {
    assert.equal(chip.getAttribute('style'), null);
    assert.match(chip.style.getPropertyValue('--pin-x'), /^\d+(\.\d+)?%$/);
    assert.match(chip.style.getPropertyValue('--pin-y'), /^\d+(\.\d+)?%$/);
  }

  // Clicking an interactive HTML pin selects its node in both the pin layer and the ranked node wall
  const fillerPin = htmlPins.find(p => p.getAttribute('data-node-id') === 'line-Filler');
  assert.ok(fillerPin, 'Expected interactive HTML pin for line-Filler');
  assert.equal(fillerPin.tagName, 'BUTTON');
  fillerPin.click();
  const updatedPin = findAll(pinLayer, n => n.classList?.contains('tw-pin-chip') && n.getAttribute('data-node-id') === 'line-Filler')[0];
  assert.equal(updatedPin.getAttribute('aria-pressed'), 'true');

  // Zero tiny SVG <text> nodes inside .tw-pin groups
  const svgPins = findAll(host, n => n.classList?.contains('tw-pin'));
  for (const g of svgPins) {
    const texts = findAll(g, n => n.tagName === 'TEXT');
    assert.equal(texts.length, 0, 'Expected .tw-pin SVG stem/anchor group to contain zero SVG <text>');
  }

  dispose();

  // And 01 Executive Briefing mounts its UI dashboard without inline styles
  const execHost = new FakeNode('div');
  body.appendChild(execHost);
  let pickedFamily = null;
  const disposeExec = mountExecutiveTwin(execHost, { onPickFamily: fam => { pickedFamily = fam; } });
  const payrollRow = findAll(execHost, n => n.getAttribute?.('data-node-id') === 'fam-Payroll')[0];
  assert.ok(payrollRow, 'Expected interactive Payroll row in 01 Executive Briefing dashboard');
  payrollRow.click();
  assert.equal(pickedFamily, 'Payroll');
  disposeExec();
});

test('D60.2b: applySvgScaleFloor computes --svg-font-floor for >= 11px at 1366 and >= 10px at 390, and CSS contains zero sub-11px HTML rules', () => {
  assert.equal(typeof cad3d.applySvgScaleFloor, 'function', 'Expected applySvgScaleFloor export in cad3d.mjs');

  const body = installDom({ innerWidth: 390 });
  const svg = new FakeNode('svg');
  svg.setAttribute('viewBox', '0 0 880 460');
  svg._rectWidth = 334; // 390px viewport minus card padding -> scale = 0.3795
  body.appendChild(svg);

  cad3d.applySvgScaleFloor(body);
  const floorVal = parseFloat(svg.style.getPropertyValue('--svg-font-floor'));
  assert.ok(Number.isFinite(floorVal), 'Expected numeric --svg-font-floor');
  const renderedPxAt390 = floorVal * (334 / 880);
  assert.ok(renderedPxAt390 >= 10, `Expected rendered SVG font >= 10px at 390, got ${renderedPxAt390}`);

  // At 1366px desktop, rendered SVG font floor >= 11px
  globalThis.innerWidth = 1366;
  globalThis.window.innerWidth = 1366;
  svg._rectWidth = 780;
  cad3d.applySvgScaleFloor(body);
  const desktopFloor = parseFloat(svg.style.getPropertyValue('--svg-font-floor'));
  assert.ok(desktopFloor * (780 / 880) >= 11, 'Expected rendered SVG font >= 11px at 1366');

  // CSS check: no .66rem or 8px/8.5px/9px/9.5px/10px hardcoded font sizes left in gallery.css
  const galleryCss = readFileSync(path.join(ROOT, 'src/gallery.css'), 'utf8');
  assert.doesNotMatch(galleryCss, /\.66rem\b/, 'gallery.css must not use .66rem (< 11px) HTML text');
  assert.doesNotMatch(galleryCss, /font:\s*\d+\s*(?:8(?:\.\d+)?|9(?:\.\d+)?|10(?:\.5)?)px\b/, 'gallery.css must not hardcode sub-11px SVG font sizes');
});

test('D60.3: Home blueprint thumbnails render in text-free thumb mode while default art(entry) preserves full callouts', () => {
  for (const entry of catalogue) {
    const thumbSvg = art(entry, { mode: 'thumb' });
    assert.doesNotMatch(thumbSvg, /<text\b/i, `Home thumb SVG for ${entry.id} must contain zero <text> elements`);
    assert.match(thumbSvg, /class="datum"/, `Home thumb SVG for ${entry.id} must retain architectural datum line`);

    const fullSvg = art(entry);
    assert.match(fullSvg, /<g class="callout">[\s\S]*<text /, `Default full art(entry) for ${entry.id} must preserve callout <text>`);
  }

  const appSrc = readFileSync(path.join(ROOT, 'src/app.mjs'), 'utf8');
  assert.match(appSrc, /art\(entry,\s*\{\s*mode:\s*'thumb'\s*\}\)/, 'Home panorama() must pass { mode: "thumb" } to art()');
});

test('D60.4: Compact and signed money formatters produce −€72, €4.82 M, −€206 k, exact tooltips, and zero -> or === in rendered copy', () => {
  assert.equal(typeof shell.formatCompactMoney, 'function', 'Expected formatCompactMoney export in shell.mjs');
  assert.equal(typeof shell.formatMoney, 'function', 'Expected formatMoney export in shell.mjs');

  assert.equal(shell.formatCompactMoney(-7200), '−€72');
  assert.equal(shell.formatCompactMoney(482000000), '€4.82 M');
  assert.equal(shell.formatCompactMoney(-20600000, { signed: true }), '−€206 k');
  assert.equal(shell.formatCompactMoney(4200000, { signed: true }), '+€42 k');
  assert.equal(shell.formatMoney(-1300), '−€13.00');

  // 12 Retail scenario and waterfall never produce '€-72'
  const [calc12] = scenario('12', recordsFor('12'));
  const view12 = calc12([0, 0, 0]);
  assert.doesNotMatch(JSON.stringify(view12), /€-/, 'scenarios.mjs must never format negative EUR as €-');
  const detail12 = pages['12'].detail.run({ rows: recordsFor('12'), hist: [] }, ['Promotion', 'Delivery']);
  assert.doesNotMatch(detail12.svg, /€-/, '12 Detail waterfall SVG must never format negative EUR as €-');
  assert.match(detail12.svg, /−€72k\b/, '12 Detail waterfall SVG must format -72,000 EUR as −€72k');

  // 01 Executive Twin KPI tiles show compact €4.82 M / −€206 k with exact cents in title tooltip
  const body = installDom();
  const host = new FakeNode('div');
  body.appendChild(host);
  const dispose01 = mountExecutiveTwin(host);
  const kpiCards = findAll(host, n => n.classList?.contains('tw-kpi'));
  const planCard = kpiCards.find(c => c.childNodes[0]?.textContent === 'Approved plan');
  const gapCard = kpiCards.find(c => c.childNodes[0]?.textContent === 'Cumulative gap');
  assert.equal(planCard.childNodes[1]?.textContent, '€4.82 M');
  assert.equal(planCard.getAttribute('title'), '€4,820,000.00');
  assert.equal(gapCard.childNodes[1]?.textContent, '−€206 k');
  assert.equal(gapCard.getAttribute('title'), '−€206,000.00');
  dispose01();

  // Mount all 15 twins and verify zero ' -> ' or '===' or '€-' in rendered textContent
  for (const entry of catalogue) {
    const twinHost = new FakeNode('div');
    body.appendChild(twinHost);
    const off = mountSystemTwin(twinHost, entry.id, recordsFor(entry.id));
    const rendered = twinHost.textContent;
    assert.doesNotMatch(rendered, / -> |->Fulfilment/, `Twin ${entry.id} rendered text must use → instead of ->`);
    assert.doesNotMatch(rendered, /===/, `Twin ${entry.id} rendered text must not contain code ===`);
    assert.doesNotMatch(rendered, /€-|\$-/, `Twin ${entry.id} rendered text must place minus before currency symbol`);
    off();
  }
});
