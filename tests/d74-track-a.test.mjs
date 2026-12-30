// D74 red suite (tester). Behavioural tests for D74a-e. Node built-ins only.
// The DOM is a minimal shim: createElement/NS, innerHTML (simple markup), selectors
// (tag, #id, .class, [attr], [attr="v"], :last-child, descendant and child combinators),
// bubbling events, and a log of every style.setProperty call and style attribute write.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { catalogue } from '../src/catalogue.mjs';
import { missionLenses } from '../src/shell.mjs';
import { mountDepth, validateDecisionRows } from '../src/depth-view.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { decisionSample } from '../src/decision-sample.mjs';
import { createSpatialActions } from '../src/cad3d.mjs';
import { mountStudio } from '../src/studio.mjs';
import { mountGridTwin, mountTelecomTwin } from '../src/twins-v11.mjs';
import { mountAviationTwin } from '../src/twins-v12.mjs';
import samples from '../src/sample-data.mjs';

const OFFLINE_MESSAGE = 'Offline preview: grounded prompt staged (and copied when permitted) for Fabric IQ / MCP. Open Connections for endpoint details.';
const FORBIDDEN_CLAIM = 'Question loaded for Fabric IQ';
const QUESTION = 'In Test Scope for FY26 (North), inspect Beta [SK-2] on peak load and explain the drivers.';

const styleLog = [];
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------------------------------------------------------------------------
// DOM shim
// ---------------------------------------------------------------------------

class FakeEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
    this.key = init.key;
    this.bubbles = Boolean(init.bubbles);
    this.target = null;
    this.currentTarget = null;
    this._stopped = false;
  }
  preventDefault() {}
  stopPropagation() { this._stopped = true; }
}

function dispatchPath(start, event) {
  if (!event.target) event.target = start;
  let current = start;
  while (current) {
    event.currentTarget = current;
    const handler = current[`on${event.type}`];
    if (typeof handler === 'function') handler.call(current, event);
    for (const fn of current.listeners.get(event.type) ?? []) fn(event);
    if (event._stopped || !event.bubbles) break;
    current = current.parentNode;
  }
  return true;
}

