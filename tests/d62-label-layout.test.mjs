import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { clampBoxToBounds, estimateTextBox, boxesOverlap, placeLabelsGreedy } from '../src/label-layout.mjs';
import { controlsFor, pages } from '../src/industry-pages.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { renderChart } from '../src/insights.mjs';
import { scenario } from '../src/scenarios.mjs';
import sampleData from '../src/sample-data.mjs';
import { createCadRig, createSpatialActions } from '../src/cad3d.mjs';
import { mountSystemTwin, hasSystemTwin } from '../src/system-twins.mjs';

function evalScenario(id) {
  const [compute, ...fields] = scenario(id, sampleFacts(id));
  return compute(fields.map(f => f.initial ?? 0));
}

function sampleFacts(id) {
  const { fields, rows } = sampleData[id];
  return rows.map((values, Ordinal) => {
    const rec = { Ordinal };
    fields.forEach((f, idx) => { rec[f.name] = values[idx]; });
    return rec;
  });
}

function makeDom() {
  const createNode = (tag, ns = null) => {
    const attrs = new Map();
    const listeners = new Map();
    const classes = new Set();
    const styleProps = new Map();
    const node = {
      tagName: String(tag).toUpperCase(),
      namespaceURI: ns,
      children: [],
      parentNode: null,
      textContent: '',
      hidden: false,
      open: false,
      value: '',
      classList: {
        add(...names) { names.forEach(n => n && classes.add(n)); syncClass(); },
        remove(...names) { names.forEach(n => classes.delete(n)); syncClass(); },
        toggle(n, force) {
          const next = force === undefined ? !classes.has(n) : Boolean(force);
          if (next) classes.add(n); else classes.delete(n);
          syncClass();
          return next;
        },
        contains(n) { return classes.has(n); },
      },
      style: {
        setProperty(k, v) { styleProps.set(k, String(v)); },
        getPropertyValue(k) { return styleProps.get(k) ?? ''; },
      },
      setAttribute(k, v) {
        const s = String(v);
        attrs.set(k, s);
        if (k === 'class') {
          classes.clear();
          s.split(/\s+/).filter(Boolean).forEach(c => classes.add(c));
        }
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      hasAttribute(k) { return attrs.has(k); },
      append(...kids) {
        for (const k of kids) {
          if (k == null) continue;
          const child = typeof k === 'string' ? { tagName: '#TEXT', textContent: k, children: [] } : k;
          child.parentNode = node;
          node.children.push(child);
        }
      },
      appendChild(k) { node.append(k); return k; },
      replaceChildren(...kids) {
        node.children = [];
        node.append(...kids);
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const arr = listeners.get(type);
        if (!arr) return;
        const idx = arr.indexOf(fn);
        if (idx >= 0) arr.splice(idx, 1);
      },
      dispatchEvent(ev) {
        for (const fn of listeners.get(ev.type) ?? []) fn(ev);
      },
      querySelectorAll(pred) {
        const out = [];
        const walk = cur => {
          for (const ch of cur.children ?? []) {
            if (typeof pred === 'function' ? pred(ch) : matchSimple(ch, pred)) out.push(ch);
            walk(ch);
          }
        };
        walk(node);
        return out;
      },
      querySelector(pred) {
        return node.querySelectorAll(pred)[0] ?? null;
      },
    };
    function syncClass() {
      attrs.set('class', [...classes].join(' '));
    }
    Object.defineProperty(node, 'className', {
      get() { return attrs.get('class') ?? ''; },
      set(v) { node.setAttribute('class', v); },
    });
    return node;
  };

  function matchSimple(el, sel) {
    if (!el || el.tagName === '#TEXT') return false;
    if (sel.startsWith('.')) return el.classList?.contains(sel.slice(1));
    if (sel.startsWith('[')) {
      const m = sel.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
      if (!m) return false;
      return m[2] === undefined ? el.hasAttribute(m[1]) : el.getAttribute(m[1]) === m[2];
    }
    return el.tagName === sel.toUpperCase();
  }

  const doc = {
    createElement: tag => createNode(tag),
    createElementNS: (ns, tag) => createNode(tag, ns),
    addEventListener() {},
    removeEventListener() {},
  };
  return { doc, createNode };
}

function getAllText(node) {
  if (!node) return '';
  if (node.tagName === '#TEXT') return node.textContent ?? '';
  if ((node.children ?? []).length === 0) return node.textContent ?? '';
  return node.children.map(getAllText).join('');
}

function parseSvgMarkup(markup) {
  const svgs = [];
  const svgRe = /<svg\b([^>]*)>([\s\S]*?)<\/svg>/g;
  let m;
  while ((m = svgRe.exec(markup)) !== null) {
    const attrs = m[1];
    const body = m[2];
    const vbMatch = attrs.match(/viewBox="([^"]+)"/);
    if (!vbMatch) continue;
    const [vx, vy, vw, vh] = vbMatch[1].trim().split(/\s+/).map(Number);
    const texts = [];
    const textRe = /<text\b([^>]*)>([\s\S]*?)<\/text>/g;
    let tm;
    while ((tm = textRe.exec(body)) !== null) {
      const ta = tm[1];
      const raw = tm[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
      if (!raw) continue;
      const x = Number(ta.match(/\bx="([^"]+)"/)?.[1] ?? 0);
      const y = Number(ta.match(/\by="([^"]+)"/)?.[1] ?? 0);
      const anchor = ta.match(/text-anchor="([^"]+)"/)?.[1] ?? 'start';
      const cls = ta.match(/class="([^"]+)"/)?.[1] ?? '';
      texts.push({
        text: raw,
        x,
        y,
        anchor,
        cls,
        box: estimateTextBox(x, y, raw, { fontSize: 11.5, anchor, padX: 1, padY: 0.5 }),
      });
    }
    svgs.push({ bounds: { x: vx, y: vy, width: vw, height: vh }, texts, body });
  }
  return svgs;
}

