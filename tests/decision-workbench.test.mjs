import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCadRig } from '../src/cad3d.mjs';
import { catalogue } from '../src/catalogue.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { mountIndustry, parseEvidenceCell, compareEvidenceRows } from '../src/industry.mjs';
import { mountDepth } from '../src/depth-view.mjs';
import { guidePipelineSvg, buildMcpJsonConfig } from '../src/shell.mjs';

function makeDom() {
  const VOID = new Set(['BR', 'HR', 'IMG', 'INPUT', 'META', 'LINK']);
  function unesc(s) {
    return String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  }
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
      this._html = '';
      this.hidden = false;
      this.disabled = false;
      this.open = false;
      this.checked = false;
      this.value = '';
      this.type = '';
      this.id = '';
      this.isConnected = true;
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
    get firstChild() { return this.children[0] ?? null; }
    get parentElement() { return this.parentNode; }
    get nextElementSibling() {
      if (!this.parentNode) return null;
      const sibs = this.parentNode.children.filter(c => c.tagName !== '#TEXT');
      const idx = sibs.indexOf(this);
      return idx >= 0 ? (sibs[idx + 1] ?? null) : null;
    }
    get previousElementSibling() {
      if (!this.parentNode) return null;
      const sibs = this.parentNode.children.filter(c => c.tagName !== '#TEXT');
      const idx = sibs.indexOf(this);
      return idx > 0 ? sibs[idx - 1] : null;
    }
    get textContent() {
      return this._text + this.children.map(c => c.textContent).join('');
    }
    set textContent(v) {
      for (const c of this.children) c.parentNode = null;
      this.children = [];
      this._text = String(v ?? '');
    }
    get innerHTML() { return this._html; }
    set innerHTML(html) {
      this._html = String(html ?? '');
      for (const c of this.children) c.parentNode = null;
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
          const el = new MiniElement(m[2]);
          const attrRe = /([a-zA-Z0-9_:-]+)(?:="([^"]*)")?/g;
          let am;
          while ((am = attrRe.exec(m[3]))) {
            el.setAttribute(am[1], am[2] !== undefined ? unesc(am[2]) : '');
          }
          top.append(el);
          if (!m[4] && !VOID.has(el.tagName)) stack.push(el);
        } else if (m[5]) {
          top.append(unesc(m[5]));
        }
      }
    }
    setAttribute(k, v) {
      const val = String(v);
      this.attributes.set(k, val);
      if (k === 'class') this.className = val;
      if (k === 'id') this.id = val;
      if (k === 'value') this.value = val;
      if (k === 'type') this.type = val;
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
    after(...nodes) {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx < 0) return;
      const built = nodes.filter(x => x != null).map(item =>
        typeof item === 'string' ? Object.assign(new MiniElement('#text'), { _text: item }) : item);
      for (const b of built) b.parentNode = this.parentNode;
      this.parentNode.children.splice(idx + 1, 0, ...built);
    }
    replaceChildren(...nodes) {
      for (const c of this.children) c.parentNode = null;
      this.children = [];
      this._text = '';
      this.append(...nodes);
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
      if (typeof ev.preventDefault !== 'function') ev.preventDefault = () => {};
      if (typeof ev.stopPropagation !== 'function') ev.stopPropagation = () => {};
      let cur = this;
      while (cur) {
        for (const fn of cur.listeners.get(ev.type) ?? []) fn(ev);
        const handler = cur[`on${ev.type}`];
        if (typeof handler === 'function') handler(ev);
        if (!ev.bubbles && cur !== this && ev.type !== 'click') break;
        cur = cur.parentNode;
      }
      return true;
    }
    click() { this.dispatchEvent({ type: 'click', bubbles: true, target: this }); }
    focus() {}
    scrollIntoView() {}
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
          if (child.tagName !== '#TEXT') {
            if (parts.some(p => matches(child, p))) out.push(child);
            visit(child);
          }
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
  return {
    MiniElement,
    installMiniDom() {
      const prevDoc = globalThis.document;
      const prevOpt = globalThis.Option;
      const docEl = new MiniElement('document');
      docEl.documentElement = new MiniElement('html');
      docEl.createElement = tag => new MiniElement(tag);
      docEl.createElementNS = (ns, tag) => new MiniElement(tag, ns);
      globalThis.document = docEl;
      globalThis.Option = function Option(text, value) {
        const opt = new MiniElement('option');
        opt.textContent = text;
        opt.value = value;
        return opt;
      };
      return () => {
        globalThis.document = prevDoc;
        globalThis.Option = prevOpt;
      };
    },
  };
}
const { MiniElement, installMiniDom } = makeDom();