class El {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase();
    this.doc = doc;
    this.namespaceURI = null;
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.listeners = new Map();
    this._text = '';
    this._classes = new Set();
    this.hidden = false;
    this.value = '';
    this.open = false;
    this.checked = false;
    this.disabled = false;
    this.readOnly = false;
    this.style = { setProperty: (name) => { styleLog.push(`${this.tagName}:${name}`); } };
    this.classList = {
      contains: name => this._classes.has(name),
      add: (...names) => { names.forEach(n => this._classes.add(n)); this._syncClass(); },
      remove: (...names) => { names.forEach(n => this._classes.delete(n)); this._syncClass(); },
      toggle: (name, force) => {
        const on = force === undefined ? !this._classes.has(name) : Boolean(force);
        if (on) this._classes.add(name); else this._classes.delete(name);
        this._syncClass();
        return on;
      },
    };
    const attrName = prop => 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
    this.dataset = new Proxy({}, {
      set: (_target, prop, val) => { this.setAttribute(attrName(prop), String(val)); return true; },
      get: (_target, prop) => this.getAttribute(attrName(prop)) ?? undefined,
    });
  }

  _syncClass() { this.attributes.set('class', [...this._classes].join(' ')); }
  get className() { return this.attributes.get('class') ?? ''; }
  set className(value) {
    this._classes = new Set(String(value || '').split(/\s+/).filter(Boolean));
    this._syncClass();
  }
  get id() { return this.attributes.get('id') ?? ''; }
  set id(value) { this.attributes.set('id', String(value)); }

  get textContent() {
    if (this.tagName === '#TEXT') return this._text;
    return this._text + this.children.map(c => c.textContent).join('');
  }
  set textContent(value) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this._text = String(value ?? '');
  }

  set innerHTML(html) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this._text = '';
    const stack = [this];
    const re = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9:-]+)\s*>|<([a-zA-Z0-9:-]+)([^>]*?)(\/?)>|([^<]+)/g;
    let m;
    while ((m = re.exec(String(html ?? '')))) {
      const top = stack[stack.length - 1];
      if (m[1]) {
        const closeTag = m[1].toUpperCase();
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].tagName === closeTag) { stack.length = i; break; }
        }
      } else if (m[2]) {
        const node = new El(m[2], this.doc);
        const attrRe = /([a-zA-Z0-9_:-]+)(?:="([^"]*)")?/g;
        let am;
        while ((am = attrRe.exec(m[3]))) node.setAttribute(am[1], am[2] !== undefined ? unesc(am[2]) : '');
        top.appendChild(node);
        if (!m[4] && !VOID.has(node.tagName)) stack.push(node);
      } else if (m[5]) {
        const text = new El('#text', this.doc);
        text._text = unesc(m[5]);
        top.appendChild(text);
      }
    }
  }

  setAttribute(name, value) {
    const s = String(value);
    if (name === 'style') styleLog.push(`${this.tagName}:style`);
    if (name === 'class') { this.className = s; return; }
    this.attributes.set(name, s);
    if (name === 'value') this.value = s;
    if (name === 'readonly') this.readOnly = true;
    if (name === 'disabled') this.disabled = true;
  }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  hasAttribute(name) { return this.attributes.has(name); }
  removeAttribute(name) {
    this.attributes.delete(name);
    if (name === 'disabled') this.disabled = false;
  }

  get isConnected() {
    let node = this;
    while (node.parentNode) node = node.parentNode;
    return node === this.doc.documentElement;
  }
  get firstChild() { return this.children[0] ?? null; }
  get nextElementSibling() { return this._sibling(1); }
  get previousElementSibling() { return this._sibling(-1); }
  _sibling(step) {
    const siblings = this.parentNode?.children ?? [];
    return siblings[siblings.indexOf(this) + step] ?? null;
  }

  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter(c => c !== this);
    this.parentNode = null;
  }
  appendChild(child) {
    if (!child) return child;
    child.remove();
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes) {
    for (const node of nodes) {
      if (typeof node === 'string') {
        const text = new El('#text', this.doc);
        text._text = node;
        this.appendChild(text);
      } else if (node) {
        this.appendChild(node);
      }
    }
  }
  replaceChildren(...nodes) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this._text = '';
    this.append(...nodes);
  }

  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type);
    if (list) this.listeners.set(type, list.filter(f => f !== fn));
  }
  dispatchEvent(event) { return dispatchPath(this, event); }
  click() {
    if (this.disabled) return;
    this.dispatchEvent(new FakeEvent('click', { bubbles: true }));
  }
  focus() {}
  blur() {}
  scrollIntoView() {}
  select() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 620, height: 420 }; }

  matches(selector) { return selectorGroups(selector).some(steps => matchesSteps(this, steps, steps.length - 1)); }
  closest(selector) {
    const groups = selectorGroups(selector);
    for (let node = this; node && node.tagName !== undefined; node = node.parentNode) {
      if (groups.some(steps => matchesSteps(node, steps, steps.length - 1))) return node;
    }
    return null;
  }
  querySelectorAll(selector) { return queryAll(this, selector); }
  querySelector(selector) { return queryAll(this, selector)[0] ?? null; }
}

const VOID = new Set(['BR', 'HR', 'IMG', 'INPUT', 'META', 'LINK']);
const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

function selectorGroups(selector) {
  return String(selector).split(/,(?![^\[]*\])/).map(s => s.trim()).filter(Boolean).map(parseSelector);
}

// A step's comb is the combinator that links it to the previous step: ' ' (ancestor) or '>' (parent).
function parseSelector(group) {
  const steps = [];
  let pending = ' ';
  for (const token of group.match(/(?:\[[^\]]*\]|[^\s>\[])+|>/g) ?? []) {
    if (token === '>') { pending = '>'; continue; }
    steps.push({ comb: pending, compound: parseCompound(token) });
    pending = ' ';
  }
  return steps;
}

function parseCompound(token) {
  const compound = { tag: null, id: null, classes: [], attrs: [], lastChild: false };
  const tag = /^[a-zA-Z][\w-]*/.exec(token);
  if (tag) compound.tag = tag[0].toUpperCase();
  const rest = token.slice(tag ? tag[0].length : 0);
  const re = /#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]|:last-child/g;
  let m;
  while ((m = re.exec(rest))) {
    if (m[1]) compound.id = m[1];
    else if (m[2]) compound.classes.push(m[2]);
    else if (m[3]) compound.attrs.push([m[3], m[4]]);
    else compound.lastChild = true;
  }
  return compound;
}

