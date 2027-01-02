// D101 McKinsey Publication Polish: red tests (docs/DESIGN.md lines 1-235).
// Namespace imports keep the file loadable while twin-stage lacks
// compactFolioProseFigures; the D101.3 tests then fail on behaviour, not on ESM linking.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as twinStageModule from '../src/twin-stage.mjs';
import * as industryVisuals from '../src/industry-visuals.mjs';
import * as industry from '../src/industry.mjs';
import * as catalogue from '../src/catalogue.mjs';
import samples from '../src/sample-data.mjs';
import workforce from '../src/workforce.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import { mountWorkflowWorkbench } from '../src/workflow-workbench.mjs';
import { withDom } from './dom-shim.mjs';

// System twins mount from system-twins.mjs, not twin-stage. This adapter keeps the
// call sites in one shape; the namespace stays so missing D101 exports fail behaviourally.
const twinStage = {
  ...twinStageModule,
  mountSystemTwin: (host, entry, _model) => {
    const off = mountSystemTwin(host, entry.id, rowsFor(entry.id));
    return { dispose: typeof off === 'function' ? off : () => off?.dispose?.() };
  }
};

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const GALLERY_CSS = read('src/gallery.css');
const INDUSTRY_CSS = read('src/industry.css');
const ALL_CSS = [
  { file: 'src/gallery.css', text: GALLERY_CSS },
  { file: 'src/industry.css', text: INDUSTRY_CSS }
];

const FOLIO = 'main[data-report-surface="folio"]';
const { FOLIO_DASHBOARD_IDS } = catalogue;
const folioEntry = (id) => catalogue.catalogue.find((e) => e.id === id) ?? null;

// Mirrors the d100 harness row adapter for system twins.
function rowsFor(id) {
  if (id === '02') return workforce;
  const entry = samples[id];
  if (!entry) return [];
  return entry.rows.map((r) => Object.fromEntries(entry.fields.map((f, i) => [f.name, r[i]])));
}

// ---- CSS helpers (regex based; the DOM shim does not compute styles) ----

// Parse every declaration in a rule body, not only custom properties.
function propsOf(body) {
  const out = {};
  const re = /([a-z-]+)\s*:\s*([^;]+?)\s*(?:;|$)/g;
  let m;
  while ((m = re.exec(body))) out[m[1]] = m[2].trim();
  return out;
}

// Split the CSS into [selector, body, index] rules, flat (no nested at-rules).
function rulesOf(text) {
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  let index = 0;
  while ((m = re.exec(clean))) {
    const selector = m[1].trim().replace(/^@[^;{]+\{/, '').trim();
    if (!selector || selector.startsWith('@')) continue;
    out.push({ selector, body: m[2], index: index++ });
  }
  return out;
}

const normalise = (s) => s.replace(/\s+/g, ' ').replace(/\)$/, '').trim();

// A selector part "ends with" a target only as a whole compound: `.wf-card` must not match `.wf-card-kicker`.
function partEndsWith(part, target) {
  const p = normalise(part);
  const t = normalise(target);
  if (!p.endsWith(t)) return false;
  const before = p.slice(0, p.length - t.length);
  return before === '' || /[\s>+~,]$/.test(before) || before.endsWith(' ');
}

// Merge in source order every rule that includes scope and has a comma part ending with target.
function cascade({ target, scope = null, files = ALL_CSS }) {
  const merged = {};
  const hits = [];
  for (const { file, text } of files) {
    for (const rule of rulesOf(text)) {
      if (scope && !rule.selector.includes(scope)) continue;
      const parts = rule.selector.split(',').map((s) => s.trim());
      if (!parts.some((p) => partEndsWith(p, target))) continue;
      hits.push({ file, index: rule.index, selector: rule.selector });
      Object.assign(merged, propsOf(rule.body));
    }
  }
  return { props: merged, hits };
}

const selectorsWith = (text, needle) =>
  rulesOf(text).filter((r) => r.selector.includes(needle));

// Whole-file check that a rule with this exact selector fragment and a declaration exists.
function ruleDecl({ text, selector, prop, value }) {
  const rules = rulesOf(text).filter((r) => r.selector.includes(selector));
  const merged = {};
  for (const r of rules) Object.assign(merged, propsOf(r.body));
  return { actual: merged[prop], rules: rules.length, expected: value };
}

const FOLIO_UNDERLINE_TARGETS = [
  '.wf-stage-tab', '.wf-mode-btn', '.tw-dash-tab', '.tw-mode-btn',
  '.tw-desk-chip-row > button', '.tw-desk-toolbar button', '.ip-ctls .chip',
  '.ip-pbi-tab', '.wf-entity-pill', '.wf-dossier-tab', '.wf-filter-btn'
];

// ---- DOM helpers ----

function svgHelper(doc) {
  return (tag, attrs = {}, text = '') => {
    const el = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null && v !== false) el.setAttribute(k, String(v));
    }
    if (text) el.textContent = text;
    return el;
  };
}