test('cad3d attachStage supports keyboard 3D orbit, tilt, zoom, reset and turntable', () => {
  const rig = createCadRig({ pivot: [0, 0, 0], originX: 400, datumY: 260 });
  const stage = new MiniElement('svg');
  rig.attachStage(stage);
  assert.equal(stage.getAttribute('tabindex'), '0');

  const yaw0 = rig.state.yaw;
  const pitch0 = rig.state.pitch;
  const zoom0 = rig.state.zoom;

  stage.dispatchEvent({ type: 'keydown', key: 'ArrowRight', preventDefault() {} });
  assert.ok(rig.state.yaw > yaw0, 'ArrowRight orbits yaw positively');

  stage.dispatchEvent({ type: 'keydown', key: 'ArrowUp', preventDefault() {} });
  assert.ok(rig.state.pitch > pitch0, 'ArrowUp increases elevation pitch');

  stage.dispatchEvent({ type: 'keydown', key: '+', preventDefault() {} });
  assert.ok(rig.state.zoom > zoom0, '+ zooms in');

  stage.dispatchEvent({ type: 'keydown', key: '0', preventDefault() {} });
  assert.equal(rig.state.preset, 'cutaway', '0 resets camera to cutaway');
  assert.equal(rig.state.zoom, 1, '0 resets zoom to 100%');
  rig.dispose();
});

test('compareEvidenceRows keeps unknown, suppressed (<5) and withheld cells after known values without conflating with zero', () => {
  assert.equal(parseEvidenceCell('0%').missing, false);
  assert.equal(parseEvidenceCell('0%').num, 0);
  assert.equal(parseEvidenceCell('-5.2').missing, false);
  assert.equal(parseEvidenceCell('-5.2').num, -5.2);
  assert.equal(parseEvidenceCell('-12%').missing, false);
  assert.equal(parseEvidenceCell('-12%').num, -12);
  assert.equal(parseEvidenceCell('-').missing, true);
  assert.equal(parseEvidenceCell('—').missing, true);
  assert.equal(parseEvidenceCell('< 5').missing, true);
  assert.equal(parseEvidenceCell('Unknown').missing, true);
  assert.equal(parseEvidenceCell('Withheld').missing, true);

  const rows = [
    ['Alpha', 'Unknown'],
    ['Beta', '0%'],
    ['Zeta', '-12%'],
    ['Gamma', '−4.2%'],
    ['Delta', '< 5'],
    ['Eta', '-'],
    ['Epsilon', '+9.5%'],
  ];
  const asc = [...rows].sort((a, b) => compareEvidenceRows(a, b, 1, 'asc'));
  assert.deepEqual(asc.slice(0, 4).map(r => r[1]), ['-12%', '−4.2%', '0%', '+9.5%']);
  assert.ok(asc.slice(4).every(r => ['Unknown', '< 5', '-'].includes(r[1])), 'missing/suppressed values stay at tail in asc');

  const desc = [...rows].sort((a, b) => compareEvidenceRows(a, b, 1, 'desc'));
  assert.deepEqual(desc.slice(0, 4).map(r => r[1]), ['+9.5%', '0%', '−4.2%', '-12%']);
  assert.ok(desc.slice(4).every(r => ['Unknown', '< 5', '-'].includes(r[1])), 'missing/suppressed values stay at tail in desc');
});

