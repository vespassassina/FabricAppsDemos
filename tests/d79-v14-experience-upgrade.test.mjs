// D79 v1.4.0 tests: multi-period Decision data expansion, Board surface, Home Architecture Matrix
// & Guided Demo Tours, Snapshot Pin & Compare, Export CSV + DAX/SQL Query Inspector, and waterfall layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { catalogue } from '../src/catalogue.mjs';
import samples from '../src/sample-data.mjs';
import { decisionSample } from '../src/decision-sample.mjs';
import { DECISION_FIELDS } from '../src/depth-view.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import * as shell from '../src/shell.mjs';
import * as visuals from '../src/industry-visuals.mjs';
import * as industry from '../src/industry.mjs';
import { mountDepth } from '../src/depth-view.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import { withDom, FakeEvent, styleLog } from './dom-shim.mjs';

const IDS = catalogue.map(e => e.id);
const DASH = '\u2014';

const recordsFor = id => {
  const { fields, rows } = samples[id] ?? { fields: [], rows: [] };
  return rows.map(row => Object.fromEntries(fields.map((f, i) => [f.name, row[i]])));
};

test('D79 docs contain zero Markdown em dashes and record D79', async () => {
  for (const rel of ['docs/DECISIONS.md', 'docs/DESIGN.md', 'docs/PLAN.md']) {
    const text = await readFile(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.ok(text.includes('D79'), `${rel} mentions D79`);
    assert.ok(!text.includes(DASH), `${rel} contains no em dash`);
  }
});

test('D79a decisionSample expands every experience 01..20 to >= 24 multi-metric, multi-period rows', () => {
  for (const id of IDS) {
    const rows = decisionSample(id);
    assert.ok(rows.length >= 24 && rows.length <= 500, `${id} has >= 24 rows, got ${rows.length}`);
    const ordinals = rows.map(r => r.ordinal);
    assert.deepEqual(ordinals, Array.from({ length: rows.length }, (_, i) => i + 1), `${id} sequential ordinals`);
    const metrics = new Set(rows.map(r => `${r.metric}|${r.unit}`));
    const periods = new Set(rows.map(r => r.period));
    const segments = new Set(rows.map(r => r.segment));
    assert.ok(metrics.size >= 3, `${id} has >= 3 distinct metrics, got ${metrics.size}`);
    assert.ok(periods.size >= 2, `${id} has >= 2 distinct periods, got ${periods.size}`);
    assert.ok(segments.size >= 2, `${id} has >= 2 distinct segments, got ${segments.size}`);
    assert.ok(rows.some(r => r.scenario === null), `${id} retains at least one explicit Unknown (null) scenario row`);
    assert.ok(rows.some(r => r.baseline === 0 || r.scenario === 0), `${id} retains at least one known zero row`);
    for (const row of rows) {
      assert.deepEqual(Object.keys(row), [...DECISION_FIELDS], `${id} exact DECISION_FIELDS`);
    }
  }
});

test('D79b waterfall staggers value callouts cleanly with zero style attributes on narrow 7-bar bridges', () => {
  const html = visuals.waterfall(
    [
      { label: 'Plan', value: 142.0, total: true },
      { label: 'Volume', value: 1.4, total: false },
      { label: 'Price', value: -0.9, total: false },
      { label: 'Mix', value: 0.6, total: false },
      { label: 'FX', value: -1.1, total: false },
      { label: 'Freight', value: -0.6, total: false },
      { label: 'Actual', value: 141.4, total: true },
    ],
    'Contribution bridge (EUR m)',
    n => `€${n.toFixed(1)}m`,
  );
  assert.ok(!/\sstyle=/.test(html), 'waterfall emits zero inline style attributes');
  const callouts = [...html.matchAll(/<text[^>]*y="([0-9.]+)"[^>]*>(?:€|\+|−|▲|▼)[^<]*<\/text>/g)].map(m => Number(m[1]));
  assert.equal(callouts.length, 7, 'all 7 waterfall bars carry value callouts');
  // Adjacent narrow bars with nearly identical tops (Volume +1.4 vs Price -0.9) must separate vertically >= 13 units.
  assert.ok(Math.abs(callouts[1] - callouts[2]) >= 12, `adjacent narrow callouts stagger vertically >= 12, got ${callouts[1]} vs ${callouts[2]}`);
});

test('D79c resolveRoute, rankSwitcherItems, renderStepperRail and guidedTours support Board and curated tours', () => {
  const entry = catalogue[0];
  assert.deepEqual(
    shell.resolveRoute(catalogue, `#/${entry.slug}/board`),
    { view: 'board', entry },
  );
  assert.deepEqual(
    shell.resolveRoute(catalogue, `#/${entry.slug}/board?pbi=2`),
    { view: 'board', entry, query: 'pbi=2' },
  );
  const sw = shell.rankSwitcherItems(catalogue, 'board', { currentEntry: entry });
  assert.ok(sw.items.some(i => i.group === 'Surfaces' && i.href === `#/${entry.slug}/board`), 'Switcher surfaces include Board');
  const rail = shell.renderStepperRail(catalogue, catalogue[4], 'board');
  assert.match(rail, new RegExp(`#/${catalogue[3].slug}/board`));
  assert.match(rail, new RegExp(`#/${catalogue[5].slug}/board`));

  assert.ok(Array.isArray(shell.guidedTours) && shell.guidedTours.length >= 3, 'guidedTours exports >= 3 curated tours');
  const validSlugs = new Set(catalogue.map(e => e.slug));
  for (const tour of shell.guidedTours) {
    assert.ok(tour.id && tour.title && tour.summary, 'tour metadata complete');
    assert.ok(Array.isArray(tour.stops) && tour.stops.length >= 4, `${tour.id} has >= 4 stops`);
    for (const stop of tour.stops) {
      assert.ok(validSlugs.has(stop.slug), `${tour.id} stop ${stop.slug} is a valid catalogue slug`);
      assert.match(stop.surface, /^(explore|board|report|detail|guide)$/);
      assert.ok(stop.cue && !stop.cue.includes(DASH), `${tour.id} stop cue is clean`);
    }
  }
});

test('D79c mountBoard renders coordinated KPI strip, Report + Detail visuals, Decision ranker and 3-page PBIR preview', async () => {
  assert.equal(typeof industry.mountBoard, 'function', 'mountBoard exported from src/industry.mjs');
  for (const id of ['01', '02', '05', '16', '20']) {
    await withDom({}, async doc => {
      styleLog.length = 0;
      const host = doc.createElement('div');
      doc.body.appendChild(host);
      const entry = catalogue.find(e => e.id === id);
      const model = localIndustry(id);
      await industry.mountBoard(host, entry, model, { reportUrl: 'https://app.powerbi.com/groups/me/reports/test' });
      await new Promise(r => setTimeout(r, 10));
      assert.ok(host.querySelector('.ip-board'), `${id} renders .ip-board`);
      assert.equal(host.querySelectorAll('.ip-board-panel svg').length >= 2, true, `${id} renders both Report and Detail SVGs`);
      const pbiTabs = host.querySelectorAll('[data-pbi-page]');
      assert.equal(pbiTabs.length, 3, `${id} renders 3-page PBIR specification tabs`);
      pbiTabs[1].click();
      assert.equal(pbiTabs[1].getAttribute('aria-pressed'), 'true', `${id} switches to Page 2 Decision & Scenario Variance`);
      pbiTabs[2].click();
      assert.equal(pbiTabs[2].getAttribute('aria-pressed'), 'true', `${id} switches to Page 3 Historical & Domain Audit`);
      assert.equal(host.querySelectorAll('[style]').length, 0, `${id} board emits zero style attributes`);
      assert.equal(styleLog.length, 0, `${id} board performs zero style.setProperty mutations`);
    });
  }
});

test('D79c enhanceWorkbench & mountDepth provide CSV export (formula-safe) and DAX / SQL Query Inspector', async () => {
  await withDom({}, async doc => {
    styleLog.length = 0;
    const host = doc.createElement('div');
    doc.body.appendChild(host);
    const entry = catalogue.find(e => e.id === '16');
    await industry.mountIndustry(host, entry, 'detail', localIndustry('16'));
    const csvBtn = host.querySelector('[data-export-csv]');
    const queryDetails = host.querySelector('[data-query-inspector]');
    assert.ok(csvBtn, 'workbench renders [data-export-csv] button');
    assert.ok(queryDetails, 'workbench renders [data-query-inspector] disclosure');
    assert.match(queryDetails.textContent, /EVALUATE|SELECT/i, 'query inspector shows grounded DAX or SQL');
  });

  await withDom({}, async doc => {
    styleLog.length = 0;
    const details = doc.createElement('details');
    details.className = 'ip-depth';
    const summary = doc.createElement('summary');
    summary.textContent = 'Explore expanded scenario';
    const body = doc.createElement('div');
    body.className = 'ip-depth-body';
    details.append(summary, body);
    doc.body.appendChild(details);
    mountDepth(details, () => Promise.resolve(decisionSample('16')), { local: true, experienceId: '16' });
    details.open = true;
    details.dispatchEvent(new FakeEvent('toggle'));
    await new Promise(r => setTimeout(r, 10));
    assert.ok(details.querySelector('[data-export-csv]'), 'depth view renders [data-export-csv]');
    assert.ok(details.querySelector('[data-query-inspector]'), 'depth view renders [data-query-inspector]');
    assert.match(summary.textContent, /metrics.*periods/i, 'depth summary shows metric and period count badge');
    assert.equal(details.querySelectorAll('[style]').length, 0, 'depth view emits zero style attributes');
    assert.equal(styleLog.length, 0, 'depth view performs zero style.setProperty mutations');
  });

  assert.equal(typeof industry.serializeSafeCsv, 'function', 'serializeSafeCsv exported for formula-injection audit');
  const csv = industry.serializeSafeCsv(['Entity', 'Note'], [['=CMD()', '+10'], ['@SUM(A1)', '-5'], ['Normal', '12.5']]);
  assert.match(csv, /"'=CMD\(\)"/, 'leading = is neutralized in CSV export');
  assert.match(csv, /"'@SUM\(A1\)"/, 'leading @ is neutralized in CSV export');
});

test('D79c mountTwinWorkbench supports Snapshot Pin & Compare ([data-pin-baseline]) with live A-vs-B delta', async () => {
  await withDom({}, async doc => {
    const root = doc.createElement('section');
    doc.body.appendChild(root);
    const dispose = mountSystemTwin(root, '16', recordsFor('16'));
    try {
      const pinBtn = root.querySelector('[data-pin-baseline]');
      assert.ok(pinBtn, 'twin workbench renders [data-pin-baseline]');
      assert.equal(pinBtn.getAttribute('aria-pressed'), 'false');
      pinBtn.click();
      assert.equal(pinBtn.getAttribute('aria-pressed'), 'true');
      const steps = root.querySelectorAll('[data-step]');
      if (steps.length > 1) steps[1].click();
      const deltaBar = root.querySelector('[data-pin-delta]');
      assert.ok(deltaBar && !deltaBar.hidden, '[data-pin-delta] displays A-vs-B comparison when pinned');
      assert.match(deltaBar.textContent, /Pinned baseline/i);
      pinBtn.click();
      assert.equal(pinBtn.getAttribute('aria-pressed'), 'false');
    } finally {
      dispose();
    }
  });
});
