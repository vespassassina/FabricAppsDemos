import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { galleryAssets } from '../scripts/assets.mjs';
import { createCadRig } from '../src/cad3d.mjs';
import { catalogue } from '../src/catalogue.mjs';
import { resolveRoute } from '../src/shell.mjs';

const ROOT = new URL('../', import.meta.url);

function makeFakeElement(tag = 'div', attrs = {}, text = '') {
  const listeners = new Map();
  const children = [];
  const attributes = new Map(Object.entries(attrs));
  const classSet = new Set(String(attrs.class || '').split(/\s+/).filter(Boolean));
  const el = {
    tagName: tag.toUpperCase(),
    textContent: text,
    dataset: {},
    style: {},
    children,
    childNodes: children,
    parentNode: null,
    capturedPointerIds: [],
    releasedPointerIds: [],
    classList: {
      add: (...names) => names.forEach(n => classSet.add(n)),
      remove: (...names) => names.forEach(n => classSet.delete(n)),
      toggle: (name, force) => {
        const next = force === undefined ? !classSet.has(name) : Boolean(force);
        if (next) classSet.add(name); else classSet.delete(name);
        return next;
      },
      contains: name => classSet.has(name),
    },
    get className() { return [...classSet].join(' '); },
    set className(val) {
      classSet.clear();
      String(val || '').split(/\s+/).filter(Boolean).forEach(n => classSet.add(n));
    },
    setAttribute(name, val) {
      attributes.set(name, String(val));
      if (name === 'class') el.className = String(val);
    },
    getAttribute(name) {
      if (name === 'class') return el.className;
      return attributes.has(name) ? attributes.get(name) : null;
    },
    removeAttribute(name) { attributes.delete(name); },
    hasAttribute(name) { return attributes.has(name); },
    append(...nodes) {
      for (const n of nodes) {
        if (n && typeof n === 'object') n.parentNode = el;
        children.push(n);
      }
    },
    appendChild(n) { el.append(n); return n; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatch(type, init = {}) {
      const ev = {
        type,
        target: init.target || el,
        currentTarget: el,
        button: init.button ?? 0,
        pointerId: init.pointerId ?? 1,
        clientX: init.clientX ?? 100,
        clientY: init.clientY ?? 100,
        deltaY: init.deltaY ?? 0,
        key: init.key ?? '',
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() {},
      };
      for (const fn of (listeners.get(type) || [])) fn(ev);
      return ev;
    },
    setPointerCapture(id) { el.capturedPointerIds.push(id); },
    releasePointerCapture(id) { el.releasedPointerIds.push(id); },
    closest(selector) {
      let cur = el;
      while (cur) {
        if (selector === '[data-node-id]' && cur.getAttribute?.('data-node-id')) return cur;
        if (selector === 'button,a,input,select' && ['BUTTON', 'A', 'INPUT', 'SELECT'].includes(cur.tagName)) return cur;
        cur = cur.parentNode;
      }
      return null;
    },
  };
  return el;
}

const RIG_OPTS = { originX: 120, datumY: 420, sy: 0.08, dx: 48, dy: -28, pivot: [200, 120, 40] };

test('D58.1: sub-threshold click on a 3D pin never captures pointer on stage and preserves pin click selection', () => {
  const stage = makeFakeElement('svg');
  const pin = makeFakeElement('g', { class: 'tw-pin', 'data-node-id': 'N-01' });
  stage.append(pin);

  const rig = createCadRig(RIG_OPTS);
  rig.attachStage(stage);

  stage.dispatch('pointerdown', { pointerId: 7, clientX: 200, clientY: 150, target: pin });
  stage.dispatch('pointermove', { pointerId: 7, clientX: 201, clientY: 151, target: pin });
  stage.dispatch('pointerup', { pointerId: 7, clientX: 201, clientY: 151, target: pin });

  assert.deepEqual(stage.capturedPointerIds, [], 'stationary click (< 3 px) must not capture pointer on stage');
  assert.equal(rig.consumeDrag(), false, 'sub-3px click must not be flagged as orbit drag');

  // Now verify an actual >= 3 px orbit drag DOES capture pointer and suppress click.
  stage.dispatch('pointerdown', { pointerId: 8, clientX: 200, clientY: 150, target: pin });
  stage.dispatch('pointermove', { pointerId: 8, clientX: 212, clientY: 158, target: pin });
  stage.dispatch('pointerup', { pointerId: 8, clientX: 212, clientY: 158, target: pin });

  assert.deepEqual(stage.capturedPointerIds, [8], 'real >= 3 px drag captures pointer on stage');
  assert.equal(rig.consumeDrag(), true, 'real >= 3 px drag flags consumeDrag');
  rig.dispose();
});

test('D58.2: Turntable button marks aria-disabled="true" under prefers-reduced-motion instead of silently ignoring click', () => {
  const prevDoc = globalThis.document;
  const prevMatchMedia = globalThis.matchMedia;
  globalThis.document = {
    createElement: tag => makeFakeElement(tag),
  };
  globalThis.matchMedia = query => ({
    matches: query.includes('prefers-reduced-motion'),
  });
  try {
    const rig = createCadRig(RIG_OPTS);
    const svg = makeFakeElement('svg');
    const makeEl = (tag, cls = '', text = '') => makeFakeElement(tag, { class: cls }, text);
    const bar = rig.createToolbar(makeEl, { svg });

    function findButtons(node, acc = []) {
      if (node?.tagName === 'BUTTON') acc.push(node);
      for (const ch of (node?.children || [])) findButtons(ch, acc);
      return acc;
    }
    const spinBtn = findButtons(bar).find(b => String(b.textContent || '').includes('Turntable'));
    assert.ok(spinBtn, 'Turntable button exists in toolbar');
    assert.equal(spinBtn.getAttribute('aria-disabled'), 'true', 'Turntable exposes aria-disabled="true" under reduced motion');
    assert.match(String(spinBtn.getAttribute('title') || ''), /reduced motion/i);

    spinBtn.dispatch('click');
    assert.equal(spinBtn.getAttribute('aria-pressed'), 'false', 'Turntable does not claim active state under reduced motion');
    rig.dispose();
  } finally {
    globalThis.document = prevDoc;
    globalThis.matchMedia = prevMatchMedia;
  }
});

test('D58.3: custom 3D twins 04, 08, and 09 wire data-node-id hit targets and CSS shader rules', async () => {
  const [plantSrc, fleetSrc, buildingSrc, cssSrc] = await Promise.all([
    readFile(new URL('../src/plant-live.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../src/car-fleet.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../src/building-twin.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../src/gallery.css', import.meta.url), 'utf8'),
  ]);

  assert.match(plantSrc, /data-node-id/, '04 plant-live bays expose data-node-id');
  assert.match(fleetSrc, /data-node-id/, '08 car-fleet bays expose data-node-id');
  assert.match(buildingSrc, /data-node-id/, '09 building-twin rooms expose data-node-id');

  // Verify gallery.css matches svg.pl-scene[data-shader="xray"] and variance rules for 04, 08, 09.
  assert.match(cssSrc, /svg\.pl-scene\[data-shader="xray"\]/, '04 root svg.pl-scene matches xray shader');
  assert.match(cssSrc, /svg\[data-shader="variance"\][\s\S]*?\.pl-bay/, '04 variance shader dims non-constrained bays');
  assert.match(cssSrc, /svg\[data-shader="xray"\][\s\S]*?\.cf-bay\.is-low\b/, '08 xray shader highlights .cf-bay.is-low');
  assert.match(cssSrc, /svg\[data-shader="xray"\][\s\S]*?\.bt-cutpart/, '09 xray shader reveals interior cutparts');
});

test('D58.4: index.html links local favicon.svg and assets + preview serve it cleanly', async () => {
  const [indexHtml, faviconSvg, previewSrc] = await Promise.all([
    readFile(new URL('../src/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../src/favicon.svg', import.meta.url), 'utf8').catch(() => ''),
    readFile(new URL('../scripts/preview.mjs', import.meta.url), 'utf8'),
  ]);

  assert.match(indexHtml, /<link\s+rel="icon"\s+href="\.\/favicon\.svg"\s+type="image\/svg\+xml"/);
  assert.ok(faviconSvg.includes('<svg'), 'src/favicon.svg exists and is valid SVG');
  assert.ok(galleryAssets().some(([name]) => name === 'favicon.svg'), 'galleryAssets() ships favicon.svg');
  assert.match(previewSrc, /image\/svg\+xml/, 'preview server serves image/svg+xml');
});

test('D58.5: #/<slug>/ask and #/<slug>/connections resolve cleanly instead of not-found', () => {
  const askRoute = resolveRoute(catalogue, '#/investigator/ask');
  assert.equal(askRoute.view, 'ask');
  assert.equal(askRoute.entry?.slug, 'investigator');

  const connRoute = resolveRoute(catalogue, '#/investigator/connections');
  assert.equal(connRoute.view, 'connections');
  assert.equal(connRoute.entry?.slug, 'investigator');

  const unknownRoute = resolveRoute(catalogue, '#/investigator/nonexistent');
  assert.equal(unknownRoute.view, 'not-found');
});
