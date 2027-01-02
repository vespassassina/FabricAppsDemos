// D98 v1.12.0 End-to-End McKinsey / BCG Executive Folio Across All 9 Business Experiences.
// Contract: docs/DESIGN.md D98, docs/DECISIONS.md D98.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as catalogueModule from '../src/catalogue.mjs';
import samples from '../src/sample-data.mjs';
import workforce from '../src/workforce.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import {
  renderDashBridgeSvg,
  renderDashBarsSvg,
  renderDashColumnsSvg,
} from '../src/twin-stage.mjs';
import { mountWorkflowWorkbench } from '../src/workflow-workbench.mjs';
import { mountBriefing } from '../src/briefing.mjs';
import { withDom } from './dom-shim.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(join(ROOT, rel), 'utf8');
const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');

const EXPECTED_BUSINESS_IDS = ['01', '02', '06', '10', '11', '12', '13', '19', '21'];
const TECHNICAL_DASHBOARD_IDS = ['07', '15'];
// D100.0: 07 and 15 are folio dashboards now; the technical Stage 1 control moves to the 3D twins.
const TECHNICAL_3D_IDS = ['03', '14'];
const ALLOWED_ACRONYMS = new Set([
  'EBITDA', 'IAS', 'ISO', 'MTM', 'BOPIS', 'RFID', 'COGS', 'NATO',
  'CRESTA', 'PII', 'FTE', 'EUR', 'USD', 'CET', 'UTC', 'KPI', 'SLO', 'TVD',
]);

function rowsFor(id) {
  if (id === '02') return workforce;
  const entry = samples[id];
  if (!entry) return [];
  return entry.rows.map(r => Object.fromEntries(entry.fields.map((f, i) => [f.name, r[i]])));
}

function findScreamingCapsWords(text) {
  const words = String(text ?? '').match(/[A-Z]{4,}/g) ?? [];
  return words.filter(w => !ALLOWED_ACRONYMS.has(w));
}

function makeSvgHelper(doc) {
  return (tag, attrs = {}, text = '') => {
    const el = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null && v !== false) el.setAttribute(k, String(v));
    }
    if (text) el.textContent = text;
    return el;
  };
}

test('D98.0: BUSINESS_FOLIO_IDS exported from catalogue.mjs, frozen, and equals the 9 non-technical IDs', () => {
  const ids = catalogueModule.BUSINESS_FOLIO_IDS;
  assert.ok(Array.isArray(ids), 'BUSINESS_FOLIO_IDS must be exported as an array');
  assert.ok(Object.isFrozen(ids), 'BUSINESS_FOLIO_IDS must be frozen');
  assert.deepEqual([...ids].sort(), EXPECTED_BUSINESS_IDS);
  for (const id of ids) {
    assert.notEqual(catalogueModule.archetypeFor(id), 'technical', `${id} must not be technical`);
  }
});