function matchesCompound(el, c) {
  if (el.tagName === '#TEXT') return false;
  if (c.tag && el.tagName !== c.tag) return false;
  if (c.id !== null && el.getAttribute('id') !== c.id) return false;
  if (!c.classes.every(name => el.classList.contains(name))) return false;
  if (!c.attrs.every(([name, value]) => el.hasAttribute(name) && (value === undefined || el.getAttribute(name) === value))) return false;
  if (c.lastChild) {
    const siblings = (el.parentNode?.children ?? []).filter(x => x.tagName !== '#TEXT');
    if (siblings.at(-1) !== el) return false;
  }
  return true;
}

function matchesSteps(el, steps, i) {
  if (!el || el.tagName === '#TEXT' || !matchesCompound(el, steps[i].compound)) return false;
  if (i === 0) return true;
  if (steps[i].comb === '>') return matchesSteps(el.parentNode, steps, i - 1);
  for (let p = el.parentNode; p; p = p.parentNode) if (matchesSteps(p, steps, i - 1)) return true;
  return false;
}

function queryAll(root, selector) {
  const groups = selectorGroups(selector);
  const out = [];
  const walk = node => {
    for (const child of node.children) {
      if (child.tagName === '#TEXT') continue;
      if (groups.some(steps => matchesSteps(child, steps, steps.length - 1))) out.push(child);
      walk(child);
    }
  };
  walk(root);
  return out;
}

function makeDocument() {
  const doc = { listeners: new Map() };
  doc.documentElement = new El('html', doc);
  doc.body = new El('body', doc);
  doc.documentElement.appendChild(doc.body);
  doc.createElement = tag => new El(tag, doc);
  doc.createElementNS = (ns, tag) => {
    const node = new El(tag, doc);
    node.namespaceURI = ns;
    return node;
  };
  doc.createTextNode = text => {
    const node = new El('#text', doc);
    node._text = String(text ?? '');
    return node;
  };
  doc.querySelector = selector => queryAll(doc.body, selector)[0] ?? null;
  doc.querySelectorAll = selector => queryAll(doc.body, selector);
  doc.addEventListener = (type, fn) => {
    if (!doc.listeners.has(type)) doc.listeners.set(type, []);
    doc.listeners.get(type).push(fn);
  };
  doc.removeEventListener = (type, fn) => {
    const list = doc.listeners.get(type);
    if (list) doc.listeners.set(type, list.filter(f => f !== fn));
  };
  doc.dispatchEvent = event => {
    if (!event.target) event.target = doc;
    for (const fn of doc.listeners.get(event.type) ?? []) fn(event);
    return true;
  };
  return doc;
}

const GLOBAL_NAMES = ['document', 'navigator', 'window', 'matchMedia', 'CustomEvent', 'Event', 'Option'];

// Installs the shim as globals for one test and restores every previous global afterwards.
async function withDom(navigatorValue, run) {
  const doc = makeDocument();
  const saved = GLOBAL_NAMES.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true, enumerable: false });
  const matchMedia = () => ({ matches: false });
  define('document', doc);
  define('navigator', navigatorValue);
  define('window', { matchMedia });
  define('matchMedia', matchMedia);
  define('CustomEvent', FakeEvent);
  define('Event', FakeEvent);
  define('Option', function Option(text, value) {
    const option = doc.createElement('option');
    option.textContent = String(text);
    option.value = value;
    return option;
  });
  styleLog.length = 0;
  try {
    return await run(doc);
  } finally {
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
}

const textOf = el => el.value || el.textContent;
const isReadonly = el => el.readOnly === true || el.hasAttribute('readonly');

function makeEl(doc) {
  return (tag, attrs = {}, text = '') => {
    const node = doc.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    if (text) node.textContent = text;
    return node;
  };
}

function recordsFor(id) {
  const { fields, rows } = samples[id];
  return rows.map(row => Object.fromEntries(fields.map((f, i) => [f.name, row[i]])));
}

// ---------------------------------------------------------------------------
// D74a Strict-CSP SVG depth track
// ---------------------------------------------------------------------------

function decisionRow(ordinal, segment, entity, baseline, scenario) {
  return {
    ordinal, period: 'FY26', segment, entity, metric: 'peak_load', unit: 'MW',
    baseline, scenario, evidence: `Evidence ${ordinal}`, sourcekey: `SK-${ordinal}`,
  };
}