const SKILL_SOURCE = join(homedir(), '.copilot', 'skills', 'executive-report');
const REPO_SKILL = join(root, '.github', 'skills', 'executive-report');
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

// ---------------------------------------------------------------------------
// D101.0 / D101.1 Unified white editorial sheet and ink exhibit rules
// ---------------------------------------------------------------------------

test('D101.0 folio main declares surface background', () => {
  const { props, hits } = cascade({ target: FOLIO, scope: null });
  assert.ok(hits.length > 0, 'expected a rule selecting main[data-report-surface="folio"]');
  assert.equal(props.background, 'var(--surface)');
});

test('D101.0 folio main declares max-width 74rem', () => {
  const { props } = cascade({ target: FOLIO, scope: null });
  assert.equal(props['max-width'], '74rem');
});

test('D101.0 folio main declares margin-inline auto', () => {
  const { props } = cascade({ target: FOLIO, scope: null });
  assert.equal(props['margin-inline'], 'auto');
});

test('D101.0 folio main declares clamp() padding', () => {
  const { props } = cascade({ target: FOLIO, scope: null });
  assert.match(props.padding ?? '', /^clamp\(24px,/);
});

const INNER_CONTAINERS = [
  '.exp-hero-wrap', '.cover-compact', '.wf-rail', '.tw-root', '.tw-dash-surface',
  '[data-tw-companion="true"]', '.tw-desk-card', '.tw-companion-card', '.wf-card',
  '.industry', '.ip-out', '.ip-board-panel', '.ip-board-decision', '.ip-pbi-drawer',
  '.wf-entity-strip', '.wf-tech-drawer', '.fb'
];

for (const target of INNER_CONTAINERS) {
  test(`D101.0 folio inner margin reset covers ${target}`, () => {
    const { props, hits } = cascade({ target: `${FOLIO} ${target}`, scope: null });
    assert.ok(hits.length > 0, `expected folio-scoped reset for ${target}`);
    assert.equal(props['padding-inline'], '0');
    assert.equal(props.background, 'transparent');
    assert.equal(props['box-shadow'], 'none');
  });
}

test('D101.1 folio cover-compact spine is overridden by a later folio-scoped rule', () => {
  const spine = cascade({ target: '.cover-compact', scope: null, files: [ALL_CSS[0]] }).hits;
  const folio = cascade({ target: `${FOLIO} .cover-compact`, scope: null }).hits;
  assert.ok(spine.length > 0, 'expected an institutional .cover-compact spine rule');
  assert.ok(folio.length > 0, 'expected a folio-scoped .cover-compact reset');
  const lastSpine = Math.max(...spine.map((h) => h.index));
  const lastFolio = Math.max(...folio.map((h) => h.index));
  assert.ok(
    lastFolio > lastSpine || folio.every((h) => h.file !== spine[0].file),
    'folio .cover-compact reset must out-rank the institutional spine'
  );
});

test('D101.1 no commercial tw-dash-surface top rule uses action colour', () => {
  for (const { file, text } of ALL_CSS) {
    for (const rule of rulesOf(text)) {
      if (!/\[data-archetype="commercial"\]\s*\.tw-dash-surface/.test(rule.selector)) continue;
      const bi = propsOf(rule.body)['border-block-start'] ?? '';
      assert.doesNotMatch(bi, /var\(--action\)/, `${file}: ${rule.selector} still paints action colour`);
    }
  }
});

test('D101.1 no commercial ip-board-panel top rule uses action colour', () => {
  for (const { file, text } of ALL_CSS) {
    for (const rule of rulesOf(text)) {
      if (!/\[data-archetype="commercial"\]\s*\.ip-board-panel/.test(rule.selector)) continue;
      const bi = propsOf(rule.body)['border-block-start'] ?? '';
      assert.doesNotMatch(bi, /var\(--action\)/, `${file}: ${rule.selector} still paints action colour`);
    }
  }
});

test('D101.1 folio exhibit top rule is 2px solid var(--ink)', () => {
  const { props } = cascade({ target: `${FOLIO} .tw-dash-surface`, scope: null });
  assert.equal(props['border-block-start'], '2px solid var(--ink)');
});

test('D101.1 folio exhibit top rule has no commercial exclusion', () => {
  for (const { file, text } of ALL_CSS) {
    for (const rule of rulesOf(text)) {
      if (!rule.selector.includes(FOLIO)) continue;
      if (!/border-block-start/.test(rule.body)) continue;
      assert.doesNotMatch(rule.selector, /:not\(\[data-archetype="commercial"\]\)/, `${file}: ${rule.selector}`);
    }
  }
});

// ---------------------------------------------------------------------------
// D101.2 Square underline controls, closed compare, rail, unboxed appendices
// ---------------------------------------------------------------------------

for (const target of FOLIO_UNDERLINE_TARGETS) {
  test(`D101.2 folio underline control ${target} has border-radius 0`, () => {
    const { props, hits } = cascade({ target: `${FOLIO} ${target}`, scope: null });
    assert.ok(hits.length > 0, `expected folio rule for ${target}`);
    assert.equal(props['border-radius'], '0');
  });
}

test('D101.2 closed compare disclosure hides non-summary children', () => {
  const r = ruleDecl({ text: INDUSTRY_CSS + GALLERY_CSS, selector: '.tw-compare-camera:not([open]) > :not(summary)', prop: 'display', value: 'none' });
  assert.equal(r.rules > 0, true, 'expected .tw-compare-camera:not([open]) > :not(summary) rule');
  assert.equal(r.actual, 'none');
});

test('D101.2 folio rail persona pill is display none in CSS', () => {
  const { props, hits } = cascade({ target: `${FOLIO} .wf-rail-meta .wf-persona-pill`, scope: null });
  assert.ok(hits.length > 0, 'expected folio rule for .wf-rail-meta .wf-persona-pill');
  assert.equal(props.display, 'none');
});

test('D101.2 folio rail focus chip is display none in CSS', () => {
  const { props, hits } = cascade({ target: `${FOLIO} .wf-rail-meta .wf-focus-chip`, scope: null });
  assert.ok(hits.length > 0, 'expected folio rule for .wf-rail-meta .wf-focus-chip');
  assert.equal(props.display, 'none');
});

test('D101.2 rail pills remain in the mounted DOM on folio ids', async () => {
  await withDom({}, async (doc) => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const entry = folioEntry('01') ?? { id: '01' };
    const wb = mountWorkflowWorkbench(host, {
      entry,
      twinSlot: doc.createElement('div'),
      content: doc.createElement('div')
    });
    assert.ok(host.querySelector('.wf-rail-meta .wf-persona-pill'), 'persona pill should stay in DOM');
    assert.ok(host.querySelector('.wf-rail-meta .wf-focus-chip'), 'focus chip should stay in DOM');
    wb?.dispose?.();
  });
});