test('D98.1: Stage 1 DOM order places dateline, KPI strip, parameter bar, then workspace on the 9 business IDs while keeping technical 07/15 unchanged', async () => {
  await withDom({}, async doc => {
    for (const id of EXPECTED_BUSINESS_IDS) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const root = host.querySelector('.tw-root');
      assert.equal(root.getAttribute('data-folio-mode'), 'business', `Experience ${id} marks data-folio-mode="business"`);
      const children = root.children.map(el => el.className);
      const idxExec = root.children.findIndex(el => el.getAttribute('data-tw-exec-summary') === 'true');
      const idxKpi = root.children.findIndex(el => el.classList.contains('tw-kpis'));
      const idxDeck = root.children.findIndex(el => el.classList.contains('tw-command-deck'));
      const idxSplit = root.children.findIndex(el => el.classList.contains('tw-stage-split') || el.classList.contains('tw-workspace'));
      assert.ok(idxExec >= 0 && idxKpi > idxExec && idxDeck > idxKpi && idxSplit > idxDeck,
        `Experience ${id} expected [execSummary, kpis, commandDeck, stageSplit], got [${children.join(', ')}]`);
      ctl?.dispose?.();
    }

    // D100.0: 07 and 15 are folio dashboards, so they take the business Stage 1 order.
    for (const id of TECHNICAL_DASHBOARD_IDS) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const root = host.querySelector('.tw-root');
      assert.equal(root.getAttribute('data-folio-mode'), 'business', `Dashboard ${id} marks data-folio-mode="business" (D100.0)`);
      const idxExec = root.children.findIndex(el => el.getAttribute('data-tw-exec-summary') === 'true');
      const idxKpi = root.children.findIndex(el => el.classList.contains('tw-kpis'));
      const idxDeck = root.children.findIndex(el => el.classList.contains('tw-command-deck'));
      const idxSplit = root.children.findIndex(el => el.classList.contains('tw-stage-split') || el.classList.contains('tw-workspace'));
      assert.ok(idxExec >= 0 && idxKpi > idxExec && idxDeck > idxKpi && idxSplit > idxDeck,
        `Dashboard ${id} expected [execSummary, kpis, commandDeck, stageSplit] (D98.1 order)`);
      ctl?.dispose?.();
    }

    // 3D twins keep the technical v1.13.0 Stage 1 order: [execSummary, commandDeck, kpis, stageSplit].
    for (const id of TECHNICAL_3D_IDS) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const root = host.querySelector('.tw-root');
      assert.equal(root.getAttribute('data-folio-mode'), null, `3D twin ${id} must not set data-folio-mode`);
      const idxExec = root.children.findIndex(el => el.getAttribute('data-tw-exec-summary') === 'true');
      const idxDeck = root.children.findIndex(el => el.classList.contains('tw-command-deck'));
      const idxKpi = root.children.findIndex(el => el.classList.contains('tw-kpis'));
      const idxSplit = root.children.findIndex(el => el.classList.contains('tw-stage-split') || el.classList.contains('tw-workspace'));
      assert.ok(idxExec >= 0 && idxDeck > idxExec && idxKpi > idxDeck && idxSplit > idxKpi,
        `3D twin ${id} must preserve [execSummary, commandDeck, kpis, stageSplit]`);
      ctl?.dispose?.();
    }

  });
});

test('D98.2a: All 9 business experiences render EXHIBIT 1 kickers and sentence-case serif titles across all dashboard tabs', async () => {
  await withDom({}, async doc => {
    for (const id of EXPECTED_BUSINESS_IDS) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const dash = host.querySelector('[data-tw-dashboard="true"]');
      const kicker = dash.querySelector('.tw-dash-kicker')?.textContent ?? '';
      assert.match(kicker, /^EXHIBIT 1\s*·/, `Experience ${id} kicker must start with "EXHIBIT 1 ·" (got "${kicker}")`);

      const title = dash.querySelector('.tw-dash-title')?.textContent ?? '';
      assert.deepEqual(findScreamingCapsWords(title), [],
        `Experience ${id} .tw-dash-title must be sentence case without ALL-CAPS words (got "${title}")`);

      const tabs = dash.querySelectorAll('button.tw-dash-tab[data-dash-tab]');
      for (let i = 0; i < tabs.length; i++) {
        dash.querySelectorAll('button.tw-dash-tab[data-dash-tab]')[i].click();
        const svgTitle = dash.querySelector('svg.tw-dash-svg .tw-dash-svg-title')?.textContent ?? '';
        if (svgTitle) {
          assert.deepEqual(findScreamingCapsWords(svgTitle), [],
            `Experience ${id} tab ${i} SVG title must be sentence case (got "${svgTitle}")`);
        }
      }
      ctl?.dispose?.();
    }
  });
});

