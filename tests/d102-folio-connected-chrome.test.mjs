// D102 Folio Connected & Disclosure Chrome Polish (v1.15.1)
// Verifies that hosted Connected 01 (.fb), Ask Fabric IQ (details.history-panel),
// Analyst & MCP Rehearsal (details.ap-disclosure / section.ap-root), and folio 15
// (.rehearsal) inherit the borderless unified white McKinsey briefing sheet on one
// shared inner margin, with AI/agent drawers placed in the lower appendix on folio
// explore routes rather than wedged above KPIs and Exhibit 1.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { signInButton } from '../src/sign-in-button.mjs';
import { mountAgentPlayground } from '../src/agent-playground.mjs';
import { catalogue, FOLIO_DASHBOARD_IDS, SPATIAL_3D_IDS, isReportFolioSurface } from '../src/catalogue.mjs';
import { withDom } from './dom-shim.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

// Exact stylesheet cascade order from src/index.html (after tokens.css).
const CSS_FILES = [
  'src/gallery.css',
  'src/rehearsal.css',
  'src/studio.css',
  'src/industry.css',
];
const ALL_CSS = CSS_FILES.map((file) => ({ file, text: read(file) }));
const INDUSTRY_CSS = ALL_CSS[3].text;
const FOLIO = 'main[data-report-surface="folio"]';

function propsOf(body) {
  const out = {};
  const re = /([a-z-]+)\s*:\s*([^;]+?)\s*(?:;|$)/g;
  let m;
  while ((m = re.exec(body))) out[m[1]] = m[2].trim();
  return out;
}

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

function partEndsWith(part, target) {
  const p = normalise(part);
  const t = normalise(target);
  if (!p.endsWith(t)) return false;
  const before = p.slice(0, p.length - t.length);
  return before === '' || /[\s>+~,]$/.test(before) || before.endsWith(' ');
}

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

test('D102.1: folio inner-margin reset covers .history-panel, .period-detail, .explore-playground-host, .ap-disclosure, .ap-root, .fb-detail, and .rehearsal', () => {
  const targets = [
    '.history-panel',
    '.period-detail',
    '.explore-playground-host',
    'details.ap-disclosure',
    '.ap-root',
    '.fb-detail',
    '.rehearsal',
  ];
  for (const target of targets) {
    const { props, hits } = cascade({ target, scope: FOLIO });
    assert.ok(hits.length > 0, `expected folio cascade rule for ${target}`);
    const padInlineZero = props['padding-inline'] === '0' || props.padding === '0';
    assert.ok(padInlineZero, `${target} on folio must have padding-inline: 0 (got ${JSON.stringify(props)})`);
    assert.equal(props.background, 'transparent', `${target} on folio must have background: transparent`);
    assert.equal(props['box-shadow'], 'none', `${target} on folio must have box-shadow: none`);
  }
});

test('D102.2: folio disclosure summaries (Ask Fabric IQ, Analyst & MCP Rehearsal, payload preview, ledger cell, rehearsal details) are unboxed hairlines and hide closed bodies', () => {
  const summaryTargets = [
    'details.history-panel > summary',
    'summary.ap-summary',
    'details.ap-payload-preview > summary',
    'summary.fb-cell',
    '.rehearsal details > summary',
  ];
  for (const target of summaryTargets) {
    const { props, hits } = cascade({ target, scope: FOLIO });
    assert.ok(hits.length > 0, `expected folio summary rule for ${target}`);
    assert.equal(props['border-radius'], '0', `${target} must have border-radius: 0`);
    assert.equal(props.background, 'transparent', `${target} must have background: transparent`);
    assert.equal(props['box-shadow'], 'none', `${target} must have box-shadow: none`);
    const padZero = props['padding-inline'] === '0' || props.padding === '0';
    assert.ok(padZero, `${target} must align flush to shared folio margin (padding-inline: 0)`);
  }

  for (const closedSel of [
    'details.history-panel:not([open]) > :not(summary)',
    'details.ap-disclosure:not([open]) > :not(summary)',
    'details.ap-payload-preview:not([open]) > :not(summary)',
  ]) {
    const { props, hits } = cascade({ target: closedSel, scope: FOLIO });
    assert.ok(hits.length > 0, `expected closed-disclosure hiding rule for ${closedSel}`);
    assert.equal(props.display, 'none', `${closedSel} must be display: none`);
  }
});

