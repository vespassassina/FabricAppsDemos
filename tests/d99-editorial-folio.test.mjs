// D99 v1.13.0 McKinsey Editorial Distillation: Single-Column Folio, Typography and Rule Budget.
// Contract: docs/DESIGN.md D99, docs/DECISIONS.md D99.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as catalogueModule from '../src/catalogue.mjs';
import * as industryModule from '../src/industry.mjs';
import samples from '../src/sample-data.mjs';
import workforce from '../src/workforce.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import { mountBriefing } from '../src/briefing.mjs';
import { withDom } from './dom-shim.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(join(ROOT, rel), 'utf8');
const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');

const BUSINESS_IDS = ['01', '02', '06', '10', '11', '12', '13', '19', '21'];
const TECHNICAL_DASHBOARD_IDS = ['07', '15'];
// D100.0: 3D twins keep the technical Explore chrome; 07 and 15 are folio dashboards now.
const TECHNICAL_3D_IDS = ['03', '14'];

// Exact v1.12.0 base @media (width >= 1280px) companion rule that must stay byte-identical.
const V1_12_0_COMPANION_MEDIA_BLOCK = `@media (width >= 1280px) {
  .tw-stage-split[data-tw-split="companion"] {
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--sheet);
    grid-template-areas: "stage companion" "side companion";
    gap: var(--md);
    align-items: start;
  }
  .tw-stage-split[data-tw-split="companion"] > .tw-workspace {
    display: contents;
  }
  .tw-stage-split[data-tw-split="companion"] .tw-stage-card {
    grid-area: stage;
    min-width: 0;
  }
  .tw-stage-split[data-tw-split="companion"] .tw-side {
    grid-area: side;
    min-width: 0;
  }
  .tw-stage-split[data-tw-split="companion"] > .tw-companion {
    grid-area: companion;
    min-width: 0;
    position: sticky;
    top: var(--md);
    max-height: calc(100dvh - 2 * var(--md));
    overflow-y: auto;
  }`;

function rowsFor(id) {
  if (id === '02') return workforce;
  const entry = samples[id];
  if (!entry) return [];
  return entry.rows.map(r => Object.fromEntries(entry.fields.map((f, i) => [f.name, r[i]])));
}

function bodies(css, needle) {
  const out = [];
  for (const m of stripComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].includes(needle)) out.push(m[2]);
  }
  return out;
}
const hasDecl = (css, selector, pattern) => bodies(css, selector).some(b => pattern.test(b));

test('D99.1a: Stage 1 business Explore wraps .tw-side inside closed details.tw-scope-drawer after Exhibit 2 while technical 07/15 keep .tw-side unwrapped', async () => {
  await withDom({}, async doc => {
    for (const id of BUSINESS_IDS) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));

      const split = host.querySelector('.tw-stage-split');
      assert.ok(split, `Experience ${id} mounts .tw-stage-split`);
      const drawer = split.querySelector('details.tw-scope-drawer');
      assert.ok(drawer, `Experience ${id} wraps .tw-side in details.tw-scope-drawer`);
      assert.equal(drawer.hasAttribute('open'), false, `Experience ${id} details.tw-scope-drawer is closed by default`);
      const summary = drawer.querySelector('summary');
      assert.equal(summary?.textContent?.trim(), 'Scope index and provenance', `Experience ${id} scope drawer summary label`);
      assert.ok(drawer.querySelector('.tw-side'), `Experience ${id} .tw-side lives inside details.tw-scope-drawer`);

      // Visual/DOM order: Exhibit 1 (.tw-workspace / .tw-dash-surface), then Exhibit 2 ([data-tw-companion="true"]), then details.tw-scope-drawer
      const companion = split.querySelector('[data-tw-companion="true"]');
      if (companion) {
        const splitKids = split.children;
        const idxWork = splitKids.indexOf(split.querySelector('.tw-workspace'));
        const idxComp = splitKids.indexOf(companion);
        const idxDrawer = splitKids.indexOf(drawer);
        assert.ok(idxWork >= 0 && idxComp > idxWork && idxDrawer > idxComp,
          `Experience ${id} DOM order must be [workspace, companion, scope-drawer], got [${splitKids.map(c => c.className).join(', ')}]`);
      }

      // Node-to-row selection sync still works while drawer is closed
      const rows = drawer.querySelectorAll('button[data-node-row]');
      assert.ok(rows.length >= 2, `Experience ${id} renders scope node buttons inside drawer`);
      const targetId = rows[1].getAttribute('data-node-row');
      rows[1].click();
      const refreshed = drawer.querySelector(`button[data-node-row="${targetId}"]`);
      assert.equal(refreshed?.getAttribute('aria-selected'), 'true', `Experience ${id} node selection sync works inside closed drawer`);

      ctl?.dispose?.();
    }

    for (const id of ['07', '15']) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      assert.ok(host.querySelector('details.tw-scope-drawer .tw-side'), `Folio dashboard ${id} wraps .tw-side in details.tw-scope-drawer (D100.0)`);
      ctl?.dispose?.();
    }

    for (const id of TECHNICAL_3D_IDS) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      assert.equal(host.querySelector('details.tw-scope-drawer'), null, `3D twin ${id} must NOT wrap .tw-side in details.tw-scope-drawer`);
      assert.ok(host.querySelector('.tw-workspace > .tw-side'), `3D twin ${id} keeps .tw-side directly inside .tw-workspace`);
      ctl?.dispose?.();
    }

  });
});