test('D101.2 body:has(folio) softens header switcher button background', () => {
  const rule = cascade({ target: '#switcher-btn', scope: 'body:has(' + FOLIO.slice(0) + ')' });
  assert.ok(rule.hits.length > 0, 'expected body:has(folio) #switcher-btn rule');
  assert.equal(rule.props.background, 'transparent');
  assert.equal(rule.props['border-radius'], '4px');
});

test('D101.2 body:has(folio) softens header settings button', () => {
  const rule = cascade({ target: '#settings', scope: 'body:has(' + FOLIO.slice(0) + ')' });
  assert.ok(rule.hits.length > 0, 'expected body:has(folio) #settings rule');
  assert.equal(rule.props.background, 'transparent');
  assert.equal(rule.props['border-radius'], '4px');
});

test('D101.2 folio entity strip is unboxed', () => {
  const { props, hits } = cascade({ target: `${FOLIO} .wf-entity-strip`, scope: null });
  assert.ok(hits.length > 0);
  assert.equal(props.border, '0');
  assert.equal(props['border-block-start'], '1px solid var(--border-subtle)');
});

test('D101.2 folio tech drawer is unboxed', () => {
  const { props, hits } = cascade({ target: `${FOLIO} details.wf-tech-drawer`, scope: null });
  assert.ok(hits.length > 0);
  assert.equal(props.border, '0');
  assert.equal(props['border-block-start'], '1px solid var(--border-subtle)');
});

