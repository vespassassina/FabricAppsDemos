import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mountSystemTwin } from '../src/system-twins.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { pages } from '../src/industry-pages.mjs';
import { lines } from '../src/industry-visuals.mjs';
import { mountStudio } from '../src/studio.mjs';
import samples from '../src/sample-data.mjs';
import { catalogue } from '../src/catalogue.mjs';

function makeDoc() {
  const VOID = new Set(['BR', 'HR', 'IMG', 'INPUT', 'META', 'LINK']);
  const unesc = s => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  class El {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase();
      this.namespaceURI = null;
      this.attributes = new Map();
      this.children = [];
      this.parentNode = null;
      this.listeners = new Map();
      this.style = { setProperty(k, v) { this[k] = v; } };
      this._text = '';
      this._html = '';
      this.hidden = false;
      this.value = '';
      this.selectedIndex = 0;
      this.checked = false;
      this.disabled = false;
      this.dataset = new Proxy({}, {
        set: (target, prop, val) => {
          const s = String(val);
          target[prop] = s;
          const attr = 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
          this.attributes.set(attr, s);
          return true;
        },
        get: (target, prop) => target[prop],
      });
      const self = this;
      this.classList = {
        _set: new Set(),
        add(...names) { names.filter(Boolean).forEach(n => this._set.add(n)); self._syncClass(); },
        remove(...names) { names.forEach(n => this._set.delete(n)); self._syncClass(); },
        toggle(name, force) {
          const on = force === undefined ? !this._set.has(name) : Boolean(force);
          if (on) this._set.add(name); else this._set.delete(name);
          self._syncClass();
          return on;
        },
        contains(name) { return this._set.has(name); },
      };
    }
    _syncClass() { this.attributes.set('class', [...this.classList._set].join(' ')); }
    get className() { return this.attributes.get('class') ?? ''; }
    set className(v) {
      this.classList._set = new Set(String(v || '').split(/\s+/).filter(Boolean));
      this._syncClass();
    }
    get id() { return this.attributes.get('id') ?? ''; }
    set id(v) { this.attributes.set('id', String(v)); }
    get textContent() {
      if (this.children.length === 0) return this._text;
      return this._text + this.children.map(c => c.textContent).join('');
    }
    set textContent(v) {
      this.children = [];
      this._text = String(v ?? '');
    }
    get innerHTML() { return this._html; }
    set innerHTML(html) {
      this._html = String(html ?? '');
      this.children = [];
      this._text = '';
      const stack = [this];
      const re = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9:-]+)\s*>|<([a-zA-Z0-9:-]+)([^>]*?)(\/?)>|([^<]+)/g;
      let m;
      while ((m = re.exec(this._html))) {
        const top = stack[stack.length - 1];
        if (m[1]) {
          const closeTag = m[1].toUpperCase();
          for (let i = stack.length - 1; i > 0; i--) {
            if (stack[i].tagName === closeTag) { stack.length = i; break; }
          }
        } else if (m[2]) {
          const el = new El(m[2]);
          const attrRe = /([a-zA-Z0-9_:-]+)(?:="([^"]*)")?/g;
          let am;
          while ((am = attrRe.exec(m[3]))) {
            el.setAttribute(am[1], am[2] !== undefined ? unesc(am[2]) : '');
          }
          top.appendChild(el);
          if (!m[4] && !VOID.has(el.tagName)) stack.push(el);
        } else if (m[5]) {
          const t = new El('#text');
          t._text = unesc(m[5]);
          top.appendChild(t);
        }
      }
    }
    closest(sel) {
      let cur = this;
      while (cur && cur.tagName && cur.tagName !== '#TEXT') {
        if (matchesSimple(cur, sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    setAttribute(k, v) {
      const s = String(v);
      this.attributes.set(k, s);
      if (k === 'class') this.className = s;
      if (k === 'value') this.value = s;
      if (k === 'disabled') this.disabled = true;
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        this.dataset[camel] = s;
      }
    }
    removeAttribute(k) {
      this.attributes.delete(k);
      if (k === 'disabled') this.disabled = false;
    }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
    hasAttribute(k) { return this.attributes.has(k); }
    appendChild(child) {
      if (!child) return child;
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === 'string') {
          const t = new El('#text');
          t._text = n;
          this.appendChild(t);
        } else if (n) {
          this.appendChild(n);
        }
      }
    }
    replaceChildren(...nodes) {
      this.children = [];
      this._text = '';
      this.append(...nodes);
    }
    remove() {
      if (!this.parentNode) return;
      this.parentNode.children = this.parentNode.children.filter(c => c !== this);
      this.parentNode = null;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatch(type, extra = {}) {
      let cur = this;
      const target = extra.target ?? this;
      while (cur) {
        const ev = {
          type,
          target,
          currentTarget: cur,
          preventDefault() {},
          stopPropagation() { cur = null; },
          ...extra,
        };
        for (const fn of cur.listeners?.get(type) ?? []) fn(ev);
        if (type === 'pointerenter' || type === 'pointerleave') {
          // pointerover/pointerout bubble in real DOM; also dispatch pointerover/pointerout on ancestors
          const bubbleType = type === 'pointerenter' ? 'pointerover' : 'pointerout';
          for (const fn of cur.listeners?.get(bubbleType) ?? []) fn({ ...ev, type: bubbleType });
        }
        cur = cur?.parentNode ?? null;
      }
    }
    click() {
      if (this.disabled) return;
      this.dispatch('click');
    }
    focus() {}
    setPointerCapture() {}
    releasePointerCapture() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 620, height: 420 }; }
    get childNodes() { return this.children; }
    querySelectorAll(sel) { return queryAll(this, sel); }
    querySelector(sel) { return queryAll(this, sel)[0] ?? null; }
  }

  function matchesSimple(node, token) {
    if (!node || !node.tagName || node.tagName === '#TEXT') return false;
    let rest = token.trim();
    const attrRe = /\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g;
    let m;
    while ((m = attrRe.exec(token))) {
      const [, k, v] = m;
      if (!node.hasAttribute(k)) return false;
      if (v !== undefined && node.getAttribute(k) !== v) return false;
    }
    rest = rest.replace(attrRe, '');
    const classes = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map(x => x[1]);
    for (const c of classes) if (!node.classList.contains(c)) return false;
    rest = rest.replace(/\.[a-zA-Z0-9_-]+/g, '');
    if (rest.includes(':last-child')) {
      rest = rest.replace(':last-child', '');
      const elSibs = (node.parentNode?.children ?? []).filter(c => c.tagName !== '#TEXT');
      if (elSibs.at(-1) !== node) return false;
    }
    if (rest.startsWith('#')) return node.id === rest.slice(1);
    if (rest && rest !== '*') return node.tagName.toLowerCase() === rest.toLowerCase();
    return true;
  }

  function queryAll(root, selector) {
    const groups = selector.split(',').map(s => s.trim()).filter(Boolean);
    const out = [];
    const seen = new Set();
    for (const grp of groups) {
      const parts = grp.split(/\s+/).filter(Boolean);
      const walk = (n, depth) => {
        for (const ch of n.children ?? []) {
          if (matchesSimple(ch, parts[depth])) {
            if (depth === parts.length - 1) {
              if (!seen.has(ch)) { seen.add(ch); out.push(ch); }
            } else {
              walk(ch, depth + 1);
            }
          }
          walk(ch, depth);
        }
      };
      walk(root, 0);
    }
    return out;
  }

  const doc = {
    createElement(tag) { return new El(tag); },
    createElementNS(ns, tag) {
      const el = new El(tag);
      el.namespaceURI = ns;
      return el;
    },
    createTextNode(str) {
      const el = new El('#text');
      el._text = String(str ?? '');
      return el;
    },
  };
  return { doc, El };
}

