// D55 red contracts. Expected to fail until the D55 visual craft is implemented.
// Node built-ins only. CSS and markup markers are checked against source text because the
// renderers are not exported as pure CSS or DOM helpers. Behavioural checks use the real
// renderers (art, renderChart, renderExperienceHero) with no mocks.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { scenario } from '../src/scenarios.mjs';
import { renderChart } from '../src/insights.mjs';
import samples from '../src/sample-data.mjs';
import { catalogue } from '../src/catalogue.mjs';
import { art } from '../src/art.mjs';
import * as shell from '../src/shell.mjs';

const srcDir = new URL('../src/', import.meta.url);
const read = name => readFileSync(new URL(name, srcDir), 'utf8');
const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const allSource = () => readdirSync(srcDir).filter(f => /\.(mjs|css)$/.test(f)).map(read).join('\n');

// ---------- Section 1 and 2: tokens, hierarchy, borders, elevation ----------

const newTokens = [
  '--sans', '--mono', '--micro', '--data', '--track-display', '--track-title', '--section-gap',
  '--ctl-radius', '--border-subtle', '--border-strong', '--shadow-xs', '--shadow-sm', '--shadow-md',
];
const preservedTokens = [
  '--xs', '--sm', '--md', '--lg', '--xl', '--xxl', '--hero', '--tight', '--card', '--pill', '--target',
  '--sheet', '--preview', '--page', '--ring', '--offset', '--quick', '--font', '--caption', '--label',
  '--body', '--section', '--title', '--figure', '--canvas', '--surface', '--ink', '--action',
  '--comparison', '--secondary', '--focus', '--border',
];

function declaredValue(name) {
  const m = new RegExp(`(?:^|[;{\\s])${name}\\s*:\\s*([^;]+);`, 'm').exec(read('tokens.css'));
  return m ? m[1].trim() : undefined;
}

test('D55 tokens: every new additive token is declared in tokens.css', () => {
  assert.deepEqual(newTokens.filter(name => declaredValue(name) === undefined), []);
});

test('D55 tokens: every existing token name is preserved in tokens.css', () => {
  assert.deepEqual(preservedTokens.filter(name => declaredValue(name) === undefined), []);
});

// Split a box-shadow list at top-level commas. Colour-mix commas are followed by a letter, not a digit.
const shadowSegments = value => (value ?? '').split(/,\s*(?=-?\d)/);

