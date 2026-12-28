// D61 TDD behavioural suite: layout, above-the-fold budget, single surface nav,
// segmented 3D toolbar + More menu, stretched Report charts, responsive Detail tables,
// inspector key-value grid discipline, Settings drawer badges, and uniform 3-col Home grid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { catalogue } from '../src/catalogue.mjs';
import * as shell from '../src/shell.mjs';
import { createCadRig } from '../src/cad3d.mjs';
import { mountIndustry } from '../src/industry.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { columns, lines } from '../src/industry-visuals.mjs';
import { mountExecutiveTwin } from '../src/twins-enterprise.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(path.join(ROOT, rel), 'utf8');

function makeMiniDom() {
  const VOID = new Set(['BR', 'HR', 'IMG', 'INPUT', 'META', 'LINK']);
  const unesc = s => String(s)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  class MiniElement {
    constructor(tag, ns = '') {
      this.tagName = String(tag).toUpperCase();
      this.namespaceURI = ns;
      this.children = [];
      this.parentNode = null;
      this.attributes = new Map();
      this.listeners = new Map();
      this.dataset = {};
      this.style = {
        setProperty(k, v) { this[k] = v; },
        getPropertyValue(k) { return this[k] ?? ''; },
      };
      this.className = '';
      this._text = '';
      this._html = '';
      this.hidden = false;
      this.disabled = false;
      this.open = false;
      this.value = '';
      this.id = '';
      this.isConnected = true;
      this.focused = false;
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
      if (k === 'open') this.open = true;
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        this.dataset[camel] = val;
      }
    }
    getAttribute(k) {
      if (k === 'class') return this.className || null;
      if (k === 'id') return this.id || null;
      if (k === 'open') return this.open ? '' : null;
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        if (camel in this.dataset) return String(this.dataset[camel]);
      }
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    removeAttribute(k) {
      this.attributes.delete(k);
      if (k === 'open') this.open = false;
    }

    getBoundingClientRect() {
      return this.tagName === 'SVG'
        ? { left: 0, top: 0, width: 420, height: 220 }
        : { left: 0, top: 0, width: 800, height: 600 };
    }

    focus() { this.focused = true; }

    append(...nodes) {
      for (const n of nodes) {
        if (n == null) continue;
        const child = typeof n === 'string'
          ? Object.assign(new MiniElement('#TEXT'), { _text: n })
          : n;
        if (child.parentNode) {
          const i = child.parentNode.children.indexOf(child);
          if (i >= 0) child.parentNode.children.splice(i, 1);
        }
        child.parentNode = this;
        this.children.push(child);
      }
    }
    appendChild(n) { this.append(n); return n; }
    replaceChildren(...nodes) {
      for (const c of this.children) c.parentNode = null;
      this.children = [];
      this._text = '';
      this.append(...nodes);
    }
    after(...nodes) {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx < 0) return;
      let offset = 1;
      for (const n of nodes) {
        if (n == null) continue;
        if (n.parentNode) {
          const oldIdx = n.parentNode.children.indexOf(n);
          if (oldIdx >= 0) n.parentNode.children.splice(oldIdx, 1);
        }
        n.parentNode = this.parentNode;
        this.parentNode.children.splice(idx + offset, 0, n);
        offset++;
      }
    }

    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    removeEventListener(type, fn) {
      const list = this.listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    }
    dispatchEvent(ev) {
      const e = ev ?? {};
      e.target ??= this;
      e.currentTarget = this;
      e.preventDefault ??= () => {};
      e.stopPropagation ??= () => {};
      for (const fn of [...(this.listeners.get(e.type) ?? [])]) fn(e);
    }
    click() {
      this.dispatchEvent({ type: 'click', target: this });
    }

    matches(sel) {
      if (!this.tagName || this.tagName === '#TEXT') return false;
      const s = sel.trim();
      if (s === '*') return true;
      // Handle basic tag / class / id / attribute combinations used by industry.mjs
      const attrMatches = [...s.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)];
      for (const [, k, v] of attrMatches) {
        const got = this.getAttribute(k);
        if (got === null) return false;
        if (v !== undefined && got !== v) return false;
      }
      const rest = s.replace(/\[[^\]]+\]/g, '');
      const idMatch = rest.match(/#([a-zA-Z0-9_-]+)/);
      if (idMatch && this.id !== idMatch[1]) return false;
      const classMatches = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)];
      for (const [, cls] of classMatches) {
        if (!this.classList.contains(cls)) return false;
      }
      const tagPart = rest.replace(/#[a-zA-Z0-9_-]+/g, '').replace(/\.[a-zA-Z0-9_-]+/g, '').trim();
      if (tagPart && this.tagName !== tagPart.toUpperCase()) return false;
      return true;
    }

    querySelectorAll(sel) {
      const groups = sel.split(',').map(p => p.trim()).filter(Boolean);
      const out = [];
      const walk = node => {
        for (const c of node.children) {
          if (c.tagName === '#TEXT') continue;
          const matched = groups.some(g => {
            const parts = g.split(/\s+/);
            if (!c.matches(parts.at(-1))) return false;
            let cur = c.parentNode;
            for (let i = parts.length - 2; i >= 0; i--) {
              while (cur && !cur.matches?.(parts[i])) cur = cur.parentNode;
              if (!cur) return false;
              cur = cur.parentNode;
            }
            return true;
          });
          if (matched) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }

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
          const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
          let am;
          while ((am = attrRe.exec(m[3] || ''))) {
            const k = am[1];
            const v = unesc(am[2] ?? am[3] ?? am[4] ?? '');
            el.setAttribute(k, v);
          }
          top.append(el);
          if (!m[4] && !VOID.has(el.tagName)) stack.push(el);
        } else if (m[5]) {
          top.append(unesc(m[5]));
        }
      }
    }
  }

  const body = new MiniElement('body');
  globalThis.document = {
    body,
    documentElement: { classList: { contains: () => false } },
    createElement: tag => new MiniElement(tag),
    createElementNS: (ns, tag) => new MiniElement(tag, ns),
  };
  globalThis.window = {
    innerWidth: 1366,
    matchMedia: () => ({ matches: false }),
  };
  globalThis.innerWidth = 1366;
  return { body, MiniElement };
}