function recordsFor(id) {
  const { fields, rows } = samples[id];
  return rows.map(row => Object.fromEntries(fields.map((f, i) => [f.name, row[i]])));
}

function withDom(fn) {
  const prevDoc = globalThis.document;
  const { doc } = makeDoc();
  globalThis.document = doc;
  const host = doc.createElement('div');
  try {
    return fn(host, doc);
  } finally {
    globalThis.document = prevDoc;
  }
}

test('D65.1: 01 Executive Briefing adds Approved vs Original budget toggle and disjoint regional pin strip', () => {
  withDom(host => {
    const ctl = mountSystemTwin(host, '01');
    const desk = host.querySelector('[data-exec-desk="consolidation"]');
    assert.ok(desk, '01 must render the consolidation companion desk');

    const kpiValues = () => host.querySelectorAll('.tw-kpi').map(k => ({
      label: k.querySelector('.tw-kpi-label')?.textContent,
      value: k.querySelector('.tw-kpi-val')?.textContent,
      tooltip: k.querySelector('.tw-kpi-val')?.getAttribute('title') ?? '',
    }));

    const approvedKpis = kpiValues();
    assert.equal(approvedKpis[0].label, 'Approved plan');
    const approvedActual = approvedKpis[1].value;
    assert.match(approvedKpis[2].value, /^−€/, 'Approved cumulative gap should be adverse (negative)');

    const origBtn = host.querySelector('[data-exec-budget="original"]');
    assert.ok(origBtn, 'Original archived budget toggle must exist');
    origBtn.click();

    const origKpis = kpiValues();
    assert.equal(origKpis[1].value, approvedActual, 'Switching to Original budget must keep Consolidated actual unchanged');
    assert.match(origKpis[2].value, /^\+€/, 'Original archived budget should flip the cumulative gap favourable (+)');

    // Pinning East region keeps a disjoint comparison card and surfaces one-off account 6490
    const eastBtn = host.querySelector('[data-exec-region="East"]');
    assert.ok(eastBtn, 'East regional contribution button must exist');
    eastBtn.click();
    assert.match(desk.textContent, /6490/, 'East drill must surface one-off Partner service charge 6490');

    const pinBtn = host.querySelector('[data-exec-pin]');
    assert.ok(pinBtn, 'Region pin control must exist');
    pinBtn.click();
    host.querySelector('[data-exec-region="North"]').click();
    const pinned = host.querySelector('[data-exec-pinned-region="East"]');
    assert.ok(pinned, 'Pinned East card must stay visible alongside North without summing overlapping regions');

    ctl.dispose();
  });
});