test('D55 shadows: every shadow token has a positive y offset', () => {
  const bad = [];
  for (const name of ['--shadow-xs', '--shadow-sm', '--shadow-md']) {
    for (const segment of shadowSegments(declaredValue(name))) {
      const m = /^\s*(-?[\d.]+)px\s+(-?[\d.]+)px/.exec(segment);
      if (!m || !(Number(m[2]) > 0)) bad.push(`${name}: ${segment.trim()}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('D55 shadows: every shadow token is coloured with var(--ink)', () => {
  const bad = ['--shadow-xs', '--shadow-sm', '--shadow-md']
    .filter(name => !(declaredValue(name) ?? '').includes('var(--ink)'));
  assert.deepEqual(bad, []);
});

test('D55 shadows: no shadow token uses an action or comparison glow', () => {
  const bad = ['--shadow-xs', '--shadow-sm', '--shadow-md']
    .filter(name => /var\(--(action|comparison)\)/.test(declaredValue(name) ?? ''));
  assert.deepEqual(bad, []);
});

test('D55 kicker: no os-kicker selector remains in gallery.css or app.mjs', () => {
  const hits = ['gallery.css', 'app.mjs'].filter(f => read(f).includes('os-kicker'));
  assert.deepEqual(hits, []);
});

// A selector item such as `.rehearsal button:hover:not(:disabled)` targets a control.
const controlHover = /(^|[\s,>+~])(button|\.chip|summary|select|\.btn)(?![\w-])[^,]*:hover/;
const underline = /text-decoration(?:-line)?\s*:[^;}]*\bunderline\b/;
const rules = css => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map(m => ({ selectors: m[1].trim(), body: m[2] }));

test('D55 hover: no button, chip, summary or select underlines on hover', () => {
  const hits = ['gallery.css', 'studio.css', 'industry.css', 'rehearsal.css'].flatMap(file =>
    rules(stripComments(read(file)))
      .filter(r => r.selectors.split(',').some(s => controlHover.test(s)) && underline.test(r.body))
      .map(r => `${file}: ${r.selectors}`));
  assert.deepEqual(hits, []);
});

// Only `a:hover` may underline. Hex is allowed only in tokens.css.
const colourLiteral = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![\w-])|\b(?:rgba?|hsla?)\(/g;
const nonColourLine = /href=|url\(#|getElementById|querySelector|\bid=/;
const purityFiles = [
  'gallery.css', 'studio.css', 'industry.css', 'rehearsal.css', 'art.mjs', 'insights.mjs', 'shell.mjs',
  'twins-enterprise.mjs', 'twins-industrial.mjs', 'twins-operations.mjs', 'twins-v11.mjs', 'v11-data.mjs',
];

test('D55 token purity: no raw hex, rgb(), rgba(), hsl() outside tokens.css', () => {
  const hits = purityFiles.flatMap(file => read(file).split('\n').flatMap((line, i) =>
    nonColourLine.test(line) ? [] : (line.match(colourLiteral) ?? []).map(m => `${file}:${i + 1} ${m}`)));
  assert.deepEqual(hits, []);
});

const cssFiles = ['gallery.css', 'studio.css', 'industry.css', 'rehearsal.css'];
const cssRules = () => cssFiles.flatMap(f => rules(stripComments(read(f))));
const lastCompound = selector => selector.trim().split(/\s+/).pop();
const rulesFor = compound => cssRules()
  .filter(r => r.selectors.split(',').some(s => lastCompound(s) === compound));

const frames = ['.cover', '.tw-root', '.bt', '.pl', '.cf-root', '.studio', '.rh-panel', '.industry', '.reader'];
test('D55 frames: every workbench frame uses subtle borders and the sm shadow', () => {
  const bad = frames.filter(frame => !rulesFor(frame).some(r =>
    r.body.includes('var(--border-subtle)') && r.body.includes('var(--shadow-sm)')));
  assert.deepEqual(bad, []);
});

test('D55 controls: primary tier uses the control radius token', () => {
  const primary = cssRules().filter(r => r.selectors.split(',').some(s => /\.(primary|rh-primary)\b/.test(s)));
  assert.ok(primary.length > 0, 'a primary control rule must exist');
  assert.ok(primary.some(r => r.body.includes('var(--ctl-radius)')), 'primary must use var(--ctl-radius)');
});

test('D55 rhythm: h2 and h3 use the section-gap token for their top margin', () => {
  const headingRules = cssRules().filter(r => r.selectors.split(',').some(s => /(^|\s)h[23](?![\w-])/.test(s)));
  assert.ok(headingRules.some(r => r.body.includes('var(--section-gap)')));
});

test('D55 numerals: KPI, figure and badge selectors use tabular numerals', () => {
  const bad = ['.kpi', '.figure', '.badge'].filter(sel => !rulesFor(sel)
    .some(r => /font-variant-numeric\s*:\s*tabular-nums/.test(r.body)));
  assert.deepEqual(bad, []);
});

// ---------- Section 3: Home bookplates, Experience Hero Bar, Home controls ----------

test('D55 bookplates: every catalogue entry renders a datum crosshair', () => {
  const missing = catalogue.filter(entry => !/class="datum"/.test(art(entry))).map(entry => entry.id);
  assert.deepEqual(missing, []);
});

test('D55 bookplates: every catalogue entry renders a leader-line callout', () => {
  const missing = catalogue.filter(entry => !/class="callout"/.test(art(entry))).map(entry => entry.id);
  assert.deepEqual(missing, []);
});

test('D55 bookplates: every catalogue entry renders multi-tone shaded faces', () => {
  const missing = catalogue
    .filter(entry => !/class="face-top"|class="accent"/.test(art(entry))).map(entry => entry.id);
  assert.deepEqual(missing, []);
});

const hero = () => {
  assert.equal(typeof shell.renderExperienceHero, 'function', 'renderExperienceHero must be exported from src/shell.mjs');
  return shell.renderExperienceHero(catalogue.find(e => e.id === '01'), 'explore', {});
};

test('D55 hero: renderExperienceHero is exported and renders an exp-hero-bar', () => {
  assert.match(hero(), /class="[^"]*\bexp-hero-bar\b/);
});

test('D55 hero: bar order is ID badge, persona and industry pills, h1, decision question, quick pills', () => {
  const html = hero();
  const entry = catalogue.find(e => e.id === '01');
  const at = [
    /class="[^"]*exp-id-badge[^"]*"[^>]*>\s*01\s*</,
    new RegExp(`class="chip[^"]*"[^>]*>\\s*${escRe(entry.persona)}\\s*<`),
    /<h1[^>]*>\s*Executive Briefing\s*<\/h1>/,
    new RegExp(`<p[^>]*>\\s*${escRe(entry.question)}\\s*<\\/p>`),
    /<(\w+)[^>]*>\s*Explore\s*<\/\1>/,
  ].map(re => html.search(re));
  assert.ok(at.every(i => i >= 0), `each element must render: ${at.join(',')}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b), 'elements must appear in the D55 order');
});

test('D55 hero: exactly one h1 in the hero bar', () => {
  assert.equal((hero().match(/<h1[\s>]/g) ?? []).length, 1);
});

test('D55 hero: the active surface is the only aria-current page', () => {
  const html = hero();
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
  assert.match(html, /<(\w+)[^>]*aria-current="page"[^>]*>\s*Explore\s*<\/\1>/);
});

test('D55 home: the search field shows a slash keyboard shortcut badge', () => {
  assert.match(read('app.mjs'), /<kbd[^>]*>\s*\/\s*<\/kbd>/);
});

test('D55 home: facet and lens filter controls show live match counts', () => {
  assert.match(read('app.mjs'), /class="[^"]*\bcount\b[^"]*"/);
});

// ---------- Section 4a: shared studio and charts ----------

const kinds = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '16', '17', '18'];
const camera = { yaw: 0, pitch: 18, zoom: 1 };

function factsFor(id) {
  const sample = samples[id];
  if (!sample) return [];
  return sample.rows.map(row => Object.fromEntries(sample.fields.map((f, i) => [f.name, row[i]])));
}

function setup(id) {
  const [calculate, ...fields] = scenario(id, factsFor(id));
  return { calculate, fields, initial: fields.map(f => f.initial) };
}

const defaultChart = id => {
  const { calculate, initial } = setup(id);
  return { data: calculate(initial), svg: renderChart(calculate(initial), 0, id === '05' ? camera : 0) };
};

const markIndices = svg => [...svg.matchAll(/<g data-point="(\d+)"/g)].map(m => Number(m[1]));

test('D55 charts: every scenario 01..13 keeps exact data-point counts', () => {
  const bad = kinds.filter(id => {
    const { data, svg } = defaultChart(id);
    return JSON.stringify(markIndices(svg)) !== JSON.stringify(data.rows.map((_, i) => i));
  });
  assert.deepEqual(bad, []);
});

test('D55 charts: every scenario 01..13 draws reference gridlines', () => {
  const missing = kinds.filter(id => !defaultChart(id).svg.includes('class="chart-grid"'));
  assert.deepEqual(missing, []);
});

test('D55 charts: every scenario 01..13 draws axis or scale ticks', () => {
  const missing = kinds.filter(id => !defaultChart(id).svg.includes('class="chart-tick"'));
  assert.deepEqual(missing, []);
});

test('D55 charts: every scenario 01..13 draws a callout on the selected mark', () => {
  const missing = kinds.filter(id => !defaultChart(id).svg.includes('class="chart-callout"'));
  assert.deepEqual(missing, []);
});

test('D55 globe: pitch above +80 is clamped to the +80 projection', () => {
  const { data } = defaultChart('05');
  assert.equal(renderChart(data, 0, { yaw: 0, pitch: 200, zoom: 1 }), renderChart(data, 0, { yaw: 0, pitch: 80, zoom: 1 }));
});

test('D55 globe: pitch below -80 is clamped to the -80 projection', () => {
  const { data } = defaultChart('05');
  assert.equal(renderChart(data, 0, { yaw: 0, pitch: -200, zoom: 1 }), renderChart(data, 0, { yaw: 0, pitch: -80, zoom: 1 }));
});

test('D55 globe: limb shading is drawn with a limb class or radial gradient', () => {
  assert.match(defaultChart('05').svg, /globe-limb|radialGradient/);
});

test('D55 globe: port labels are drawn with the globe-label class', () => {
  assert.match(defaultChart('05').svg, /class="globe-label/);
});

test('D55 globe: the default cut has at least one unknown-ETA route', () => {
  const { data } = defaultChart('05');
  assert.ok(data.rows.some(r => r.value === null), 'fixture precondition: S-403 Durban has null ETA');
});

test('D55 globe: every unknown-ETA route draws a dashed globe-arc-unknown and no other unknown arc', () => {
  const { data, svg } = defaultChart('05');
  const unknownRoutes = data.rows.filter(r => r.value === null).length;
  const unknownArcs = (svg.match(/class="[^"]*globe-arc-unknown/g) ?? []).length;
  assert.equal(unknownArcs, unknownRoutes);
});

test('D55 studio: Ask Fabric IQ sits in the register and only prefills the question', () => {
  const studio = read('studio.mjs');
  const register = studio.indexOf('class="register"');
  const ask = studio.indexOf('data-studio-ask');
  assert.ok(register >= 0 && ask > register, 'data-studio-ask must sit inside .register');
  assert.match(studio, /Ask Fabric IQ/);
  assert.match(studio, /fabric-iq:prefill/);
});

test('D55 studio: Decision Brief carries an ISO 8601 timestamp', () => {
  const studio = read('studio.mjs');
  assert.match(studio, /data-studio-brief/);
  assert.match(studio, /Decision Brief/);
  assert.match(studio, /toISOString\(\)/);
});

test('D55 studio: globe reset, pointer drag and wheel zoom are wired', () => {
  const studio = read('studio.mjs');
  assert.match(studio, /data-globe-reset/);
  assert.match(studio, /pointerdown/);
  assert.match(studio, /pointermove/);
  assert.match(studio, /'wheel'|"wheel"/);
});

test('D55 charts: bars and bridge charts draw a waterfall connector class', () => {
  assert.match(read('insights.mjs'), /waterfall-connector/);
});

// ---------- Section 4b: app-by-app markers ----------

// Marker names are proposed contract names taken from the D55 brief. Each file list is the
// expected home; ANY means any source file. Names must be confirmed by the developer before
// implementation.
const ANY = 'ANY';
const markers = {
  '01': [
    [['twins-enterprise.mjs'], /datum-line/, 'consolidation datum line'],
    [['briefing.mjs', 'gallery.css'], /variance-pill/, 'signed tabular variance pill'],
  ],
  '02': [
    [[ANY], /tw-pipe-pulse|transfer-pulse|skybridge-pulse/, 'skybridge transfer pulse'],
    [['insights.mjs'], /trend-area/, 'trend confidence area'],
  ],
  '03': [
    [[ANY], /fault-onset/, 'fault-onset 0 min datum'],
    [[ANY], /downtime-bracket/, 'unioned 30 min downtime bracket'],
  ],
  '04': [
    [['insights.mjs'], /grid-target/, '85% OEE target tick'],
  ],
  '05': [
    [['insights.mjs'], /globe-arc-unknown/, 'unknown-ETA dashed arc'],
    [[ANY], /gantry-trolley/, 'gantry trolley'],
  ],
  '06': [
    [[ANY], /silo-sight|sight-glass/, 'silo sight-glass'],
    [['insights.mjs'], /waterfall-connector/, 'waterfall step connectors'],
  ],
  '07': [
    [[ANY], /tvd-plane|drift-plane/, '0.20 TVD drift plane'],
    [['insights.mjs'], /benchmark-connector/, 'prior-period benchmark connector'],
  ],
  '08': [
    [['insights.mjs'], /soc-threshold/, 'SoC readiness threshold marker'],
    [['car-fleet.mjs'], /bay-badge/, 'bay badges'],
  ],
  '09': [
    [['insights.mjs'], /floor-unknown/, 'unknown hatch'],
    [['insights.mjs'], /room-slab/, 'extruded 3D room slabs'],
  ],
  '10': [
    [['insights.mjs'], /beds-swatch/, 'legend swatches'],
    [['insights.mjs'], /occupancy-readout/, 'occupancy % readout'],
    [[ANY], /transfer-corridor/, 'cross-wing transfer corridor'],
  ],
  '11': [
    [[ANY], /receipt-gate/, '4-day receipt gate datum'],
    [[ANY], /hoist-rig/, 'hoist rig'],
  ],
  '12': [
    [['insights.mjs'], /waterfall-connector/, 'waterfall cumulative connectors'],
    [[ANY], /return-loop/, 'return-loop flow'],
  ],
  '13': [
    [['insights.mjs'], /chip-meter/, 'offer capacity meter'],
    [[ANY], /conflict-border|dual-border/, 'conflict dual border'],
  ],
  '14': [
    [['twins-industrial.mjs'], /tol-callout|tolerance-callout/, 'tolerance callout'],
    [['rehearsal.mjs'], /rh-stepper/, '5-stage procurement rail'],
  ],
  '15': [
    [[ANY], /hourly-target/, 'hourly target datum'],
    [['rehearsal.mjs'], /kanban-count/, 'Kanban lane count badges'],
    [['rehearsal.mjs'], /rh-stepper/, '3-step shift handover rail'],
  ],
};

for (const [id, list] of Object.entries(markers)) {
  test(`D55 app ${id}: every D55 visual and interaction marker is present`, () => {
    const everything = allSource();
    const missing = list
      .filter(([files, re]) => !(files.includes(ANY) ? everything : files.map(read).join('\n')).match(re))
      .map(([, , label]) => label);
    assert.deepEqual(missing, []);
  });
}