test('D101.2 folio tech drawer summary is unboxed', () => {
  const { props, hits } = cascade({ target: `${FOLIO} summary.wf-tech-drawer-summary`, scope: null });
  assert.ok(hits.length > 0);
  assert.equal(props.border, '0');
  assert.equal(props['border-block-start'], '1px solid var(--border-subtle)');
});

test('D101.2 folio next button is transparent and borderless', () => {
  const { props, hits } = cascade({ target: `${FOLIO} .wf-next-btn`, scope: null });
  assert.ok(hits.length > 0);
  assert.equal(props.background, 'transparent');
  assert.equal(props.border, '0');
});

test('D101.2 folio exhibit kicker hides the section kicker on wf-card', () => {
  const rules = rulesOf(GALLERY_CSS + INDUSTRY_CSS).filter((r) =>
    /\.wf-card:has\(\.wf-exhibit-kicker\)\s*\.wf-section-kicker|\.wf-card\s*\.wf-section-kicker/.test(r.selector) && r.selector.includes('wf-exhibit-kicker'));
  assert.ok(rules.length > 0, 'expected a rule hiding .wf-section-kicker when a wf-exhibit-kicker is present');
  assert.equal(propsOf(rules[rules.length - 1].body).display, 'none');
});

// ---------------------------------------------------------------------------
// D101.3 KPI formatting, prose compaction, headline and board KPIs
// ---------------------------------------------------------------------------

const KPI_TABLE = [
  ['€30,124,266.40', '€30.1M'],
  ['−€206,000.00', '−€206k'],
  ['-503.5', '−504'],
  ['12,480', '12.5k'],
  ['9,870', '9,870'],
  ['96.0%', '96.0%'],
  ['672 / 700', '672 / 700'],
  ['+€186,000.00', '+€186k'],
  ['+12,480', '+12.5k'],
  ['3020.3', '3,020'],
  ['14500', '14.5k'],
  ['2026', '2026'],
  ['1999', '1999'],
  ['278.00 EUR m', '€278M'],
  ['16.76 EUR m', '€16.8M'],
  ['261.24 EUR m', '€261M'],
  ['−115 EUR k', '−€115k'],
  ['EUR 114,000', '€114k'],
  ['−115 EUR k vs plan', '−€115k vs plan'],
  ['200 units', '200 units'],
  ['-500 units', '-500 units'],
  ['BR-351 (2RS)', 'BR-351 (2RS)'],
  ['6 / 6 (100.0%)', '6 / 6 (100.0%)'],
  ['Withheld (3/4 wards)', 'Withheld (3/4 wards)']
];

for (const [input, expected] of KPI_TABLE) {
  test(`D101.3 formatFolioKpiValue(${JSON.stringify(input)}) -> ${JSON.stringify(expected)}`, () => {
    assert.equal(typeof twinStage.formatFolioKpiValue, 'function');
    assert.equal(twinStage.formatFolioKpiValue(input), expected);
  });
}

test('D101.3 compactFolioProseFigures exists as a function', () => {
  assert.equal(typeof twinStage.compactFolioProseFigures, 'function');
});

test('D101.3 compactFolioProseFigures compacts the MTM walk sentence', () => {
  assert.equal(typeof twinStage.compactFolioProseFigures, 'function');
  assert.equal(
    twinStage.compactFolioProseFigures('MTM walks €99,000.00 to €218,500.00 through Price +€171,000.00, FX +€15,000.00 and Volume −€66,500.00'),
    'MTM walks €99.0k to €219k through Price +€171k, FX +€15.0k and Volume −€66.5k'
  );
});

test('D101.3 compactFolioProseFigures converts EUR m to euro-M', () => {
  assert.equal(typeof twinStage.compactFolioProseFigures, 'function');
  assert.equal(
    twinStage.compactFolioProseFigures('The 168 h clause (2 occurrences) yields 261.24 EUR m net after 16.76 EUR m reinstatement premium'),
    'The 168 h clause (2 occurrences) yields €261M net after €16.8M reinstatement premium'
  );
});

test('D101.3 compactFolioProseFigures keeps a euro range hyphen', () => {
  assert.equal(typeof twinStage.compactFolioProseFigures, 'function');
  assert.equal(twinStage.compactFolioProseFigures('Band €1,000-€2,000 holds'), 'Band €1,000-€2,000 holds');
});