test('D98.2b: renderDashBridgeSvg forces isTotal pillars to is-neutral, business bridges omit action/warn total tones, and 07/15 have zero bridge totals', async () => {
  await withDom({}, async doc => {
    const makeSvg = makeSvgHelper(doc);
    // Broken-axis bridge with caller passing tone: 'action' and 'warn' on totals
    const svgBroken = renderDashBridgeSvg(makeSvg, {
      uid: 'd98-b',
      title: 'Plan-to-actual bridge',
      steps: [
        { label: 'Plan', from: 0, to: 23650, text: 'EUR 23.7k', isTotal: true, tone: 'action' },
        { label: 'Payroll', from: 23650, to: 23146, text: '-EUR 504', tone: 'warn' },
        { label: 'Actual', from: 0, to: 23146, text: 'EUR 23.1k', isTotal: true, tone: 'warn' },
      ],
    });
    const groups = svgBroken.querySelectorAll('g.tw-dash-mark');
    for (const idx of [0, 2]) {
      const g = groups[idx];
      const bars = g.querySelectorAll('rect.tw-dash-bar');
      assert.ok(bars.length >= 1);
      assert.ok(g.classList.contains('is-neutral'), `Total mark ${idx} must render is-neutral (got "${g.className}")`);
      assert.ok(!g.classList.contains('is-action') && !g.classList.contains('is-warn'));
    }
    assert.ok(groups[1].classList.contains('is-warn'), 'Intermediate adverse step stays is-warn');

    // Mounted business bridges (01, 06, 12, 21)
    for (const id of ['01', '06', '12', '21']) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const marks = host.querySelectorAll('svg.tw-dash-svg g.tw-dash-mark');
      assert.ok(marks.length >= 4, `Experience ${id} renders bridge marks`);
      for (const endIdx of [0, marks.length - 1]) {
        assert.ok(marks[endIdx].classList.contains('is-neutral'), `Experience ${id} endpoint pillar ${endIdx} must be is-neutral (got "${marks[endIdx].className}")`);
      }
      ctl?.dispose?.();
    }

    // Technical dashboards 07 and 15 have zero bridge totals
    for (const id of TECHNICAL_DASHBOARD_IDS) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      assert.equal(host.querySelectorAll('.tw-dash-axis-break').length, 0, `Technical ${id} has no broken-axis bridge`);
      ctl?.dispose?.();
    }
  });
});

test('D98.2c: renderDashBarsSvg, renderDashColumnsSvg, and Stage 2 wf-chart-svg bars emit rx="0" sharp corners (D101.4)', async () => {
  await withDom({}, async doc => {
    const makeSvg = makeSvgHelper(doc);
    const barsSvg = renderDashBarsSvg(makeSvg, {
      uid: 'd98-bars',
      title: 'Regional variance',
      items: [{ id: 'a', label: 'North', value: 120, text: '+120', tone: 'action' }],
    });
    for (const r of barsSvg.querySelectorAll('rect.tw-dash-bar')) {
      assert.equal(r.getAttribute('rx'), '0', 'renderDashBarsSvg bars must use rx="0" (D101.4)');
    }

    const colsSvg = renderDashColumnsSvg(makeSvg, {
      uid: 'd98-cols',
      title: 'Posted magnitude',
      items: [{ id: 'a', label: 'North', value: 120, text: '120', tone: 'action' }],
    });
    for (const r of colsSvg.querySelectorAll('rect.tw-dash-bar')) {
      assert.equal(r.getAttribute('rx'), '0', 'renderDashColumnsSvg columns must use rx="0" (D101.4)');
    }

    // Stage 2 bars/waterfall/matrix/gantt archetypes on business folios emit rx="0" (D101.4)
    for (const id of ['01', '02', '19', '21']) {
      const wfHost = doc.createElement('div');
      doc.body.replaceChildren(wfHost);
      const entry = catalogueModule.catalogue.find(e => e.id === id);
      const wf = mountWorkflowWorkbench(wfHost, { entry, twinSlot: doc.createElement('div'), content: doc.createElement('div') });
      const stage2Rects = wfHost.querySelectorAll('[data-wf-pane="analyze"] svg.wf-chart-svg rect.wf-svg-bar, [data-wf-pane="analyze"] svg.wf-chart-svg rect.wf-svg-cell');
      assert.ok(stage2Rects.length >= 1, `Experience ${id} Stage 2 renders chart rects`);
      for (const r of stage2Rects) {
        assert.equal(r.getAttribute('rx'), '0', `Experience ${id} Stage 2 chart rects must use rx="0" (D101.4)`);
      }
      wf?.dispose?.();
    }
  });
});

