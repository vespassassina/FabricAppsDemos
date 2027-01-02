// D100 v1.14.0 Executive Report Standard: paper-first house style on every report surface.
// Contract: docs/DESIGN.md D100 (lines 1-138). Tester RED suite. Expected RED until the coder lands D100.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as catalogueModule from '../src/catalogue.mjs';
import * as industryModule from '../src/industry.mjs';
import * as twinStageModule from '../src/twin-stage.mjs';
import samples from '../src/sample-data.mjs';
import workforce from '../src/workforce.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import { withDom } from './dom-shim.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(join(ROOT, rel), 'utf8');
const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');

const DASHBOARD_LITERAL = ['01', '02', '06', '07', '10', '11', '12', '13', '15', '19', '21'];
const SPATIAL_LITERAL = ['03', '04', '05', '08', '09', '14', '16', '17', '18', '20', '22'];
const VIEWS = ['explore', 'report', 'detail', 'board', 'guide'];
const REPORT_VIEWS = ['report', 'detail', 'board'];
const ARCHETYPE_LITERAL = {
  '01': 'executive', '02': 'executive', '06': 'executive', '19': 'executive',
  '12': 'commercial', '21': 'commercial',
  '10': 'institutional', '11': 'institutional', '13': 'institutional',
  '03': 'technical', '04': 'technical', '05': 'technical', '07': 'technical', '08': 'technical',
  '09': 'technical', '14': 'technical', '15': 'technical', '16': 'technical', '17': 'technical',
  '18': 'technical', '20': 'technical', '22': 'technical',
};
const ALLOWED_ACRONYMS = new Set([
  'EBITDA', 'IAS', 'ISO', 'MTM', 'BOPIS', 'RFID', 'COGS', 'NATO',
  'CRESTA', 'PII', 'FTE', 'EUR', 'USD', 'CET', 'UTC', 'KPI', 'SLO', 'TVD',
]);
const FOLIO_SELECTOR = 'main[data-report-surface="folio"]';
const LIGHT_ROOT = ':root:not([data-theme="dark"]) main[data-report-surface="folio"]';
const DARK_ROOT = ':root[data-theme="dark"] main[data-report-surface="folio"]';
const BODY_HAS = 'body:has(main[data-report-surface="folio"])';

const PALETTE_LIGHT = {
  '--canvas': '#F7F6F2', '--surface': '#FFFFFF', '--ink': '#051C2C', '--secondary': '#4A5B6D',
  '--action': '#005EB8', '--comparison': '#B42318', '--border': '#7C8A9A',
};
const PALETTE_DARK = {
  '--canvas': '#0B1220', '--surface': '#111A2B', '--ink': '#E8EDF4', '--secondary': '#A3B1C2',
  '--action': '#6CA8F0', '--comparison': '#F2836B', '--border': '#66768A',
};

const FORMAT_CASES = [
  ['€30,124,266.40', '€30.1M'],
  ['\u2212€206,000.00', '\u2212€206k'],
  ['-503.5', '\u2212504'],
  ['\u2212503.5', '\u2212504'],
  ['12,480', '12.5k'],
  ['9,870', '9,870'],
  ['96.0%', '96.0%'],
  ['672 / 700', '672 / 700'],
];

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

// Parses CSS rules into { selector, body } pairs. Nested rules inside @media are matched too.
function cssRules(css) {
  const out = [];
  for (const m of stripComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    out.push({ selector: m[1].replace(/\s+/g, ' ').trim(), body: m[2] });
  }
  return out;
}

function declsOf(body) {
  const map = new Map();
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) map.set(m[1], m[2].trim());
  return map;
}

function mergeDecls(rules) {
  const merged = new Map();
  for (const r of rules) for (const [k, v] of declsOf(r.body)) merged.set(k, v);
  return merged;
}

// A body selector is dark when it carries a dark theme condition outside :not(...).
const isDarkSelector = s => s.replace(/:not\(\[data-theme="dark"\]\)/g, '').includes('[data-theme="dark"]');