test('D65.2: 12 Retail Profitability adds positive-net category mosaic, undefined-rate guard, category pin, and unified minus-EUR formatting', async () => {
  withDom(host => {
    const ctl = mountSystemTwin(host, '12', recordsFor('12'));
    const desk = host.querySelector('[data-retail-desk="mosaic"]');
    assert.ok(desk, '12 must render the Margin Atelier companion desk');

    const tiles = host.querySelectorAll('[data-mosaic-cat]');
    assert.equal(tiles.length, 3, 'Category mosaic must render Apparel, Home, and Outdoor tiles for positive net revenue');
    for (const t of tiles) {
      const rectEl = t.querySelector('rect') ?? t;
      const w = Number(rectEl.getAttribute('width'));
      const h = Number(rectEl.getAttribute('height'));
      assert.ok(w > 0 && h > 0, `Mosaic tile ${t.getAttribute('data-mosaic-cat')} must have strictly positive dimensions`);
    }

    // Paper receipt has 7 signed deductions between Gross and Contribution
    const receipt = host.querySelector('[data-retail-receipt="paper"]');
    assert.ok(receipt, 'Signed paper receipt must render');
    const receiptLines = receipt.querySelectorAll('[data-receipt-line]');
    assert.ok(receiptLines.length >= 9, 'Paper receipt must show Gross, Net subtotal, 7 deductions, and Contribution');

    // Category pin persists across channel mode switches
    const pinBtn = host.querySelector('[data-retail-pin]');
    assert.ok(pinBtn, 'Category pin button must exist');
    pinBtn.click();
    assert.ok(host.querySelector('[data-retail-pinned]'), 'Pinned category comparison must appear');

    // Non-positive net revenue cohort moves slice to undefined-rate list without negative geometry
    const zeroToggle = host.querySelector('[data-retail-cohort="zero-net"]');
    assert.ok(zeroToggle, 'Zero-net cohort verification toggle must exist');
    zeroToggle.click();
    const undef = host.querySelector('[data-retail-undefined]');
    assert.ok(undef && /undefined|suppressed/i.test(undef.textContent), 'Non-positive net revenue must suppress margin % into undefined-rate list');
    for (const rect of desk.querySelectorAll('rect')) {
      assert.ok(Number(rect.getAttribute('width') ?? 1) >= 0 && Number(rect.getAttribute('height') ?? 1) >= 0, 'No negative rect size allowed');
    }

    ctl.dispose();
  });

  // Verify unified negative currency formatting across 01, 06, 12 industry pages (never €-72 or ASCII -€)
  for (const id of ['01', '06', '12']) {
    const d = await localIndustry(id);
    for (const kind of ['report', 'detail']) {
      const page = pages[id][kind];
      const opts = page.controls.map(c => (typeof c.options === 'function' ? c.options(d) : c.options).at(-1));
      const out = await page.run(d, opts);
      const blob = `${out.finding} ${out.svg} ${JSON.stringify(out.rows)}`;
      assert.ok(!blob.includes('€-'), `${id}/${kind} must never format negative EUR as €-`);
      assert.ok(!/(^|[^a-zA-Z0-9])-\s*€/.test(blob), `${id}/${kind} must use typographic minus (−€), never ASCII -€`);
    }
  }
});