// North holds four rows: Beta (gap -12), Gamma (baseline 0, gap +5), Alpha (gap +2), Delta (baseline null).
// Ranked by |gap| with Unknown last, the bar counts are [2, 2, 2, 1]. South is a second segment.
const DEPTH_ROWS = [
  decisionRow(1, 'North', 'Alpha', 10, 12),
  decisionRow(2, 'North', 'Beta', 20, 8),
  decisionRow(3, 'North', 'Gamma', 0, 5),
  decisionRow(4, 'North', 'Delta', null, 30),
  decisionRow(5, 'South', 'Epsilon', 4, 6),
  decisionRow(6, 'South', 'Zeta', 7, 3),
  decisionRow(7, 'South', 'Eta', 9, 9),
];

test('D74a depth track is an SVG with no inline style writes, Unknown sorted last', async () => {
  await withDom({}, async doc => {
    const host = doc.createElement('section');
    doc.body.appendChild(host);
    const entry = catalogue.find(e => e.id === '04');
    const details = mountDepth(entry, async () => DEPTH_ROWS);
    host.appendChild(details);
    styleLog.length = 0;
    details.open = true;
    details.dispatchEvent(new FakeEvent('toggle'));
    await flush();

    assert.equal(styleLog.length, 0, `style writes during render: ${styleLog.join(', ')}`);
    assert.equal(details.querySelectorAll('[style]').length, 0, 'no style attributes inside .ip-depth');

    const tracks = details.querySelectorAll('.dp-track');
    assert.equal(tracks.length, 4, 'four rows in the North group');
    for (const track of tracks) {
      assert.equal(track.tagName.toUpperCase(), 'SVG', 'each track is an svg');
      assert.equal(track.getAttribute('viewBox'), '0 0 240 20');
      assert.equal(track.getAttribute('preserveAspectRatio'), 'none');
      const zero = track.querySelector('.dp-zero');
      assert.ok(zero, 'zero axis present');
      assert.equal(zero.tagName.toUpperCase(), 'LINE', 'zero axis is a line');
      const x1 = Number(zero.getAttribute('x1'));
      const x2 = Number(zero.getAttribute('x2'));
      assert.ok(Number.isFinite(x1) && x1 === x2 && x1 >= 0 && x1 <= 240, `zero axis x ${x1}/${x2} within [0, 240]`);
    }

    assert.deepEqual(tracks.map(track => track.querySelectorAll('.dp-bar').length), [2, 2, 2, 1]);
    assert.ok(details.querySelectorAll('.dp-scn').length > 0, 'scenario bars carry .dp-scn');
    assert.ok(tracks.every(track => track.getAttribute('focusable') === 'false'), 'tracks are not focusable');
    assert.ok(tracks[1].querySelector('rect.dp-base'), 'known zero baseline draws a hairline rect');
    assert.equal(tracks[3].querySelector('rect.dp-base'), null, 'Unknown baseline draws no baseline rect');

    const names = details.querySelectorAll('.dp-name').map(n => n.textContent);
    assert.equal(names.at(-1), 'Delta', 'Unknown (null) row sorts last');
  });
});

test('D74a depth-view source has no style.setProperty and no style attribute writes', async () => {
  const src = await readFile(new URL('../src/depth-view.mjs', import.meta.url), 'utf8');
  assert.equal(src.includes('.style.setProperty'), false, 'source contains .style.setProperty');
  assert.equal(src.includes("setAttribute('style'"), false, "source contains setAttribute('style'");
});

// ---------------------------------------------------------------------------
// D74b Offline Decision parity
// ---------------------------------------------------------------------------

const IDS = Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(2, '0'));

for (const id of IDS) {
  test(`D74b ${id} offline decisionSample is deterministic, valid, keeps Unknown, and matches localIndustry depth`, async () => {
    const rows = decisionSample(id);
    assert.ok(Array.isArray(rows), 'decisionSample returns an array');
    assert.ok(rows.length >= 6 && rows.length <= 500, `row count ${rows.length} within 6..500`);
    assert.deepStrictEqual(decisionSample(id), rows, 'deterministic across calls');
    validateDecisionRows(rows);
    assert.ok(rows.some(r => r.baseline === null || r.scenario === null), 'at least one Unknown (null) value');

    const model = await localIndustry(id);
    assert.equal(typeof model.depth, 'function', 'localIndustry exposes depth()');
    const fromModel = await model.depth();
    validateDecisionRows(fromModel);
    assert.deepStrictEqual(fromModel, rows, 'depth() matches decisionSample(id)');
  });
}

// ---------------------------------------------------------------------------
// D74c Honest offline Ask and staged prompt box
// ---------------------------------------------------------------------------