test('D99.2 & D99.3: Business dateline omits KPI digits and business Explore SVGs omit duplicate .tw-dash-svg-title/.tw-dash-svg-sub while keeping aria-label', async () => {
  await withDom({}, async doc => {
    for (const id of BUSINESS_IDS) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));

      const dateline = host.querySelector('[data-tw-exec-summary="true"]');
      const txt = dateline?.textContent?.trim() ?? '';
      assert.match(txt, /^.+ · Synthetic snapshot in Microsoft Fabric · Read-only$/,
        `Experience ${id} dateline must match "<stepLabel> · Synthetic snapshot in Microsoft Fabric · Read-only" (got "${txt}")`);
      assert.equal(dateline.getAttribute('title'), txt, `Experience ${id} dateline carries full string in title`);

      for (const kpiVal of host.querySelectorAll('.tw-kpi-val')) {
        const valText = kpiVal.textContent.trim();
        const isClockOrPeriod = /^\d{4}-\d{2}$/.test(valText) || /^\d{2}:\d{2}(\s*UTC)?$/.test(valText);
        if (/\d/.test(valText) && valText.length >= 3 && !isClockOrPeriod) {
          assert.equal(txt.includes(valText), false,
            `Experience ${id} dateline must not repeat KPI figure "${valText}" (got "${txt}")`);
        }
      }

      const tabs = host.querySelectorAll('button.tw-dash-tab[data-dash-tab]');
      for (let i = 0; i < Math.max(1, tabs.length); i++) {
        if (tabs[i]) host.querySelectorAll('button.tw-dash-tab[data-dash-tab]')[i].click();
        const svg = host.querySelector('[data-tw-dashboard="true"] svg.tw-dash-svg');
        assert.ok(svg, `Experience ${id} tab ${i} renders svg.tw-dash-svg`);
        assert.equal(svg.getAttribute('role'), 'img');
        assert.ok((svg.getAttribute('aria-label') ?? '').trim().length > 0, `Experience ${id} tab ${i} SVG preserves non-empty aria-label`);
        assert.equal(svg.querySelector('.tw-dash-svg-title'), null, `Experience ${id} tab ${i} omits duplicate .tw-dash-svg-title`);
        assert.equal(svg.querySelector('.tw-dash-svg-sub'), null, `Experience ${id} tab ${i} omits duplicate .tw-dash-svg-sub`);
      }

      ctl?.dispose?.();
    }

    for (const id of TECHNICAL_3D_IDS) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const dateline = host.querySelector('[data-tw-exec-summary="true"]')?.textContent ?? '';
      assert.match(dateline, /^Executive Headline ·/, `3D twin ${id} keeps existing Executive Headline summary`);
      assert.equal(host.querySelector('[data-tw-dashboard="true"]'), null, `3D twin ${id} stays spatial rather than a folio dashboard`);
      assert.ok(host.querySelector('svg'), `3D twin ${id} renders spatial stage SVG`);
      ctl?.dispose?.();
    }

    for (const id of ['07', '15']) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const dateline = host.querySelector('[data-tw-exec-summary="true"]')?.textContent?.trim() ?? '';
      assert.match(dateline, /^.+ · Synthetic snapshot in Microsoft Fabric · Read-only$/, `Folio dashboard ${id} uses the D99.2 dateline (D100.0)`);
      const svg = host.querySelector('[data-tw-dashboard="true"] svg.tw-dash-svg');
      assert.equal(svg.querySelector('.tw-dash-svg-title'), null, `Folio dashboard ${id} omits .tw-dash-svg-title (D100.0)`);
      ctl?.dispose?.();
    }

  });
});