test('D65.3 & D65.4 & D65.5 & D65.6 & D65.7: 07 ML ring, 10 ward bed bays + 5-tick %, 15 tilted K-104, 11 rack shortfall + 3-line report, 06 USD/t & 02 D30 height invariance', async () => {
  withDom(host => {
    // D65.3: 07 ML Fleet label-coverage collar ring
    const ml = mountSystemTwin(host, '07', recordsFor('07'));
    assert.ok(host.querySelectorAll('[data-ml-collar]').length === 3, '07 must render 3 endpoint label-coverage collar rings');
    ml.dispose();

    // D65.4: 10 Hospital Capacity countable ward bed-cell bays
    const hosp = mountSystemTwin(host, '10', recordsFor('10'));
    const bedCells = host.querySelectorAll('[data-bed-wing]');
    assert.ok(bedCells.length >= 16, `10 Hospital must render countable ward bed-cell bays across the 4 wings (got ${bedCells.length})`);
    hosp.dispose();

    // D65.5: 15 Kanban tilted amber K-104 card in Blocked lane
    const kanban = mountSystemTwin(host, '15', recordsFor('15'));
    const tilted = host.querySelector('[data-kanban-tilted="K-104"]');
    assert.ok(tilted, '15 Kanban must render K-104 as a tilted amber card in the Blocked slot');
    kanban.dispose();

    // D65.6: 11 Sustainment multi-tier rack shelves + shortfall ghost when receipts excluded
    const sust = mountSystemTwin(host, '11', recordsFor('11'));
    const stressBtn = host.querySelectorAll('.tw-mode-btn')[1];
    stressBtn.click();
    assert.ok(host.querySelector('[data-sustainment-shortfall="item-Linen"]'), '11 Sustainment must render a hatched shortfall ghost block when Linen < 0');
    sust.dispose();

    // D65.7: 06 MTM explicit USD/t currency & step bridge connectors + 02 HR D30 height invariance
    const mtm = mountSystemTwin(host, '06', recordsFor('06'));
    assert.match(host.textContent, /USD\s*\d+\/t/, '06 MTM must label contract/mark prices explicitly in USD/t');
    assert.ok(!host.textContent.includes('==='), '06 MTM copy must never contain developer === syntax');
    assert.ok(host.querySelectorAll('[data-mtm-bridge-step]').length >= 4, '06 MTM must connect the 5 bridge towers with cumulative step connectors');
    mtm.dispose();

    const hr = mountSystemTwin(host, '02', recordsFor('02'));
    const vbBefore = (host.querySelector('.tw-dash-svg') ?? host.querySelector('.tw-svg'))?.getAttribute('viewBox');
    const hrModes = host.querySelectorAll('.tw-mode-btn');
    if (hrModes[1]) hrModes[1].click();
    const vbAfter = (host.querySelector('.tw-dash-svg') ?? host.querySelector('.tw-svg'))?.getAttribute('viewBox');
    assert.equal(vbAfter, vbBefore, '02 HR D30 suppression must preserve identical SVG stage viewBox/height');
    hr.dispose();
  });

  // D65.4: 10 Report lines() renders all 5 % ticks at standard height 188
  const lineSvg = lines([{ name: 'East', values: [72, 78, 84, 88], sel: true }], ['08:00', '09:00', '10:00', '11:00'], 'Ward occupancy', { height: 188, unitSuffix: '%' });
  const pctTicks = [...lineSvg.matchAll(/class="ip-s">([^<]+%)<\/text>/g)];
  assert.equal(pctTicks.length, 5, 'Standard-height line charts with unitSuffix=% must render all 5 y-axis % tick labels');

  // D65.6: 11 Report uses a combined 3-line trajectory chart instead of repetitive strips
  const d11 = await localIndustry('11');
  const out11 = pages['11'].report.run(d11, ['12 months']);
  assert.match(out11.svg, /class="ln-sel"/, '11 Report must render a combined multi-line stock balance chart against the floor');
});

