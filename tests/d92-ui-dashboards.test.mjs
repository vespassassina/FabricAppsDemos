// D92 behavioural & contract suite: 11 Strada-style multi-section UI dashboards
// vs 11 real-world 3D spatial twins, zero 3D chrome on analytical/executive experiences,
// unified 01 Executive Briefing, Home modality pills, and strict token/CSP purity.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { catalogue } from '../src/catalogue.mjs';
import samples from '../src/sample-data.mjs';
import workforce from '../src/workforce.mjs';
import { mountSystemTwin, DASHBOARD_IDS, SPATIAL_3D_IDS } from '../src/system-twins.mjs';
import { mountExecutiveTwin } from '../src/twins-enterprise.mjs';
import { mountBriefing } from '../src/briefing.mjs';
import { withDom, FakeEvent } from './dom-shim.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(join(ROOT, rel), 'utf8');

const EXPECTED_DASHBOARDS = ['01', '02', '06', '07', '10', '11', '12', '13', '15', '19', '21'];
const EXPECTED_3D_TWINS = ['03', '04', '05', '08', '09', '14', '16', '17', '18', '20', '22'];

function rowsFor(id) {
  if (id === '02') return workforce;
  const entry = samples[id];
  if (!entry) return [];
  return entry.rows.map(r => Object.fromEntries(entry.fields.map((f, i) => [f.name, r[i]])));
}

test('D92.1: system-twins exports exact 11 UI dashboards and 11 real-world 3D spatial twins partitioning all 22 experiences', () => {
  assert.deepEqual(DASHBOARD_IDS, EXPECTED_DASHBOARDS);
  assert.deepEqual(SPATIAL_3D_IDS, EXPECTED_3D_TWINS);
  const all = [...DASHBOARD_IDS, ...SPATIAL_3D_IDS].sort();
  assert.deepEqual(all, catalogue.map(e => e.id));
});