test('D99.3: renderFinding splits lead and sub cleanly across multi-sentence, single-sentence, decimal €23.7k, and short-lead cases with exact textContent equality', async () => {
  assert.equal(typeof industryModule.renderFinding, 'function', 'industry.mjs exports renderFinding');
  await withDom({}, async doc => {
    const cases = [
      {
        name: 'multi-sentence with decimal currency',
        input: 'Consolidated contribution closed €23.7k below the €23,650k plan. Payroll timing drove 60% of the gap across EMEA.',
        expectSub: true,
        expectLead: 'Consolidated contribution closed €23.7k below the €23,650k plan.',
      },
      {
        name: 'single sentence without split',
        input: 'All 12 regional cohorts remain within approved policy tolerance for 2026-11.',
        expectSub: false,
      },
      {
        name: 'decimal number followed by lowercase does not split mid-sentence',
        input: 'Margin shifted by €23.7k vs prior close; no restatement required.',
        expectSub: false,
      },
      {
        name: 'short lead < 24 chars does not split prematurely',
        input: 'Close held. Consolidated EMEA payroll variance was €503.5k below plan. Recovery actions stay in review.',
        expectSub: true,
        expectLead: 'Close held. Consolidated EMEA payroll variance was €503.5k below plan.',
      },
    ];

    for (const c of cases) {
      const el = doc.createElement('p');
      industryModule.renderFinding(el, c.input, 'ip-finding');
      assert.equal(el.textContent, c.input, `${c.name}: el.textContent must equal input byte-for-byte`);
      const lead = el.querySelector('strong.ip-finding-lead');
      const sub = el.querySelector('span.ip-finding-sub');
      assert.ok(lead, `${c.name}: renders strong.ip-finding-lead`);
      if (c.expectSub) {
        assert.ok(sub, `${c.name}: renders span.ip-finding-sub`);
        assert.equal(lead.textContent, c.expectLead, `${c.name}: lead text matches`);
      } else {
        assert.equal(sub, null, `${c.name}: omits span.ip-finding-sub`);
        assert.equal(lead.textContent, c.input, `${c.name}: full text stays in lead`);
      }
    }
  });
});