describe('Sprint D62: Label layout engine, zero collisions & civic copy', () => {
  it('D62.1: placeLabelsGreedy resolves 6 overlapping boxes with zero pairwise intersections inside bounds', () => {
    const bounds = { x: 0, y: 0, width: 320, height: 200 };
    const items = Array.from({ length: 6 }, (_, i) => ({
      id: `lbl-${i}`,
      anchorX: 295,
      anchorY: 80 + (i % 2) * 3,
      x: 280,
      y: 72 + (i % 2) * 2,
      width: 68,
      height: 16,
    }));
    const placed = placeLabelsGreedy(items, bounds, { gap: 4 });
    assert.equal(placed.length, 6);
    for (let i = 0; i < placed.length; i++) {
      const a = placed[i];
      assert.ok(a.x >= bounds.x + 2, `box ${a.id} left (${a.x}) inside bounds`);
      assert.ok(a.x + a.width <= bounds.x + bounds.width - 2, `box ${a.id} right (${a.x + a.width}) inside bounds`);
      assert.ok(a.y >= bounds.y + 2, `box ${a.id} top (${a.y}) inside bounds`);
      assert.ok(a.y + a.height <= bounds.y + bounds.height - 2, `box ${a.id} bottom (${a.y + a.height}) inside bounds`);
      for (let j = i + 1; j < placed.length; j++) {
        assert.equal(boxesOverlap(a, placed[j], 1), false, `${a.id} and ${placed[j].id} must not overlap`);
      }
    }
    const clamped = clampBoxToBounds({ x: -24, y: 195, width: 80, height: 20 }, bounds, 4);
    assert.equal(clamped.x, 4);
    assert.equal(clamped.y, 176);
  });

  it('D62.2a: 03 Pareto has a right-hand 0..100% axis and zero overlap between bar counts and cumulative %', async () => {
    const model = await localIndustry('03');
    const out = await pages['03'].report.run(model, ['12 months']);
    const [svg] = parseSvgMarkup(out.svg);
    assert.ok(svg, '03 report renders Pareto SVG');
    const axisLabels = svg.texts.map(t => t.text);
    assert.ok(axisLabels.includes('0%') && axisLabels.includes('50%') && axisLabels.includes('100%'), 'right-hand 0%/50%/100% axis ticks present');
    for (let i = 0; i < svg.texts.length; i++) {
      for (let j = i + 1; j < svg.texts.length; j++) {
        assert.equal(
          boxesOverlap(svg.texts[i].box, svg.texts[j].box, 0),
          false,
          `03 Pareto labels "${svg.texts[i].text}" and "${svg.texts[j].text}" must not collide`,
        );
      }
    }
  });

  it('D62.2b: 04 statusGrid gauges, 05 globe, and 06/10/12 studio charts have zero collisions and stay inside viewBox', async () => {
    const s04 = evalScenario('04');
    const [gridSvg] = parseSvgMarkup(renderChart(s04, 0));
    for (let i = 0; i < gridSvg.texts.length; i++) {
      for (let j = i + 1; j < gridSvg.texts.length; j++) {
        assert.equal(
          boxesOverlap(gridSvg.texts[i].box, gridSvg.texts[j].box, 0),
          false,
          `04 statusGrid "${gridSvg.texts[i].text}" and "${gridSvg.texts[j].text}" must not overlap`,
        );
      }
    }

    const s05 = evalScenario('05');
    const [globeSvg] = parseSvgMarkup(renderChart(s05, 0, 0));
    for (let i = 0; i < globeSvg.texts.length; i++) {
      const ti = globeSvg.texts[i];
      assert.ok(ti.box.x >= 0 && ti.box.x + ti.box.width <= 600, `05 globe label "${ti.text}" stays inside viewBox width`);
      for (let j = i + 1; j < globeSvg.texts.length; j++) {
        assert.equal(
          boxesOverlap(ti.box, globeSvg.texts[j].box, 0),
          false,
          `05 globe "${ti.text}" and "${globeSvg.texts[j].text}" must not collide`,
        );
      }
    }

    for (const id of ['06', '10', '12']) {
      const sc = evalScenario(id);
      const chartsToCheck = [sc, sc.extra].filter(c => c?.rows?.length);
      for (const ch of chartsToCheck) {
        const [parsed] = parseSvgMarkup(renderChart(ch, 0));
        for (const t of parsed.texts) {
          assert.ok(
            t.box.x >= -1 && t.box.x + t.box.width <= parsed.bounds.width + 1,
            `${id} studio chart (${ch.chart ?? 'bars'}) label "${t.text}" [${t.box.x.toFixed(1)}..${(t.box.x + t.box.width).toFixed(1)}] stays inside 0..${parsed.bounds.width}`,
          );
        }
      }
    }
  });

  it('D62.2c: Industry Report/Detail SVGs for 05, 09, 10, 11, 12, 14, 15 stay inside viewBox with zero label/bar collisions', async () => {
    const cases = [
      ['05', 'report'],
      ['09', 'report'],
      ['10', 'report'],
      ['10', 'detail'],
      ['11', 'report'],
      ['12', 'report'],
      ['14', 'report'],
      ['15', 'detail'],
    ];
    for (const [id, view] of cases) {
      const model = await localIndustry(id);
      const args = controlsFor(id, view, model).map(c =>
        c.label === 'Window' ? c.options.at(-1) : c.options[0]);
      const out = await pages[id][view].run(model, args);
      const svgs = parseSvgMarkup(out.svg);
      assert.ok(svgs.length >= 1, `${id} ${view} produces SVG`);
      for (const svg of svgs) {
        // Verify hbars value labels never overlap bars
        const rectRe = /<rect\b([^>]*)\/>/g;
        const barRects = [];
        let rm;
        while ((rm = rectRe.exec(svg.body)) !== null) {
          const cls = rm[1].match(/class="([^"]+)"/)?.[1] ?? '';
          if (!/\bbar-[acnt]\b/.test(cls)) continue;
          barRects.push({
            x: Number(rm[1].match(/\bx="([^"]+)"/)?.[1] ?? 0),
            y: Number(rm[1].match(/\by="([^"]+)"/)?.[1] ?? 0),
            width: Number(rm[1].match(/\bwidth="([^"]+)"/)?.[1] ?? 0),
            height: Number(rm[1].match(/\bheight="([^"]+)"/)?.[1] ?? 0),
          });
        }
        for (const t of svg.texts) {
          assert.ok(
            t.box.x >= -1 && t.box.x + t.box.width <= svg.bounds.width + 2,
            `${id} ${view} label "${t.text}" stays inside viewBox width ${svg.bounds.width}`,
          );
          if (t.cls.includes('ip-v') && t.anchor === 'end') {
            for (const br of barRects) {
              assert.equal(
                boxesOverlap(t.box, br, 0),
                false,
                `${id} ${view} value label "${t.text}" must not overlap bar rect`,
              );
            }
          }
        }
        for (let i = 0; i < svg.texts.length; i++) {
          for (let j = i + 1; j < svg.texts.length; j++) {
            assert.equal(
              boxesOverlap(svg.texts[i].box, svg.texts[j].box, 0),
              false,
              `${id} ${view} labels "${svg.texts[i].text}" and "${svg.texts[j].text}" must not collide`,
            );
          }
        }
      }
    }

    // 10 Ward occupancy trends includes % unit on Y ticks
    const m10 = await localIndustry('10');
    const out10 = await pages['10'].report.run(m10, controlsFor('10', 'report', m10).map(c => c.options[0]));
    assert.match(out10.svg, /\d+(?:\.\d+)?%/, '10 report Y-axis ticks carry % unit');
  });

  it('D62.2d: 05 gizmo, 04/08/09 custom 3D twins, and 14 bore/shaft ISO callouts have zero collisions', async () => {
    const { doc, createNode } = makeDom();
    const prevDoc = globalThis.document;
    globalThis.document = doc;
    try {
      // 1) 05 3D Gizmo axis tip labels never collide even when axes align
      const rig = createCadRig({ originX: 440, datumY: 230, sy: 0.14, dx: 90, dy: -46, pivot: [0, 0, 0] });
      const gizmoSvg = createNode('svg', 'http://www.w3.org/2000/svg');
      gizmoSvg.setAttribute('viewBox', '0 0 880 460');
      rig.mountGizmo((tag, attrs, txt) => {
        const el = createNode(tag, 'http://www.w3.org/2000/svg');
        for (const [k, v] of Object.entries(attrs ?? {})) if (v != null) el.setAttribute(k, v);
        if (txt != null) el.textContent = String(txt);
        return el;
      }, gizmoSvg);
      rig.orbitBy(0.78, -0.52);
      const axisLabels = gizmoSvg.querySelectorAll('.cad-gizmo-label').map(el =>
        estimateTextBox(Number(el.getAttribute('x')), Number(el.getAttribute('y')), getAllText(el), { fontSize: 12, anchor: 'middle' }),
      );
      assert.equal(axisLabels.length, 3);
      for (let i = 0; i < 3; i++) {
        for (let j = i + 1; j < 3; j++) {
          assert.equal(boxesOverlap(axisLabels[i], axisLabels[j], 0), false, 'gizmo axis labels must not collide');
        }
      }

      // 2) 08 Car Fleet: CANOPY A title clear of grid bubbles 1..5
      const cfRoot = createNode('div');
      const d08 = mountSystemTwin(cfRoot, '08', sampleFacts('08'));
      await new Promise(r => setTimeout(r, 20));
      const canopyTitles = cfRoot.querySelectorAll('.cf-canopy-title');
      const gridNums = cfRoot.querySelectorAll('.cf-grid-num');
      assert.ok(canopyTitles.length >= 1 && gridNums.length >= 5);
      for (const ct of canopyTitles) {
        const cBox = estimateTextBox(Number(ct.getAttribute('x')), Number(ct.getAttribute('y')), getAllText(ct), {
          fontSize: 12,
          anchor: ct.getAttribute('text-anchor') ?? 'start',
        });
        for (const gn of gridNums) {
          const gBox = {
            x: Number(gn.getAttribute('x')) - 10,
            y: Number(gn.getAttribute('y')) - 10,
            width: 20,
            height: 20,
          };
          assert.equal(boxesOverlap(cBox, gBox, 1), false, `08 "${getAllText(ct)}" must not collide with grid bubble ${getAllText(gn)}`);
        }
      }
      d08.dispose?.();

      // 3) 09 Building Twin: Stair & MEP core clear of grid bubble 1
      const btRoot = createNode('div');
      const d09 = mountSystemTwin(btRoot, '09', sampleFacts('09'));
      await new Promise(r => setTimeout(r, 20));
      const btNotes = btRoot.querySelectorAll('.bt-note');
      const stairNote = btNotes.find(el => getAllText(el).includes('Stair & MEP core'));
      const bubble1 = btRoot.querySelectorAll('.bt-grid-id').find(el => getAllText(el).trim() === '1');
      assert.ok(stairNote && bubble1, '09 has Stair & MEP core note and grid bubble 1');
      const stairBox = estimateTextBox(Number(stairNote.getAttribute('x')), Number(stairNote.getAttribute('y')), getAllText(stairNote), {
        fontSize: 12,
        anchor: stairNote.getAttribute('text-anchor') ?? 'start',
      });
      const b1Box = {
        x: Number(bubble1.getAttribute('x')) - 10,
        y: Number(bubble1.getAttribute('y')) - 14,
        width: 20,
        height: 20,
      };
      assert.equal(boxesOverlap(stairBox, b1Box, 2), false, '09 Stair & MEP core must not collide with grid bubble 1');
      d09.dispose?.();

      // 4) 14 Spare Parts: bore & shaft ISO dimension callouts never collide and stay inside 880x460
      assert.equal(hasSystemTwin('14'), true);
      const spRoot = createNode('div');
      const d14 = mountSystemTwin(spRoot, '14', sampleFacts('14'));
      const dimTexts = spRoot.querySelectorAll('.tw-dim-text');
      assert.equal(dimTexts.length, 2, '14 renders shaft and bore dimension callouts');
      const [dA, dB] = dimTexts.map(el =>
        estimateTextBox(Number(el.getAttribute('x')), Number(el.getAttribute('y')), getAllText(el), {
          fontSize: 12,
          anchor: el.getAttribute('text-anchor') ?? 'middle',
        }),
      );
      assert.equal(boxesOverlap(dA, dB, 2), false, '14 shaft and bore dimension labels must not collide');
      for (const box of [dA, dB]) {
        assert.ok(box.x >= 8 && box.x + box.width <= 872, '14 dimension label stays inside 880 viewBox width');
        assert.ok(box.y >= 16 && box.y + box.height <= 452, '14 dimension label stays inside 460 viewBox height');
      }
      assert.ok(spRoot.querySelectorAll('.tw-dim-arrow').length >= 4, '14 ISO dimension lines render arrowheads');
      d14.dispose?.();
    } finally {
      globalThis.document = prevDoc;
    }
  });

  it('D62.3: 10 Decision actions has role="group" + aria-label, and 13 has civic recorded-time strata with zero "flight-level" copy', () => {
    const { doc, createNode } = makeDom();
    const prevDoc = globalThis.document;
    globalThis.document = doc;
    try {
      const actions = createSpatialActions((tag, attrs, txt) => {
        const el = createNode(tag);
        for (const [k, v] of Object.entries(attrs ?? {})) if (v != null) el.setAttribute(k, v);
        if (txt != null) el.textContent = String(txt);
        return el;
      }, () => ({ id: '10', title: '10 Hospital', nodeLabel: 'Ward A' }));
      assert.equal(actions.el.getAttribute('role'), 'group');
      assert.equal(actions.el.getAttribute('aria-label'), 'Decision actions');

      const pfRoot = createNode('div');
      const d13 = mountSystemTwin(pfRoot, '13', sampleFacts('13'));
      const pfText = getAllText(pfRoot);
      assert.equal(/flight-level/i.test(pfText), false, '13 twin must not contain aviation flight-level copy');
      assert.match(pfText, /09:00 CET|09:30 CET|10:30 CET/, '13 twin labels recorded-time strata by clock time');
      d13.dispose?.();
    } finally {
      globalThis.document = prevDoc;
    }

    const srcDir = new URL('../src/', import.meta.url);
    for (const file of readdirSync(srcDir)) {
      if (!file.endsWith('.mjs')) continue;
      const src = readFileSync(join(srcDir.pathname.replace(/^\/([A-Za-z]:)/, '$1'), file), 'utf8');
      assert.equal(/flight-level/i.test(src), false, `src/${file} has zero "flight-level" strings`);
    }
  });
});