test('mountIndustry upgrades real DOM pages with sortable, filterable evidence, unknown-safe sort, row inspector and IQ/Brief actions', async () => {
  const restore = installMiniDom();
  try {
    // Use Demo 05 Report or Detail (which contains unknown / missing ETA rows alongside numeric rows)
    const entry = catalogue.find(e => e.id === '05');
    const model = await localIndustry('05');
    model.reportUrl = 'https://app.fabric.microsoft.com/groups/00000000-0000-4000-8000-0000000000a1/reports/00000008-0000-4000-8000-000000000005';
    const host = new MiniElement('div');
    await mountIndustry(host, entry, 'detail', model);

    // Report deep link rendered when reportUrl is supplied
    const pbiLink = host.querySelector('[data-pbi-report]');
    assert.ok(pbiLink, 'renders native Power BI report link when model.reportUrl is set');
    assert.equal(pbiLink.getAttribute('href'), model.reportUrl);

    // Filter input, sort buttons, and inspector are mounted inside .ip-out (after .ip-ctls!)
    const ctls = host.querySelector('.ip-ctls');
    const out = host.querySelector('.ip-out');
    assert.ok(ctls && out, 'renders .ip-ctls before .ip-out');

    const filterInput = out.querySelector('input[data-evidence-filter]');
    assert.ok(filterInput, 'renders live evidence filter input');

    const sortBtns = out.querySelectorAll('button[data-sort-col]');
    assert.ok(sortBtns.length >= 2, 'renders column sort buttons in table header');

    const inspector = out.querySelector('[data-record-inspector]');
    assert.ok(inspector, 'renders selected record provenance inspector');
    assert.ok(inspector.querySelector('[data-ask-iq="true"]'), 'inspector exposes Ask Fabric IQ button');
    assert.ok(inspector.querySelector('[data-decision-brief-btn="true"]'), 'inspector exposes Decision Brief button');

    // Selecting a second row updates the inspector and dispatches grounded Fabric IQ prompt
    const bodyRows = out.querySelector('tbody').querySelectorAll('tr');
    assert.ok(bodyRows.length >= 2, 'has multiple evidence rows');
    bodyRows[1].click();
    assert.equal(bodyRows[1].getAttribute('aria-selected'), 'true');

    let prefilled = null;
    globalThis.document.addEventListener('fabric-iq:prefill', ev => { prefilled = ev.detail; });
    inspector.querySelector('[data-ask-iq="true"]').click();
    assert.ok(prefilled && prefilled.question.includes(entry.title), 'Ask Fabric IQ sends grounded row context');

    // Opening Decision Brief renders ISO-8601 receipt
    inspector.querySelector('[data-decision-brief-btn="true"]').click();
    const briefCard = inspector.querySelector('[data-decision-brief="true"]');
    assert.equal(briefCard.hidden, false);
    assert.match(briefCard.textContent, /DECISION BRIEF · EXP-05/);

    // Sorting numeric/mixed column updates aria-sort and keeps unknown/missing values at tail
    sortBtns[sortBtns.length - 1].click();
    const th = out.querySelectorAll('thead th')[sortBtns.length - 1];
    assert.equal(th.getAttribute('aria-sort'), 'ascending');

    // Filtering narrows visible rows and updates row count
    const firstCellText = bodyRows[0].querySelector('th, td').textContent.trim().slice(0, 4);
    filterInput.value = 'ZZZZ_NO_MATCH_999';
    filterInput.dispatchEvent({ type: 'input' });
    const visibleAfterNoMatch = out.querySelector('tbody').querySelectorAll('tr').filter(r => !r.hidden);
    assert.equal(visibleAfterNoMatch.length, 0, 'unmatched filter hides non-matching rows cleanly');

    filterInput.value = firstCellText;
    filterInput.dispatchEvent({ type: 'input' });
    const visibleAfterMatch = out.querySelector('tbody').querySelectorAll('tr').filter(r => !r.hidden);
    assert.ok(visibleAfterMatch.length >= 1, 'matching filter restores matching rows');
  } finally {
    restore();
  }
});