const askContext = () => ({ id: '16', title: 'Test Scope', nodeLabel: 'Beta', path: '16 Measures', question: QUESTION });

async function stageFromAsk(doc) {
  const host = doc.createElement('section');
  doc.body.appendChild(host);
  const actions = createSpatialActions(makeEl(doc), askContext);
  host.appendChild(actions.el);
  const ask = actions.el.querySelector('[data-ask-iq="true"]');
  assert.ok(ask, 'ask button exists');
  ask.click();
  await flush();
}

function assertStagedOffline(doc, question) {
  const staged = doc.body.querySelector('[data-staged-prompt]');
  assert.ok(staged, 'a [data-staged-prompt] element is shown');
  const area = staged.querySelector('textarea');
  assert.ok(area, 'the staged prompt holds a textarea');
  assert.equal(area.tagName.toUpperCase(), 'TEXTAREA');
  assert.ok(isReadonly(area), 'the textarea is readonly');
  assert.equal(area.getAttribute('rows'), '4', 'the textarea shows four rows');
  const value = textOf(area);
  assert.ok(value.includes(question), 'the textarea holds the grounded question');
  assert.ok(value.length <= 1000, `staged prompt is ${value.length} characters, limit 1000`);
  const page = doc.body.textContent;
  assert.ok(page.includes(OFFLINE_MESSAGE), 'the approved offline message is announced');
  assert.equal(page.includes(FORBIDDEN_CLAIM), false, 'never claims the question was loaded for Fabric IQ');
}

test('D74c offline Ask stages a readonly prompt and copies it when clipboard is permitted', async () => {
  const copied = [];
  const clipboard = { writeText: async text => { copied.push(text); } };
  await withDom({ clipboard }, async doc => {
    await stageFromAsk(doc);
    assertStagedOffline(doc, QUESTION);
    assert.equal(copied.length, 1, 'clipboard written once when permitted');
    assert.ok(copied[0].includes(QUESTION), 'the copied text is the grounded question');
  });
});

test('D74c offline Ask stays staged when the clipboard write is rejected', async () => {
  const clipboard = { writeText: () => Promise.reject(new Error('clipboard blocked')) };
  await withDom({ clipboard }, async doc => {
    await stageFromAsk(doc);
    assertStagedOffline(doc, QUESTION);
  });
});

test('D74c offline Ask stays staged when the clipboard API is absent', async () => {
  await withDom({}, async doc => {
    await stageFromAsk(doc);
    assertStagedOffline(doc, QUESTION);
  });
});

test('D74c Dismiss removes the staged prompt', async () => {
  await withDom({}, async doc => {
    await stageFromAsk(doc);
    assert.ok(doc.body.querySelector('[data-staged-prompt]'), 'staged before dismiss');
    const dismiss = doc.body.querySelector('[data-dismiss-staged]')
      ?? doc.body.querySelectorAll('button').find(b => b.getAttribute('aria-label') === 'Dismiss staged prompt');
    assert.ok(dismiss, 'a Dismiss staged prompt control exists');
    dismiss.click();
    await flush();
    assert.equal(doc.body.querySelector('[data-staged-prompt]'), null, 'staged prompt removed');
  });
});

test('D74c staged prompt is single, labelled Copy, and Escape dismisses it', async () => {
  await withDom({}, async doc => {
    await stageFromAsk(doc);
    await stageFromAsk(doc);
    assert.equal(doc.body.querySelectorAll('[data-staged-prompt]').length, 1, 'at most one staged prompt');
    const box = doc.body.querySelector('[data-staged-prompt]');
    assert.equal(box.querySelector('[data-copy-staged]').textContent, 'Copy');
    assert.ok(box.textContent.includes('Offline preview · Not sent'));
    box.dispatchEvent(new FakeEvent('keydown', { key: 'Escape', bubbles: true }));
    await flush();
    assert.equal(doc.body.querySelector('[data-staged-prompt]'), null, 'Escape removed it');
  });
});