test('D61.1: Single surface nav omits duplicate hero surface pills on live pages while preserving default renderExperienceHero', () => {
  const entry = catalogue.find(e => e.id === '01');
  const defaultHero = shell.renderExperienceHero(entry, 'explore', {});
  assert.match(defaultHero, /class="exp-hero-surfaces"/, 'Default renderExperienceHero keeps exp-hero-surfaces for standalone contract');

  const headerOnlyHero = shell.renderExperienceHero(entry, 'explore', { includeSurfaces: false });
  assert.doesNotMatch(headerOnlyHero, /class="exp-hero-surfaces"/, 'includeSurfaces: false must omit duplicate surface pills');

  const appSrc = read('src/app.mjs');
  const indSrc = read('src/industry.mjs');
  assert.match(appSrc, /renderExperienceHero\([^)]*includeSurfaces:\s*false/, 'app.mjs must pass includeSurfaces: false on live Explore pages');
  assert.match(indSrc, /renderExperienceHero\([^)]*includeSurfaces:\s*false/, 'industry.mjs must pass includeSurfaces: false on live Report/Detail pages');
});

test('D61.2: 3D camera toolbar groups Presets (4) + Shaders (3) + keyboard-accessible More overflow menu + readout', () => {
  const { MiniElement } = makeMiniDom();
  const rig = createCadRig({ originX: 100, datumY: 200, sy: 0.25, dx: -0.6, dy: 0.32, pivot: [200, 140, 20] });
  const makeEl = (tag, attrs = {}, text = '') => {
    const el = new MiniElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text) el.textContent = text;
    return el;
  };
  const bar = rig.createToolbar(makeEl, 'tw');
  const segGroups = bar.querySelectorAll('.cad-seg-group');
  assert.equal(segGroups.length, 2, 'Expected 2 segmented button groups (Presets and Shaders)');
  assert.equal(segGroups[0].querySelectorAll('[data-cam-preset]').length, 4, 'Preset group must hold 4 camera presets');
  assert.equal(segGroups[1].querySelectorAll('[data-shader-mode]').length, 3, 'Shader group must hold 3 shader buttons');

  const moreMenu = bar.querySelector('.cad-more-menu');
  assert.ok(moreMenu, 'Expected .cad-more-menu overflow disclosure in toolbar');
  assert.ok(moreMenu.querySelector('[data-cam-action="auto-orbit"]'), 'Turntable must live inside More menu');
  assert.ok(moreMenu.querySelector('[data-cam-action="zoom-out"]'), 'Zoom out must live inside More menu');
  assert.ok(moreMenu.querySelector('[data-cam-action="zoom-in"]'), 'Zoom in must live inside More menu');
  assert.ok(moreMenu.querySelector('[data-cam-action="reset"]'), 'Reset 3D must live inside More menu');
  assert.ok(moreMenu.querySelector('[data-theater-toggle="true"]'), 'Theater toggle must live inside More menu');

  // Escape inside More menu closes open state and returns focus to summary
  moreMenu.setAttribute('open', '');
  const summary = moreMenu.querySelector('summary');
  moreMenu.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(moreMenu.getAttribute('open'), null, 'Escape must close .cad-more-menu');
  assert.equal(summary.focused, true, 'Escape must restore focus to More summary');
  rig.dispose();
});

