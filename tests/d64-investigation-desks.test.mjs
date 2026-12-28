// D64 TDD behavioural suite:
// - D64.1 (03 Root Cause Investigator): Investigation desk with closed-incident queue,
//   At stop vs At review knowledge-cut toggle (hiding next-day recorded inspection INSP-0950 At stop),
//   two-sided hypothesis stance filter (Supports / Contradicts with matched control run),
//   categorical causal asset graph with cycle-safe one-hop expansion, and unioned stop lanes.
// - D64.2 (13 Palafabric): Correction desk with Original | Corrected two-column service strip
//   (withholding future cut at 09:30, underlining changed wording at 10:30, expandable offers),
//   Trace notices lane (dashed copies edge + hooked withdraws/corrects edge only at 10:30),
//   and non-persistent Build brief review gate (blocked on Unknown Archives, discard prompt on cut switch).

import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import samples from '../src/sample-data.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';

class FakeClassList {
  constructor(owner) { this._o = owner; }
  _set() { return new Set((this._o.className || '').split(/\s+/).filter(Boolean)); }
  _sync(s) { this._o.className = [...s].join(' '); }
  add(...tokens) { const s = this._set(); tokens.forEach(t => t && s.add(t)); this._sync(s); }
  remove(...tokens) { const s = this._set(); tokens.forEach(t => s.delete(t)); this._sync(s); }
  toggle(t, force) {
    const s = this._set();
    const on = force === undefined ? !s.has(t) : Boolean(force);
    if (on) s.add(t); else s.delete(t);
    this._sync(s);
    return on;
  }
  contains(t) { return this._set().has(t); }
}

class FakeNode {
  constructor(tag, ns = null) {
    this.tagName = String(tag).toUpperCase();
    this.namespaceURI = ns;
    this.className = '';
    this.classList = new FakeClassList(this);
    this.attributes = new Map();
    this.dataset = {};
    this.childNodes = [];
    this.parentNode = null;
    this._listeners = {};
    this._text = '';
    this.value = '';
    this.hidden = false;
    this.disabled = false;
    this.isConnected = true;
  }
  get children() { return this.childNodes; }
  get textContent() {
    if (!this.childNodes.length) return this._text;
    return this._text + this.childNodes.map(c => c.textContent).join('');
  }
  set textContent(v) {
    this._text = String(v ?? '');
    this.childNodes = [];
  }
  setAttribute(k, v) {
    const str = String(v);
    this.attributes.set(k, str);
    if (k === 'class') this.className = str;
    if (k === 'disabled') this.disabled = true;
    if (k.startsWith('data-')) {
      const prop = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      this.dataset[prop] = str;
    }
  }
  getAttribute(k) {
    if (k === 'class') return this.className || null;
    return this.attributes.has(k) ? this.attributes.get(k) : null;
  }
  removeAttribute(k) {
    this.attributes.delete(k);
    if (k === 'class') this.className = '';
    if (k === 'disabled') this.disabled = false;
  }
  appendChild(child) {
    if (child === null || child === undefined) return child;
    const node = typeof child === 'string'
      ? Object.assign(new FakeNode('#text'), { _text: child })
      : child;
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }
  append(...items) { items.forEach(i => this.appendChild(i)); }
  replaceChildren(...items) {
    this.childNodes = [];
    this._text = '';
    this.append(...items);
  }
  addEventListener(type, fn) {
    (this._listeners[type] ??= []).push(fn);
  }
  removeEventListener(type, fn) {
    const arr = this._listeners[type];
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx >= 0) arr.splice(idx, 1);
  }
  dispatch(type, extra = {}) {
    if (type === 'click' && this.disabled) return;
    const evt = {
      type,
      target: extra.target ?? this,
      currentTarget: this,
      preventDefault() {},
      stopPropagation() {},
      ...extra,
    };
    for (const fn of [...(this._listeners[type] ?? [])]) fn(evt);
  }
  click() { this.dispatch('click'); }
}