test('D74c Studio offline Ask stages a prompt and never claims it was loaded', async () => {
  await withDom({}, async doc => {
    const host = doc.createElement('section');
    doc.body.appendChild(host);
    const entry = catalogue.find(e => e.id === '04');
    mountStudio(host, entry, recordsFor('04'));
    const record = host.querySelector('.records button[data-point="0"]');
    assert.ok(record, 'a record can be selected');
    record.click();
    await flush();
    const ask = host.querySelector('[data-studio-ask]');
    assert.ok(ask, 'the Studio ask control exists');
    ask.click();
    await flush();
    assert.equal(doc.body.textContent.includes(FORBIDDEN_CLAIM), false, 'never claims the question was loaded');
    assert.ok(doc.body.querySelector('[data-staged-prompt]'), 'a staged prompt is shown');
    assert.ok(doc.body.textContent.includes(OFFLINE_MESSAGE), 'the approved offline message is announced');
  });
});

// ---------------------------------------------------------------------------
// D74d Metadata, Home banner and mission lens parity
// ---------------------------------------------------------------------------

test('D74d catalogue marks 09 as a stream and lists the seven stream entries in order', () => {
  assert.equal(catalogue.find(e => e.id === '09').stream, true);
  assert.deepStrictEqual(catalogue.filter(e => e.stream).map(e => e.id), ['04', '08', '09', '16', '18', '20', '22']);
});

test('D74d mission lens counts match the catalogue', () => {
  const counts = Object.fromEntries(missionLenses.map(lens => [lens.id, catalogue.filter(lens.match).length]));
  assert.deepStrictEqual(counts, { all: 22, streams: 7, ontology: 14, commercial: 6, critical: 9, rehearsal: 2 });
});

test('D74d commercial and critical lenses name the approved entries', () => {
  const idsFor = id => {
    const lens = missionLenses.find(l => l.id === id);
    return lens ? catalogue.filter(lens.match).map(e => e.id) : `missing lens ${id}`;
  };
  assert.deepStrictEqual(idsFor('commercial'), ['01', '02', '06', '12', '19', '21']);
  assert.deepStrictEqual(idsFor('critical'), ['09', '10', '11', '13', '16', '17', '18', '20', '22']);
});

test('D74d Home telemetry bar shows the approved counts', async () => {
  const appSrc = await readFile(new URL('../src/app.mjs', import.meta.url), 'utf8');
  const bar = /<div class="os-telemetry-bar"[\s\S]*?<\/div>/.exec(appSrc)?.[0] ?? '';
  assert.ok(bar, 'os-telemetry-bar exists in app.mjs');
  const text = bar.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  let last = -1;
  for (const phrase of [
    '11 Executive Dashboards', '11 3D Spatial Twins', '7 Live Eventstreams', '22 Semantic Models & SQL',
    '14 V2 Ontologies', '22 Data Agents & MCP', '2 Governed Rehearsals',
  ]) {
    const at = text.indexOf(phrase);
    assert.ok(at >= 0, `telemetry bar includes "${phrase}" (got "${text}")`);
    assert.ok(at > last, `"${phrase}" appears in the approved order`);
    last = at;
  }
});

// ---------------------------------------------------------------------------
// D74e Live telemetry frame wiring
// ---------------------------------------------------------------------------

const TWINS = [
  { id: '16', name: 'grid', mount: mountGridTwin, domain: 'grid', other: 'telecom', silent: ['FDR-06', 'F-14'] },
  { id: '18', name: 'telecom', mount: mountTelecomTwin, domain: 'telecom', other: 'aviation', silent: ['GNB-09', 'MW-409'] },
  { id: '20', name: 'aviation', mount: mountAviationTwin, domain: 'aviation', other: 'grid', silent: ['GSE-FUEL-07'] },
];
const RUN_ID = 'S20261227T1200Z';
const STATUS = `${RUN_ID} · Eventhouse wave 1/10`;

// Silent rows: SilentSec above 60 makes them silent, and their Value is null (Unknown, never 0).
function silentRow(entityId) {
  return {
    EntityId: entityId, Metric: 'load', Value: null, Unit: 'kW', Quality: 'stale',
    LastSeen: '2026-12-27T11:55:00Z', Events: 1, SilentSec: 300, State: 'silent', DeviceId: entityId,
  };
}

function waveFrame(twin, overrides = {}) {
  return { wave: 1, domain: twin.domain, runId: RUN_ID, rows: twin.silent.map(silentRow), ...overrides };
}

async function mountTwin(doc, twin) {
  const root = doc.createElement('section');
  doc.body.appendChild(root);
  const controller = new AbortController();
  const dispose = twin.mount(root, {}, { signal: controller.signal });
  return {
    root,
    dispose,
    stop() {
      controller.abort();
      if (typeof dispose === 'function') dispose();
    },
  };
}