test('D101.3 compactFolioProseFigures leaves figure-free prose unchanged', () => {
  assert.equal(typeof twinStage.compactFolioProseFigures, 'function');
  const s = 'No figures appear in this sentence.';
  assert.equal(twinStage.compactFolioProseFigures(s), s);
});

test('D101.3 compactFolioProseFigures leaves €950.00 unchanged', () => {
  assert.equal(typeof twinStage.compactFolioProseFigures, 'function');
  assert.equal(twinStage.compactFolioProseFigures('€950.00'), '€950.00');
});

const TITLE_BAD_CURRENCY = /[€£$]\d[\d,]*\.00\b/;
const TITLE_BAD_EUR = /\b\d+\.\d+\s*(?:EUR|USD|GBP)\s*[kmbKMB]\b/;

for (const id of FOLIO_DASHBOARD_IDS) {
  test(`D101.3 folio ${id} dashboard title is compact and has no raw decimal currency`, async () => {
    assert.equal(typeof twinStage.compactFolioProseFigures, 'function');
    await withDom({}, async (doc) => {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = await twinStage.mountSystemTwin?.(host, folioEntry(id) ?? { id }, await localIndustry(id));
      const title = host.querySelector('h2.tw-dash-title');
      assert.ok(title, `folio ${id} must render h2.tw-dash-title`);
      const text = title.textContent;
      assert.doesNotMatch(text, TITLE_BAD_CURRENCY);
      assert.doesNotMatch(text, TITLE_BAD_EUR);
      assert.ok(text.length <= 120, `title length ${text.length} > 120`);
      assert.doesNotMatch(text, /\.$/);
      ctl?.dispose?.();
    });
  });
}

test('D101.3 folio dashboard SVG aria-label includes the title text', async () => {
  await withDom({}, async (doc) => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const ctl = await twinStage.mountSystemTwin?.(host, folioEntry('01') ?? { id: '01' }, await localIndustry('01'));
    const title = host.querySelector('h2.tw-dash-title');
    const svg = host.querySelector('svg.tw-dash-svg');
    assert.ok(title && svg, 'title and svg must exist');
    assert.ok(svg.getAttribute('aria-label').includes(title.textContent));
    ctl?.dispose?.();
  });
});

test('D101.3 board 01 KPI splits period from qualifier into the sub line', async () => {
  await withDom({}, async (doc) => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const model = await localIndustry('01');
    const ctl = await industry.mountBoard(host, folioEntry('01') ?? { id: '01' }, model);
    const val = host.querySelector('.ip-board-kpi-val');
    const sub = host.querySelector('.ip-board-kpi-sub');
    assert.ok(val && sub, 'expected KPI value and sub line');
    assert.equal(val.textContent, '2026-11');
    assert.equal(sub.textContent, 'approved plan');
    ctl?.dispose?.();
  });
});

test('D101.3 board KPI values carry data-kpi-kind phrase or metric', async () => {
  for (const id of ['01', '02']) {
    await withDom({}, async (doc) => {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = await industry.mountBoard(host, folioEntry(id) ?? { id }, await localIndustry(id));
      const vals = [...host.querySelectorAll('.ip-board-kpi-val')];
      assert.ok(vals.length > 0, `board ${id} must render KPI values`);
      for (const v of vals) {
        const t = v.textContent;
        const expected = /\s/.test(t) || t.length > 10 ? 'phrase' : 'metric';
        assert.equal(v.getAttribute('data-kpi-kind'), expected, `board ${id} value "${t}"`);
      }
      ctl?.dispose?.();
    });
  }
});

test('D101.3 tw-kpi declares min-width 0', () => {
  const { props } = cascade({ target: '.tw-kpi', scope: null });
  assert.equal(props['min-width'], '0');
});

test('D101.3 ip-board-kpi declares min-width 0', () => {
  const { props } = cascade({ target: '.ip-board-kpi', scope: null });
  assert.equal(props['min-width'], '0');
});

// ---------------------------------------------------------------------------
// D101.4 Legend above Source, Exhibit 2 titles, no hatch, sharp geometry
// ---------------------------------------------------------------------------