test('D92.2: all 11 UI dashboards mount Strada multi-section surface, 2D SVG visual, interactive ledger, section tab navigation, and zero 3D orbit/shader chrome', async () => {
  await withDom({}, async doc => {
    for (const id of EXPECTED_DASHBOARDS) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));

      const root = host.querySelector('.tw-root');
      assert.ok(root, `Experience ${id} mounts .tw-root`);
      assert.equal(root.getAttribute('data-surface-mode'), 'dashboard', `Experience ${id} sets data-surface-mode="dashboard"`);
      assert.doesNotMatch(root.getAttribute('aria-label') ?? '', /3D/i, `Experience ${id} ARIA label must not call it a 3D twin`);

      // Zero 3D chrome
      assert.equal(host.querySelector('svg.tw-svg'), null, `Experience ${id} must not render 3D svg.tw-svg`);
      assert.equal(host.querySelector('.tw-cam-bar'), null, `Experience ${id} must not render 3D camera bar`);
      assert.equal(host.querySelector('[data-shader-mode]'), null, `Experience ${id} must not render 3D shader buttons`);
      assert.equal(host.querySelector('[data-cam-preset]'), null, `Experience ${id} must not render 3D camera presets`);

      // Compare scenarios disclosure (no camera label) + working full-width toggle
      const disclosure = host.querySelector('details[data-tw-compare-camera="true"]');
      assert.ok(disclosure, `Experience ${id} keeps Compare scenarios disclosure`);
      assert.equal(disclosure.querySelector('summary')?.textContent, 'Compare scenarios', `Experience ${id} uses "Compare scenarios" summary`);
      const theaterBtn = disclosure.querySelector('[data-theater-toggle="true"]');
      assert.ok(theaterBtn, `Experience ${id} keeps full-width toggle inside Compare scenarios`);
      theaterBtn.click();
      assert.equal(root.classList.contains('tw-theater'), true, `Experience ${id} expands to full width`);
      theaterBtn.click();
      assert.equal(root.classList.contains('tw-theater'), false, `Experience ${id} exits full width`);

      // Strada multi-section dashboard surface inside .tw-stage-viewport
      const viewport = host.querySelector('.tw-stage-viewport');
      assert.ok(viewport, `Experience ${id} preserves .tw-stage-viewport for side-by-side layout`);
      const dash = viewport.querySelector('[data-tw-dashboard="true"]');
      assert.ok(dash, `Experience ${id} mounts Strada dashboard surface`);
      assert.ok(dash.querySelector('.tw-dash-head .tw-dash-title'), `Experience ${id} renders branded executive masthead title`);
      assert.ok(dash.querySelector('.tw-dash-head .tw-dash-period'), `Experience ${id} renders period/vintage pill`);
      // D100.2: provenance moved from .tw-dash-head into the Source footnote .tw-dash-foot
      assert.ok(dash.querySelector('.tw-dash-foot .tw-dash-provenance'), `Experience ${id} renders provenance in the Source footnote`);
      assert.equal(dash.querySelector('.tw-dash-head .tw-dash-provenance'), null, `Experience ${id} keeps provenance out of .tw-dash-head`);

      // Section tabs (3 to 4 tabs) + click & keyboard navigation
      const tabs = dash.querySelectorAll('button.tw-dash-tab[data-dash-tab]');
      assert.ok(tabs.length >= 3 && tabs.length <= 4, `Experience ${id} renders 3-4 Strada section tabs (got ${tabs.length})`);
      assert.equal(tabs[0].getAttribute('aria-selected'), 'true', `Experience ${id} selects tab 0 initially`);

      // Signature 2D SVG + interactive practitioner table on tab 0
      assert.ok(dash.querySelector('svg.tw-dash-svg'), `Experience ${id} tab 0 renders signature 2D SVG visual`);
      const rows = dash.querySelectorAll('table.tw-dash-table tbody tr.tw-dash-row[data-node-id]');
      assert.ok(rows.length >= 2, `Experience ${id} renders interactive practitioner ledger rows (got ${rows.length})`);

      // Clicking row 1 synchronizes selectedId across ledger, side list, and inspector
      const secondId = rows[1].getAttribute('data-node-id');
      rows[1].click();
      const updatedSecondRow = dash.querySelector(`tr.tw-dash-row[data-node-id="${secondId}"]`);
      assert.equal(updatedSecondRow?.getAttribute('aria-selected'), 'true', `Experience ${id} row click updates ledger selection`);
      const sideRow = host.querySelector(`[data-node-row="${secondId}"]`);
      assert.equal(sideRow?.getAttribute('aria-selected'), 'true', `Experience ${id} row click syncs .tw-side selection`);

      // Switch across every section tab and verify each tab renders a 2D SVG or structured governance table with zero NaN/undefined
      for (let i = 1; i < tabs.length; i++) {
        const nextTab = dash.querySelectorAll('button.tw-dash-tab[data-dash-tab]')[i];
        nextTab.click();
        const refreshedTabs = dash.querySelectorAll('button.tw-dash-tab[data-dash-tab]');
        assert.equal(refreshedTabs[i].getAttribute('aria-selected'), 'true', `Experience ${id} activates section tab ${i}`);
        const panel = dash.querySelector('.tw-dash-panel[role="tabpanel"]');
        assert.ok(panel, `Experience ${id} renders active tabpanel for tab ${i}`);
        assert.ok(panel.querySelector('svg.tw-dash-svg') || panel.querySelector('table.tw-dash-table'), `Experience ${id} tab ${i} renders visual or table`);
        assert.doesNotMatch(panel.textContent, /\bNaN\b|\bundefined\b/, `Experience ${id} tab ${i} emits no NaN/undefined`);
      }

      // Keyboard ArrowRight wraps from last tab back to tab 0
      const lastTab = dash.querySelectorAll('button.tw-dash-tab[data-dash-tab]').at(-1);
      lastTab.dispatchEvent(new FakeEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      assert.equal(dash.querySelectorAll('button.tw-dash-tab[data-dash-tab]')[0].getAttribute('aria-selected'), 'true', `Experience ${id} ArrowRight wraps to first tab`);

      // Zero inline style attributes anywhere inside the mounted workbench
      assert.equal(host.querySelectorAll('[style]').length, 0, `Experience ${id} emits zero inline [style] attributes`);

      ctl.dispose();
    }
  });
});

test('D92.3: all non-stream 3D spatial twins (03, 05, 14, 16, 17, 18, 20, 22) retain full 3D SVG stages, camera bars, and shader modes', async () => {
  await withDom({}, async doc => {
    for (const id of ['03', '05', '14', '16', '17', '18', '20', '22']) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      assert.ok(host.querySelector('svg.tw-svg'), `3D twin ${id} retains svg.tw-svg`);
      assert.ok(host.querySelector('.tw-cam-bar'), `3D twin ${id} retains .tw-cam-bar`);
      assert.equal(host.querySelectorAll('[data-shader-mode]').length, 3, `3D twin ${id} retains 3 shader buttons`);
      assert.equal(host.querySelector('[data-tw-dashboard="true"]'), null, `3D twin ${id} does not mount 2D dashboard mode`);
      ctl.dispose();
    }
  });
});