test('D61.3: Explore twin workbench consolidates controls + stress into .tw-command-deck and enforces visual-first mobile order', () => {
  const { body, MiniElement } = makeMiniDom();
  const host = new MiniElement('div');
  body.append(host);
  const dispose = mountExecutiveTwin(host);
  const deck = host.querySelector('.tw-command-deck');
  assert.ok(deck, 'Expected .tw-command-deck consolidating scenario controls and stress slider');
  assert.ok(deck.querySelector('.tw-controls'), 'Expected .tw-controls inside .tw-command-deck');
  assert.ok(deck.querySelector('.tw-stress-bar'), 'Expected .tw-stress-bar inside .tw-command-deck');
  dispose();

  const css = read('src/gallery.css');
  assert.match(css, /\.tw-workspace[\s\S]*?order:\s*-1/, 'Mobile (< 640px) CSS must promote 3D stage workspace before secondary strips');
});

test('D61.4: Report SVG stretches full container width, wires applySvgScaleFloor on paint, and includes reference gridlines', async () => {
  const indCss = read('src/industry.css');
  assert.doesNotMatch(indCss, /\.ip-svg\s*\{[^}]*max-width:\s*760px/, '.ip-svg must not be capped at 760px');

  const colSvg = columns([40, 55], ['Jan', 'Feb'], 'Monthly output', { target: 45 });
  assert.ok((colSvg.match(/class="ip-gd"/g) ?? []).length >= 5, 'columns() chart must render 5 horizontal reference gridlines (.ip-gd)');

  const lineSvg = lines([{ name: 'North', sel: true, values: [20, 30, 40] }], ['W1', 'W2', 'W3'], 'Weekly trend');
  assert.ok((lineSvg.match(/class="ip-gd"/g) ?? []).length >= 5, 'lines() chart must render 5 horizontal reference gridlines (.ip-gd)');

  const { body, MiniElement } = makeMiniDom();
  const host = new MiniElement('div');
  body.append(host);
  const model = await localIndustry('05');
  await mountIndustry(host, catalogue.find(e => e.id === '05'), 'report', model);
  const svg = host.querySelector('svg');
  assert.ok(svg, 'Expected Report SVG inside mounted industry page');
  assert.ok(svg.style['--svg-font-floor'], 'mountIndustry must apply --svg-font-floor to Report/Detail SVGs');
});

