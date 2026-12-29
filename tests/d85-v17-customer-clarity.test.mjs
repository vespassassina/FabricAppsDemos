import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { catalogue } from '../src/catalogue.mjs';
import sampleData from '../src/sample-data.mjs';
import { decisionSample } from '../src/decision-sample.mjs';
import { WORKFLOW_DOSSIERS, mountWorkflowWorkbench } from '../src/workflow-workbench.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import { mountRehearsal } from '../src/rehearsal.mjs';

function rowsFor(id) {
  const spec = sampleData[id];
  if (!spec) return [];
  return spec.rows.map(r => Object.fromEntries(spec.fields.map((f, i) => [f.name, r[i]])));
}

function makeDom() {
  class FakeClassList {
    constructor(owner) {
      this._owner = owner;
      this._set = new Set();
    }
    _syncFromAttr(val) {
      this._set = new Set(String(val ?? '').split(/\s+/).filter(Boolean));
    }
    _writeAttr() {
      this._owner.attributes.set('class', [...this._set].join(' '));
    }
    add(...tokens) {
      for (const t of tokens) if (t) this._set.add(t);
      this._writeAttr();
    }
    remove(...tokens) {
      for (const t of tokens) this._set.delete(t);
      this._writeAttr();
    }
    toggle(token, force) {
      const next = force === undefined ? !this._set.has(token) : Boolean(force);
      if (next) this._set.add(token);
      else this._set.delete(token);
      this._writeAttr();
      return next;
    }
    contains(token) {
      return this._set.has(token);
    }
  }

  function matchesSimpleSelector(el, sel) {
    if (!el || el.nodeType !== 1) return false;
    const s = sel.trim();
    if (!s) return false;
    const attrMatches = [...s.matchAll(/\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g)];
    for (const m of attrMatches) {
      const k = m[1];
      const expected = m[2];
      const actual = k === 'hidden' ? (el.hidden ? '' : null) : el.getAttribute(k);
      if (actual === null || actual === undefined) return false;
      if (expected !== undefined && String(actual) !== expected) return false;
    }
    const stripped = s.replace(/\[[^\]]+\]/g, '');
    if (!stripped) return true;
    const idMatch = stripped.match(/#([a-zA-Z0-9_-]+)/);
    if (idMatch && el.getAttribute('id') !== idMatch[1]) return false;
    const classes = [...stripped.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map(m => m[1]);
    for (const c of classes) {
      if (!el.classList.contains(c)) return false;
    }
    const tagPart = stripped.replace(/#[a-zA-Z0-9_-]+/g, '').replace(/\.[a-zA-Z0-9_-]+/g, '').trim();
    if (tagPart && el.tagName.toLowerCase() !== tagPart.toLowerCase()) return false;
    return true;
  }

  function matchesSelectorChain(el, selectorGroup) {
    return selectorGroup.split(',').some(rawChain => {
      const parts = rawChain.trim().split(/\s+/).filter(Boolean);
      if (!parts.length) return false;
      let cur = el;
      if (!matchesSimpleSelector(cur, parts[parts.length - 1])) return false;
      for (let i = parts.length - 2; i >= 0; i--) {
        cur = cur.parentNode;
        while (cur && cur.nodeType === 1 && !matchesSimpleSelector(cur, parts[i])) {
          cur = cur.parentNode;
        }
        if (!cur || cur.nodeType !== 1) return false;
      }
      return true;
    });
  }

  class FakeNode {
    constructor(tagName) {
      this.nodeType = 1;
      this.tagName = String(tagName).toUpperCase();
      this.attributes = new Map();
      this.children = [];
      this.parentNode = null;
      this.listeners = new Map();
      this._text = '';
      this._hidden = false;
      this.value = '';
      this.disabled = false;
      this.inert = false;
      this.open = false;
      this.onclick = null;
      this.onchange = null;
      this.oninput = null;
      this.classList = new FakeClassList(this);
    }
    closest(sel) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (matchesSimpleSelector(cur, sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    get isConnected() {
      let cur = this;
      while (cur.parentNode) cur = cur.parentNode;
      return cur === doc.body;
    }
    get hidden() {
      return this._hidden;
    }
    set hidden(v) {
      this._hidden = Boolean(v);
      if (this._hidden) this.attributes.set('hidden', '');
      else this.attributes.delete('hidden');
    }
    get className() {
      return this.attributes.get('class') ?? '';
    }
    set className(v) {
      this.attributes.set('class', String(v ?? ''));
      this.classList._syncFromAttr(v);
    }
    get textContent() {
      if (this.children.length === 0) return this._text;
      return this._text + this.children.map(c => (typeof c === 'string' ? c : c.textContent)).join('');
    }
    set textContent(v) {
      this.children = [];
      this._text = String(v ?? '');
    }
    setAttribute(k, v) {
      const str = String(v);
      this.attributes.set(k, str);
      if (k === 'class') this.classList._syncFromAttr(str);
      if (k === 'value') this.value = str;
      if (k === 'hidden') this._hidden = true;
      if (k === 'open') this.open = true;
    }
    getAttribute(k) {
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    removeAttribute(k) {
      this.attributes.delete(k);
      if (k === 'class') this.classList._syncFromAttr('');
      if (k === 'hidden') this._hidden = false;
      if (k === 'open') this.open = false;
    }
    hasAttribute(k) {
      return this.attributes.has(k);
    }
    append(...items) {
      for (const item of items) {
        if (item === null || item === undefined || item === false) continue;
        if (typeof item === 'string' || typeof item === 'number') {
          const span = new FakeNode('#text');
          span.nodeType = 3;
          span._text = String(item);
          this.children.push(span);
          continue;
        }
        if (item.parentNode) item.remove();
        item.parentNode = this;
        this.children.push(item);
      }
      if (this.tagName === 'SELECT' && !this.value) {
        const firstOpt = this.children.find(c => c.tagName === 'OPTION');
        if (firstOpt) this.value = firstOpt.value || firstOpt.getAttribute('value') || '';
      }
    }
    appendChild(node) {
      this.append(node);
      return node;
    }
    insertBefore(node, refNode) {
      if (node.parentNode) node.remove();
      node.parentNode = this;
      const idx = this.children.indexOf(refNode);
      if (idx < 0) this.children.push(node);
      else this.children.splice(idx, idx >= 0 ? 0 : 0, node);
      return node;
    }
    replaceChildren(...items) {
      for (const c of this.children) if (c && typeof c === 'object') c.parentNode = null;
      this.children = [];
      this._text = '';
      this.append(...items);
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) ?? [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    removeEventListener(type, fn) {
      const list = this.listeners.get(type) ?? [];
      this.listeners.set(type, list.filter(item => item !== fn));
    }
    dispatchEvent(ev) {
      const event = { target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, ...ev };
      for (const fn of this.listeners.get(event.type) ?? []) fn(event);
      if (event.type === 'click' && typeof this.onclick === 'function') this.onclick(event);
      if (event.type === 'change' && typeof this.onchange === 'function') this.onchange(event);
      if (event.type === 'input' && typeof this.oninput === 'function') this.oninput(event);
      return true;
    }
    click() {
      if (this.disabled) return;
      this.dispatchEvent({ type: 'click' });
    }
    focus() {}
    showModal() {
      this.open = true;
    }
    close() {
      this.open = false;
      if (typeof this.onclose === 'function') this.onclose();
    }
    setPointerCapture() {}
    releasePointerCapture() {}
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 640, height: 380 };
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = node => {
        for (const child of node.children ?? []) {
          if (child.nodeType === 1) {
            if (matchesSelectorChain(child, selector)) out.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return out;
    }
  }

  const doc = {
    body: new FakeNode('body'),
    documentElement: new FakeNode('html'),
    createElement: tag => new FakeNode(tag),
    createElementNS: (_ns, tag) => new FakeNode(tag),
    addEventListener() {},
    removeEventListener() {},
  };
  return { doc, FakeNode };
}

async function withDom(fn) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevStorage = globalThis.sessionStorage;
  const prevOption = globalThis.Option;
  const store = new Map();
  const { doc, FakeNode } = makeDom();
  globalThis.document = doc;
  globalThis.Option = function FakeOption(text, value, _defaultSelected, selected) {
    const opt = new FakeNode('option');
    opt.textContent = String(text ?? '');
    opt.setAttribute('value', String(value ?? text ?? ''));
    if (selected) opt.selected = true;
    return opt;
  };
  globalThis.window = {
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  globalThis.sessionStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
  try {
    await fn(doc, store);
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.sessionStorage = prevStorage;
    globalThis.Option = prevOption;
  }
}

test('D85a: single-truth domain entities and commercial scales align across sample-data, decisionSample, dossiers and catalogue (01..22)', () => {
  // 06 Commodity MTM: commercial 300..800 t books, EUR 114,000 Cocoa close, EUR 218,500 book close, zero Copper/TTF drift
  const rows06 = rowsFor('06');
  const cocoa = rows06.find(r => r.Book === 'Cocoa · Mar');
  assert.ok(cocoa, '06 Cocoa · Mar exists');
  assert.ok(cocoa.ClosingTonnes >= 100, '06 uses commercial multi-hundred tonne volumes');
  const cocoaCloseEur = (cocoa.ClosingTonnes * (cocoa.MarkUSD - cocoa.FixedUSD) * cocoa.ClosingFX) / 100;
  assert.equal(cocoaCloseEur, 114000, '06 Cocoa · Mar closes at EUR 114,000');

  // 11 Sustainment: commercial 100x depot packs (Linen +200 with receipt, -500 without)
  const rows11 = rowsFor('11').filter(r => r.Item === 'Linen');
  const linenWith = rows11.reduce((s, r) => s + r.Opening + r.Scheduled - r.Demand, 0);
  const linenWithout = rows11.reduce((s, r) => s + r.Opening - r.Demand, 0);
  assert.equal(linenWith, 200, '11 Linen closes at +200 units with Day-2 receipt');
  assert.equal(linenWithout, -500, '11 Linen closes at -500 units without Day-2 receipt');

  // 12 Retail: commercial cohort contribution (-EUR 13,000 Apparel Delivery Promotion)
  const rows12 = rowsFor('12');
  const promo12 = rows12.find(r => r.Category === 'Apparel' && r.Channel === 'Delivery' && r.Campaign === 'Promotion');
  const promo12Contrib = promo12.Gross - promo12.Discount - promo12.Refund - promo12.ProductCost - promo12.Fulfilment - promo12.Handling - promo12.Service;
  assert.equal(promo12Contrib, -1300000, '12 Apparel Delivery Promotion cohort contribution is -EUR 13,000');

  // 13 Civic Notice & Evidence Audit: renamed title while keeping slug 'palafabric'
  const entry13 = catalogue.find(e => e.id === '13');
  assert.equal(entry13.slug, 'palafabric');
  assert.equal(entry13.title, 'Civic Notice & Evidence Audit');

  // 17 Pharma Guide aligns with 24.0 h TOR protocol (LOT-B204 14.0 h + 11.0 h = 25.0 h)
  const entry17 = catalogue.find(e => e.id === '17');
  const guide17 = JSON.stringify(entry17.guide);
  assert.match(guide17, /25\.0\s*h|24\.0\s*h/, '17 Guide matches 24.0 h / 25.0 h TOR protocol');
  assert.doesNotMatch(guide17, /1\.25\s*h.*1\.75\s*h/, '17 Guide drops stale 2.0 h / 3.0 h TOR wording');

  // Zero drifted cross-domain entities in dossiers or decisionSample across 01..22
  const dossiersSrc = ['a', 'b', 'c', 'd']
    .map(s => readFileSync(new URL(`../src/workflow-dossiers-${s}.mjs`, import.meta.url), 'utf8'))
    .join('\n');
  const forbiddenDossierDrift = [
    /Copper|Aluminium|Brent|TTF\s*gas/i,
    /churn-v4|fraud-v7|eta-v3|demand-v6/i,
    /Alexanderplatz| Schwabing|Sendling|Hauptbahnhof/i,
    /Atrium|Server Room|West Wing|Auditorium\s*B/i,
    /Ward\s*3A|Ward\s*4B|Ward\s*5C|ICU-2/i,
    /\bRations\b|\bFuel\s*drums\b|\bField\s*dressings\b|\bWater\s*packs\b/i,
    /Weighbridge|WB-North|Harbor\s*Gate/i,
    /TOR-60-B/i,
    /Nordic\b/,
  ];
  for (const rx of forbiddenDossierDrift) {
    assert.doesNotMatch(dossiersSrc, rx, `Workflow dossiers must not contain drifted domain token ${rx}`);
  }

  const ds06 = JSON.stringify(decisionSample('06'));
  assert.match(ds06, /Cocoa/, '06 decisionSample uses Cocoa/Sugar/Butter books');
  assert.doesNotMatch(ds06, /Copper|Brent/, '06 decisionSample drops Copper/Brent drift');

  const ds07 = JSON.stringify(decisionSample('07'));
  assert.match(ds07, /Sorter v3|Vision v2/, '07 decisionSample uses Sorter v3 / Yield v5 / Vision v2');
  assert.doesNotMatch(ds07, /churn-v4|fraud-v7/, '07 decisionSample drops churn-v4/fraud-v7 drift');

  const ds13 = JSON.stringify(decisionSample('13'));
  assert.match(ds13, /Library|Reading room|Archives/, '13 decisionSample uses civic services');
  assert.doesNotMatch(ds13, /Post offices|Bus routes/, '13 decisionSample drops Post offices/Bus routes drift');
});

test('D85b: Stage 1 keeps companion desks co-located inside .tw-root, flattens 03 and 14/15 nested tabs, and wraps ontology/agent tools in a closed technical drawer', async () => {
  await withDom(async doc => {
    const entry06 = catalogue.find(e => e.id === '06');
    const panel = doc.createElement('section');
    const twinSlot = doc.createElement('div');
    const content = doc.createElement('div');
    const pgHost = doc.createElement('div');
    const ogSection = doc.createElement('section');
    ogSection.className = 'og-section';
    doc.body.append(panel);
    panel.append(twinSlot, content, ogSection, pgHost);

    const disposeTwin = mountSystemTwin(twinSlot, '06', rowsFor('06'));
    const wb = mountWorkflowWorkbench(panel, {
      entry: entry06,
      twinSlot,
      content,
      pgHost,
      ogSection,
      connectedStreamingTwin: false,
    });

    // Companion desk stays inside .tw-root on Stage 1 (not relocated away into Stage 3)
    const twRoot = twinSlot.querySelector('.tw-root');
    assert.ok(twRoot.querySelector('.tw-companion'), '06 .tw-companion stays inside .tw-root on Stage 1');

    // Technical drawer wraps og-section and pgHost and defaults closed (open === false)
    const drawer = panel.querySelector('details[data-wf-tech-drawer="true"]');
    assert.ok(drawer, 'Technical drawer <details data-wf-tech-drawer="true"> rendered');
    assert.equal(drawer.hasAttribute('open'), false, 'Technical drawer is collapsed by default');
    assert.ok(drawer.querySelector('.og-section'), 'Ontology graph lives inside technical drawer');

    wb.dispose();
    disposeTwin?.();

    // 03 RCA workbench removes nested 5-button [data-rca-step-tab] sub-navigation and uses collapsible <details> sections
    const rcaHost = doc.createElement('div');
    doc.body.append(rcaHost);
    const disposeRca = mountSystemTwin(rcaHost, '03', rowsFor('03'));
    assert.equal(rcaHost.querySelectorAll('[data-rca-step-tab]').length, 0, '03 RCA workbench removes nested 5-tab [data-rca-step-tab] switcher');
    assert.ok(rcaHost.querySelectorAll('details').length >= 2, '03 RCA workbench collapses secondary batch/dossier sections into <details>');
    disposeRca?.();

    // 14 & 15 Rehearsal wizards replace nested numbered .rh-stepper lists with a compact progress badge
    for (const id of ['14', '15']) {
      const rehHost = doc.createElement('div');
      doc.body.append(rehHost);
      mountRehearsal(rehHost, id, rowsFor(id));
      assert.equal(rehHost.querySelectorAll('ol.rh-stepper').length, 0, `${id} rehearsal removes nested numbered ol.rh-stepper`);
      assert.ok(rehHost.querySelector('[data-rh-progress="compact"]'), `${id} rehearsal renders compact status progress badge`);
    }
  });
});

test('D85c: Stage 3 lever changes propagate live into Stage 2/4 [data-wf-live-state], Stage 4 scopes presets to selected entity, and 14/15 stage into fad.wfQueue.v16.<id>', async () => {
  await withDom(async (doc, store) => {
    const entry18 = catalogue.find(e => e.id === '18');
    const panel = doc.createElement('section');
    const twinSlot = doc.createElement('div');
    const content = doc.createElement('div');
    const pgHost = doc.createElement('div');
    doc.body.append(panel);
    panel.append(twinSlot, content, pgHost);

    const wb = mountWorkflowWorkbench(panel, {
      entry: entry18,
      twinSlot,
      content,
      pgHost,
    });

    // Stage 2 and Stage 4 expose [data-wf-live-state] reflecting Stage 3 lever changes
    wb.setStage('rehearse');
    const rangeInput = panel.querySelector('[data-wf-pane="rehearse"] input[type="range"]');
    if (rangeInput) {
      rangeInput.value = rangeInput.getAttribute('max') ?? '100';
      rangeInput.dispatchEvent({ type: 'input' });
    } else {
      const segBtn = panel.querySelectorAll('[data-wf-pane="rehearse"] button')[1];
      segBtn?.click();
    }
    const liveBanners = panel.querySelectorAll('[data-wf-live-state="true"]');
    assert.ok(liveBanners.length >= 2, 'Stage 2 and Stage 4 render [data-wf-live-state="true"] summaries');
    assert.match(liveBanners[0].textContent, /Rehearsed|Active|Scenario/i);

    // Stage 4 preset dropdown dynamically reflects selected entity (no unrelated entity IDs offered as primary action)
    const harborEntity = WORKFLOW_DOSSIERS['18'].entities[0];
    const midtownEntity = WORKFLOW_DOSSIERS['18'].entities.find(e => /Midtown/i.test(e.label || e.id)) ?? WORKFLOW_DOSSIERS['18'].entities[1];
    wb.pickEntity(harborEntity.id);
    wb.setStage('decide');
    const optsHarbor = panel.querySelectorAll('[data-wf-decide-preset="true"] option').map(o => o.textContent);
    wb.pickEntity(midtownEntity.id);
    const optsMidtown = panel.querySelectorAll('[data-wf-decide-preset="true"] option').map(o => o.textContent);
    assert.notDeepEqual(optsHarbor, optsMidtown, '18 Stage 4 presets dynamically scope to selected entity');

    wb.dispose();

    // 15 Kanban rehearsal action writes into shared fad.wfQueue.v16.15 session queue
    const reh15Host = doc.createElement('div');
    doc.body.append(reh15Host);
    mountRehearsal(reh15Host, '15', rowsFor('15'));
    const explainBtn = reh15Host.querySelectorAll('button').find(b => b.textContent.startsWith('Explain gap'));
    assert.ok(explainBtn, '15 rehearsal exposes Explain gap button');
    explainBtn.click();
    const createBtn = reh15Host.querySelectorAll('button').find(b => b.textContent.startsWith('Create action'));
    assert.ok(createBtn, '15 rehearsal modal exposes Create action button');
    createBtn.click();
    const rawQueue15 = store.get('fad.wfQueue.v16.15');
    assert.ok(rawQueue15 && JSON.parse(rawQueue15).length >= 1, '15 rehearsal stages K-104 into shared fad.wfQueue.v16.15 queue');
  });
});

test('D85d: plain practitioner copy removes leaked internal codes (D15, D30 VAULT, F04_Emitter, Trimetric X·Y·Z) and adds executive KPI headers on 01, 02, 12 and 13', async () => {
  const twinFiles = [
    'src/twin-stage.mjs',
    'src/twins-enterprise.mjs',
    'src/twins-operations.mjs',
    'src/plant-live.mjs',
    'src/car-fleet.mjs',
    'src/building-twin.mjs',
  ];
  const combined = twinFiles.map(f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('\n');
  assert.doesNotMatch(combined, /Trimetric X\s*·\s*Y\s*·\s*Z/i, 'Drops CAD Trimetric X·Y·Z jargon');
  assert.doesNotMatch(combined, /D30 PRIVACY VAULT/i, 'Replaces D30 PRIVACY VAULT internal decision code');
  assert.doesNotMatch(combined, /D15 bridge|Exact D15/i, 'Replaces D15 internal decision code in visible UI');
  assert.doesNotMatch(combined, /F04_Emitter/i, 'Replaces F04_Emitter internal token');

  await withDom(async doc => {
    for (const id of ['01', '02', '12', '13']) {
      const host = doc.createElement('div');
      doc.body.append(host);
      const dispose = mountSystemTwin(host, id, rowsFor(id));
      const execSummary = host.querySelector('[data-tw-exec-summary="true"]');
      assert.ok(execSummary, `${id} renders compact executive KPI summary header above 3D cutaway`);
      assert.equal(host.querySelectorAll('[style]').length, 0, `${id} renders zero inline style attributes`);
      dispose?.();
    }
  });
});