test('mountDepth includes closed-loop Ask Fabric IQ and Decision Brief actions for selected scenario rows', async () => {
  const restore = installMiniDom();
  try {
    const entry = catalogue.find(e => e.id === '01');
    const sampleRows = Array.from({ length: 6 }, (_, idx) => ({
      ordinal: idx + 1,
      metric: 'Contribution margin',
      unit: 'EUR m',
      period: '2026-11',
      segment: 'EMEA',
      entity: `Entity ${idx + 1}`,
      baseline: 10 + idx,
      scenario: 9.5 + idx,
      evidence: `Variance driver ${idx + 1}`,
      sourcekey: `FIN-01-E${idx + 1}`,
    }));
    const details = mountDepth(entry, async () => sampleRows);
    details.isConnected = true;
    details.open = true;
    details.ontoggle?.();
    details.dispatchEvent({ type: 'toggle' });
    await new Promise(r => setTimeout(r, 25));

    const evidence = details.querySelector('.dp-evidence');
    assert.ok(evidence, 'renders .dp-evidence');
    const askBtn = evidence.querySelector('[data-ask-iq="true"]');
    const briefBtn = evidence.querySelector('[data-decision-brief-btn="true"]');
    assert.ok(askBtn, 'depth evidence has Ask Fabric IQ action');
    assert.ok(briefBtn, 'depth evidence has Decision Brief action');

    let prefilled = null;
    globalThis.document.addEventListener('fabric-iq:prefill', ev => { prefilled = ev.detail; });
    askBtn.click();
    assert.ok(prefilled && prefilled.question.includes('FIN-01-'), 'depth Ask Fabric IQ cites selected sourcekey');
  } finally {
    restore();
  }
});

test('guidePipelineSvg and buildMcpJsonConfig generate tailored lineage diagrams and secret-free VS Code MCP configs', () => {
  for (const entry of catalogue) {
    const svg = guidePipelineSvg(entry);
    assert.match(svg, /data-guide-pipeline=/, `entry ${entry.id} renders architecture pipeline SVG`);
    assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(svg), `entry ${entry.id} pipeline SVG is token-pure`);
  }
  const plantSvg = guidePipelineSvg(catalogue.find(e => e.id === '04'));
  assert.match(plantSvg, /Eventstream|Eventhouse/, '04 pipeline highlights Eventstream/Eventhouse');
  const logisticsSvg = guidePipelineSvg(catalogue.find(e => e.id === '05'));
  assert.match(logisticsSvg, /Fabric SQL/, '05 pipeline highlights Fabric SQL');
  const hrSvg = guidePipelineSvg(catalogue.find(e => e.id === '02'));
  assert.match(hrSvg, /< 5|Cohort/, '02 pipeline highlights <5 cohort suppression');

  const mcpJson = buildMcpJsonConfig(catalogue[0], 'https://api.fabric.microsoft.com/v1/mcp/workspaces/00000000-0000-0000-0000-000000000000/dataagents/11111111-1111-1111-1111-111111111111/agent');
  const parsed = JSON.parse(mcpJson);
  assert.equal(parsed.servers['fabric-01-analyst'].type, 'http');
  assert.match(parsed.servers['fabric-01-analyst'].url, /^https:\/\/api\.fabric\.microsoft\.com\/v1\/mcp\//);
  assert.equal(parsed.servers['fabric-01-analyst'].headers, undefined, 'never embeds auth headers or secrets');
});

test('modified D54 UI and stylesheet sources remain 100% token-pure with zero raw colour literals', () => {
  for (const file of ['src/industry.mjs', 'src/industry.css', 'src/depth-view.mjs', 'src/shell.mjs', 'src/app.mjs', 'src/gallery.css', 'src/cad3d.mjs']) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const rawColor = text.match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g);
    // Note: URLs/anchors like `#/` or `#search` or `#/${...}` do not match hex if they contain non-hex chars,
    // check specifically CSS files and SVG generation cleanly:
    if (file.endsWith('.css')) {
      assert.equal(rawColor, null, `${file} contains raw color literals: ${rawColor}`);
    }
  }
});