for (const twin of TWINS) {
  test(`D74e ${twin.id} ${twin.name} twin returns a cleanup function with onFrame and onStatus`, async () => {
    await withDom({}, async doc => {
      const mounted = await mountTwin(doc, twin);
      try {
        assert.equal(typeof mounted.dispose, 'function', 'dispose is a function');
        assert.equal(typeof mounted.dispose.onFrame, 'function', 'dispose.onFrame is a function');
        assert.equal(typeof mounted.dispose.onStatus, 'function', 'dispose.onStatus is a function');
      } finally {
        mounted.stop();
      }
    });
  });

  test(`D74e ${twin.id} ${twin.name} renders a valid wave frame with silent assets Unknown`, async () => {
    await withDom({}, async doc => {
      const mounted = await mountTwin(doc, twin);
      try {
        assert.equal(typeof mounted.dispose.onFrame, 'function', 'dispose.onFrame is a function');
        assert.equal(typeof mounted.dispose.onStatus, 'function', 'dispose.onStatus is a function');
        mounted.dispose.onStatus(STATUS);
        mounted.dispose.onFrame(waveFrame(twin));
        await flush();
        const stream = mounted.root.querySelector('[data-twin-stream]');
        assert.ok(stream, '[data-twin-stream] is rendered inside the twin workbench');
        const text = stream.textContent;
        assert.match(text, /wave\s*1\b/i, 'shows the wave');
        for (const asset of twin.silent) {
          assert.match(text, new RegExp(`${escapeRe(asset)}[\\s\\S]{0,120}Unknown`), `${asset} is shown as Unknown`);
          assert.doesNotMatch(text, new RegExp(`${escapeRe(asset)}[\\s\\S]{0,120}\\b0(\\.0+)?\\b`), `${asset} is never shown as 0`);
        }
      } finally {
        mounted.stop();
      }
    });
  });

  test(`D74e ${twin.id} ${twin.name} rejects malformed frames without changing rendered state`, async () => {
    await withDom({}, async doc => {
      const mounted = await mountTwin(doc, twin);
      try {
        assert.equal(typeof mounted.dispose.onFrame, 'function', 'dispose.onFrame is a function');
        assert.equal(typeof mounted.dispose.onStatus, 'function', 'dispose.onStatus is a function');
        mounted.dispose.onStatus(STATUS);
        mounted.dispose.onFrame(waveFrame(twin));
        await flush();
        const before = mounted.root.textContent;
        const bad = {
          'null frame': null,
          'wrong domain': waveFrame(twin, { domain: twin.other }),
          'empty rows': waveFrame(twin, { rows: [] }),
          'oversize rows (65)': waveFrame(twin, { rows: Array.from({ length: 65 }, () => silentRow(twin.silent[0])) }),
          'wave 0': waveFrame(twin, { wave: 0 }),
          'wave 11': waveFrame(twin, { wave: 11 }),
          'non-object row': waveFrame(twin, { rows: [null] }),
        };
        for (const [label, frame] of Object.entries(bad)) {
          assert.throws(() => mounted.dispose.onFrame(frame), undefined, `${label} must throw`);
        }
        await flush();
        assert.equal(mounted.root.textContent, before, 'rendered state unchanged after rejected frames');
      } finally {
        mounted.stop();
      }
    });
  });
  test(`D74e ${twin.id} ${twin.name} rejects out-of-order waves and malformed entity ids`, async () => {
    await withDom({}, async doc => {
      const mounted = await mountTwin(doc, twin);
      try {
        mounted.dispose.onStatus(STATUS);
        mounted.dispose.onFrame(waveFrame(twin, { wave: 3 }));
        await flush();
        const before = mounted.root.textContent;
        assert.throws(() => mounted.dispose.onFrame(waveFrame(twin, { wave: 2 })), /Out-of-order/, 'wave 2 after 3 on one run');
        for (const bad of ['<script>bad</script>', 'X'.repeat(40)]) {
          assert.throws(() => mounted.dispose.onFrame(waveFrame(twin, { wave: 4, rows: [silentRow(twin.silent[0]), { ...silentRow('OK-1'), EntityId: bad, DeviceId: bad }] })), undefined, `entity ${bad.slice(0, 12)} must throw`);
        }
        await flush();
        assert.equal(mounted.root.textContent, before, 'rendered state unchanged');
      } finally {
        mounted.stop();
      }
    });
  });

  test(`D74e ${twin.id} ${twin.name} non-healthy statuses clear Live and onFrame never promotes itself`, async () => {
    await withDom({}, async doc => {
      const mounted = await mountTwin(doc, twin);
      try {
        const state = () => mounted.root.querySelector('[data-twin-stream] .tw-stream-badge').getAttribute('data-stream-state');
        mounted.dispose.onFrame(waveFrame(twin));
        await flush();
        assert.equal(state(), 'snapshot', 'onFrame alone never shows live');
        mounted.dispose.onStatus(STATUS);
        await flush();
        assert.equal(state(), 'live');
        mounted.dispose.onStatus('S20261227T1200Z · Use the original Fabric account to continue. Snapshot retained: wave 1/10. Press Resume telemetry afterwards.');
        await flush();
        assert.ok(['delayed', 'unavailable'].includes(state()), `wrong-account status gave ${state()}`);
        mounted.dispose.onStatus(STATUS);
        assert.equal(state(), 'live');
        mounted.dispose.onStatus('Unexpected gateway notice');
        await flush();
        assert.equal(state(), 'unavailable');
        mounted.dispose.onStatus(STATUS);
        assert.equal(state(), 'live');
        mounted.dispose.onStatus('Eventhouse wave 0/10');
        assert.equal(state(), 'unavailable', 'wave 0/10 is not live');
        mounted.dispose.onStatus(STATUS);
        assert.equal(state(), 'live');
        mounted.dispose.onStatus('Eventhouse wave 99/10');
        assert.equal(state(), 'unavailable', 'wave 99/10 is not live');
      } finally {
        mounted.stop();
      }
    });
  });

  test(`D74e ${twin.id} ${twin.name} interrupted status leaves the Live badge`, async () => {
    await withDom({}, async doc => {
      const mounted = await mountTwin(doc, twin);
      try {
        const stream = () => mounted.root.querySelector('[data-twin-stream]');
        assert.match(stream().textContent, /^Snapshot · Synthetic · Not live · Wave Unknown/, 'offline initial state');
        assert.doesNotMatch(stream().textContent, /\u2014/, 'no em dash');
        mounted.dispose.onStatus(STATUS);
        mounted.dispose.onFrame(waveFrame(twin));
        await flush();
        assert.match(stream().querySelector('.tw-stream-badge').textContent, /^Live/);
        mounted.dispose.onStatus('Telemetry interrupted');
        await flush();
        const badge = stream().querySelector('.tw-stream-badge');
        assert.equal(badge.getAttribute('data-stream-state'), 'delayed');
        assert.doesNotMatch(badge.textContent, /^Live/, 'badge no longer says Live');
        assert.equal(stream().getAttribute('aria-live'), null, 'outer strip is not a live region');
        assert.equal(stream().querySelectorAll('.tw-wave-tick').length, 10, 'ten ticks');
      } finally {
        mounted.stop();
      }
    });
  });
}