function tokenMismatches(merged, expected) {
  const out = [];
  for (const [name, value] of Object.entries(expected)) {
    const got = merged.get(name);
    if (String(got ?? '').toUpperCase() !== value.toUpperCase()) out.push(`${name}: expected ${value}, got ${got ?? 'undeclared'}`);
  }
  return out;
}

const hexOrNull = v => (/^#[0-9a-f]{6}$/i.test(v ?? '') ? v : null);
function luminance(hex) {
  const channels = [0, 2, 4].map(i => parseInt(hex.slice(1 + i, 3 + i), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function allSrcCss() {
  return readdirSync(join(ROOT, 'src'))
    .filter(f => f.endsWith('.css'))
    .map(f => ({ file: f, rules: cssRules(read(join('src', f))) }));
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// D100.0 Routing and scope

test('D100.0: FOLIO_DASHBOARD_IDS is exported, frozen, and equals DASHBOARD_IDS with the 11 literal IDs in order', () => {
  const ids = catalogueModule.FOLIO_DASHBOARD_IDS;
  assert.ok(Array.isArray(ids), 'FOLIO_DASHBOARD_IDS must be exported as an array');
  assert.equal(Object.isFrozen(ids), true, 'FOLIO_DASHBOARD_IDS must be frozen');
  assert.deepEqual([...ids], [...catalogueModule.DASHBOARD_IDS]);
  assert.deepEqual([...ids], DASHBOARD_LITERAL);
});

test('D100.0: ARCHETYPE_BY_ID is unchanged (07 and 15 remain technical)', () => {
  assert.deepEqual({ ...catalogueModule.ARCHETYPE_BY_ID }, ARCHETYPE_LITERAL);
  assert.equal(catalogueModule.ARCHETYPE_BY_ID['07'], 'technical');
  assert.equal(catalogueModule.ARCHETYPE_BY_ID['15'], 'technical');
});

test('D100.0: BUSINESS_FOLIO_IDS is unchanged (the 9 non-technical IDs)', () => {
  assert.deepEqual([...catalogueModule.BUSINESS_FOLIO_IDS].sort(), ['01', '02', '06', '10', '11', '12', '13', '19', '21']);
});

test('D100.0: isReportFolioSurface truth table for the 11 dashboard IDs across all 5 views', () => {
  assert.equal(typeof catalogueModule.isReportFolioSurface, 'function', 'isReportFolioSurface must be exported');
  const mismatches = [];
  for (const id of DASHBOARD_LITERAL) {
    for (const view of VIEWS) {
      if (catalogueModule.isReportFolioSurface(id, view) !== true) mismatches.push(`${id}/${view}`);
    }
  }
  assert.deepEqual(mismatches, []);
});

test('D100.0: isReportFolioSurface is true for the 11 3D IDs on report, detail and board', () => {
  assert.equal(typeof catalogueModule.isReportFolioSurface, 'function', 'isReportFolioSurface must be exported');
  const mismatches = [];
  for (const id of SPATIAL_LITERAL) {
    for (const view of REPORT_VIEWS) {
      if (catalogueModule.isReportFolioSurface(id, view) !== true) mismatches.push(`${id}/${view}`);
    }
  }
  assert.deepEqual(mismatches, []);
});

test('D100.0: isReportFolioSurface is false for the 11 3D IDs on explore and guide', () => {
  assert.equal(typeof catalogueModule.isReportFolioSurface, 'function', 'isReportFolioSurface must be exported');
  const mismatches = [];
  for (const id of SPATIAL_LITERAL) {
    for (const view of ['explore', 'guide']) {
      if (catalogueModule.isReportFolioSurface(id, view) !== false) mismatches.push(`${id}/${view}`);
    }
  }
  assert.deepEqual(mismatches, []);
});

test('D100.0: isReportFolioSurface is false for empty id on explore and for id 99 on guide', () => {
  assert.equal(typeof catalogueModule.isReportFolioSurface, 'function', 'isReportFolioSurface must be exported');
  assert.equal(catalogueModule.isReportFolioSurface('', 'explore'), false);
  assert.equal(catalogueModule.isReportFolioSurface('99', 'guide'), false);
});

test('D100.0: src/app.mjs sets main.dataset.reportSurface from isReportFolioSurface on experience routes', () => {
  const app = read('src/app.mjs');
  assert.match(app, /main\.dataset\.reportSurface\s*=\s*isReportFolioSurface\(/);
  assert.match(app, /'folio'\s*:\s*'spatial'/);
});

test('D100.0: src/app.mjs deletes main.dataset.reportSurface on Home', () => {
  assert.match(read('src/app.mjs'), /delete\s+main\.dataset\.reportSurface/);
});

test('D100.0: src/app.mjs runs appearance() after the reportSurface attribute is set', () => {
  const app = read('src/app.mjs');
  const setAt = app.search(/main\.dataset\.reportSurface\s*=\s*isReportFolioSurface\(/);
  assert.ok(setAt >= 0, 'reportSurface assignment must exist');
  const after = app.slice(setAt);
  assert.match(after, /appearance\(\)/, 'appearance() must run after the reportSurface assignment');
});

test('D100.0: appearance() resolves system to light on folio surfaces and keeps explicit light and dark', () => {
  const app = read('src/app.mjs');
  const m = app.match(/function appearance\(\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(m, 'appearance() must be present in src/app.mjs');
  assert.match(m[1], /reportSurface\s*===\s*'folio'/, 'appearance() must branch on main.dataset.reportSurface === "folio"');
  assert.match(m[1], /'light'/, 'appearance() must resolve folio system theme to light');
  assert.match(m[1], /'dark'/, 'appearance() must keep explicit dark');
});

// D100.1 Paper-first house palette

test('D100.1: src/tokens.css light root folio rule declares the paper palette', () => {
  const rules = cssRules(read('src/tokens.css')).filter(r => r.selector.includes(LIGHT_ROOT));
  assert.deepEqual(tokenMismatches(mergeDecls(rules), PALETTE_LIGHT), []);
});

test('D100.1: src/tokens.css dark root folio rule declares the midnight-slate palette', () => {
  const rules = cssRules(read('src/tokens.css')).filter(r => r.selector.includes(DARK_ROOT));
  assert.deepEqual(tokenMismatches(mergeDecls(rules), PALETTE_DARK), []);
});

test('D100.1: src/tokens.css body:has light folio rule declares the paper palette', () => {
  const rules = cssRules(read('src/tokens.css')).filter(r => r.selector.includes(BODY_HAS) && !isDarkSelector(r.selector));
  assert.deepEqual(tokenMismatches(mergeDecls(rules), PALETTE_LIGHT), []);
});

test('D100.1: src/tokens.css body:has dark folio rule declares the midnight-slate palette', () => {
  const rules = cssRules(read('src/tokens.css')).filter(r => r.selector.includes(BODY_HAS) && isDarkSelector(r.selector));
  assert.deepEqual(tokenMismatches(mergeDecls(rules), PALETTE_DARK), []);
});

test('D100.1: light text pairs (ink, secondary, action, comparison) meet 4.5:1 on canvas and surface', () => {
  const merged = mergeDecls(cssRules(read('src/tokens.css')).filter(r => r.selector.includes(LIGHT_ROOT)));
  const failures = [];
  for (const fg of ['--ink', '--secondary', '--action', '--comparison']) {
    for (const bg of ['--canvas', '--surface']) {
      const a = hexOrNull(merged.get(fg));
      const b = hexOrNull(merged.get(bg));
      assert.ok(a && b, `light ${fg} and ${bg} must be hex colours`);
      if (contrast(a, b) < 4.5) failures.push(`${fg} on ${bg}: ${contrast(a, b).toFixed(2)}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('D100.1: dark text pairs (ink, secondary, action, comparison) meet 4.5:1 on canvas and surface', () => {
  const merged = mergeDecls(cssRules(read('src/tokens.css')).filter(r => r.selector.includes(DARK_ROOT)));
  const failures = [];
  for (const fg of ['--ink', '--secondary', '--action', '--comparison']) {
    for (const bg of ['--canvas', '--surface']) {
      const a = hexOrNull(merged.get(fg));
      const b = hexOrNull(merged.get(bg));
      assert.ok(a && b, `dark ${fg} and ${bg} must be hex colours`);
      if (contrast(a, b) < 4.5) failures.push(`${fg} on ${bg}: ${contrast(a, b).toFixed(2)}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('D100.1: light and dark --border meet 3:1 on --surface', () => {
  const light = mergeDecls(cssRules(read('src/tokens.css')).filter(r => r.selector.includes(LIGHT_ROOT)));
  const dark = mergeDecls(cssRules(read('src/tokens.css')).filter(r => r.selector.includes(DARK_ROOT)));
  const failures = [];
  for (const [label, merged] of [['light', light], ['dark', dark]]) {
    const border = hexOrNull(merged.get('--border'));
    const surface = hexOrNull(merged.get('--surface'));
    assert.ok(border && surface, `${label} --border and --surface must be hex colours`);
    if (contrast(border, surface) < 3) failures.push(`${label} border on surface: ${contrast(border, surface).toFixed(2)}`);
  }
  assert.deepEqual(failures, []);
});

test('D100.1: folio palette declares no new custom properties (every name already exists outside folio rules)', () => {
  const rules = cssRules(read('src/tokens.css'));
  const folio = rules.filter(r => r.selector.includes('data-report-surface'));
  const base = new Set(rules.filter(r => !r.selector.includes('data-report-surface')).flatMap(r => [...declsOf(r.body).keys()]));
  const introduced = [...mergeDecls(folio).keys()].filter(name => !base.has(name));
  assert.deepEqual(introduced, []);
});

test('D100.1: zero CSS targets data-archetype="technical" across src/*.css', () => {
  const hits = allSrcCss().flatMap(({ file, rules }) => rules.filter(r => r.selector.includes('data-archetype="technical"')).map(r => `${file}: ${r.selector}`));
  assert.deepEqual(hits, []);
});

test('D100.1: [data-archetype=...] rules in src/tokens.css declare only --card, --ctl-radius and --tight', () => {
  const allowed = new Set(['--card', '--ctl-radius', '--tight']);
  const offenders = cssRules(read('src/tokens.css'))
    .filter(r => r.selector.includes('data-archetype='))
    .flatMap(r => [...declsOf(r.body).keys()].filter(name => !allowed.has(name)).map(name => `${r.selector} declares ${name}`));
  assert.deepEqual(offenders, []);
});

// D100.2 Folio dashboards and action titles

test('D100.2: 11 dashboard IDs mount with data-folio-mode="business" and wrap .tw-side in details.tw-scope-drawer', async () => {
  await withDom({}, async doc => {
    const failures = [];
    for (const id of DASHBOARD_LITERAL) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      if (host.querySelector('.tw-root')?.getAttribute('data-folio-mode') !== 'business') failures.push(`${id} data-folio-mode`);
      if (!host.querySelector('details.tw-scope-drawer .tw-side')) failures.push(`${id} scope drawer`);
      ctl?.dispose?.();
    }
    assert.deepEqual(failures, []);
  });
});

test('D100.2: folio dashboards omit internal SVG .tw-dash-svg-title on every tab', async () => {
  await withDom({}, async doc => {
    const failures = [];
    for (const id of DASHBOARD_LITERAL) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const tabCount = Math.max(1, host.querySelectorAll('button.tw-dash-tab[data-dash-tab]').length);
      for (let i = 0; i < tabCount; i++) {
        host.querySelectorAll('button.tw-dash-tab[data-dash-tab]')[i]?.click();
        if (host.querySelector('[data-tw-dashboard="true"] .tw-dash-svg-title')) failures.push(`${id} tab ${i}`);
      }
      ctl?.dispose?.();
    }
    assert.deepEqual(failures, []);
  });
});

test('D100.2: folio dashboards render h2.tw-dash-title action titles (length 15 to 120, no trailing full stop, sentence case, no screaming caps)', async () => {
  await withDom({}, async doc => {
    const failures = [];
    for (const id of DASHBOARD_LITERAL) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const tabCount = Math.max(1, host.querySelectorAll('button.tw-dash-tab[data-dash-tab]').length);
      for (let i = 0; i < tabCount; i++) {
        host.querySelectorAll('button.tw-dash-tab[data-dash-tab]')[i]?.click();
        const dash = host.querySelector('[data-tw-dashboard="true"]');
        const h2 = dash?.querySelector('h2.tw-dash-title');
        const text = h2?.textContent?.trim() ?? '';
        if (!h2) { failures.push(`${id} tab ${i} missing h2.tw-dash-title`); continue; }
        if (text.length < 15 || text.length > 120) failures.push(`${id} tab ${i} length ${text.length}`);
        if (text.endsWith('.')) failures.push(`${id} tab ${i} trailing full stop`);
        if (!/^[A-Z]/.test(text)) failures.push(`${id} tab ${i} not sentence case`);
        if (findScreamingCapsWords(text).length) failures.push(`${id} tab ${i} screaming caps`);
        const label = dash.querySelector('svg.tw-dash-svg')?.getAttribute('aria-label') ?? '';
        if (!label.includes(text)) failures.push(`${id} tab ${i} svg aria-label lacks action title`);
      }
      ctl?.dispose?.();
    }
    assert.deepEqual(failures, []);
  });
});

test('D100.2: folio dashboards emit no p.tw-dash-takeaway when the text is promoted to the h2', async () => {
  await withDom({}, async doc => {
    const failures = [];
    for (const id of DASHBOARD_LITERAL) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const tabCount = Math.max(1, host.querySelectorAll('button.tw-dash-tab[data-dash-tab]').length);
      for (let i = 0; i < tabCount; i++) {
        host.querySelectorAll('button.tw-dash-tab[data-dash-tab]')[i]?.click();
        if (host.querySelector('[data-tw-dashboard="true"] .tw-dash-takeaway')) failures.push(`${id} tab ${i}`);
      }
      ctl?.dispose?.();
    }
    assert.deepEqual(failures, []);
  });
});

test('D100.2: folio dashboards render p.tw-dash-foot starting with "Source:" and holding the provenance', async () => {
  await withDom({}, async doc => {
    const failures = [];
    for (const id of DASHBOARD_LITERAL) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const foot = host.querySelector('[data-tw-dashboard="true"] .tw-dash-foot');
      if (!foot) { failures.push(`${id} missing .tw-dash-foot`); ctl?.dispose?.(); continue; }
      if (foot.tagName !== 'P') failures.push(`${id} foot is not a p element`);
      if (!(foot.textContent ?? '').trim().startsWith('Source:')) failures.push(`${id} foot does not start with Source:`);
      if (!foot.querySelector('.tw-dash-provenance')) failures.push(`${id} provenance not inside foot`);
      ctl?.dispose?.();
    }
    assert.deepEqual(failures, []);
  });
});

test('D100.2: folio dashboards keep .tw-dash-provenance out of .tw-dash-head', async () => {
  await withDom({}, async doc => {
    const failures = [];
    for (const id of DASHBOARD_LITERAL) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      if (host.querySelector('.tw-dash-head .tw-dash-provenance')) failures.push(id);
      ctl?.dispose?.();
    }
    assert.deepEqual(failures, []);
  });
});

test('D100.0: 3D twins 03 and 14 keep no data-folio-mode, an unwrapped .tw-side and no scope drawer', async () => {
  await withDom({}, async doc => {
    const failures = [];
    for (const id of ['03', '14']) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      if (host.querySelector('.tw-root')?.getAttribute('data-folio-mode') !== null) failures.push(`${id} folio mode`);
      if (host.querySelector('details.tw-scope-drawer')) failures.push(`${id} scope drawer`);
      if (!host.querySelector('.tw-workspace > .tw-side')) failures.push(`${id} unwrapped side`);
      ctl?.dispose?.();
    }
    assert.deepEqual(failures, []);
  });
});

// D100.3 Compact figures and masthead

for (const [raw, expected] of FORMAT_CASES) {
  test(`D100.3: formatFolioKpiValue(${JSON.stringify(raw)}) returns ${JSON.stringify(expected)}`, () => {
    assert.equal(typeof twinStageModule.formatFolioKpiValue, 'function', 'formatFolioKpiValue must be exported from src/twin-stage.mjs');
    assert.equal(twinStageModule.formatFolioKpiValue(raw), expected);
  });
}

test('D100.3: folio KPI 02 renders the compact figure, not the wrapping raw value', async () => {
  await withDom({}, async doc => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const ctl = mountSystemTwin(host, '02', rowsFor('02'));
    const el = [...host.querySelectorAll('.tw-kpi-val')].find(e => e.getAttribute('title') === '€30,124,266.40');
    assert.equal(el?.textContent?.trim(), '€30.1M');
    ctl?.dispose?.();
  });
});

test('D100.3: folio KPI 02 no longer prints the raw €30,124,266.40 figure in the KPI value text', async () => {
  await withDom({}, async doc => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const ctl = mountSystemTwin(host, '02', rowsFor('02'));
    const texts = [...host.querySelectorAll('.tw-kpi-val')].map(e => e.textContent.trim());
    assert.deepEqual(texts.filter(t => t.includes('€30,124,266.40')), []);
    ctl?.dispose?.();
  });
});

test('D100.3: .tw-kpi-val declares white-space: nowrap in src CSS', () => {
  const hit = allSrcCss().some(({ rules }) => rules.some(r => /\.tw-kpi-val\b/.test(r.selector) && /white-space:\s*nowrap/.test(r.body)));
  assert.equal(hit, true);
});

test('D100.3: folio .cover-compact masthead is single column in src CSS', () => {
  const hit = allSrcCss().some(({ rules }) => rules.some(r =>
    r.selector.includes('data-report-surface="folio"') && /\.cover-compact|\.exp-hero-bar/.test(r.selector)
    && /grid-template-columns:\s*minmax\(0,\s*1fr\)/.test(r.body)));
  assert.equal(hit, true);
});

// D100.4 Playback drawer

test('D100.4: 11 dashboard IDs wrap .tw-stress-bar in a closed details.tw-playback-drawer child of .tw-command-deck', async () => {
  await withDom({}, async doc => {
    const failures = [];
    for (const id of DASHBOARD_LITERAL) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const deck = host.querySelector('.tw-command-deck');
      const drawer = deck?.querySelector('details.tw-playback-drawer');
      if (!drawer) { failures.push(`${id} missing drawer`); ctl?.dispose?.(); continue; }
      if (!deck.children.includes(drawer)) failures.push(`${id} drawer not a direct child of deck`);
      if (drawer.hasAttribute('open')) failures.push(`${id} drawer open by default`);
      if (!(drawer.querySelector('summary')?.textContent ?? '').includes('Scenario playback')) failures.push(`${id} summary label`);
      ctl?.dispose?.();
    }
    assert.deepEqual(failures, []);
  });
});

test('D100.4: .tw-stress-bar and its range input still resolve inside the playback drawer on dashboards', async () => {
  await withDom({}, async doc => {
    const failures = [];
    for (const id of DASHBOARD_LITERAL) {
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      const ctl = mountSystemTwin(host, id, rowsFor(id));
      const deck = host.querySelector('.tw-command-deck');
      if (!deck?.querySelector('.tw-stress-bar')) failures.push(`${id} stress bar`);
      if (!deck?.querySelector('.tw-stress-bar input[type="range"]')) failures.push(`${id} range input`);
      ctl?.dispose?.();
    }
    assert.deepEqual(failures, []);
  });
});

test('D100.4: 3D twin 03 keeps the scrubber unwrapped (no playback drawer)', async () => {
  await withDom({}, async doc => {
    const host = doc.createElement('div');
    doc.body.replaceChildren(host);
    const ctl = mountSystemTwin(host, '03', rowsFor('03'));
    assert.equal(host.querySelector('details.tw-playback-drawer'), null);
    ctl?.dispose?.();
  });
});

// D100.0 Report, Detail and Board on the 3D IDs

test('D100.0: industry Report and Detail wrap .ip-workbench in a closed details.ip-workbench-drawer on 05, 14, 01 and 21', async () => {
  await withDom({}, async doc => {
    const failures = [];
    for (const id of ['05', '14', '01', '21']) {
      const entry = catalogueModule.catalogue.find(e => e.id === id);
      for (const view of ['report', 'detail']) {
        const host = doc.createElement('div');
        doc.body.replaceChildren(host);
        await industryModule.mountIndustry(host, entry, view, await localIndustry(id));
        const drawer = host.querySelector('.ip-out details.ip-workbench-drawer');
        if (!drawer) { failures.push(`${id} ${view} missing drawer`); continue; }
        if (drawer.hasAttribute('open')) failures.push(`${id} ${view} drawer open`);
        if (drawer.querySelector('summary')?.textContent?.trim() !== 'Evidence tools') failures.push(`${id} ${view} summary`);
        if (!drawer.querySelector('.ip-workbench')) failures.push(`${id} ${view} .ip-workbench outside drawer`);
        if (drawer.querySelector('.ip-scroll')) failures.push(`${id} ${view} .ip-scroll inside drawer`);
      }
    }
    assert.deepEqual(failures, []);
  });
});

test('D100.0: industry Board compact KPI values stay within 28 characters on 14 and 02', async () => {
  await withDom({}, async doc => {
    const failures = [];
    for (const id of ['14', '02']) {
      const entry = catalogueModule.catalogue.find(e => e.id === id);
      const host = doc.createElement('div');
      doc.body.replaceChildren(host);
      await industryModule.mountBoard(host, entry, await localIndustry(id));
      const vals = [...host.querySelectorAll('.ip-board-kpi-val')].map(e => e.textContent.trim());
      if (vals.length === 0) failures.push(`${id} no board KPI values`);
      for (const v of vals) if (v.length > 28) failures.push(`${id} "${v}" length ${v.length}`);
    }
    assert.deepEqual(failures, []);
  });
});

// D100.6 Skill and cache version

test('D100.6: executive-report SKILL.md has frontmatter name and both skill files exist with zero em dashes', () => {
  // Frontmatter is required on SKILL.md only; references/ files are plain markdown.
  const files = ['.github/skills/executive-report/SKILL.md', '.github/skills/executive-report/references/exhibit-patterns.md'];
  for (const rel of files) {
    assert.ok(existsSync(join(ROOT, rel)), `${rel} must exist`);
    assert.equal(read(rel).includes('\u2014'), false, `${rel} must contain zero em dashes`);
  }
  const lines = read(files[0]).split(/\r?\n/);
  assert.equal(lines[0], '---', 'SKILL.md must open with YAML frontmatter');
  const end = lines.indexOf('---', 1);
  assert.ok(end > 1, 'SKILL.md frontmatter must close');
  assert.ok(lines.slice(1, end).includes('name: executive-report'), 'SKILL.md frontmatter must set name: executive-report');
});

test('D100.6: global executive-report skill copies are byte-identical to the repository copies when present', () => {
  const globalRoot = join(homedir(), '.copilot', 'skills', 'executive-report');
  const pairs = [
    ['.github/skills/executive-report/SKILL.md', join(globalRoot, 'SKILL.md')],
    ['.github/skills/executive-report/references/exhibit-patterns.md', join(globalRoot, 'references', 'exhibit-patterns.md')],
  ];
  const mismatches = [];
  for (const [repo, global] of pairs) {
    // Spec D100.6: the byte comparison applies only where the global copy exists.
    if (!existsSync(global)) continue;
    if (sha256(join(ROOT, repo)) !== sha256(global)) mismatches.push(`hash differs: ${repo}`);
  }
  assert.deepEqual(mismatches, []);
});

test('D100.6: src/sw.mjs fallback CACHE_NAME is fabric-demos-static-v1.15.1', () => {
  assert.match(read('src/sw.mjs'), /CACHE_NAME\s*=\s*'fabric-demos-static-v1\.15\.1'/);
});
