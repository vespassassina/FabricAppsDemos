// D96 & D97 v1.11.0 Classic McKinsey / BCG Editorial Exhibits & Gallery Hygiene.
// Contract: docs/DESIGN.md (D96 & D97).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { catalogue } from '../src/catalogue.mjs';
import samples from '../src/sample-data.mjs';
import workforce from '../src/workforce.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { mountIndustry, mountBoard } from '../src/industry.mjs';
import {
  columns, dumbbell, heat, hbars, hstack, lines, pareto, strips, tiles, timeline, waterfall,
} from '../src/industry-visuals.mjs';
import { mountSystemTwin, DASHBOARD_IDS } from '../src/system-twins.mjs';
import { renderDashBridgeSvg } from '../src/twin-stage.mjs';
import { mountWorkflowWorkbench } from '../src/workflow-workbench.mjs';
import { withDom } from './dom-shim.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(join(ROOT, rel), 'utf8');
const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');

function rowsFor(id) {
  if (id === '02') return workforce;
  const entry = samples[id];
  if (!entry) return [];
  return entry.rows.map(r => Object.fromEntries(entry.fields.map((f, i) => [f.name, r[i]])));
}

test('D96: dead .surface-switch, #cards.is-matrix, and .arch-matrix CSS rules are removed, README is clean, and sw.mjs is v1.11.0+', () => {
  const galleryCss = stripComments(read('src/gallery.css'));
  assert.doesNotMatch(galleryCss, /\.surface-switch\b/, 'gallery.css must remove dead .surface-switch selectors');
  assert.doesNotMatch(galleryCss, /#cards\.is-matrix\b/, 'gallery.css must remove dead #cards.is-matrix selector');
  assert.doesNotMatch(galleryCss, /\.arch-matrix\b/, 'gallery.css must remove dead .arch-matrix selectors');

  const readme = read('README.md');
  assert.doesNotMatch(readme, /Home Architecture Matrix/i, 'README.md must remove stale Home Architecture Matrix copy');

  const sw = read('src/sw.mjs');
  assert.match(sw, /CACHE_NAME\s*=\s*'fabric-demos-static-v1\.(?:1[1-9]|[2-9]\d)\.\d+'/, 'sw.mjs CACHE_NAME must be v1.11.0 or newer');
});

test('D97.1: waterfall() applies McKinsey // broken-axis zoom when minTotal > 0 and floatSpan < 0.45 * maxTotal, and omits break otherwise', () => {
  // 01 Executive Briefing November 2026 close: Plan = 23,650, deltas -78.8 .. -503.5, Actual = 22,812.9
  const brokenSteps = [
    { label: 'Plan', value: 23650, total: true },
    { label: 'Volume', value: -78.8 },
    { label: 'Fees', value: -147 },
    { label: 'Other inc.', value: 174.4 },
    { label: 'Payroll', value: -503.5 },
    { label: 'Operating', value: -204.8 },
    { label: 'Other cost', value: -77.5 },
    { label: 'Actual', value: 22812.8, total: true },
  ];
  const brokenSvg = waterfall(brokenSteps, 'Executive close variance bridge', v => `€${v.toFixed(1)}`);
  assert.match(brokenSvg, /viewBox="0 0 640 \d+"/, 'waterfall uses 640-wide editorial viewBox');
  assert.match(brokenSvg, /class="ip-axis-break"/, 'broken waterfall renders // axis-break marks');
  assert.doesNotMatch(brokenSvg, /[▼▲]/, 'waterfall drops clunky triangle glyphs in favour of signed tabular figures');
  assert.match(brokenSvg, /\+€174\.4/, 'positive variance step carries explicit + sign');
  assert.match(brokenSvg, /−€503\.5/, 'negative variance step carries explicit − sign');
  assert.match(brokenSvg, /stroke-dasharray="3 2"/, 'step connectors use crisp 3 2 dashed hairlines');

  // Verify intermediate Payroll (-503.5) bar has meaningful body height (not a 1px sliver!)
  const rectHeights = [...brokenSvg.matchAll(/<rect (?=[^>]*class="bar-[ac]")[^>]*height="([\d.]+)"/g)].map(m => Number(m[1]));
  assert.equal(rectHeights.length, 6, 'renders 6 intermediate step rectangles');
  assert.ok(Math.max(...rectHeights) >= 36, `largest variance step must occupy real visual height (got ${Math.max(...rectHeights)}px)`);

  // Non-broken case: floatSpan >= 0.45 * maxTotal -> full axis from zero, zero // break marks
  const fullSteps = [
    { label: 'Opening', value: 100, total: true },
    { label: 'Hires', value: 60 },
    { label: 'Exits', value: -45 },
    { label: 'Closing', value: 115, total: true },
  ];
  const fullSvg = waterfall(fullSteps, 'Headcount bridge');
  assert.doesNotMatch(fullSvg, /class="ip-axis-break"/, 'full-scale waterfall omits // axis-break marks when floatSpan >= 0.45 * maxTotal');
});

test('D97.2: all 11 industry-visuals primitives use viewBox width 640 and 5x5 1px diagonal hatch', () => {
  const svgs = [
    hbars([{ label: 'North', value: 84, mark: 90 }, { label: 'Quiet', value: null }], 'hbars'),
    waterfall([{ label: 'Plan', value: 100, total: true }, { label: 'Gap', value: -20 }, { label: 'Actual', value: 80, total: true }], 'wf'),
    lines([{ name: 'Model A', values: [2.1, 2.4, 3.2], sel: true }, { name: 'Model B', values: [1.8, 1.9, 2.0], sel: false }], ['Jan', 'Feb', 'Mar'], 'lines', { target: 2.5 }),
    columns([72, 85, 91], ['08:00', '09:00', '10:00'], 'columns', { target: 80 }),
    strips([{ name: 'Shift A', values: [72, 85], target: 80 }], ['08:00', '09:00'], 'strips'),
    pareto([{ label: 'Jam', value: 48 }, { label: 'Seal', value: 22 }, { label: 'Sensor', value: 10 }], 'pareto'),
    heat(['Line 1', 'Line 2'], ['W01', 'W02'], (r, c) => (r === 1 && c === 1 ? null : { text: '88%', level: 2 }), 'heat', [0, 0]),
    timeline([{ label: 'Filler', items: [{ at: -8, label: 'Temp spike' }, { at: 0, to: 12, label: 'Stop', stop: true }] }], 'timeline'),
    dumbbell([{ label: 'SHP-1', promise: 24, estimate: 31 }, { label: 'SHP-2', promise: 18, estimate: null }], 'dumbbell'),
    hstack([{ label: 'Ward A', total: '4 spare', segs: [{ v: 20, cls: 'bar-a', text: '20' }, { v: 4, cls: 'bar-n', hatch: true }] }], 'hstack'),
    tiles([{ title: 'Pod 1', lines: ['Online', '82% load'], bar: 0.82, mark: 0.85, cls: 'ok' }, { title: 'Pod 2', lines: ['Unknown'], unknown: true }], 'tiles'),
  ];
  for (const svg of svgs) {
    assert.match(svg, /viewBox="0 0 640 [\d.]+"/, 'every industry visual uses 640-wide viewBox');
    assert.match(svg, /id="ip-hatch" width="5" height="5"/, 'every industry visual uses refined 5x5 hatch pattern');
  }
});

test('D97.3: all 44 Report and Detail views render 5-part consulting exhibit (EXHIBIT kicker, action title, ruled table, Source footer, preserved .ip-depth order)', async () => {
  await withDom({}, async doc => {
    for (const entry of catalogue) {
      const baseModel = await localIndustry(entry.id);
      for (const view of ['report', 'detail']) {
        const host = doc.createElement('div');
        doc.body.replaceChildren(host);
        const model = view === 'report'
          ? { ...baseModel, depth: async () => [] }
          : baseModel;
        await mountIndustry(host, entry, view, model);

        const root = host.querySelector(`[data-industry-page="${view}"]`);
        assert.ok(root, `${entry.id} ${view} mounts [data-industry-page]`);
        if (view === 'report') {
          const ask = root.querySelector('.ip-ask');
          const depth = root.querySelector('.ip-depth');
          assert.equal(ask?.nextElementSibling, depth, `${entry.id} report preserves .ip-ask.nextElementSibling === .ip-depth`);
        }
        const kicker = root.querySelector('.ip-out .ip-exhibit-kicker');
        assert.ok(kicker, `${entry.id} ${view} renders .ip-exhibit-kicker`);
        assert.match(kicker.textContent, /^EXHIBIT 1\s*\u00b7/i, `${entry.id} ${view} kicker starts with EXHIBIT 1 ·`);

        const finding = root.querySelector('.ip-out .ip-finding[role="status"]');
        assert.ok(finding && finding.textContent.trim().length > 0, `${entry.id} ${view} keeps .ip-finding[role="status"] action title`);

        const foot = root.querySelector('.ip-out footer.ip-exhibit-foot');
        assert.ok(foot, `${entry.id} ${view} renders footer.ip-exhibit-foot`);
        assert.match(foot.textContent, /^Source:/, `${entry.id} ${view} exhibit footer begins with Source:`);

        assert.equal(root.querySelectorAll('[style]').length, 0, `${entry.id} ${view} emits zero inline [style] attributes`);
      }
    }
  });
});

test('D97.4: all 22 Executive Boards render concise <= 28-char KPI values, nowrap slicer labels, and EXHIBIT 1 / EXHIBIT 2 panels', async () => {
  const indCss = stripComments(read('src/industry.css'));
  assert.match(indCss, /\.ip-board-slicer-lbl[^{]*\{[^}]*white-space:\s*nowrap/, 'Board slicer labels prevent mid-word wrapping');

  await withDom({}, async doc => {
    for (const entry of catalogue) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      await mountBoard(host, entry, localIndustry(entry.id));

      const vals = host.querySelectorAll('.ip-board-kpi-val');
      assert.equal(vals.length, 4, `${entry.id} Board renders 4 KPI values`);
      for (const v of vals) {
        const txt = v.textContent.trim();
        assert.ok(txt.length >= 1 && txt.length <= 28, `${entry.id} Board KPI value "${txt}" exceeds 28 chars (${txt.length})`);
      }

      const kickers = [...host.querySelectorAll('.ip-board-panel .ip-exhibit-kicker')].map(n => n.textContent.trim());
      assert.equal(kickers.length, 2, `${entry.id} Board renders EXHIBIT kickers on both panels`);
      assert.match(kickers[0], /^EXHIBIT 1\b/, `${entry.id} Board panel 1 is EXHIBIT 1`);
      assert.match(kickers[1], /^EXHIBIT 2\b/, `${entry.id} Board panel 2 is EXHIBIT 2`);

      const foots = host.querySelectorAll('.ip-board-panel footer.ip-exhibit-foot');
      assert.equal(foots.length, 2, `${entry.id} Board panels each render Source footer`);
    }
  });
});

test('D97.5: Explore 2D dashboard & Stage 2 waterfalls apply // axis break and editorial typography without mid-word table wraps', async () => {
  const galleryCss = stripComments(read('src/gallery.css'));
  const titleRules = [...galleryCss.matchAll(/\.tw-dash-svg-title\s*\{([^}]*)\}/g)].map(m => m[1]).join(';');
  assert.match(titleRules, /var\(--serif\)/, '.tw-dash-svg-title uses editorial serif');
  assert.doesNotMatch(titleRules, /uppercase|var\(--mono\)/, '.tw-dash-svg-title drops ALL-CAPS and mono');

  const subRules = [...galleryCss.matchAll(/\.tw-dash-svg-sub\s*\{([^}]*)\}/g)].map(m => m[1]).join(';');
  assert.doesNotMatch(subRules, /var\(--mono\)/, '.tw-dash-svg-sub drops monospace typewriter font');

  await withDom({}, async doc => {
    const makeSvg = (tag, attrs = {}, textContent) => {
      const el = doc.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, String(v));
      if (textContent !== undefined) el.textContent = String(textContent);
      return el;
    };
    const dashWf = renderDashBridgeSvg(makeSvg, 't01', {
      title: 'Executive Close Variance Bridge',
      subtitle: 'EUR thousands, 2026-11',
      steps: [
        { id: 'plan', label: 'Plan', value: 23650, isTotal: true },
        { id: 'pay', label: 'Payroll', value: -503.5 },
        { id: 'ops', label: 'Operating', value: -333.6 },
        { id: 'act', label: 'Actual', value: 22812.9, isTotal: true },
      ],
    });
    assert.ok(dashWf.querySelector('.tw-dash-axis-break'), 'renderDashBridgeSvg renders // axis-break ticks when totals dwarf steps');

    // Stage 1 dashboards mount cleanly across all 11 DASHBOARD_IDS
    for (const id of DASHBOARD_IDS) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      assert.ok(host.querySelector('svg.tw-dash-svg'), `Dashboard ${id} renders tw-dash-svg`);
      ctl.dispose();
    }

    // Stage 2 analytical waterfall on 01 renders cleanly with broken-axis support
    const wfHost = doc.createElement('div');
    doc.body.replaceChildren(wfHost);
    const stage1 = doc.createElement('div');
    const stage3 = doc.createElement('div');
    const wb = mountWorkflowWorkbench(wfHost, {
      entry: catalogue[0],
      twinSlot: stage1,
      content: stage3,
      initialStage: 'analyze',
    });
    assert.ok(wfHost.querySelector('svg.wf-chart-svg'), 'Stage 2 renders wf-chart-svg');
    assert.ok(wfHost.querySelector('.wf-svg-axis-break'), 'Stage 2 waterfall on 01 renders // axis-break marks');
    wb?.dispose?.();
  });
});