test('D74e telecom Docklands-09 with a null value is Unknown and does not add GNB-09 or MW-409', async () => {
  const twin = TWINS[1];
  await withDom({}, async doc => {
    const mounted = await mountTwin(doc, twin);
    try {
      const ok = id => ({ ...silentRow(id), Value: 5, Quality: 'ok', State: 'ok', SilentSec: 0 });
      mounted.dispose.onStatus(STATUS);
      mounted.dispose.onFrame(waveFrame(twin, { rows: ['Harbor-Alpha', 'Harbor-Beta', 'Midtown-Alpha', 'East-Port'].map(ok).concat(silentRow('Docklands-09')) }));
      await flush();
      const text = mounted.root.querySelector('[data-twin-stream]').textContent;
      assert.match(text, /Docklands-09: Unknown/);
      assert.match(text, /Live 4 · Silent 1/);
      assert.doesNotMatch(text, /GNB-09|MW-409/);
    } finally {
      mounted.stop();
    }
  });
});

test('D74e connected.mjs passes a twin adapter (onFrame and onStatus) for 16, 18 and 20', async () => {
  const src = await readFile(new URL('../src/connected.mjs', import.meta.url), 'utf8');
  assert.ok(src.includes('onFrame') && src.includes('onStatus'), 'connected.mjs calls onFrame and onStatus');
  const lines = src.split('\n');
  for (const id of ['16', '18', '20']) {
    assert.ok(
      lines.some(line => line.includes(`'${id}'`) && /twin/i.test(line)),
      `connected.mjs wires a twin adapter for ${id}`,
    );
  }
});