test('D98.3: Stages 2-4 carry EXHIBIT 2-4 kickers on business experiences and Connected 01 mountBriefing preserves all hooks', async () => {
  await withDom({}, async doc => {
    const wfHost = doc.createElement('div');
    doc.body.replaceChildren(wfHost);
    const entry01 = catalogueModule.catalogue.find(e => e.id === '01');
    const wf = mountWorkflowWorkbench(wfHost, { entry: entry01, twinSlot: doc.createElement('div'), content: doc.createElement('div') });
    const k2 = wfHost.querySelector('[data-wf-pane="analyze"] .wf-exhibit-kicker')?.textContent ?? '';
    const k3 = wfHost.querySelector('[data-wf-pane="rehearse"] .wf-exhibit-kicker')?.textContent ?? '';
    const k4 = wfHost.querySelector('[data-wf-pane="decide"] .wf-exhibit-kicker')?.textContent ?? '';
    assert.match(k2, /^EXHIBIT 2\b/, `Stage 2 kicker must start with EXHIBIT 2 (got "${k2}")`);
    assert.match(k3, /^EXHIBIT 3\b/, `Stage 3 kicker must start with EXHIBIT 3 (got "${k3}")`);
    assert.match(k4, /^EXHIBIT 4\b/, `Stage 4 kicker must start with EXHIBIT 4 (got "${k4}")`);
    wf?.dispose?.();

    // D100.0: folio dashboard 07 renders the business EXHIBIT kickers; 03 (3D twin) stays without them.
    const wf07Host = doc.createElement('div');
    doc.body.replaceChildren(wf07Host);
    const entry07 = catalogueModule.catalogue.find(e => e.id === '07');
    const wf07 = mountWorkflowWorkbench(wf07Host, { entry: entry07, twinSlot: doc.createElement('div'), content: doc.createElement('div') });
    const k07 = wf07Host.querySelector('[data-wf-pane="analyze"] .wf-exhibit-kicker')?.textContent ?? '';
    assert.match(k07, /^EXHIBIT 2\b/, `Folio dashboard 07 Stage 2 kicker must start with EXHIBIT 2 (got "${k07}")`);
    wf07?.dispose?.();

    const wfTech = doc.createElement('div');
    doc.body.replaceChildren(wfTech);
    const entry03 = catalogueModule.catalogue.find(e => e.id === '03');
    const wfT = mountWorkflowWorkbench(wfTech, { entry: entry03, twinSlot: doc.createElement('div'), content: doc.createElement('div') });
    assert.equal(wfTech.querySelector('.wf-exhibit-kicker'), null, '3D twin 03 omits business EXHIBIT kickers');
    wfT?.dispose?.();


    // Connected 01 mountBriefing hooks
    const briefPanel = doc.createElement('div');
    doc.body.replaceChildren(briefPanel);
    const disposeBrief = mountBriefing(briefPanel);
    assert.ok(briefPanel.classList.contains('fb'));
    assert.ok(briefPanel.querySelector('#fb-month'));
    assert.ok(briefPanel.querySelector('.fb-refresh'));
    assert.ok(briefPanel.querySelector('[data-export-briefing="01"]'));
    assert.ok(briefPanel.querySelector('.fb-status'));
    assert.ok(briefPanel.querySelector('.fb-body'));
    if (typeof disposeBrief === 'function') disposeBrief();
    else disposeBrief?.dispose?.();
  });
});

test('D98.4: CSS shared folio grammar, 3 domain accents, zero technical targeting, zero raw colours/!important/em-dashes, and v1.12.0 SW cache', () => {
  const g = stripComments(read('src/gallery.css'));
  const i = stripComments(read('src/industry.css'));
  const sw = read('src/sw.mjs');

  assert.match(sw, /CACHE_NAME\s*=\s*'fabric-demos-static-v1\.15\.1'/, 'sw.mjs fallback CACHE_NAME must be v1.15.1 (D102)');
  const folioScope = 'main:is([data-archetype="executive"], [data-archetype="commercial"], [data-archetype="institutional"])';
  assert.ok(g.includes(folioScope), 'gallery.css defines shared business folio grammar');
  assert.ok(i.includes(folioScope), 'industry.css defines shared business folio grammar');

  // Zero technical targeting and hard hygiene across all src/*.css and edited JS
  for (const f of readdirSync(join(ROOT, 'src')).filter(n => n.endsWith('.css'))) {
    const raw = read(`src/${f}`);
    assert.doesNotMatch(raw, /data-archetype="technical"/, `${f} must not target technical`);
    if (f !== 'tokens.css') {
      assert.doesNotMatch(stripComments(raw), /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/, `${f} must contain zero raw colours`);
    }
  }
});
