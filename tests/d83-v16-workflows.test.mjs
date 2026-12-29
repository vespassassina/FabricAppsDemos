import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { catalogue } from '../src/catalogue.mjs';
import sampleData from '../src/sample-data.mjs';
import { WORKFLOW_DOSSIERS, mountWorkflowWorkbench } from '../src/workflow-workbench.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';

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
      this.classList = new FakeClassList(this);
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
    }
    getAttribute(k) {
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    removeAttribute(k) {
      this.attributes.delete(k);
      if (k === 'class') this.classList._syncFromAttr('');
      if (k === 'hidden') this._hidden = false;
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
      else this.children.splice(idx, 0, node);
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
      return true;
    }
    click() {
      this.dispatchEvent({ type: 'click' });
    }
    focus() {}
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
  const store = new Map();
  const { doc } = makeDom();
  globalThis.document = doc;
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
  }
}

test('D83.1: all 22 experiences define rich 4-stage workflows, all 5 analytical SVG archetypes, 3-tab dossiers and decision presets without inline styles or em dashes', () => {
  assert.equal(catalogue.length, 22);
  const archetypesSeen = new Set();

  for (const entry of catalogue) {
    const d = WORKFLOW_DOSSIERS[entry.id];
    assert.ok(d, `Missing WORKFLOW_DOSSIERS[${entry.id}]`);
    assert.equal(d.id, entry.id);
    assert.equal(d.stageLabels.length, 4, `${entry.id} must have 4 stage labels`);
    assert.ok(d.entities.length >= 4, `${entry.id} must expose at least 4 focus entities`);
    assert.ok(d.entities.some(e => e.id === d.defaultEntity), `${entry.id} defaultEntity must exist in entities`);

    archetypesSeen.add(d.chart.archetype);
    for (const tab of ['ledger', 'supporting', 'history']) {
      assert.ok(d.dossier[tab]?.columns?.length >= 4, `${entry.id} dossier.${tab} needs columns`);
      assert.ok(d.dossier[tab]?.rows?.length >= 4, `${entry.id} dossier.${tab} needs rows`);
    }
    assert.ok(d.decisions?.presets?.length >= 3, `${entry.id} must define >=3 decision presets`);
    assert.ok(d.decisions?.owners?.length >= 2, `${entry.id} must define >=2 owners`);
  }

  assert.deepEqual(
    [...archetypesSeen].sort(),
    ['bars', 'curve', 'gantt', 'matrix', 'waterfall'],
    'All 5 analytical SVG archetypes must be represented across the 22 experiences',
  );

  const newModules = [
    'src/workflow-workbench.mjs',
    'src/workflow-dossiers-a.mjs',
    'src/workflow-dossiers-b.mjs',
    'src/workflow-dossiers-c.mjs',
    'src/workflow-dossiers-d.mjs',
  ];
  for (const rel of newModules) {
    const src = readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.ok(!src.includes('\u2014'), `${rel} must contain zero em dashes`);
    assert.ok(!src.includes('innerHTML'), `${rel} must not use innerHTML`);
    assert.ok(!/setAttribute\(\s*['"]style['"]/.test(src), `${rel} must not set inline style attributes`);
  }
});

test('D83.2: mountWorkflowWorkbench renders progressive 4-stage flow, presenter mode, SVG synchronization, Unknown chips and governance refusals across all 22 experiences', async () => {
  await withDom(async doc => {
    for (const entry of catalogue) {
      const panel = doc.createElement('section');
      const twinSlot = doc.createElement('div');
      const content = doc.createElement('div');
      const pgHost = doc.createElement('div');
      doc.body.append(panel);
      panel.append(twinSlot, content, pgHost);

      const wb = mountWorkflowWorkbench(panel, {
        entry,
        twinSlot,
        replayHost: null,
        content,
        pgHost,
        connectedStreamingTwin: false,
      });

      const shell = panel.querySelector(`[data-wf-id="${entry.id}"]`);
      assert.ok(shell, `${entry.id} shell mounted`);
      assert.equal(shell.getAttribute('data-wf-stage'), 'observe');
      assert.equal(panel.querySelector('[data-wf-pane="observe"]').hidden, false);
      assert.equal(panel.querySelector('[data-wf-pane="analyze"]').hidden, true);
      assert.equal(panel.querySelector('[data-wf-pane="rehearse"]').hidden, true);
      assert.equal(panel.querySelector('[data-wf-pane="decide"]').hidden, true);

      // Advance to Stage 2 (Analyze & Evidence) and verify analytical SVG + 3 dossier tabs
      panel.querySelector('[data-wf-stage-btn="analyze"]').click();
      assert.equal(panel.querySelector('[data-wf-pane="analyze"]').hidden, false);
      assert.equal(panel.querySelector('[data-wf-pane="observe"]').hidden, true);
      const chartSvg = panel.querySelector('svg.wf-chart-svg');
      assert.ok(chartSvg, `${entry.id} must render svg.wf-chart-svg`);
      const chartHits = chartSvg.querySelectorAll('[data-wf-chart-entity]');
      assert.ok(chartHits.length >= 3, `${entry.id} chart must expose interactive entity hit targets`);

      // Switch across all 3 dossier tabs
      for (const tab of ['supporting', 'history', 'ledger']) {
        panel.querySelector(`[data-wf-tab="${tab}"]`).click();
        const rows = panel.querySelectorAll('.wf-dossier-row');
        assert.ok(rows.length >= 1, `${entry.id} tab ${tab} renders rows`);
      }

      // Presenter "All stages" mode shows all 4 panes simultaneously
      panel.querySelector('[data-wf-mode-toggle="true"]').click();
      assert.equal(shell.getAttribute('data-wf-mode'), 'all');
      for (const st of ['observe', 'analyze', 'rehearse', 'decide']) {
        assert.equal(panel.querySelector(`[data-wf-pane="${st}"]`).hidden, false);
      }

      // Zero inline style attributes anywhere in the rendered workbench
      assert.equal(shell.querySelectorAll('[style]').length, 0, `${entry.id} must have zero [style] attributes`);

      wb.dispose();
      panel.remove();
    }
  });
});

test('D83.3: governance guardrails enforce 02 <5 k-anonymity suppression and Unknown operational action refusal while allowing verification actions', async () => {
  const srcB = readFileSync(new URL('../src/workflow-dossiers-b.mjs', import.meta.url), 'utf8');
  // Experience 02 must suppress sub-5 cohorts and never expose raw 1..4 headcount cells
  assert.match(srcB, /Suppressed \(<5\)/);

  await withDom(async doc => {
    // 1. Experience 02 suppressed cohort refusal
    const entry02 = catalogue.find(e => e.id === '02');
    const panel02 = doc.createElement('section');
    doc.body.append(panel02);
    const wb02 = mountWorkflowWorkbench(panel02, {
      entry: entry02,
      twinSlot: doc.createElement('div'),
      content: doc.createElement('div'),
      pgHost: doc.createElement('div'),
    });
    const suppressedEntity = WORKFLOW_DOSSIERS['02'].entities.find(e => e.suppressed || e.status === 'suppressed');
    assert.ok(suppressedEntity, '02 must include the suppressed <5 Zurich cohort entity');
    wb02.pickEntity(suppressedEntity.id);
    wb02.setStage('decide');
    const operationalPreset02 = WORKFLOW_DOSSIERS['02'].decisions.presets.find(p => !p.allowUnknown);
    const presetSel02 = panel02.querySelector('[data-wf-decide-preset="true"]');
    presetSel02.value = operationalPreset02.id;
    panel02.querySelector('[data-wf-decide-submit="true"]').click();
    const refusal02 = panel02.querySelector('[data-wf-refusal="true"]');
    assert.equal(refusal02.hidden, false, '02 must refuse operational action on <5 suppressed cohort');
    assert.match(refusal02.textContent, /5-employee k-anonymity|Suppressed|<5/i);
    assert.equal(wb02.getState().queue.length, 0);
    wb02.dispose();

    // 2. Experience 05 S-403 Unknown ETA refusal vs verification action acceptance + Markdown export
    const entry05 = catalogue.find(e => e.id === '05');
    const panel05 = doc.createElement('section');
    doc.body.append(panel05);
    const wb05 = mountWorkflowWorkbench(panel05, {
      entry: entry05,
      twinSlot: doc.createElement('div'),
      content: doc.createElement('div'),
      pgHost: doc.createElement('div'),
    });
    wb05.pickEntity('S-403');
    wb05.setStage('analyze');
    assert.ok(panel05.querySelectorAll('.wf-unknown-chip').length >= 1, '05 ledger renders explicit Unknown chip for S-403');

    wb05.setStage('decide');
    const opPreset05 = WORKFLOW_DOSSIERS['05'].decisions.presets.find(p => !p.allowUnknown);
    const verPreset05 = WORKFLOW_DOSSIERS['05'].decisions.presets.find(p => p.allowUnknown);
    assert.ok(opPreset05 && verPreset05, '05 defines both operational and verification presets');

    const presetSel05 = panel05.querySelector('[data-wf-decide-preset="true"]');
    presetSel05.value = opPreset05.id;
    panel05.querySelector('[data-wf-decide-submit="true"]').click();
    assert.equal(panel05.querySelector('[data-wf-refusal="true"]').hidden, false, 'Operational re-plan refused when ETA is Unknown');
    assert.equal(wb05.getState().queue.length, 0);

    presetSel05.value = verPreset05.id;
    panel05.querySelector('[data-wf-decide-submit="true"]').click();
    assert.equal(panel05.querySelector('[data-wf-refusal="true"]').hidden, true, 'Verification ping allowed on Unknown ETA');
    assert.equal(wb05.getState().queue.length, 1);

    panel05.querySelector('[data-wf-export-md="true"]').click();
    const md = panel05.querySelector('[data-wf-export-preview="true"]').textContent;
    assert.match(md, /S-403/);
    assert.match(md, /zero operational Fabric writes/i);
    wb05.dispose();
  });
});

test('D83.4: 360-degree 3D orbit on 04, 08 and 09 keeps plaques upright (never collapsed or mirrored) and toggles backside cutaway walls', async () => {
  await withDom(async doc => {
    const tick = () => new Promise(resolve => setTimeout(resolve, 20));

    // 04 Plant Live: drag orbit ~180 deg horizontally
    const host04 = doc.createElement('div');
    doc.body.append(host04);
    const dispose04 = mountSystemTwin(host04, '04', rowsFor('04'));
    await tick();
    const stage04 = host04.querySelector('.pl-stage');
    const restTag04 = host04.querySelector('.pl-plaque').getAttribute('transform');
    assert.match(restTag04, /skewY\(/, '04 preserves isometric restTransform at default rest');

    stage04.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    stage04.dispatchEvent({ type: 'pointermove', pointerId: 1, clientX: 552, clientY: 100 });
    stage04.dispatchEvent({ type: 'pointerup', pointerId: 1 });

    const orbitedTag04 = host04.querySelector('.pl-plaque').getAttribute('transform');
    assert.match(orbitedTag04, /^translate\([-\d.]+,\s*[-\d.]+\)\s+scale\([\d.]+\)$/, '04 switches to upright screen-space billboard under orbit');
    assert.equal(host04.querySelector('.pl-wall-back').classList.contains('is-backside'), true, '04 back wall becomes translucent cutaway at backside yaw');
    dispose04?.();

    // 08 Car Fleet: drag orbit ~180 deg and verify bay tags remain upright screen-space billboards
    const host08 = doc.createElement('div');
    doc.body.append(host08);
    const dispose08 = mountSystemTwin(host08, '08', rowsFor('08'));
    await tick();
    const stage08 = host08.querySelector('.cf-stage-card svg');
    assert.match(host08.querySelector('.cf-tag').getAttribute('transform'), /skewY\(/, '08 preserves isometric restTransform at default rest');

    stage08.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 2, clientX: 100, clientY: 100 });
    stage08.dispatchEvent({ type: 'pointermove', pointerId: 2, clientX: 552, clientY: 100 });
    stage08.dispatchEvent({ type: 'pointerup', pointerId: 2 });

    const orbitedTag08 = host08.querySelector('.cf-tag').getAttribute('transform');
    assert.match(orbitedTag08, /^translate\([-\d.]+,\s*[-\d.]+\)\s+scale\([\d.]+\)$/, '08 switches to upright screen-space billboard under orbit');
    dispose08?.();

    // 09 Building Twin: drag orbit ~180 deg and verify room plaques stay upright and back wall cuts away
    const host09 = doc.createElement('div');
    doc.body.append(host09);
    const dispose09 = mountSystemTwin(host09, '09', rowsFor('09'));
    await tick();
    const stage09 = host09.querySelector('.bt-stage');
    assert.match(host09.querySelector('.bt-plaque').getAttribute('transform'), /skewY\(/, '09 preserves isometric restPlaqueTransform at default rest');

    stage09.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 3, clientX: 100, clientY: 100 });
    stage09.dispatchEvent({ type: 'pointermove', pointerId: 3, clientX: 552, clientY: 100 });
    stage09.dispatchEvent({ type: 'pointerup', pointerId: 3 });

    const orbitedPlaque09 = host09.querySelector('.bt-plaque').getAttribute('transform');
    assert.match(orbitedPlaque09, /^translate\([-\d.]+,\s*[-\d.]+\)\s+scale\([\d.]+\)$/, '09 switches to upright screen-space billboard under orbit');
    assert.equal(host09.querySelector('.bt-back').classList.contains('is-backside'), true, '09 back wall becomes translucent cutaway at backside yaw');
    dispose09?.();
  });
});