test('D61.5: Detail wide tables (05, 07, 14) support sticky first column and right-aligned numeric evidence cells', async () => {
  const { body, MiniElement } = makeMiniDom();
  for (const id of ['05', '07', '14']) {
    const host = new MiniElement('div');
    body.append(host);
    const model = await localIndustry(id);
    await mountIndustry(host, catalogue.find(e => e.id === id), 'detail', model);
    const scroll = host.querySelector('.ip-scroll');
    assert.ok(scroll, `Expected .ip-scroll wrapper on ${id} Detail`);
    const numCells = scroll.querySelectorAll('td[data-num="true"]');
    assert.ok(numCells.length > 0, `Expected numeric cells marked data-num="true" in ${id} Detail table`);
  }
  const indCss = read('src/industry.css');
  assert.match(indCss, /td\[data-num="true"\]\s*\{[^}]*text-align:\s*right/, 'Numeric Detail cells must be right-aligned');
  assert.match(indCss, /\.ip-scroll\s+:is\(thead th:first-child,\s*tbody th,\s*tbody td:first-child\)\s*\{[^}]*position:\s*sticky/, 'Detail table first column must be sticky for horizontal scrolling');
});

test('D61.6 & D61.7: Inspector <dl> grids prevent premature key wrapping and Settings drawer renders channel status badges', () => {
  const galCss = read('src/gallery.css');
  const indCss = read('src/industry.css');
  assert.match(galCss, /minmax\(8rem,\s*max-content\)/, 'gallery.css inspector <dl> grids must reserve minmax(8rem, max-content) key column');
  assert.match(indCss, /minmax\(8rem,\s*max-content\)/, 'industry.css .ip-insp-dl must reserve minmax(8rem, max-content) key column');
  assert.match(galCss, /dialog\[aria-labelledby="settings-title"\]\s*\{[\s\S]*?max-height:\s*min\(85dvh,\s*42rem\)/, 'Settings dialog must constrain max-height with vertical scroll');

  assert.equal(typeof shell.connectionChannelState, 'function', 'Expected connectionChannelState helper in shell.mjs');
  assert.deepEqual(shell.connectionChannelState('Unavailable'), { code: 'offline', label: 'Offline' });
  assert.deepEqual(shell.connectionChannelState('Not applicable'), { code: 'na', label: 'N/A' });
  assert.deepEqual(shell.connectionChannelState('01 Measures Direct Lake · abc'), { code: 'live', label: 'Bound' });

  const appSrc = read('src/app.mjs');
  assert.match(appSrc, /conn-status-badge/, 'app.mjs #connection-state must render .conn-status-badge pills');
});

test('D61.8: Home #cards uses uniform 3-column desktop grid, quiet secondary Report/Guide links, and mobile filter disclosure', () => {
  const galCss = read('src/gallery.css');
  assert.doesNotMatch(galCss, /grid-column:\s*span\s*2/, 'Home mosaic must not use asymmetric span-2 cards');
  assert.match(galCss, /#cards\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/, 'Home #cards must use uniform 3-column desktop grid');

  const appSrc = read('src/app.mjs');
  assert.match(appSrc, /id="open-\$\{entry\.id\}"\s+class="btn primary"/, 'Open CTA remains single primary button');
  assert.match(appSrc, /id="report-\$\{entry\.id\}"\s+class="card-link"/, 'Report link uses quiet .card-link hierarchy');
  assert.match(appSrc, /id="guide-\$\{entry\.id\}"\s+class="card-link"/, 'Guide link uses quiet .card-link hierarchy');
  assert.match(appSrc, /class="home-filter-drawer"/, 'Home filters wrap in mobile-collapsible .home-filter-drawer');
});