test('D102.3: Connected 01 (.fb) and folio 15 (.rehearsal) replace 1px/2px boxes and rounded pills with booktabs hairlines, 4.5% ink row selection, square underline slicers, and solid ink primary sign-in/commit controls', () => {
  // Selected .fb-row uses faint 4.5% ink tint, not 2px solid action border or rehearsal blue fill.
  const fbRowPressed = cascade({ target: '.fb .fb-row[aria-pressed="true"]', scope: FOLIO });
  assert.ok(fbRowPressed.hits.length > 0, 'expected folio rule for .fb .fb-row[aria-pressed="true"]');
  assert.match(fbRowPressed.props.background ?? '', /color-mix\(in srgb,\s*var\(--ink\)\s*4\.5%/, 'selected .fb-row must use 4.5% ink wash');
  assert.equal(fbRowPressed.props['border-radius'], '0', 'selected .fb-row must have border-radius: 0');
  assert.equal(fbRowPressed.props.color, 'var(--ink)', 'selected .fb-row must keep var(--ink) text, overriding rehearsal.css white-on-action');

  // .fb-chip slicers use square underline tabs, not 2px outlines or filled action buttons.
  const fbChip = cascade({ target: '.fb .fb-chip', scope: FOLIO });
  assert.ok(fbChip.hits.length > 0, 'expected folio rule for .fb .fb-chip');
  assert.equal(fbChip.props['border-radius'], '0');
  assert.equal(fbChip.props.border, '0');
  assert.equal(fbChip.props.background, 'transparent');

  const fbChipPressed = cascade({ target: '.fb .fb-chip[aria-pressed="true"]', scope: FOLIO });
  assert.ok(fbChipPressed.hits.length > 0, 'expected folio rule for .fb .fb-chip[aria-pressed="true"]');
  assert.equal(fbChipPressed.props.background, 'transparent');
  assert.equal(fbChipPressed.props.color, 'var(--ink)');
  assert.match(fbChipPressed.props['box-shadow'] ?? '', /inset 0 -2px 0 var\(--ink\)/);

  // Connected 01 toolbar controls (#fb-month, .fb-refresh) are square/quiet; Sign in to Fabric (.fabric-signin-btn) is solid --ink primary.
  const fbMonth = cascade({ target: '#fb-month', scope: FOLIO });
  assert.ok(fbMonth.hits.length > 0, 'expected folio rule for #fb-month');
  assert.equal(fbMonth.props['border-radius'], '0');

  const signInCta = cascade({ target: '.fabric-signin-btn', scope: FOLIO });
  assert.ok(signInCta.hits.length > 0, 'expected folio rule for .fabric-signin-btn');
  assert.equal(signInCta.props.background, 'var(--ink)');
  assert.equal(signInCta.props.color, 'var(--surface)');
  assert.equal(signInCta.props['border-radius'], '0');

  // Folio 15 rehearsal panels (.rh-panel, .rh-metrics > div) unboxed on folio sheets.
  for (const rhTarget of ['.rehearsal .rh-panel', '.rehearsal .rh-metrics > div']) {
    const rh = cascade({ target: rhTarget, scope: FOLIO });
    assert.ok(rh.hits.length > 0, `expected folio unbox rule for ${rhTarget}`);
    assert.equal(rh.props['border-radius'], '0', `${rhTarget} must have border-radius: 0`);
    assert.equal(rh.props['box-shadow'], 'none', `${rhTarget} must have box-shadow: none`);
    assert.equal(rh.props.background, 'transparent', `${rhTarget} must have background: transparent`);
  }
});

test('D102.4: open Ask Fabric IQ and Analyst & MCP Rehearsal controls use crisp border-radius: 0 and solid ink commit buttons on folio sheets', () => {
  for (const ctl of ['.iq-starters .chip', '.iq-ask-btn', '.iq-cancel-btn', '.ap-chip', '.ap-input', '.ap-send-btn', '.ap-turn', '.ap-code']) {
    const res = cascade({ target: ctl, scope: FOLIO });
    assert.ok(res.hits.length > 0, `expected folio control rule for ${ctl}`);
    assert.equal(res.props['border-radius'], '0', `${ctl} must have border-radius: 0 on folio`);
  }
  for (const primary of ['.iq-ask-btn', '.ap-send-btn']) {
    const res = cascade({ target: primary, scope: FOLIO });
    assert.equal(res.props.background, 'var(--ink)', `${primary} must use solid var(--ink) fill`);
    assert.equal(res.props.color, 'var(--surface)', `${primary} must use var(--surface) text`);
  }
});

test('D102.5: signInButton and mountAgentPlayground expose semantic hooks without altering click/disclosure contracts', async () => {
  await withDom({}, async (document) => {
    let signedIn = 0;
    const wrap = signInButton(async () => {}, () => { signedIn++; });
    assert.ok(String(wrap.className).split(/\s+/).includes('fabric-signin'), 'signInButton wrapper must carry .fabric-signin');
    const btn = wrap.querySelector?.('button') ?? wrap.children?.[0];
    assert.ok(btn, 'signInButton must contain a button');
    assert.ok(String(btn.className).split(/\s+/).includes('fabric-signin-btn'), 'signInButton button must carry .fabric-signin-btn');
    assert.equal(btn.textContent, 'Sign in to Fabric');
    assert.equal(signedIn, 0);

    const host = document.createElement('div');
    const entry01 = catalogue.find((e) => e.id === '01');
    const dispose = mountAgentPlayground(host, entry01, { collapsible: true });
    const disc = host.querySelector('details.ap-disclosure');
    assert.ok(disc, 'collapsible playground mounts details.ap-disclosure');
    assert.equal(disc.hasAttribute('open'), false, 'collapsible playground starts closed');
    assert.ok(disc.querySelector('summary.ap-summary'), 'collapsible playground includes summary.ap-summary');
    assert.ok(disc.querySelector('section.ap-root'), 'collapsible playground includes section.ap-root');
    dispose();
  });
});

test('D102.6: app.mjs mounts connected Ask Fabric IQ tools in the lower appendix on folio explore routes (and keeps top placement for spatial 3D twins and explicit /ask routes)', () => {
  const appSrc = read('src/app.mjs');
  // Every folio dashboard ID is disjoint from the streaming 3D twin IDs, so appendix placement never displaces live telemetry.
  for (const id of FOLIO_DASHBOARD_IDS) {
    assert.equal(SPATIAL_3D_IDS.includes(id), false, `folio ID ${id} must not overlap SPATIAL_3D_IDS`);
    assert.equal(isReportFolioSurface(id, 'explore'), true, `folio ID ${id} must be a folio surface on explore`);
  }
  assert.match(
    appSrc,
    /const\s+toolsInAppendix\s*=\s*isFolioSurface\s*&&\s*rawView\s*!==\s*'ask'/,
    'app.mjs must gate folio explore appendix placement via toolsInAppendix = isFolioSurface && rawView !== \'ask\'',
  );
  assert.match(
    appSrc,
    /if\s*\(\s*tools\s*&&\s*view\s*===\s*'explore'\s*&&\s*!toolsInAppendix\s*\)\s*main\.append\(tools\)/,
    'app.mjs must only prepend tools above explore content when !toolsInAppendix',
  );
  assert.match(
    appSrc,
    /main\.append\(\s*panel\s*,\s*\.\.\.\(tools\s*&&\s*toolsInAppendix\s*\?\s*\[tools\]\s*:\s*\[\]\)\s*,\s*pgHost\s*\)/,
    'Connected 01 must append tools after the primary close briefing panel in the appendix',
  );
  assert.match(
    appSrc,
    /addScenario\(\);\s*if\s*\(\s*tools\s*&&\s*toolsInAppendix\s*\)\s*main\.append\(tools\)/,
    'Folio explore scenarios must append tools after addScenario() in the appendix',
  );
});

test('D102.7: sw.mjs fallback CACHE_NAME is fabric-demos-static-v1.15.1, executive-report skill copies stay SHA-256 identical, and CSS hygiene holds', () => {
  assert.match(read('src/sw.mjs'), /CACHE_NAME\s*=\s*'fabric-demos-static-v1\.15\.1'/);

  const skillHome = join(homedir(), '.copilot', 'skills', 'executive-report', 'SKILL.md');
  const skillRepo = join(root, '.github', 'skills', 'executive-report', 'SKILL.md');
  const repoSkillText = read('.github/skills/executive-report/SKILL.md');
  assert.match(repoSkillText, /No leaking or boxed disclosures/i, 'executive-report SKILL.md must codify unboxed hairline disclosures');
  if (existsSync(skillHome)) {
    const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
    assert.equal(sha(skillHome), sha(skillRepo), 'installed and repository executive-report SKILL.md must match byte-for-byte');
  }

  // Zero raw hex/rgb/hsl colours in industry.css/gallery.css/rehearsal.css/studio.css (comments stripped).
  for (const { file, text } of ALL_CSS) {
    const stripped = text.replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(stripped, /#[0-9a-fA-F]{3,8}\b/, `${file} must not contain raw hex colours`);
    assert.doesNotMatch(stripped, /\brgba?\s*\(/i, `${file} must not contain raw rgb()/rgba() colours`);
    assert.doesNotMatch(stripped, /\bhsla?\s*\(/i, `${file} must not contain raw hsl()/hsla() colours`);
    assert.doesNotMatch(stripped, /data-archetype="technical"/, `${file} must not contain data-archetype="technical" selectors`);
  }
  // Zero !important in D102 industry.css rules.
  const strippedIndustry = INDUSTRY_CSS.replace(/\/\*[\s\S]*?\*\//g, '');
  const withoutReducedOrPrint = strippedIndustry
    .replace(/@media\s+print\s*\{[\s\S]*?\n\}/g, '')
    .replace(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\n\}/g, '');
  assert.doesNotMatch(withoutReducedOrPrint, /!important/, 'industry.css must not use !important outside print/reduced-motion');
});

test('D102.8: connected Ask Fabric IQ input never coerces missing binding.prompt to "undefined", collapsible rehearsal hides duplicate header, empty .fb-body collapses, and .chip button overrides outrank gallery.css (0,5,1)', async () => {
  const built = await esbuild.build({
    entryPoints: [join(root, 'src', 'connected.mjs')],
    bundle: true,
    write: false,
    format: 'esm',
    plugins: [{
      name: 'rayfin-stubs',
      setup(b) {
        b.onResolve({ filter: /^@microsoft\// }, (args) => ({ path: args.path, namespace: 'stub' }));
        b.onResolve({ filter: /^\.\/finance-client\.mjs$/ }, (args) => ({ path: args.path, namespace: 'stub' }));
        b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents: [
            'export const connectorsService = () => ({});',
            'export const functionsService = () => ({});',
            'export const fabricIqMcp = () => ({});',
            'export const createFabricIqMcpConnectorClient = () => ({});',
            'export const createClient = async () => ({ invoke: async () => ({}), dispose() {} });',
            'export const signInToFabric = async () => {};',
            'export const readLake = async () => [];',
            'export const readDecision = async () => null;',
          ].join('\n'),
          loader: 'js',
        }));
      },
    }],
  });
  const { mountConnected } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

  await withDom({}, async (document) => {
    const entry01 = catalogue.find((e) => e.id === '01');
    const hostMissing = document.createElement('div');
    const disposeMissing = mountConnected(hostMissing, entry01, undefined, { askOnly: true });
    assert.ok(hostMissing.querySelector('details.iq-disclosure'), 'Ask Fabric IQ mounts details.iq-disclosure');
    assert.ok(hostMissing.querySelector('summary.iq-summary'), 'Ask Fabric IQ mounts summary.iq-summary');
    assert.ok(hostMissing.querySelector('button.iq-ask-btn'), 'Ask Fabric IQ mounts button.iq-ask-btn');
    const qMissing = hostMissing.querySelector('input');
    assert.ok(qMissing, 'Ask Fabric IQ search input mounted');
    assert.notEqual(qMissing.value, 'undefined', 'missing binding.prompt must never coerce to literal "undefined"');
    assert.equal(qMissing.value, entry01.question, 'missing binding.prompt falls back to entry.question');
    disposeMissing();

    const hostBound = document.createElement('div');
    const disposeBound = mountConnected(hostBound, entry01, { model: 'm01', prompt: 'Grounded close prompt' }, { askOnly: true });
    assert.equal(hostBound.querySelector('input').value, 'Grounded close prompt');
    disposeBound();
  });

  // Duplicate header hidden inside collapsible details.ap-disclosure, and empty .fb-body collapsed.
  for (const hiddenSel of [
    'details.ap-disclosure .ap-title',
    'details.ap-disclosure .ap-badge',
    '.fb .fb-body:empty',
  ]) {
    const res = cascade({ target: hiddenSel, scope: FOLIO });
    assert.ok(res.hits.length > 0, `expected folio hiding rule for ${hiddenSel}`);
    assert.equal(res.props.display, 'none', `${hiddenSel} must be display: none on folio`);
  }

  // Specificity check: gallery.css has main[data-report-surface="folio"] .chip:not([data-pbi-page]):not([aria-pressed="true"]):not([aria-current="page"]) (5 class/attr + 1 element).
  // Verify industry.css provides >= 6 class/attr + 2 element selectors for .chip buttons inside .iq-starters, .ap-chips, .ap-form, and .fb.
  assert.match(
    INDUSTRY_CSS,
    /:root\s+main\[data-report-surface="folio"\]\s+\.ap-form\s+button\.chip\.ap-send-btn:not\(\[data-pbi-page\]\):not\(\[aria-pressed="true"\]\)/,
    'industry.css must outrank gallery.css (0,5,1) for button.chip.ap-send-btn',
  );
  assert.match(
    INDUSTRY_CSS,
    /:root\s+main\[data-report-surface="folio"\]\s+\.iq-starters\s+button\.chip:not\(\[data-pbi-page\]\):not\(\[aria-pressed="true"\]\)/,
    'industry.css must outrank gallery.css (0,5,1) for .iq-starters button.chip',
  );
  assert.match(
    INDUSTRY_CSS,
    /:root\s+main\[data-report-surface="folio"\]\s+\.ap-chips\s+button\.chip\.ap-chip:not\(\[data-pbi-page\]\):not\(\[aria-pressed="true"\]\)/,
    'industry.css must outrank gallery.css (0,5,1) for .ap-chips button.chip.ap-chip',
  );
});