test('D99.4a: Business Report & Detail render single-column exhibit stack with .ip-scroll + [data-export-csv] outside closed details.ip-workbench-drawer, while technical IDs keep .ip-workbench', async () => {
  await withDom({}, async doc => {
    for (const id of ['01', '12', '10']) {
      const entry = catalogueModule.catalogue.find(e => e.id === id);
      const baseModel = await localIndustry(id);
      for (const view of ['report', 'detail']) {
        const host = doc.createElement('div');
        doc.body.replaceChildren(host);
        const model = view === 'report' ? { ...baseModel, depth: async () => [] } : baseModel;
        await industryModule.mountIndustry(host, entry, view, model);

        const root = host.querySelector(`[data-industry-page="${view}"]`);
        const out = root.querySelector('.ip-out');
        assert.ok(out, `${id} ${view} mounts .ip-out`);
        if (view === 'report') {
          assert.equal(root.querySelector('.ip-ask')?.nextElementSibling, root.querySelector('.ip-depth'),
            `${id} report preserves .ip-ask.nextElementSibling === .ip-depth`);
        }

        const drawer = out.querySelector('details.ip-workbench-drawer');
        assert.ok(drawer, `${id} ${view} renders details.ip-workbench-drawer`);
        assert.equal(drawer.hasAttribute('open'), false, `${id} ${view} evidence drawer closed by default`);
        assert.equal(drawer.querySelector('summary')?.textContent?.trim(), 'Evidence tools');

        // .ip-scroll and [data-export-csv] are OUTSIDE details.ip-workbench-drawer
        const scroll = out.querySelector('.ip-scroll');
        const csvBtn = out.querySelector('[data-export-csv]');
        assert.ok(scroll && drawer.querySelector('.ip-scroll') === null, `${id} ${view} keeps .ip-scroll outside details.ip-workbench-drawer`);
        assert.ok(csvBtn && drawer.querySelector('[data-export-csv]') === null, `${id} ${view} keeps [data-export-csv] outside details.ip-workbench-drawer`);

        // .ip-evidence-bar, .ip-inspector, .ip-query-inspector are INSIDE details.ip-workbench-drawer
        assert.ok(drawer.querySelector('.ip-evidence-bar'), `${id} ${view} moves .ip-evidence-bar inside drawer`);
        assert.ok(drawer.querySelector('[data-evidence-filter]'), `${id} ${view} moves [data-evidence-filter] inside drawer`);
        assert.ok(drawer.querySelector('.ip-inspector[data-record-inspector]'), `${id} ${view} moves .ip-inspector inside drawer`);
        assert.ok(drawer.querySelector('details.ip-query-inspector'), `${id} ${view} moves .ip-query-inspector inside drawer`);

        // Two-tier finding rendered inside p.ip-finding[role="status"]
        const finding = out.querySelector('p.ip-finding[role="status"]');
        assert.ok(finding?.querySelector('strong.ip-finding-lead'), `${id} ${view} uses renderFinding on .ip-finding`);

        // Filtering & row selection still work while drawer is closed
        const filter = drawer.querySelector('input[data-evidence-filter]');
        filter.value = 'ZZZZ_NONE_999';
        filter.dispatchEvent(new Event('input', { bubbles: true }));
        const visibleNone = [...scroll.querySelectorAll('tbody tr')].filter(r => !r.hidden);
        assert.equal(visibleNone.length, 0, `${id} ${view} filter works while drawer is closed`);
        filter.value = '';
        filter.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    // D100.0: 05 (3D twin) Detail uses the same closed workbench drawer as every other experience.
    const entry05 = catalogueModule.catalogue.find(e => e.id === '05');
    const host05 = doc.createElement('div');
    doc.body.replaceChildren(host05);
    await industryModule.mountIndustry(host05, entry05, 'detail', await localIndustry('05'));
    assert.ok(host05.querySelector('.ip-out details.ip-workbench-drawer'), '3D twin 05 Detail renders details.ip-workbench-drawer (D100.0)');
    assert.equal(host05.querySelector('details.ip-workbench-drawer')?.hasAttribute('open'), false, '3D twin 05 workbench drawer closed by default');
    assert.ok(host05.querySelector('.ip-out .ip-scroll') && host05.querySelector('details.ip-workbench-drawer .ip-scroll') === null, '3D twin 05 keeps .ip-scroll outside the drawer');

  });
});

test('D99.4b: Business Board keeps .ip-board-kpi-sub <= 64 chars without repeating panel findings and wraps .ip-pbi-preview in closed details', async () => {
  await withDom({}, async doc => {
    for (const id of BUSINESS_IDS) {
      const entry = catalogueModule.catalogue.find(e => e.id === id);
      const model = await localIndustry(id);
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      await industryModule.mountBoard(host, entry, model);

      const panelFindings = [...host.querySelectorAll('.ip-board-finding')].map(n => n.textContent.trim());
      assert.equal(panelFindings.length, 2, `Board ${id} renders 2 exhibit findings`);
      for (const f of host.querySelectorAll('.ip-board-finding')) {
        assert.ok(f.querySelector('strong.ip-board-finding-lead'), `Board ${id} uses renderFinding on .ip-board-finding`);
      }

      const subs = [...host.querySelectorAll('.ip-board-kpis .ip-board-kpi-sub')].map(n => n.textContent.trim());
      assert.equal(subs.length, 4, `Board ${id} renders 4 KPI subs`);
      for (const sub of subs) {
        assert.ok(sub.length >= 1 && sub.length <= 64,
          `Board ${id} .ip-board-kpi-sub "${sub}" exceeds 64 chars (${sub.length})`);
        for (const pf of panelFindings) {
          assert.equal(sub.includes(pf), false,
            `Board ${id} .ip-board-kpi-sub "${sub}" must not repeat panel finding "${pf}"`);
        }
      }

      const pbiDrawer = host.querySelector('details.ip-pbi-drawer');
      assert.ok(pbiDrawer, `Board ${id} wraps .ip-pbi-preview in details.ip-pbi-drawer`);
      assert.equal(pbiDrawer.hasAttribute('open'), false, `Board ${id} details.ip-pbi-drawer is closed by default`);
      assert.equal(pbiDrawer.querySelector('summary')?.textContent?.trim(), 'Power BI report pack');
      assert.ok(pbiDrawer.querySelector('.ip-pbi-preview'), `Board ${id} keeps .ip-pbi-preview inside drawer`);
    }

    // Connected 01 briefing keeps hooks and mounts Appendix · Account detail
    const briefHost = doc.createElement('div');
    doc.body.replaceChildren(briefHost);
    const ctl = mountBriefing(briefHost);
    assert.ok(briefHost.classList.contains('fb'));
    assert.ok(briefHost.querySelector('#fb-month'));
    assert.ok(briefHost.querySelector('.fb-refresh'));
    assert.ok(briefHost.querySelector('[data-export-briefing="01"]'));
    ctl?.dispose?.();
  });
});

test('D99.1 & D99.5: CSS rule budget, 74rem folio column, single-column companion override, byte-identical v1.12.0 base companion block, and v1.13.0 SW cache', () => {
  const gRaw = read('src/gallery.css');
  const iRaw = read('src/industry.css');
  const g = stripComments(gRaw);
  const i = stripComments(iRaw);
  const sw = read('src/sw.mjs');
  const normalizedGallery = gRaw.replace(/\r\n/g, '\n');

  assert.match(sw, /CACHE_NAME\s*=\s*'fabric-demos-static-v1\.15\.1'/, 'sw.mjs fallback CACHE_NAME must be v1.15.1 (D102)');
  assert.ok(normalizedGallery.includes(V1_12_0_COMPANION_MEDIA_BLOCK),
    'gallery.css base @media (width >= 1280px) companion block must remain byte-identical to v1.12.0');

  const folioScope = 'main:is([data-archetype="executive"], [data-archetype="commercial"], [data-archetype="institutional"])';
  assert.ok(hasDecl(g, folioScope, /max-width:\s*74rem/), 'gallery.css sets max-width: 74rem on business reading column');
  assert.ok(hasDecl(i, folioScope, /max-width:\s*74rem/), 'industry.css sets max-width: 74rem on business reading column');

  // Business single-column companion override + no sticky companion on business folios
  assert.ok(hasDecl(g, '.tw-stage-split[data-tw-split="companion"]', /grid-template-columns:\s*minmax\(0,\s*1fr\)/),
    'gallery.css overrides business .tw-stage-split[data-tw-split="companion"] to single column');
  assert.ok(hasDecl(g, '.tw-companion', /position:\s*static/),
    'gallery.css removes sticky positioning on business .tw-companion');

  // Gap-only KPI separation (no border-inline-start on business .tw-kpi / .ip-board-kpi)
  assert.ok(hasDecl(g, '.tw-kpis', /gap:\s*var\(--xl\)/), 'gallery.css separates business .tw-kpis with gap: var(--xl)');
  assert.ok(hasDecl(i, '.ip-board-kpis', /gap:\s*var\(--xl\)/), 'industry.css separates business .ip-board-kpis with gap: var(--xl)');
  for (const body of bodies(g, '[data-archetype="executive"] .tw-kpi')) {
    assert.doesNotMatch(body, /border-inline-start:\s*1px/, 'executive .tw-kpi must have no 1px border-inline-start');
  }
  for (const body of bodies(i, '[data-archetype="executive"] .ip-board-kpi')) {
    assert.doesNotMatch(body, /border-inline-start:\s*1px/, 'executive .ip-board-kpi must have no 1px border-inline-start');
  }

  // Borderless metadata badges and typographic slicers
  assert.ok(hasDecl(g, '.exp-id-badge', /border:\s*0/) || hasDecl(g, '.exp-id-badge', /border-color:\s*transparent/),
    'business .exp-id-badge is borderless');
  assert.ok(hasDecl(g, '.exp-meta-pill', /border:\s*0/) || hasDecl(g, '.exp-meta-pill', /border-color:\s*transparent/),
    'business .exp-meta-pill is borderless');
  assert.ok(hasDecl(i, '.ip-ctls .chip', /border-color:\s*transparent/),
    'business .ip-ctls .chip is borderless');

  // Hard invariants across CSS
  for (const f of readdirSync(join(ROOT, 'src')).filter(n => n.endsWith('.css'))) {
    const raw = read(`src/${f}`);
    assert.doesNotMatch(raw, /data-archetype="technical"/, `${f} must not target technical`);
    if (f !== 'tokens.css') {
      assert.doesNotMatch(stripComments(raw), /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/, `${f} must contain zero raw colours`);
    }
  }
});