test('D65.4c & D65.8: Studio semantic action group, bidirectional chart-to-table hover linkage, and reduced-motion CSS', async () => {
  withDom(host => {
    const entry04 = catalogue.find(e => e.id === '04');
    const ctl = mountStudio(host, entry04, recordsFor('04'));
    const actGroup = host.querySelector('.studio-actions');
    assert.ok(actGroup, '.studio-actions must exist');
    assert.equal(actGroup.getAttribute('role'), 'group');
    assert.equal(actGroup.getAttribute('aria-label'), 'Decision actions');

    const plotMarks = host.querySelectorAll('.plot [data-point]');
    const rowBtns = host.querySelectorAll('.records button[data-point]');
    assert.ok(plotMarks.length > 0 && rowBtns.length > 0, 'Studio must render both plot [data-point] marks and table row buttons');

    const targetIdx = plotMarks[0].getAttribute('data-point');
    const matchingRow = rowBtns.find(b => b.getAttribute('data-point') === targetIdx);
    assert.ok(matchingRow, 'Matching table row button must exist for plot mark');

    plotMarks[0].dispatch('pointerenter');
    assert.ok(matchingRow.classList.contains('is-hovered'), 'Hovering a chart mark must highlight the matching evidence row');
    plotMarks[0].dispatch('pointerleave');
    assert.ok(!matchingRow.classList.contains('is-hovered'), 'Leaving the chart mark must clear row hover state');

    matchingRow.dispatch('pointerenter');
    assert.ok(plotMarks[0].classList.contains('is-hovered'), 'Hovering an evidence row must highlight the matching chart mark');
    matchingRow.dispatch('pointerleave');

    ctl?.dispose?.();
  });

  const studioCss = await readFile(new URL('../src/studio.css', import.meta.url), 'utf8');
  assert.match(studioCss, /prefers-reduced-motion:\s*reduce/, 'studio.css must honour prefers-reduced-motion: reduce');
});

test('D65.9: 3D CAD stage uses feathered ground shadow gradient, atmospheric far-depth class, and zero #000 fills', async () => {
  withDom(host => {
    const ctl = mountSystemTwin(host, '03', recordsFor('03'));
    const grad = host.querySelector('#tw-ground-shadow-grad');
    assert.ok(grad, 'Twin stage SVG <defs> must define #tw-ground-shadow-grad');
    const shadowPoly = host.querySelector('.cad-shadow');
    assert.equal(shadowPoly?.getAttribute('fill'), 'url(#tw-ground-shadow-grad)', '.cad-shadow must bind #tw-ground-shadow-grad on SVG polygon');
    const farSolids = host.querySelectorAll('.tw-solid.is-far-depth');
    assert.ok(farSolids.length > 0, 'Distant non-selected background solids must carry .is-far-depth');
    ctl.dispose();
  });

  const galleryCss = await readFile(new URL('../src/gallery.css', import.meta.url), 'utf8');
  assert.match(galleryCss, /\.tw-shadow-stop0\s*\{[^}]*stop-color:\s*var\(--ink\)/, '.tw-shadow-stop0 must feather var(--ink)');
  assert.ok(!/#000\b/i.test(galleryCss), 'gallery.css must not use raw #000 shadow fills');
});
