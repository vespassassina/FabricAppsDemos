// D93 v1.10.0 Distinct Visual Archetypes Beyond Hue. Contract: docs/DESIGN.md D93.
// app.mjs boots against the real document at import time, so routing and Home card markup are
// checked as source guards (same approach as D91/D92); the archetype map is tested by behaviour.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import * as catalogueModule from '../src/catalogue.mjs';

const srcDir = new URL('../src/', import.meta.url);
const read = name => readFileSync(new URL(name, srcDir), 'utf8');
const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const cssFiles = readdirSync(srcDir).filter(f => f.endsWith('.css'));

const PARTITION = {
  executive: ['01', '02', '06', '19'],
  commercial: ['12', '21'],
  institutional: ['10', '11', '13'],
  technical: ['03', '04', '05', '07', '08', '09', '14', '15', '16', '17', '18', '20', '22'],
};

// Returns the declaration bodies of every rule whose selector list contains `needle`.
function bodies(css, needle) {
  const out = [];
  for (const m of stripComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].includes(needle)) out.push(m[2]);
  }
  return out;
}
const hasDecl = (css, selector, pattern) => bodies(css, selector).some(b => pattern.test(b));

test('D93.1: ARCHETYPE_BY_ID partitions all 22 ids exactly into four archetypes', () => {
  const map = catalogueModule.ARCHETYPE_BY_ID;
  assert.ok(map, 'ARCHETYPE_BY_ID exported');
  assert.ok(Object.isFrozen(map));
  const ids = Array.from({ length: 22 }, (_, i) => String(i + 1).padStart(2, '0'));
  assert.deepEqual(Object.keys(map).sort(), ids);
  for (const [name, expected] of Object.entries(PARTITION)) {
    assert.deepEqual(ids.filter(id => map[id] === name), expected, name);
  }
  assert.equal(Object.values(PARTITION).flat().length, 22);
  assert.equal(new Set(Object.values(PARTITION).flat()).size, 22);
  for (const id of ids) assert.equal(catalogueModule.archetypeFor(id), map[id]);
});

test('D93.1: archetypeFor throws a clear error for unknown or missing ids', () => {
  for (const bad of ['', '99', undefined, null]) {
    assert.throws(() => catalogueModule.archetypeFor(bad), /Unknown experience id/, String(bad));
  }
});

test('D93.2: app.mjs sets, clears and renders the archetype', () => {
  const app = read('app.mjs');
  assert.match(app, /import \{[^}]*\barchetypeFor\b[^}]*\} from '\.\/catalogue\.mjs'/);
  assert.match(app, /data-archetype="\$\{archetypeFor\(entry\.id\)\}"/, 'Home card carries data-archetype');
  assert.match(app, /main\.dataset\.id = entry\.id;\s*\n\s*main\.dataset\.archetype = archetypeFor\(entry\.id\);/);
  assert.match(app, /delete main\.dataset\.id;\s*\n\s*delete main\.dataset\.archetype;/);
});

test('D93.3: tokens.css adds only --serif and scoped geometry overrides', () => {
  const tokens = stripComments(read('tokens.css'));
  assert.match(tokens, /:root\s*\{[^}]*--serif:\s*Georgia, "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif;/);
  assert.ok(hasDecl(tokens, '[data-archetype="executive"]', /--card:\s*2px;[^}]*--ctl-radius:\s*2px;[^}]*--tight:\s*2px/));
  assert.ok(hasDecl(tokens, '[data-archetype="commercial"]', /--card:\s*16px;[^}]*--ctl-radius:\s*var\(--pill\);[^}]*--tight:\s*8px/));
  assert.ok(hasDecl(tokens, '[data-archetype="institutional"]', /--card:\s*4px;[^}]*--ctl-radius:\s*4px;[^}]*--tight:\s*2px/));
  const declared = [...tokens.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map(m => m[1]);
  const archetypeBlocks = [...tokens.matchAll(/\[data-archetype[^{]*\{([^}]*)\}/g)].map(m => m[1]).join('');
  for (const name of [...archetypeBlocks.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m => m[1])) {
    assert.ok(['--card', '--ctl-radius', '--tight'].includes(name), `unexpected archetype token ${name}`);
  }
  assert.ok(declared.includes('--serif'));
});

test('D93.3: no CSS targets the technical archetype', () => {
  for (const file of cssFiles) assert.doesNotMatch(read(file), /data-archetype="technical"/, file);
});