for (const id of FOLIO_DASHBOARD_IDS) {
  test(`D101.4 folio ${id} legend sits inside .tw-dash-surface above the source line`, async () => {
    await withDom({}, async (doc) => {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = await twinStage.mountSystemTwin?.(host, folioEntry(id) ?? { id }, await localIndustry(id));
      const surface = host.querySelector('.tw-dash-surface');
      assert.ok(surface, 'expected .tw-dash-surface');
      const legend = surface.querySelector('div.tw-legend');
      assert.ok(legend, 'legend must be a child of .tw-dash-surface');
      assert.equal(legend.parentNode === surface, true, 'legend must be a direct child of .tw-dash-surface');
      const last = surface.children[surface.children.length - 1];
      assert.equal(last.tagName, 'P');
      assert.ok(last.classList.contains('tw-dash-foot'), 'last child must be p.tw-dash-foot');
      assert.match(last.textContent, /^Source:/);
      ctl?.dispose?.();
    });
  });
}

for (const id of FOLIO_DASHBOARD_IDS) {
  test(`D101.4 folio ${id} exhibit 2 title is short and never says Desk`, async () => {
    await withDom({}, async (doc) => {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = await twinStage.mountSystemTwin?.(host, folioEntry(id) ?? { id }, await localIndustry(id));
      const heads = host.querySelectorAll('[data-tw-companion="true"] .tw-companion-head h3, [data-tw-companion="true"] .tw-companion-head strong, [data-tw-companion="true"] .tw-desk-title');
      assert.ok(heads.length > 0, 'expected an exhibit 2 title element');
      for (const h of heads) {
        const t = h.textContent.trim();
        assert.ok(t.length > 0, 'exhibit 2 title must be non-empty');
        assert.ok(t.length <= 72, `exhibit 2 title length ${t.length} > 72: "${t}"`);
        assert.doesNotMatch(t, /\bDesk\b/i);
      }
      ctl?.dispose?.();
    });
  });
}

test('D101.4 hatch paint rules .wf-hatch-bg and .wf-hatch-line exist in gallery.css', () => {
  assert.ok(rulesOf(GALLERY_CSS).some((r) => r.selector.includes('.wf-hatch-bg')), 'expected .wf-hatch-bg');
  assert.ok(rulesOf(GALLERY_CSS).some((r) => r.selector.includes('.wf-hatch-line')), 'expected .wf-hatch-line');
});

test('D101.4 folio rehearsal badge has border 0 and transparent background', () => {
  const { props, hits } = cascade({ target: `${FOLIO} .tw-desk-rehearsal-badge`, scope: null });
  assert.ok(hits.length > 0);
  assert.equal(props.border, '0');
  assert.equal(props.background, 'transparent');
});

test('D101.4 folio unknown desk tag has border 0 and transparent background', () => {
  const { props, hits } = cascade({ target: `${FOLIO} .tw-desk-unknown`, scope: null });
  assert.ok(hits.length > 0);
  assert.equal(props.border, '0');
  assert.equal(props.background, 'transparent');
});

test('D101.4 renderDashBarsSvg bars emit rx 0 on folio dashboards', async () => {
  await withDom({}, async (doc) => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const ctl = await twinStage.mountSystemTwin?.(host, folioEntry('01') ?? { id: '01' }, await localIndustry('01'));
    const bars = host.querySelectorAll('svg.tw-dash-svg rect.tw-dash-bar');
    assert.ok(bars.length > 0, 'expected bar rects on folio 01');
    for (const b of bars) assert.equal(b.getAttribute('rx'), '0');
    ctl?.dispose?.();
  });
});

test('D101.4 renderDashColumnsSvg columns emit rx 0 on folio dashboards', async () => {
  await withDom({}, async (doc) => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const ctl = await twinStage.mountSystemTwin?.(host, folioEntry('02') ?? { id: '02' }, await localIndustry('02'));
    const cols = host.querySelectorAll('svg.tw-dash-svg rect.tw-dash-bar');
    assert.ok(cols.length > 0, 'expected column rects on folio 02');
    for (const c of cols) assert.equal(c.getAttribute('rx'), '0');
    ctl?.dispose?.();
  });
});