function installDom() {
  const body = new FakeNode('body');
  globalThis.document = {
    documentElement: new FakeNode('html'),
    createElement: tag => new FakeNode(tag),
    createElementNS: (ns, tag) => new FakeNode(tag, ns),
  };
  globalThis.window = {
    matchMedia: q => ({ matches: q.includes('reduce') }),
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

afterEach(() => {
  delete globalThis.document;
  delete globalThis.window;
  delete globalThis.matchMedia;
});

test('D64.1: 03 Root Cause Investigator desk enforces At stop vs At review knowledge cut on late inspection INSP-0950, two-sided Contradicts control run without changing counts, and causal asset lanes', () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.appendChild(host);
  const dispose = mountSystemTwin(host, '03', recordsFor('03'));

  const desk = findAll(host, n => n.getAttribute?.('data-rca-desk') === 'investigation')[0];
  assert.ok(desk, '03 must render the Investigation Desk companion');

  // Causal graph + shared relative-minute lanes render
  const graph = findAll(desk, n => n.getAttribute?.('data-rca-graph') === 'causal')[0];
  const lanes = findAll(desk, n => n.getAttribute?.('data-rca-timeline') === 'lanes')[0];
  assert.ok(graph && lanes, '03 desk must render directed causal asset graph and relative-minute asset lanes');

  // Default knowledge cut is At stop: late-recorded inspection INSP-0950 (observed 09:50, recorded next day) MUST NOT appear!
  const atStopBtn = findAll(desk, n => n.getAttribute?.('data-rca-cut') === 'at-stop')[0];
  const atReviewBtn = findAll(desk, n => n.getAttribute?.('data-rca-cut') === 'at-review')[0];
  assert.ok(atStopBtn && atReviewBtn, '03 desk must expose At stop and At review knowledge-cut buttons');
  assert.equal(atStopBtn.getAttribute('aria-pressed'), 'true', 'At stop is active by default');
  assert.ok(!desk.textContent.includes('INSP-0950'), 'Late-recorded inspection INSP-0950 must be absent At stop');

  // Switch to At review: INSP-0950 appears with observed vs recorded timestamps
  atReviewBtn.click();
  assert.ok(desk.textContent.includes('INSP-0950'), 'At review reveals next-day recorded inspection INSP-0950');

  // Return to At stop: INSP-0950 is removed again
  atStopBtn.click();
  assert.ok(!desk.textContent.includes('INSP-0950'), 'Returning At stop removes late-recorded inspection INSP-0950');

  // Hypothesis Contradicts filter shows matched normal run RUN-CTRL-088 without mutating Candidate signals KPI count
  const kpiBefore = findAll(host, n => n.classList?.contains('tw-kpi')).map(k => k.textContent).join(' | ');
  const contradictsBtn = findAll(desk, n => n.getAttribute?.('data-rca-stance') === 'contradicts')[0];
  assert.ok(contradictsBtn, '03 notebook must expose Contradicts filter');
  contradictsBtn.click();
  assert.ok(desk.textContent.includes('RUN-CTRL-088'), 'Contradicts stance surfaces matched control run with routine heat spike and no stop');
  const kpiAfter = findAll(host, n => n.classList?.contains('tw-kpi')).map(k => k.textContent).join(' | ');
  assert.equal(kpiAfter, kpiBefore, 'Inspecting Contradicts must not change event or downtime counts');

  dispose();
});

test('D64.2: 13 Palafabric Correction Desk withholds later cut at 09:30, underlines wording diff and shows hooked withdraws edge at 10:30, blocks Mark reviewed on Unknown Archives, and confirms discard on cut change', () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.appendChild(host);
  const dispose = mountSystemTwin(host, '13', recordsFor('13'));

  const desk = findAll(host, n => n.getAttribute?.('data-palafabric-desk') === 'correction')[0];
  assert.ok(desk, '13 must render the Correction Desk companion');

  // At 09:30 (Original cut): N21 v2 and its hooked withdraws edge are NOT visible; dashed copies edge IS visible
  const copiesEdges0930 = findAll(desk, n => n.getAttribute?.('data-edge-kind') === 'copies');
  const withdrawEdges0930 = findAll(desk, n => n.getAttribute?.('data-edge-kind') === 'withdraws');
  assert.ok(copiesEdges0930.length >= 1, 'Trace notices at 09:30 must render dashed copies edge back to N21 v1');
  assert.equal(withdrawEdges0930.length, 0, 'At 09:30 Original cut, 10:15 N21 v2 withdrawal edge must remain hidden');
  assert.equal(findAll(desk, n => n.tagName === 'U').length, 0, 'At 09:30 Original cut, future wording diff must not leak');

  // Expand Library offers -> shows Book returns & Study seats
  const expandLib = findAll(desk, n => n.getAttribute?.('data-pala-expand') === 'Library')[0];
  assert.ok(expandLib, 'Service rows must expand into child offers');
  expandLib.click();
  assert.ok(desk.textContent.includes('Book returns') && desk.textContent.includes('Study seats'),
    'Expanding Library displays Book returns and Study seats offers');

  // Select Unknown service Archives -> Build brief Mark reviewed button MUST remain disabled!
  const archivesRow = findAll(host, n => n.getAttribute?.('data-node-row') === 'svc-Archives')[0];
  archivesRow.click();
  let markBtn = findAll(desk, n => n.getAttribute?.('data-brief-mark-reviewed') !== null)[0];
  assert.ok(markBtn, 'Build brief panel must expose Mark reviewed button');
  assert.equal(markBtn.disabled, true, 'Unknown service (Archives) must block Mark reviewed');

  // Step forward to 10:30 Corrected cut
  const nextStepBtn = findAll(host, n => n.getAttribute?.('aria-label') === 'Next step')[0];
  nextStepBtn.click();

  // At 10:30: Original | Corrected comparison underlines changed wording on Reading room and shows hooked N21 v2 withdraws edge
  const underlined = findAll(desk, n => n.tagName === 'U');
  assert.ok(underlined.length >= 1, 'At 10:30 Corrected cut, changed notice wording must be underlined');
  const withdrawEdges1030 = findAll(desk, n => n.getAttribute?.('data-edge-kind') === 'withdraws');
  assert.ok(withdrawEdges1030.length >= 1, 'At 10:30 Corrected cut, hooked N21 v2 withdraws edge appears in Trace notices');

  // Select Reading room at 10:30, inspect citations + choose tabletop question -> Mark reviewed unlocks!
  const readingRow = findAll(host, n => n.getAttribute?.('data-node-row') === 'svc-Reading room')[0];
  readingRow.click();
  for (const cite of findAll(desk, n => n.getAttribute?.('data-cite-check') !== null)) {
    cite.click();
  }
  const scopeQ = findAll(desk, n => n.getAttribute?.('data-brief-question') === 'scope')[0];
  assert.ok(scopeQ, 'Build brief must offer Discuss scope tabletop question');
  scopeQ.click();

  markBtn = findAll(desk, n => n.getAttribute?.('data-brief-mark-reviewed') !== null)[0];
  assert.equal(markBtn.disabled, false, 'Checking citations and choosing tabletop question unlocks Mark reviewed on known service');
  markBtn.click();
  assert.ok(desk.textContent.includes('Reviewed (tabletop only'), 'Clicking Mark reviewed records local tabletop review state');

  // Attempt to reset brief or return to 09:30 -> triggers discard confirmation instead of silently carrying review!
  const resetBrief = findAll(desk, n => n.getAttribute?.('data-brief-reset') !== null)[0];
  resetBrief.click();
  const confirmDiscard = findAll(desk, n => n.getAttribute?.('data-brief-confirm-discard') !== null)[0];
  assert.ok(confirmDiscard, 'Resetting or changing cut with an active brief prompts discard confirmation');
  confirmDiscard.click();
  assert.ok(!desk.textContent.includes('Reviewed (tabletop only'), 'Confirming discard clears local tabletop brief');

  dispose();
});