test('D92.4: 01 Executive Briefing (both offline mountExecutiveTwin and connected mountBriefing) uses Strada dashboard with zero inline styles', async () => {
  await withDom({}, async doc => {
    const host = doc.createElement('div');
    doc.body.append(host);
    let picked = null;
    const dispose = mountExecutiveTwin(host, { onPickFamily: fam => { picked = fam; } });
    assert.ok(host.querySelector('[data-tw-dashboard="true"]'), '01 mounts Strada executive dashboard');
    assert.equal(host.querySelector('svg.tw-svg'), null, '01 removes 3D CAD svg');
    const payrollRow = host.querySelector('tr.tw-dash-row[data-node-id="fam-Payroll"]');
    assert.ok(payrollRow, '01 variance ledger exposes Payroll family row');
    payrollRow.click();
    assert.equal(picked, 'Payroll', 'Clicking Payroll row in Strada dashboard invokes onPickFamily');
    assert.equal(host.querySelectorAll('[style]').length, 0, '01 Strada dashboard has zero inline styles');
    dispose();
  });

  const briefingSrc = read('src/briefing.mjs');
  const mountBriefingSlice = briefingSrc.slice(briefingSrc.indexOf('export function mountBriefing'));
  assert.doesNotMatch(mountBriefingSlice, /\.style\.(?:bottom|height|background)\s*=/, 'mountBriefing in src/briefing.mjs must not set inline bar.style.* properties');
});

test('D92.5: Home telemetry bar, card modality badges, and CSS token purity honour D92 contract', () => {
  const appSrc = read('src/app.mjs');
  assert.match(appSrc, /<strong>11<\/strong> Executive Dashboards/, 'Home telemetry names 11 Executive Dashboards');
  assert.match(appSrc, /<strong>11<\/strong> 3D Spatial Twins/, 'Home telemetry names 11 3D Spatial Twins');
  assert.doesNotMatch(appSrc, /<strong>22<\/strong> Interactive 3D Twins/, 'Home telemetry retires universal 22 3D Twins claim');
  assert.match(appSrc, /DASHBOARD_IDS/, 'app.mjs modalityBadges distinguishes DASHBOARD_IDS from 3D twins');

  // Verify zero undeclared custom properties in D92 additions to gallery.css against tokens.css
  const tokensSrc = read('src/tokens.css');
  const declared = new Set([...tokensSrc.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map(m => m[1]));
  const galleryCss = read('src/gallery.css');
  const d92Slice = galleryCss.slice(galleryCss.indexOf('/* D92:'));
  assert.ok(d92Slice.length > 200, 'D92 CSS section exists in src/gallery.css');
  for (const m of d92Slice.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) {
    assert.ok(declared.has(m[1]), `Undeclared CSS token ${m[1]} referenced in D92 gallery.css`);
  }
  assert.doesNotMatch(d92Slice, /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/, 'D92 CSS uses zero raw colour literals');
});

test('D92.6: makeEl appends variadic child nodes and all 22 mounted experiences emit zero [object ...] text', async () => {
  const { makeEl } = await import('../src/twin-stage.mjs');
  await withDom({}, async doc => {
    const box = makeEl('div', { class: 'tw-desk-compare' },
      makeEl('strong', {}, 'Heading'),
      makeEl('p', {}, 'Detail'),
    );
    assert.equal(box.children.length, 2, 'makeEl appends variadic child elements');
    assert.doesNotMatch(box.textContent, /\[object /i, 'makeEl never stringifies child elements to [object ...]');

    for (const entry of catalogue) {
      const host = doc.createElement('div');
      doc.body.appendChild(host);
      const dispose = mountSystemTwin(host, entry, { rows: rowsFor(entry.id) });
      assert.doesNotMatch(host.textContent, /\[object [A-Za-z]+\]/, `${entry.id} (${entry.slug}) emits zero [object ...] text`);
      if (typeof dispose === 'function') dispose();
      host.remove();
    }
  });
});