for (const id of ['01', '02', '19', '21']) {
  test(`D101.4 folio ${id} Stage 2 cells emit rx 0`, async () => {
    await withDom({}, async (doc) => {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const wb = mountWorkflowWorkbench(host, {
        entry: folioEntry(id) ?? { id },
        twinSlot: doc.createElement('div'),
        content: doc.createElement('div')
      });
      const cells = host.querySelectorAll('[data-wf-pane="analyze"] rect.wf-svg-bar, [data-wf-pane="analyze"] rect.wf-svg-cell');
      assert.ok(cells.length > 0, `folio ${id} must render Stage 2 cells`);
      for (const c of cells) assert.equal(c.getAttribute('rx'), '0');
      wb?.dispose?.();
    });
  });
}

test('D101.4 spatial Stage 2 (03) keeps rx 4', async () => {
  await withDom({}, async (doc) => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const wb = mountWorkflowWorkbench(host, {
      entry: folioEntry('03') ?? { id: '03' },
      twinSlot: doc.createElement('div'),
      content: doc.createElement('div')
    });
    const cells = host.querySelectorAll('[data-wf-pane="analyze"] rect.wf-svg-bar, [data-wf-pane="analyze"] rect.wf-svg-cell');
    assert.ok(cells.length > 0, 'expected spatial Stage 2 cells on 03');
    for (const c of cells) assert.equal(c.getAttribute('rx'), '4');
    wb?.dispose?.();
  });
});

test('D101.4 folio numeric cells use sans with tabular nums on non-institutional archetypes', () => {
  const { props, hits } = cascade({ target: `${FOLIO} td[data-num="true"]`, scope: null });
  assert.ok(hits.length > 0, 'expected folio numeric cell rule');
  assert.equal(props['font-family'], 'var(--sans)');
  assert.equal(props['font-variant-numeric'], 'tabular-nums');
});

test('D101.4 folio selected ledger row has no box-shadow', () => {
  const { props, hits } = cascade({ target: `${FOLIO} .tw-desk-ledger tr.is-selected`, scope: null });
  assert.ok(hits.length > 0, 'expected folio selected row rule');
  assert.equal(props['box-shadow'], 'none');
});

// ---------------------------------------------------------------------------
// D101.5 Clean report and detail hierarchy, focal-only outlier bars
// ---------------------------------------------------------------------------

test('D101.5 folio p.ip-view is hidden in CSS', () => {
  const { props, hits } = cascade({ target: `${FOLIO} p.ip-view`, scope: null });
  assert.ok(hits.length > 0, 'expected folio p.ip-view rule');
  assert.equal(props.display, 'none');
});

test('D101.5 folio p.ip-view stays in the mounted report DOM', async () => {
  await withDom({}, async (doc) => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const ctl = await industry.mountIndustry(host, folioEntry('01') ?? { id: '01' }, 'report', await localIndustry('01'));
    assert.ok(host.querySelector('p.ip-view'), 'p.ip-view must remain in the DOM');
    ctl?.dispose?.();
  });
});

test('D101.5 folio h2.ip-ask uses sans and weight 400', () => {
  const { props, hits } = cascade({ target: `${FOLIO} h2.ip-ask`, scope: null });
  assert.ok(hits.length > 0, 'expected folio h2.ip-ask rule');
  assert.equal(props['font-family'], 'var(--sans)');
  assert.equal(props['font-weight'], '400');
});

test('D101.5 ip-sort-glyph is invisible at rest', () => {
  const { props, hits } = cascade({ target: '.ip-sort-glyph', scope: null });
  assert.ok(hits.length > 0);
  assert.equal(props.opacity, '0');
});

test('D101.5 ip-sort-glyph becomes visible when sorted', () => {
  const rules = rulesOf(INDUSTRY_CSS).filter((r) => /aria-sort="(ascending|descending)"|aria-sort/.test(r.selector) && r.selector.includes('ip-sort-glyph'));
  assert.ok(rules.length > 0, 'expected a sorted or hover rule for .ip-sort-glyph');
  assert.equal(propsOf(rules[rules.length - 1].body).opacity, '1');
});

test('D101.5 hbars demotes all-bar-c rows to a single focal bar', () => {
  const rows = [
    { label: 'A', value: 1, mark: 3.0, cls: 'bar-c' },
    { label: 'B', value: 2, mark: 3.0, cls: 'bar-c' },
    { label: 'C', value: 3, mark: 3.0, cls: 'bar-c' },
    { label: 'D', value: 6, mark: 3.0, cls: 'bar-c' }
  ];
  const svg = industryVisuals.hbars(rows, 'Outliers', { min: 0, max: 8 });
  const focal = [...svg.matchAll(/class="bar-c"/g)].length;
  const neutral = [...svg.matchAll(/class="bar-n"/g)].length;
  assert.equal(focal, 1, 'exactly one bar-c must remain (furthest from mark)');
  assert.equal(neutral, 3, 'the other three must be bar-n');
});