test('D80+: 03 RCA Workbench delivers Plant OEE & Six Big Losses breakdown, 12-batch stream selection, CMMS/Invoice/Past-RCA dossier, and CAPA queue persistence', () => {
  const body = installDom();
  const host = new FakeNode('div');
  body.appendChild(host);
  const dispose = mountSystemTwin(host, '03', recordsFor('03'));

  const desk = findAll(host, n => n.getAttribute?.('data-rca-desk') === 'investigation')[0];
  assert.ok(desk, '03 RCA workbench mounted');

  // 1) Visual Plant OEE + Six Big Losses section
  const oeeSec = findAll(desk, n => n.getAttribute?.('data-rca-oee') === 'plant')[0];
  assert.ok(oeeSec, 'Plant OEE visual breakdown section must render');
  assert.ok(oeeSec.textContent.includes('73.7%'), 'Plant OEE 73.7% shown');
  assert.ok(findAll(oeeSec, n => n.getAttribute?.('data-rca-eq-map') === 'AST-FIL-02')[0], 'Equipment OEE map shows AST-FIL-02');
  assert.ok(oeeSec.textContent.includes('336m'), 'Six Big Losses waterfall reconciles to 336m valuable operating time');

  // 2) Stream & 12-batch quality explorer defaults to low-quality batch B-2026-1218-04 (68.4) and switches to B-2026-1218-09 (74.2)
  const streamSec = findAll(desk, n => n.getAttribute?.('data-rca-stream') === 'batches')[0];
  assert.ok(streamSec.textContent.includes('B-2026-1218-04') && streamSec.textContent.includes('68.4'));
  const b09Pill = findAll(desk, n => n.getAttribute?.('data-rca-batch-pill') === 'B-2026-1218-09')[0];
  assert.ok(b09Pill, 'Low-quality rework batch B-2026-1218-09 pill must be selectable');
  b09Pill.click();
  const updatedStream = findAll(desk, n => n.getAttribute?.('data-rca-stream') === 'batches')[0];
  assert.ok(updatedStream.textContent.includes('ACTIVE: B-2026-1218-09 (74.2)'), 'Selecting B09 updates synchronized batch stream');

  // 3) Supporting Dossier exposes Maintenance Slips (MWO-8841), Parts Invoices (INV-2026-9912), and Equipment Past RCAs (RCA-2026-089)
  assert.ok(desk.textContent.includes('MWO-8841'), 'CMMS maintenance slip MWO-8841 present');
  assert.ok(desk.textContent.includes('INV-2026-9912'), 'Parts invoice INV-2026-9912 present');
  assert.ok(desk.textContent.includes('RCA-2026-089'), 'Connected past equipment RCA-2026-089 present');

  const pakEqBtn = findAll(desk, n => n.getAttribute?.('data-rca-eq-filter') === 'AST-PAK-01')[0];
  pakEqBtn.click();
  const histBox = findAll(desk, n => n.getAttribute?.('data-rca-history') === 'equipment')[0];
  assert.ok(histBox.textContent.includes('RCA-2026-112') && !histBox.textContent.includes('RCA-2026-089'),
    'Equipment filter isolates past RCAs connected to AST-PAK-01');

  // 4) Formulate RCA + CAPA proposals and save to queue
  const queueBefore = findAll(desk, n => n.getAttribute?.('data-rca-queued-id') !== null).length;
  const submitBtn = findAll(desk, n => n.getAttribute?.('data-rca-submit') === 'queue')[0];
  assert.ok(submitBtn, 'Save RCA & Proposals to Queue button exists');
  submitBtn.click();
  const queueAfter = findAll(desk, n => n.getAttribute?.('data-rca-queued-id') !== null).length;
  assert.equal(queueAfter, queueBefore + 1, 'Submitting RCA appends new CAPA package to governance queue');
  assert.ok(desk.textContent.includes('QUEUED FOR QA & RELIABILITY SIGN-OFF'));

  dispose();
});