test('D93.3: executive rules in gallery.css and industry.css', () => {
  const g = read('gallery.css');
  const i = read('industry.css');
  const ex = '[data-archetype="executive"]';
  for (const sel of ['h1', 'h2', '.tw-dash-title', '.tw-kpi-val']) {
    assert.ok(hasDecl(g, `${ex} ${sel}`, /font-family:\s*var\(--serif\)/), sel);
  }
  assert.ok(hasDecl(i, '.ip-board-kpi-val', /font-family:\s*var\(--serif\)/));
  assert.ok(hasDecl(i, '.industry h1', /font-family:\s*var\(--serif\)/));
  assert.ok(hasDecl(g, 'article[data-archetype="executive"] h3', /font-family:\s*var\(--serif\)/));
  assert.ok(hasDecl(g, '.tw-dash-surface', /border-block-start:\s*3px solid var\(--ink\)/));
  assert.ok(hasDecl(i, '.ip-board-panel', /border-block-start:\s*3px solid var\(--ink\)/));
  assert.ok(hasDecl(g, `${ex} .tw-kpi`, /border-inline-start:\s*1px solid var\(--border-subtle\)/));
  assert.ok(hasDecl(i, `${ex} .ip-board-kpi`, /border-inline-start:\s*1px solid var\(--border-subtle\)/));
  assert.ok(hasDecl(g, `${ex} .tw-dash-tab`, /inset 0 -3px 0 var\(--ink\)/));
  assert.ok(hasDecl(i, '[data-pbi-page]', /inset 0 -3px 0 var\(--ink\)/));
  assert.ok(hasDecl(g, `${ex} .primary`, /background:\s*var\(--ink\);[^}]*color:\s*var\(--surface\)/));
  assert.ok(hasDecl(g, `${ex} .primary:hover`, /color:\s*var\(--surface\)/));
  assert.ok(hasDecl(g, `${ex} .tw-dash-table thead th`, /text-transform:\s*uppercase/));
  assert.ok(hasDecl(g, `${ex} .tw-dash-table thead th`, /2px solid var\(--ink\)/));
});

test('D93.3: commercial rules', () => {
  const g = read('gallery.css');
  const i = read('industry.css');
  const co = '[data-archetype="commercial"]';
  assert.ok(hasDecl(g, `${co} .tw-kpi`, /border-radius:\s*12px/));
  assert.ok(hasDecl(g, `${co} .tw-kpi`, /color-mix\(in srgb, var\(--action\) 5%, var\(--surface\)\)/));
  assert.ok(hasDecl(i, `${co} .ip-board-kpi`, /border-radius:\s*12px/));
  assert.ok(hasDecl(g, `${co} .tw-dash-tabs`, /border-radius:\s*var\(--pill\)/));
  assert.ok(hasDecl(g, `${co} .wf-stage-tabs`, /border-radius:\s*var\(--pill\)/));
  assert.ok(hasDecl(g, `${co} .tw-dash-tab[aria-selected="true"]`, /background:\s*var\(--surface\);[^}]*color:\s*var\(--action\)/));
  assert.ok(hasDecl(g, `${co} .tw-dash-table`, /padding-block:\s*var\(--sm\)/));
  assert.ok(hasDecl(g, 'article[data-archetype="commercial"] .primary', /border-radius:\s*var\(--pill\)/));
});

test('D93.3: institutional rules', () => {
  const g = read('gallery.css');
  const i = read('industry.css');
  const ins = '[data-archetype="institutional"]';
  assert.ok(hasDecl(g, `${ins} .tw-kpi`, /inset 4px 0 0 var\(--action\)/));
  assert.ok(hasDecl(g, `${ins} .tw-kpi.is-alert`, /inset 4px 0 0 var\(--comparison\)/));
  assert.ok(hasDecl(i, `${ins} .ip-board-kpi`, /inset 4px 0 0 var\(--action\)/));
  assert.ok(hasDecl(i, `${ins} .ip-finding`, /inset 4px 0 0 var\(--action\)/));
  assert.ok(hasDecl(g, `${ins} .cover-compact`, /inset 4px 0 0 var\(--action\), var\(--shadow-sm\)/));
  assert.ok(hasDecl(g, 'article[data-archetype="institutional"] .card-body', /inset 4px 0 0 var\(--action\)/));
  assert.ok(hasDecl(g, `${ins} .exp-id-badge`, /font-family:\s*var\(--mono\)/));
  assert.ok(hasDecl(g, `${ins} .tw-dash-provenance`, /font-family:\s*var\(--mono\)/));
  assert.ok(hasDecl(g, `${ins} .tw-dash-tab`, /border-radius:\s*4px 4px 0 0/));
  assert.ok(hasDecl(g, `${ins} .tw-dash-tabs`, /border-bottom:\s*2px solid var\(--border-strong\)/));
  assert.ok(hasDecl(g, `${ins} .tw-dash-table`, /border-inline:\s*1px solid var\(--border-subtle\)/));
  assert.ok(hasDecl(i, `${ins} .ip-scroll`, /border-inline:\s*1px solid var\(--border-subtle\)/));
});