test('D101.5 hbars leaves mixed class input unchanged', () => {
  const rows = [
    { label: 'A', value: 1, mark: 3.0, cls: 'bar-c' },
    { label: 'B', value: 2, mark: 3.0, cls: 'bar-n' },
    { label: 'C', value: 3, mark: 3.0, cls: 'bar-a' },
    { label: 'D', value: 6, mark: 3.0, cls: 'bar-n' }
  ];
  const svg = industryVisuals.hbars(rows, 'Mixed', { min: 0, max: 8 });
  assert.equal([...svg.matchAll(/class="bar-c"/g)].length, 1);
  assert.equal([...svg.matchAll(/class="bar-n"/g)].length, 2);
  assert.equal([...svg.matchAll(/class="bar-a"/g)].length, 1);
});

test('D101.5 vbars exists for column outliers', () => {
  // Spec names vbars(); the module does not export it yet. Flagged to developer.
  assert.equal(typeof industryVisuals.vbars, 'function');
});

test('D101.5 report 05 SVG labels carry no triangle or tick glyphs', async () => {
  await withDom({}, async (doc) => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const ctl = await industry.mountIndustry(host, folioEntry('05') ?? { id: '05' }, 'report', await localIndustry('05'));
    const texts = [...host.querySelectorAll('svg text')].map((t) => t.textContent);
    assert.ok(texts.length > 0, 'expected SVG text labels on 05 report');
    for (const t of texts) {
      assert.doesNotMatch(t, /▲/);
      assert.doesNotMatch(t, /✓/);
    }
    ctl?.dispose?.();
  });
});

test('D101.5 report 05 has exactly one off-target outlier label', async () => {
  await withDom({}, async (doc) => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const ctl = await industry.mountIndustry(host, folioEntry('05') ?? { id: '05' }, 'report', await localIndustry('05'));
    const texts = [...host.querySelectorAll('svg text')].map((t) => t.textContent);
    const hits = texts.filter((t) => t.includes('· off target'));
    assert.equal(hits.length, 1, `expected exactly one "· off target" label, got ${hits.length}`);
    ctl?.dispose?.();
  });
});

// ---------------------------------------------------------------------------
// D101.6 Skill parity, zero em dashes, cache version
// ---------------------------------------------------------------------------

const SKILL_FILES = [
  ['SKILL.md', 'SKILL.md'],
  ['references/exhibit-patterns.md', join('references', 'exhibit-patterns.md')]
];

for (const [label, rel] of SKILL_FILES) {
  test(`D101.6 repo skill ${label} matches the global copy by SHA-256`, () => {
    const repo = join(REPO_SKILL, rel);
    const global = join(SKILL_SOURCE, rel);
    assert.ok(existsSync(global), `global skill copy missing: ${global}`);
    assert.equal(sha(repo), sha(global));
  });

  test(`D101.6 repo skill ${label} has zero U+2014 em dashes`, () => {
    const body = readFileSync(join(REPO_SKILL, rel), 'utf8');
    assert.equal([...body].filter((c) => c === '\u2014').length, 0);
  });
}

const SKILL_KEYWORDS = [
  ['unified sheet', /unified (white )?(editorial )?(briefing )?sheet/i],
  ['border-radius: 0 underline', /border-radius:\s*0/],
  ['prose figure compaction', /compactFolioProseFigures|prose figure/i],
  ['legend above Source', /legend[^.\n]*above[^.\n]*Source/i],
  ['focal-only outlier bar', /focal[- ]only|only the focal|focal outlier/i]
];

for (const [name, re] of SKILL_KEYWORDS) {
  test(`D101.6 repo SKILL.md documents ${name}`, () => {
    const body = readFileSync(join(REPO_SKILL, 'SKILL.md'), 'utf8') +
      readFileSync(join(REPO_SKILL, 'references', 'exhibit-patterns.md'), 'utf8');
    assert.match(body, re);
  });
}

test('D101.6 sw.mjs fallback CACHE_NAME is fabric-demos-static-v1.15.1', () => {
  const src = read('src/sw.mjs');
  assert.match(src, /CACHE_NAME\s*=\s*'fabric-demos-static-v1\.15\.1'/);
});