test('D93.3: no raw colours or undeclared tokens in D93 CSS, no hover underline on controls', () => {
  const tokens = read('tokens.css');
  const declared = new Set([...tokens.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map(m => m[1]));
  for (const file of ['gallery.css', 'industry.css']) {
    const css = read(file);
    const idx = css.indexOf('/* D93:');
    assert.ok(idx > 0, `${file} has a D93 section`);
    const slice = stripComments(css.slice(idx));
    assert.ok(slice.length > 200);
    assert.doesNotMatch(slice, /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    for (const m of slice.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) assert.ok(declared.has(m[1]), `${file} ${m[1]}`);
    assert.doesNotMatch(slice, /:hover[^{]*\{[^}]*text-decoration:\s*underline/);
    assert.doesNotMatch(slice, /min-height:\s*(?:1|0|1\.\d*|2\.[01]\d*)(?:rem|px)\b/);
  }
});

const CHROME = ':is(.chip:not([data-pbi-page]), .tw-dash-period, .tw-dash-provenance, .tw-dash-pill, .cad-seg-group, .conn-status-badge)';

test('D93.5: executive serif reaches cover and panel headings, chrome is 2px rectangular', () => {
  const g = read('gallery.css');
  const i = read('industry.css');
  const ex = 'main[data-archetype="executive"]';
  for (const sel of ['.cover.cover-compact h1', '.exp-hero-main h1', '.tw-companion h3']) {
    assert.ok(hasDecl(g, `${ex} ${sel}`, /font-family:\s*var\(--serif\)/), sel);
  }
  for (const sel of ['.industry h1', '.ip-board-panel h2', '.ip-board-kpi-val']) {
    assert.ok(hasDecl(i, `${ex} ${sel}`, /font-family:\s*var\(--serif\)/), sel);
  }
  assert.ok(hasDecl(g, `${ex} ${CHROME}`, /border-radius:\s*2px/));
  assert.ok(hasDecl(g, `${ex} .chip:not([data-pbi-page]):not([aria-pressed="true"]):not([aria-current="page"])`,
    /border-color:\s*var\(--border-strong\);\s*background:\s*var\(--surface\);\s*color:\s*var\(--ink\)/));
});

test('D93.5: institutional chrome is 4px and Report tabs are folder-index tabs', () => {
  const g = read('gallery.css');
  const i = read('industry.css');
  const ins = 'main[data-archetype="institutional"]';
  assert.ok(hasDecl(g, `${ins} ${CHROME}`, /border-radius:\s*4px/));
  assert.ok(hasDecl(i, `${ins} .ip-pbi-tabs`, /border-bottom:\s*2px solid var\(--border-strong\)/));
  assert.ok(hasDecl(i, `${ins} [data-pbi-page]`, /border-radius:\s*4px 4px 0 0;[^}]*border-bottom:\s*none;[^}]*background:\s*var\(--canvas\)/));
  assert.ok(hasDecl(i, `${ins} [data-pbi-page][aria-pressed="true"]`,
    /background:\s*var\(--surface\);[^}]*color:\s*var\(--ink\);[^}]*border-color:\s*var\(--border-strong\);[^}]*inset 0 3px 0 var\(--action\)/));
});

test('D93.5: commercial dash tabs shrink-wrap but workflow stage tabs span the rail', () => {
  const g = read('gallery.css');
  const co = 'main[data-archetype="commercial"]';
  const dash = bodies(g, `${co} .tw-dash-tabs`);
  assert.ok(dash.some(b => /inline-size:\s*fit-content/.test(b) && /border-radius:\s*var\(--pill\)/.test(b)));
  const stageRules = stripComments(g).matchAll(/([^{}]+)\{([^{}]*)\}/g);
  for (const m of stageRules) {
    if (m[1].includes(`${co} .wf-stage-tabs`)) {
      assert.doesNotMatch(m[2], /inline-size:\s*fit-content/);
      assert.doesNotMatch(m[1], /\.tw-dash-tabs/, 'stage tabs rule must not share a selector with dash tabs');
    }
  }
  assert.ok(hasDecl(g, `${co} .wf-stage-tabs`, /border-radius:\s*16px/));
  assert.ok(hasDecl(g, `${co} .wf-stage-tabs`, /border-radius:\s*var\(--pill\)/));
});

test('D93.5: hard invariants in the D93 sections (no !important, no em dashes)', () => {
  // Older base rules (reduced-motion) legitimately use !important; D93 must not add any.
  for (const file of ['gallery.css', 'industry.css']) {
    const css = read(file);
    const slice = css.slice(css.indexOf('/* D93:'));
    assert.doesNotMatch(slice, /!important/, file);
    assert.doesNotMatch(slice, /\u2014/, file);
  }
});

test('D93.4: service worker cache is v1.10.x or newer', () => {
  assert.match(read('sw.mjs'), /const CACHE_NAME = 'fabric-demos-static-v1\.(?:1\d|[2-9]\d)\.\d+';/);
});
