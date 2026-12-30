import { catalogue, DASHBOARD_IDS, archetypeFor } from './catalogue.mjs';
import {
  TOUR_STORAGE_KEY,
  buildMcpJsonConfig,
  buildOntologyMcpJsonConfig,
  buildStudioConnectorConfig,
  connectionChannelState,
  describeConnections,
  facets,
  filterCatalogue,
  guidedTours,
  guidePipelineSvg,
  labels,
  missionLenses,
  pageNames,
  parseTourState,
  rankSwitcherItems,
  renderExperienceHero,
  renderStepperRail,
  renderTourHud,
  resolveRoute,
  searchLimit,
  serializeTourState,
} from './shell.mjs';
import { art } from './art.mjs';
import { applySvgScaleFloor, askFabricIq } from './cad3d.mjs';
import { launch } from './launch.mjs';
import { signInButton as makeSignInButton, needsSignIn } from './sign-in-button.mjs';
import { buildScenarioHash, createScenarioUrlSync, formatIgnoredParamsNotice, parseScenarioQuery } from './url-state.mjs';
import { isStreamingExperience, mountOfflineReplay } from './offline-waves.mjs';
import { mountAgentPlayground } from './agent-playground.mjs';

const $ = selector => document.querySelector(selector);
const main = $('main');
// D44: a standalone child serves one experience; the directory only links to verified children.
const HOSTED = /^https:\/\/[a-z0-9-]+\.webapp\.fabricapps\.net\/?$/;
const hosted = value => typeof value === 'string' && HOSTED.test(value) ? value.replace(/\/?$/, '/') : undefined;
const standalone = launch.code !== undefined;
const child = standalone ? catalogue.find(entry => entry.id === launch.code) : undefined;
const galleryUrl = hosted(launch.galleryUrl);
if (standalone && !(child && galleryUrl)) {
  main.innerHTML = '<h1>Launch settings invalid</h1><p>This app has no valid experience code or gallery address. Redeploy it from the package step.</p>';
  throw new Error('Invalid standalone launch settings');
}
if (standalone) $('.brand').href = galleryUrl;
const framed = (() => { try { return window.top !== window; } catch { return true; } })();
const financeOn = document.documentElement.dataset.finance === 'on';
const lakeOn = document.documentElement.dataset.lakes === 'on';
// Connected galleries (lakeOn) bind all 22 experiences directly, so both top-level and framed views
// navigate in-app (#/<slug>/explore) with zero cross-origin reload; unconnected directories use child URLs.
const standaloneUrls = !standalone && launch.urls && typeof launch.urls === 'object' ?
  Object.fromEntries(catalogue.map(entry => [entry.id, hosted(launch.urls[entry.id])])) : undefined;
const bases = !standalone && !lakeOn && launch.urls && typeof launch.urls === 'object' ? standaloneUrls : undefined;
const outside = framed ? ' target="_blank" rel="noopener noreferrer"' : '';
if (framed && standalone) {
  $('.brand').target = '_blank';
  $('.brand').rel = 'noopener noreferrer';
}
const settings = $('dialog');
const quickSwitcher = $('#quick-switcher');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const choices = Object.entries(facets).flatMap(([key, name]) =>
  [...new Set(catalogue.flatMap(entry => labels(entry, key)))].sort()
    .map(value => ({ key, name, value })));
const selected = new Set();
let search = '';
let activeLens = 'all';
let homeVisualMode = 'photo';
function loadStoredTour() {
  if (standalone) return null;
  try {
    return parseTourState(globalThis.sessionStorage?.getItem?.(TOUR_STORAGE_KEY), guidedTours);
  } catch {
    return null;
  }
}
function syncTourStorage() {
  try {
    if (!activeTour || standalone) globalThis.sessionStorage?.removeItem?.(TOUR_STORAGE_KEY);
    else globalThis.sessionStorage?.setItem?.(TOUR_STORAGE_KEY, serializeTourState(activeTour, guidedTours));
  } catch {
    // Ignore restricted storage contexts.
  }
}
let activeTour = loadStoredTour();
// Keep searches out of URLs and persisted history. Each visit owns its Home context.
const visits = [];
let visit;

function appearance() {
  const value = $('#theme').value;
  document.documentElement.dataset.theme = value === 'system' ? (systemDark.matches ? 'dark' : 'light') : value;
  document.documentElement.classList.toggle('reduced', $('#reduce').checked);
}
systemDark.onchange = appearance;
settings.onchange = appearance;
$('#settings').onclick = () => settings.showModal();
addEventListener('resize', () => applySvgScaleFloor(main));
appearance();
if (bases) $('.notice').textContent = 'Synthetic data · Fabric apps';
else if (financeOn) $('.notice').textContent = lakeOn ? 'Synthetic data · Fabric Direct Lake' : 'Synthetic demos · Finance connected via Fabric sign-in';

function chip(choice, remove = false) {
  const pressed = selected.has(choice);
  const label = `${choice.name}: ${choice.value}`;
  return `<button class="chip" data-choice="${choices.indexOf(choice)}"
    aria-label="${remove ? 'Remove ' : ''}${label}" ${remove ? '' : `aria-pressed="${pressed}"`}>
    ${choice.value}${remove ? ' ×' : ''}
  </button>`;
}

const DASHBOARD_SET = new Set(DASHBOARD_IDS);

function modalityBadges(entry) {
  const badges = [DASHBOARD_SET.has(entry.id) ? 'Dashboard' : '3D view'];
  if (['04', '08', '09', '16', '18', '20', '22'].includes(entry.id)) badges.push('Live telemetry');
  else if (entry.rehearsal) badges.push('Rehearsal');
  else if (entry.id === '05') badges.push('Corridor ledger');
  else badges.push('Scenario model');
  if (entry.ontology) badges.push('Dependency map');
  return `<div class="card-modalities" aria-hidden="true">${badges.map(b => `<b>${b}</b>`).join('')}</div>`;
}

function panorama(entry, mode = 'photo', priority = false) {
  if (mode === 'blueprint') {
    return `<div class="photo is-blueprint">${art(entry, { mode: 'thumb' })}<span>${entry.id}</span>${modalityBadges(entry)}</div>`;
  }
  const loadingAttrs = priority ? 'fetchpriority="high"' : 'loading="lazy" fetchpriority="low"';
  return `<div class="photo"><img src="./photos/${entry.id}.webp" alt="" width="1024" height="302" decoding="async" ${loadingAttrs}><span>${entry.id}</span>${modalityBadges(entry)}</div>`;
}

function card(entry, index = 0) {
  const tags = choices.filter(choice => labels(entry, choice.key).includes(choice.value));
  const primary = choice => choice.key === 'industry' || choice.key === 'persona';
  const [reportLabel] = pageNames[entry.id];
  return `<article data-id="${entry.id}" data-archetype="${archetypeFor(entry.id)}" aria-labelledby="title-${entry.id}">
    ${panorama(entry, homeVisualMode, index < 3)}
    <div class="card-body">
      <h3 id="title-${entry.id}">${entry.title}</h3>
      <p>${entry.question}</p>
      <div class="chips">
        ${tags.filter(primary).map(choice => chip(choice)).join('')}
        <details class="more-tags">
          <summary>Tags</summary>
          ${tags.filter(choice => !primary(choice)).map(choice => chip(choice)).join('')}
        </details>
      </div>
      <div class="actions">
        <small>${lakeOn ? `Live workspace · ${['04','08','09','16','18','20','22'].includes(entry.id) ? 'Telemetry' : entry.rehearsal ? 'Demo workflow' : 'Explore'}` : entry.rehearsal ? 'Workflow rehearsal' : financeOn && entry.id === '01' ? 'Finance close · Fabric sign-in' : entry.stream ? 'Signal replay' : 'Interactive scenario'}</small>
        <div class="row">${bases && !bases[entry.id] ? '<small>Not deployed</small>' : `
          <a id="open-${entry.id}" class="btn primary" href="${bases?.[entry.id] ?? ''}#/${entry.slug}/explore"${bases ? outside : ''} aria-label="Open ${entry.title}">Open</a>
          <a id="board-${entry.id}" class="card-link" href="${bases?.[entry.id] ?? ''}#/${entry.slug}/board"${bases ? outside : ''} aria-label="Executive Board for ${entry.title}">Board</a>
          <a id="report-${entry.id}" class="card-link" href="${bases?.[entry.id] ?? ''}#/${entry.slug}/report"${bases ? outside : ''} aria-label="${reportLabel} for ${entry.title}">Report</a>
          <a id="guide-${entry.id}" class="card-link" href="${bases?.[entry.id] ?? ''}#/${entry.slug}/guide"${bases ? outside : ''} aria-label="Guide for ${entry.title}">Guide</a>`}
        </div>
      </div>
    </div>
  </article>`;
}

function renderMatrixView(matches) {
  if (!matches.length) return '<div class="empty"><h3>No matching experiences</h3><button data-clear>Clear filters</button></div>';
  const rows = matches.map(entry => {
    const [reportLabel, detailLabel] = pageNames[entry.id];
    const engine = entry.id === '05'
      ? 'Fabric SQL Database'
      : ['04', '08', '09', '16', '18', '20', '22'].includes(entry.id)
        ? 'Direct Lake + Eventhouse KQL'
        : entry.rehearsal
          ? 'Direct Lake + Governed Rehearsal'
          : 'Direct Lake Semantic Model';
    const aiStack = entry.ontology ? 'V2 Ontology + Data Agent MCP' : 'Data Agent MCP + PBIR Pack';
    const base = bases?.[entry.id] ?? '';
    const disabled = bases && !bases[entry.id];
    const links = disabled ? '<small>Not deployed</small>' : `
      <a class="chip" href="${base}#/${entry.slug}/explore"${bases ? outside : ''}>Explore</a>
      <a class="chip" href="${base}#/${entry.slug}/board"${bases ? outside : ''}>Board</a>
      <a class="chip" href="${base}#/${entry.slug}/report"${bases ? outside : ''}>${reportLabel}</a>
      <a class="chip" href="${base}#/${entry.slug}/detail"${bases ? outside : ''}>${detailLabel}</a>`;
    return `<tr data-matrix-id="${entry.id}">
      <th scope="row"><span class="exp-id-badge">${entry.id}</span></th>
      <td><strong>${entry.title}</strong><br><small>${entry.question}</small></td>
      <td>${entry.industry}<br><small>${entry.persona}</small></td>
      <td>${engine}</td>
      <td>${aiStack}</td>
      <td class="matrix-actions">${links}</td>
    </tr>`;
  }).join('');
  return `<div class="matrix-scroll" role="region" tabindex="0" aria-label="Experience architecture matrix">
    <table class="arch-matrix">
      <thead><tr><th scope="col">ID</th><th scope="col">Experience</th><th scope="col">Industry &amp; Persona</th><th scope="col">Data Engine</th><th scope="col">AI &amp; Ontology</th><th scope="col">Surfaces</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

function results() {
  const options = { search };
  for (const choice of selected) (options[choice.key] ??= []).push(choice.value);
  const lensObj = missionLenses.find(l => l.id === activeLens) ?? missionLenses[0];
  const matches = filterCatalogue(catalogue, options).filter(lensObj.match);
  const active = Boolean(search.trim() || selected.size || activeLens !== 'all');
  $('#clear').hidden = !active;
  $('#applied').innerHTML = [...selected].map(choice => chip(choice, true)).join('');
  $('#count').textContent = `${matches.length} ${matches.length === 1 ? 'result' : 'results'}`;
  const filterSummary = main.querySelector('[data-home-filter-summary]');
  if (filterSummary) filterSummary.textContent = `Filter (${matches.length})`;
  $('#cards').classList.toggle('full', !active && homeVisualMode !== 'matrix');
  $('#cards').classList.toggle('is-matrix', homeVisualMode === 'matrix');
  $('#cards').innerHTML = homeVisualMode === 'matrix'
    ? renderMatrixView(matches)
    : matches.length ? matches.map(card).join('') :
      '<div class="empty"><h3>No matching experiences</h3><button data-clear>Clear filters</button></div>';
  for (const input of main.querySelectorAll('input[data-choice]')) {
    input.checked = selected.has(choices[input.dataset.choice]);
  }
  for (const btn of main.querySelectorAll('button[data-lens]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.lens === activeLens));
  }
  // Live match counts. A lens counts what it would show now; a facet value counts what picking it would show.
  const found = extra => filterCatalogue(catalogue, { ...options, ...extra });
  for (const l of missionLenses) {
    const badge = main.querySelector(`button[data-lens="${l.id}"] .count`);
    if (badge) badge.textContent = String(found().filter(l.match).length);
  }
  for (const badge of main.querySelectorAll('[data-choice-count]')) {
    const choice = choices[badge.dataset.choiceCount];
    badge.textContent = String(found({ [choice.key]: [choice.value] }).filter(lensObj.match).length);
  }
}

function home() {
  main.innerHTML = `<div class="hero row">
    <div class="hero-copy">
      <h1>What would you like to explore?</h1>
      <p class="os-sub">22 interactive operational scenarios across finance, supply chain, risk &amp; infrastructure</p>
    </div>
    <div class="hero-tools">
      <div class="surface-switch" role="group" aria-label="Preview style">
        <button type="button" class="chip" data-visual-mode="blueprint" aria-pressed="${homeVisualMode === 'blueprint'}">3D Blueprints</button>
        <button type="button" class="chip" data-visual-mode="photo" aria-pressed="${homeVisualMode === 'photo'}">Photography</button>
        <button type="button" class="chip" data-visual-mode="matrix" aria-pressed="${homeVisualMode === 'matrix'}">Matrix</button>
      </div>
      <div class="search-wrap">
        <input id="search" type="search" placeholder="Search experiences" aria-label="Search experiences" maxlength="${searchLimit}">
        <kbd class="search-kbd" aria-hidden="true">/</kbd>
      </div>
    </div>
  </div>
  <details class="home-filter-drawer">
    <summary class="chip home-filter-summary" data-home-filter-summary>Filter (${catalogue.length})</summary>
    <div class="home-filter-body">
      <div class="os-telemetry-bar" aria-label="Workspace architecture summary">
        <span><strong>11</strong> Executive Dashboards</span>
        <span><strong>11</strong> 3D Spatial Twins</span>
        <span><strong>7</strong> Live Eventstreams</span>
        <span><strong>22</strong> Semantic Models &amp; SQL</span>
        <span><strong>14</strong> V2 Ontologies</span>
        <span><strong>22</strong> Data Agents &amp; MCP</span>
        <span><strong>2</strong> Governed Rehearsals</span>
      </div>
      <div class="guided-tours chips" role="group" aria-label="Guided demo tours">
        <span class="tour-kicker">Guided tours:</span>
        ${guidedTours.map(t => `<button type="button" class="chip" data-tour-start="${t.id}" title="${t.summary}">▶ ${t.title} (${t.stops.length})</button>`).join('')}
      </div>
      <div class="mission-lenses chips" role="group" aria-label="Architecture lenses">
        ${missionLenses.map(l => `<button type="button" class="chip" data-lens="${l.id}" aria-pressed="${l.id === activeLens}">${l.label} <span class="count" aria-hidden="true"></span></button>`).join('')}
      </div>
      <div class="filters row" role="group" aria-label="Filters">
        ${Object.entries(facets).map(([key, name]) => `
          <details name="facet">
            <summary>${name}</summary>
            <div class="options" role="group" aria-label="${name}">
              ${choices.map((choice, index) => choice.key === key ?
                `<label><input type="checkbox" data-choice="${index}">${choice.value} <span class="count" data-choice-count="${index}" aria-hidden="true"></span></label>` : '').join('')}
            </div>
          </details>`).join('')}
        <h2 id="count" tabindex="-1" aria-live="polite" aria-atomic="true"></h2>
        <button id="clear" data-clear>Clear filters</button>
      </div>
    </div>
  </details>
  <div id="applied" class="chips"></div>
  <section id="cards" aria-label="Experiences"></section>`;
  const drawer = main.querySelector('.home-filter-drawer');
  if (drawer && (search.trim() || selected.size || activeLens !== 'all')) drawer.setAttribute('open', '');
  const box = $('#search');
  const syncValue = () => box.closest('.search-wrap').classList.toggle('has-value', box.value !== '');
  box.value = search;
  syncValue();
  box.oninput = event => {
    search = event.target.value;
    syncValue();
    results();
  };
  results();
}

function guide(entry) {
  const { decision, steps, components, challenge, terms, questions } = entry.guide;
  return `<div class="reader">
    <section class="gd-deck">
      <h2>Decision</h2><p>${decision}</p>
    </section>
    <section><h2>Try it</h2>
      <p class="hint">${lakeOn ? 'Explore, Report and Detail read synthetic Fabric data. Local actions do not change the model. Ask uses Fabric IQ. For the separate Analyst, open Connections.' : entry.rehearsal ? 'Fixed fictional example. Roles are simulated. Fabric and Ask are not connected.' : financeOn && entry.id === '01' ? 'Presenter walkthrough. Explore reads the signed monthly close from Fabric after sign-in. Ask and agent are not connected.' : 'Explore uses a synthetic scenario. The connected walkthrough below also describes planned capabilities.'}</p>
      <ol class="gd-steps">${steps.map(step => `<li>${step}</li>`).join('')}</ol>
      <aside><h3>Challenge</h3>${challenge}</aside>
    </section>
    <section><h2>Ask and connect</h2>
      <h3>Example questions</h3>
      <ul class="gd-questions">${questions.map((question, qi) => `<li class="gd-q-row"><span>${question}</span>${lakeOn ? `<button type="button" class="chip gd-ask-btn" data-guide-ask="${qi}">Ask Fabric IQ ↗</button>` : `<button type="button" class="chip gd-copy-btn" data-copy-prompt="${qi}">Copy prompt</button>`}</li>`).join('')}</ul>
      <div data-guide-playground-slot></div>
    </section>
    <section><h2>Terms and limits</h2><p>${terms}</p>
      <p>If data stops, check the last source time, retry and ask the operator to check the run. Do not present old results as current.</p>
      <a href="#/${entry.slug}/explore">Return to Explore</a>
    </section>
    <details class="gd-arch-drawer" data-gd-arch-drawer="true">
      <summary class="gd-arch-summary">Architecture &amp; Presenter Notes</summary>
      <div class="gd-arch-body">
        <figure class="gd-lineage">${guidePipelineSvg(entry)}</figure>
        ${art(entry)}
        <p>Seed creates repeatable synthetic records. Facts stores the rows. Measures defines the totals and filters.
        ${lakeOn && ['04','08','09','16','18','20','22'].includes(entry.id) ? 'Start telemetry runs this demo’s Spark notebook for ten waves. The live panel reads Eventhouse results separately from the model snapshot.' : ''}</p>
        <p>${components}</p>
        <p>${entry.id} Analyst is scoped to ${entry.title}. Agent MCP lets a compatible signed-in client ask it directly. Copying an address does not grant access.</p>
        <p>${entry.ontology ? 'Context relates the objects. Ontology MCP explores links, not the agent’s answers.' : 'Relationships are defined in Measures. No separate ontology is needed.'}</p>
        <button type="button" data-connections>Connections &amp; MCP</button>
      </div>
    </details>
  </div>`;
}

let briefing;
let disposeConnected;
let disposeExploreTwin;
let disposeWorkflow;
let industryModel;
let disposeReplay;
// Per-render deep-link context: the raw scenario query of the current route and its debounced URL writer.
let routeQuery;
let routeView;
let urlSync;
const disposeBriefing = () => {
  urlSync?.dispose();
  urlSync = undefined;
  disposeWorkflow?.();
  disposeWorkflow = undefined;
  disposeReplay?.();
  disposeReplay = undefined;
  disposeExploreTwin?.();
  disposeExploreTwin = undefined;
  disposeConnected?.();
  disposeConnected = undefined;
  industryModel?.dispose?.();
  industryModel = undefined;
  briefing?.dispose();
  briefing = undefined;
};

// Deep links: one polite status says how many parameters were dropped. Rejected keys and values are never shown.
function reportIgnoredParams(count) {
  const status = main.querySelector('[data-deeplink-status]');
  if (!status) return;
  status.textContent = formatIgnoredParamsNotice(count);
  status.hidden = !count;
}

// Lever changes rewrite the hash in place (replaceState), so Back never walks through slider moves.
function scenarioWriter(entry, view) {
  return (state, defaults, schema) => {
    urlSync ??= createScenarioUrlSync();
    urlSync.schedule(buildScenarioHash(entry.slug, view, state, defaults, schema));
  };
}

const assetVersion = document.documentElement.dataset.assetVersion || '';
const NETWORK_FIRST_SPECS = new Set(['./launch.mjs', './bindings.mjs']);
const versionedSpec = spec => (
  assetVersion && typeof spec === 'string' && spec.startsWith('./') && !NETWORK_FIRST_SPECS.has(spec) && !spec.includes('?')
    ? `${spec}?v=${assetVersion}`
    : spec
);
const importVersioned = spec => import(versionedSpec(spec));
const safeImport = spec => importVersioned(spec).then(mod => ({ ok: true, mod }), err => ({ ok: false, err }));
const unwrapImport = async pending => {
  const res = await pending;
  if (!res.ok) throw res.err;
  return res.mod;
};

// Report and Detail pages. Fabric builds read the existing models only and never fall back to samples.
// The local edition imports the packaged sample scenarios and says so on the page.
async function industryPage(entry, view, areaOverride) {
  const area = areaOverride ?? document.createElement('div');
  const message = document.createElement('p');
  message.textContent = 'Opening the industry page…';
  area.replaceChildren(message);
  if (!area.isConnected) main.append(area);
  try {
    const fabric = lakeOn || (financeOn && entry.id === '01');
    const bindingsModPromise = lakeOn ? safeImport('./bindings.mjs') : null;
    const dataModPromise = fabric ? safeImport('./briefing.mjs') : safeImport('./industry-data.mjs');
    const industryModPromise = safeImport('./industry.mjs');
    let reportUrl;
    if (bindingsModPromise) {
      const { bindings, workspace } = await unwrapImport(bindingsModPromise);
      const repId = bindings?.[entry.id]?.report;
      if (workspace && repId) reportUrl = `https://app.fabric.microsoft.com/groups/${workspace}/reports/${repId}`;
    }
    const dataMod = await unwrapImport(dataModPromise);
    const model = fabric ? await dataMod.readIndustry(entry.id, view)
      : await dataMod.localIndustry(entry.id);
    if (!area.isConnected) return model.dispose?.();
    if (reportUrl) model.reportUrl = reportUrl;
    industryModel = model;
    const { mountBoard, mountIndustry } = await unwrapImport(industryModPromise);
    if (!area.isConnected) return;
    const stepperHtml = renderStepperRail(catalogue, entry, view, { standalone });
    if (view === 'board') {
      if (routeQuery !== undefined) reportIgnoredParams(parseScenarioQuery(routeQuery, { surface: 'guide' }).ignoredCount);
      await mountBoard(area, entry, model, { stepperHtml });
    } else {
      await mountIndustry(area, entry, view, model, {
        rawQuery: routeQuery,
        stepperHtml,
        onIgnoredParams: reportIgnoredParams,
        onScenarioChange: scenarioWriter(entry, view),
      });
    }
  } catch (error) {
    if (!area.isConnected) return;
    if (needsSignIn(error) && (lakeOn || financeOn)) {
      message.setAttribute('aria-live', 'polite');
      message.textContent = 'Sign in to Fabric to read this page. ';
      message.append(signInButton(() => industryPage(entry, view, area)));
      return;
    }
    message.textContent = lakeOn || financeOn ?
      `Cannot read the ${entry.id} ${entry.id === '05' ? 'Fabric SQL data' : 'model'}. Check your Fabric sign-in and ${entry.id === '05' ? 'SQL' : 'model'} access, then reload.` :
      'Cannot open this page. Reload or open Guide.';
  }
}

const READ_STAGES = {
  module: 'Reload the page; if it persists, redeploy the gallery files.',
  config: 'Check the Fabric deployment settings.',
  client: 'Reload the page.',
  auth: 'Sign in to Fabric again, then retry.',
  query: 'Check access to the model, then retry.',
  decode: 'The model result has an unexpected shape. Check the model version.',
  dispose: 'Reload the page.',
  render: 'Reload the page.',
};
const CONFIG_HINTS = {
  key: 'the publishable key is missing',
  portal: 'the Fabric portal URL is invalid',
  ids: 'a workspace, item or tenant ID is missing or invalid',
  load: 'the deployment settings did not load',
};

const SQL_SOURCE = '05 Fabric SQL';
const sourceOf = id => id === '05' ? SQL_SOURCE : `${id} Measures Direct Lake`;
const STAGE_HINTS = id => id === '05' ? {
  query: 'Check access to the Fabric SQL endpoint, then retry.',
  decode: 'The Fabric SQL result has an unexpected shape. Check the SQL tables.',
} : {};

// Only allowlisted codes and a numeric HTTP status are shown; raw errors never are.
function readFailure(id, phase, error) {
  const stage = phase === 'render' ? 'render' : Object.hasOwn(READ_STAGES, error?.stage) ? error.stage : 'module';
  const detail = stage === 'config' && Object.hasOwn(CONFIG_HINTS, error?.code) ? ` (${CONFIG_HINTS[error.code]})` : '';
  const http = stage === 'query' && Number.isInteger(error?.httpStatus) ? ` (HTTP ${error.httpStatus})` : '';
  return `Cannot read ${sourceOf(id)} at stage: ${stage}${detail}${http}. ${STAGE_HINTS(id)[stage] ?? READ_STAGES[stage]}`;
}

// D45: the shared sign-in control; the SDK is reached only through the shipped briefing bundle.
const signIn = async () => (await importVersioned('./briefing.mjs')).signIn();
const signInButton = onSignedIn => makeSignInButton(signIn, onSignedIn);

async function attachPlayground(host, entry, { collapsible = true, facts = null, binding = undefined } = {}) {
  if (!host || !entry) return null;
  let resolvedFacts = Array.isArray(facts) ? facts : [];
  let decisionRows = [];
  if (!lakeOn) {
    try {
      const [{ decisionSamples }, samplesMod] = await Promise.all([
        importVersioned('./decision-sample.mjs'),
        !facts && entry.id !== '01' ? importVersioned('./sample-data.mjs') : Promise.resolve(null),
      ]);
      decisionRows = decisionSamples?.[entry.id] ?? [];
      if (!facts && samplesMod?.default?.[entry.id]) {
        const { fields, rows } = samplesMod.default[entry.id];
        resolvedFacts = rows.map(r => Object.fromEntries(fields.map((f, i) => [f.name, r[i]])));
      }
    } catch {
      // Keep empty fallback rows if local sample read fails.
    }
  }
  if (!host.isConnected) return null;
  return mountAgentPlayground(host, entry, {
    collapsible,
    lakeOn,
    binding,
    facts: resolvedFacts,
    decisionRows,
    onAskLive: lakeOn
      ? q => askFabricIq(host, { id: entry.id, title: entry.title, question: q }, { slug: entry.slug })
      : undefined,
  });
}

async function showData(entry, panel) {
  disposeWorkflow?.();
  disposeWorkflow = undefined;
  disposeReplay?.();
  disposeReplay = undefined;
  disposeExploreTwin?.();
  disposeExploreTwin = undefined;
  panel.replaceChildren();
  const message = document.createElement('p');
  message.setAttribute('aria-live', 'polite');
  let reload = document.createElement('button');
  const twinSlot = document.createElement('div');
  const content = document.createElement('div');
  content.className = entry.rehearsal ? 'rehearsal' : 'studio';
  const connected = lakeOn && entry.id !== '01';
  const connectedStreamingTwin = connected && (entry.id === '04' || entry.id === '08' || entry.id === '09');
  message.textContent = connected ? 'Reading Fabric…' : 'Opening scenario…';
  reload.onclick = () => showData(entry,panel);
  panel.append(message, twinSlot, content);
  let phase = 'module';
  let notice;
  let externalReplayHost = null;
  try {
    const twinModPromise = !connectedStreamingTwin ? safeImport('./system-twins.mjs') : null;
    const rehearsalModPromise = entry.rehearsal ? safeImport('./rehearsal.mjs') : null;
    const ontologyModsPromise = !entry.rehearsal && entry.ontology
      ? Promise.all([safeImport('./studio.mjs'), safeImport('./ontology-graph.mjs')])
      : null;
    const wbModPromise = safeImport('./workflow-workbench.mjs');
    let facts;
    if (connected) {
      const {readLake} = await importVersioned('./briefing.mjs');
      if (!content.isConnected) return;
      phase = 'read';
      facts = await readLake(entry.id, {logisticsSql: entry.id === '05'});
      notice = facts.notice;
    } else if (entry.id !== '01') {
      const {default:samples} = await importVersioned('./sample-data.mjs');
      const {fields,rows} = samples[entry.id];
      facts = rows.map(row => Object.fromEntries(fields.map((f,i) => [f.name,row[i]])));
    }
    if (!content.isConnected) return;
    phase = 'render';
    if (!connectedStreamingTwin) {
      const {mountSystemTwin} = await unwrapImport(twinModPromise);
      if (!content.isConnected) return;
      const replayOn = !lakeOn && isStreamingExperience(entry.id);
      const exploreLink = routeView === 'explore';
      const twin = mountSystemTwin(twinSlot, entry.id, facts ?? [], {
        // Streaming twins have no live strip offline: the recorded replay strip below replaces it.
        suppressLiveStrip: replayOn,
        // 04, 08 and 09 have no deep-linkable levers, so their query is counted as ignored by the caller.
        ...(exploreLink && !['04', '08', '09'].includes(entry.id) ? { rawQuery: routeQuery, onIgnoredParams: reportIgnoredParams } : {}),
        onScenarioChange: scenarioWriter(entry, 'explore'),
      });
      disposeExploreTwin = twin;
      if (replayOn) {
        const host = document.createElement('div');
        // DESIGN §3: directly under the command deck where one exists (16, 18, 20); else below the twin.
        const deck = twinSlot.querySelector('.tw-command-deck');
        if (deck) {
          deck.after(host);
        } else {
          twinSlot.after(host);
          externalReplayHost = host;
        }
        const replay = mountOfflineReplay(host, {
          id: entry.id,
          connected: lakeOn,
          onWaveFrame: frame => twin.onReplayFrame?.(frame),
        });
        disposeReplay = () => { replay.dispose(); host.remove(); };
      }
    } else {
      twinSlot.remove();
    }
    let ogSection = null;
    if (entry.rehearsal) {
      const {mountRehearsal} = await unwrapImport(rehearsalModPromise);
      if (content.isConnected) mountRehearsal(content,entry.id,facts,connected);
    } else if (entry.ontology && panel.isConnected) {
      // The ontology graph now lives only in the workbench technical drawer.
      const [studioRes, ogRes] = await ontologyModsPromise;
      const {relationships} = await unwrapImport(studioRes);
      const {mountOntologyGraph} = await unwrapImport(ogRes);
      const ogHost = document.createElement('div');
      mountOntologyGraph(ogHost, {entry, facts, relGroups: relationships(entry.id, facts), connected});
      ogSection = ogHost.querySelector('section.og-section');
    }
    let pgHost = null;
    if (panel.isConnected) {
      pgHost = document.createElement('div');
      pgHost.className = 'explore-playground-host';
      panel.append(pgHost);
      attachPlayground(pgHost, entry, { collapsible: true, facts });
    }
    if (panel.isConnected) {
      const {mountWorkflowWorkbench} = await unwrapImport(wbModPromise);
      if (panel.isConnected) {
        const wb = mountWorkflowWorkbench(panel, {
          entry,
          twinSlot,
          replayHost: externalReplayHost,
          content,
          pgHost,
          ogSection,
          connectedStreamingTwin,
        });
        disposeWorkflow = () => wb?.dispose?.();
      }
    }
    if (!connected) return message.remove();
    message.textContent = entry.id === '05' ? `Fabric SQL · journeys · ${facts.length} rows${notice ? `. ${notice}` : ''}` :
      `F${entry.id}_Facts · ${entry.id} Measures Direct Lake     · ${facts.length} rows${notice ? `. ${notice}` : ''}`;
    reload.textContent = 'Refresh from Fabric';
    if (entry.id !== '02') {
      const history = document.createElement('section');
      history.className = 'history-panel';
      const load = document.createElement('button');
      load.textContent = 'Compare history and targets';
      load.onclick = async () => {
        load.disabled = true;
        load.textContent = 'Reading history…';
        try {
          const {mountHistory} = await importVersioned('./briefing.mjs');
          if (history.isConnected) await mountHistory(history, entry.id);
        } catch {
          load.disabled = false;
          load.textContent = `History unavailable. Check ${entry.id === '05' ? 'Fabric SQL' : 'model'} access and retry`;
          history.replaceChildren(load);
        }
      };
      history.append(load);
      panel.append(history);
    }
  } catch (error) {
    content.replaceChildren();
    message.textContent = connected ? readFailure(entry.id, phase, error) : 'Cannot load scenario. Retry or open Guide.';
    reload.textContent = 'Retry';
    if (connected && needsSignIn(error)) {
      message.textContent = `Sign in to Fabric to read ${sourceOf(entry.id)}.`;
      reload = signInButton(() => showData(entry, panel));
    }
  }
  message.className = 'row';
  message.append(reload);
}

function renderTourBar() {
  if (!activeTour || standalone) return '';
  return renderTourHud(activeTour, guidedTours);
}

function experience(entry, rawView) {
  main.dataset.id = entry.id;
  main.dataset.archetype = archetypeFor(entry.id);
  if (activeTour && !standalone) {
    const tour = guidedTours.find(t => t.id === activeTour.id);
    const matchedIdx = tour?.stops.findIndex(s => s.id === entry.id) ?? -1;
    if (matchedIdx >= 0 && matchedIdx !== activeTour.index) {
      activeTour = { id: activeTour.id, index: matchedIdx };
      syncTourStorage();
    }
  }
  const view = (rawView === 'ask' || rawView === 'connections') ? 'explore' : rawView;
  const [report, detail] = pageNames[entry.id];
  const industry = view === 'report' || view === 'detail' || view === 'board';
  const current = name => view === name ? 'aria-current="page"' : '';
  const stepperHtml = renderStepperRail(catalogue, entry, rawView, { standalone });
  main.innerHTML = `<nav class="row" aria-label="Experience">
    ${standalone ? `<a id="home-link" href="${galleryUrl}"${outside}>Back to gallery</a>` : '<a id="home-link" href="#/">Back to Home</a>'}
    <a id="explore-link" href="#/${entry.slug}/explore" ${current('explore')}>Explore</a>
    <a id="report-link" href="#/${entry.slug}/report" ${current('report')}>${report}</a>
    <a id="detail-link" href="#/${entry.slug}/detail" ${current('detail')}>${detail}</a>
    <a id="board-link" href="#/${entry.slug}/board" ${current('board')}>Board</a>
    <a id="guide-link" href="#/${entry.slug}/guide" ${current('guide')}>Guide</a>
  </nav>${renderTourBar()}<p class="notice deeplink-status" role="status" aria-live="polite" data-deeplink-status hidden></p>${industry ? '' : view === 'explore' ? `
  <div class="cover cover-compact">${renderExperienceHero(entry, 'explore', { reportLabel: report, detailLabel: detail, includeSurfaces: false, stepperHtml })}</div>` : `
  <div class="cover">
    ${panorama(entry, 'photo', true)}
    <div><h1>${entry.title}</h1><p>${entry.question}</p>
    <small>${entry.industry} · ${entry.persona}</small></div>
  </div>${stepperHtml}`}`;
  // Explore twins parse their own levers. Every other surface, and the twins without levers, accept none.
  const ownsLevers = view === 'explore' && rawView === 'explore' && !['04', '08', '09'].includes(entry.id) && !industry && !(financeOn && entry.id === '01');
  if (routeQuery !== undefined && !industry && !ownsLevers) {
    reportIgnoredParams(parseScenarioQuery(routeQuery, { surface: 'guide' }).ignoredCount);
  }
  let askNotice = null;
  if (rawView === 'ask' && !lakeOn) {
    askNotice = document.createElement('p');
    askNotice.className = 'notice ask-offline-notice';
    askNotice.setAttribute('role', 'status');
    askNotice.tabIndex = -1;
    askNotice.textContent = 'Ask Fabric IQ requires the connected Fabric edition. Exploring local synthetic scenario; open Guide for sample prompts.';
    main.append(askNotice);
  }
  const tools = lakeOn ? document.createElement('div') : null;
  if (tools && view === 'explore') main.append(tools);
  if (view === 'guide') {
    main.insertAdjacentHTML('beforeend', guide(entry));
    const guidePg = main.querySelector('[data-guide-playground-slot]');
    if (guidePg) attachPlayground(guidePg, entry, { collapsible: false });
  }
  let industryArea;
  if (industry) {
    industryArea = document.createElement('div');
    main.append(industryArea);
  }
  if (tools && view !== 'explore') main.append(tools);
  if (lakeOn) {
    Promise.all([importVersioned('./briefing.mjs'), import('./bindings.mjs')]).then(([sdk, {bindings, workspace}]) => {
      if (!tools.isConnected) return;
      const binding = bindings[entry.id];
      const desc = describeConnections(entry, workspace, binding, { lakeOn, financeOn });
      const dts = $('#connection-state').querySelectorAll('dt');
      const fields = $('#connection-state').querySelectorAll('dd');
      const syncDtBadge = (idx, val) => {
        const badge = dts[idx]?.querySelector?.('.conn-status-badge');
        if (!badge) return;
        const st = connectionChannelState(val);
        badge.className = `conn-status-badge is-${st.code}`;
        badge.textContent = st.label;
      };
      const copyButton = (label, copiedLabel, value, fallback = 'Clipboard unavailable') => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip';
        btn.textContent = label;
        btn.onclick = async () => {
          try {
            await navigator.clipboard.writeText(value);
            btn.textContent = copiedLabel;
          } catch {
            btn.textContent = fallback;
          }
        };
        return btn;
      };
      fields[0].textContent = desc.workspace;
      syncDtBadge(0, desc.workspace);
      if (workspace && binding?.report) {
        const pbi = document.createElement('a');
        pbi.href = `https://app.fabric.microsoft.com/groups/${workspace}/reports/${binding.report}`;
        pbi.target = '_blank';
        pbi.rel = 'noopener noreferrer';
        pbi.textContent = `Open ${entry.id} Power BI Report ↗`;
        fields[0].append(document.createElement('br'), pbi);
      }
      if (standaloneUrls?.[entry.id]) {
        const childLink = document.createElement('a');
        childLink.dataset.openStandalone = entry.id;
        childLink.href = `${standaloneUrls[entry.id]}#/${entry.slug}/${view}`;
        childLink.target = '_blank';
        childLink.rel = 'noopener noreferrer';
        childLink.textContent = `Open ${entry.id} standalone app ↗`;
        fields[0].append(document.createElement('br'), childLink);
      }
      fields[1].textContent = desc.analyst;
      syncDtBadge(1, desc.analyst);
      if (binding?.mcp) {
        fields[2].textContent = desc.agentMcp;
        syncDtBadge(2, desc.agentMcp);
        const btnWrap = document.createElement('div');
        btnWrap.className = 'chips conn-actions';
        btnWrap.append(
          copyButton('Copy MCP address', 'Copied', binding.mcp, 'Select and copy the address above'),
          copyButton('Copy VS Code mcp.json', 'Copied mcp.json', buildMcpJsonConfig(entry, binding.mcp)),
        );
        fields[2].append(btnWrap);
        fields[3].textContent = desc.studio;
        syncDtBadge(3, desc.studio);
        const studioActions = document.createElement('div');
        studioActions.className = 'chips conn-actions';
        studioActions.append(
          copyButton('Copy Studio config', 'Copied Studio config', buildStudioConnectorConfig(entry, workspace, binding)),
        );
        fields[3].append(studioActions);
      }
      fields[4].textContent = desc.ontologyMcp;
      syncDtBadge(4, desc.ontologyMcp);
      if (entry.ontology && binding?.ontology && binding?.ontologyMcp) {
        const ontActions = document.createElement('div');
        ontActions.className = 'chips conn-actions';
        ontActions.append(
          copyButton('Copy Ontology ID', 'Copied Ontology ID', binding.ontology),
          copyButton('Copy Ontology MCP', 'Copied Ontology MCP', binding.ontologyMcp, 'Select and copy the address above'),
          copyButton('Copy Ontology mcp.json', 'Copied Ontology mcp.json', buildOntologyMcpJsonConfig(entry, binding.ontologyMcp)),
        );
        fields[4].append(ontActions);
      }
      disposeConnected = sdk.mountConnected(tools, entry, binding, { askOnly: view !== 'explore', focusAsk: rawView === 'ask' });
      const connPg = $('#connection-state')?.querySelector?.('[data-conn-playground-slot]');
      if (connPg) attachPlayground(connPg, entry, { collapsible: true, binding });
    }).catch(() => {
      tools.textContent = 'Cannot load Fabric tools. Reload the gallery or check deployment bindings.';
    });
  }
  if (rawView === 'connections') {
    queueMicrotask(() => {
      try { settings.showModal(); } catch { settings.setAttribute('open', ''); }
      $('#connections')?.focus();
    });
  } else if (askNotice) {
    queueMicrotask(() => askNotice.focus());
  }
  queueMicrotask(() => applySvgScaleFloor(main));
  if (industry) return industryPage(entry, view, industryArea);
  if (view === 'guide') return;
  const addScenario = () => {
    const area = document.createElement('div');
    main.append(area);
    showData(entry,area);
  };
  if (financeOn && entry.id === '01') {
    const sample = document.createElement('button');
    sample.textContent = 'Open separate sample ledger';
    sample.onclick = () => {
      sample.remove();
      addScenario();
    };
    if (!lakeOn) main.append(sample);
    const panel = document.createElement('div');
    panel.className = 'rehearsal';
    panel.textContent = 'Opening the finance briefing…';
    const pgHost = document.createElement('div');
    pgHost.className = 'explore-playground-host';
    main.append(panel, pgHost);
    attachPlayground(pgHost, entry, { collapsible: true });
    importVersioned('./briefing.mjs').then(({ mountBriefing }) => {
      if (panel.isConnected) briefing = mountBriefing(panel);
    }).catch(() => {
      console.error('Could not open the finance briefing');
      panel.textContent = 'Finance briefing unavailable. Reload the page or open Guide for the walkthrough.';
    });
    return;
  }
  addScenario();
}

function saveVisit(control) {
  visit.position = { y: scrollY, id: control?.id };
  if ($('#cards')) {
    visit.home = {
      ...visit.position, search, activeLens,
      indices: [...selected].map(choice => choices.indexOf(choice)),
    };
  }
}

function startVisit(hash) {
  const state = { session: performance.timeOrigin, index: visits.length };
  if (hash) history.pushState(state, '', hash);
  else history.replaceState(state, '');
  visit = { home: visit?.home };
  visits.push(visit);
}

function route() {
  const found = resolveRoute(catalogue, location.hash);
  if (standalone) {
    if (found.view === 'home') {
      // Replace, so Back never returns to an empty root.
      history.replaceState(history.state, '', `#/${child.slug}/explore`);
      return { view: 'explore', entry: child };
    }
    // Reject another app's route rather than show a different dataset.
    return found.entry && found.entry !== child ? { view: 'not-found' } : found;
  }
  return bases && found.entry && !bases[found.entry.id] ? { view: 'not-found' } : found;
}

function render() {
  const { view, entry, query } = route();
  // Old gallery hashes keep their view in the matching child app.
  if (bases && entry) return location.replace(`${bases[entry.id]}${location.hash}`);
  settings.close();
  switcherInvoker = undefined;
  quickSwitcher.close();
  routeQuery = query;
  routeView = view;
  disposeBriefing();
  delete main.dataset.id;
  delete main.dataset.archetype;
  const position = visit.position ?? (view === 'home' ? visit.home : undefined);
  document.title = `${entry ? `${entry.title} · ${{ guide: 'Guide', report: 'Report', detail: 'Detail', board: 'Board', ask: 'Ask', connections: 'Connections' }[view] ?? 'Explore'}` :
    view === 'home' ? 'Home' : 'Page unavailable'} | Fabric App Demos`;
  const finance = financeOn && entry?.id === '01';
  const initialConn = describeConnections(entry, undefined, undefined, { lakeOn, financeOn });
  const connTerm = (name, val) => {
    const st = connectionChannelState(val);
    return `<dt class="conn-dt"><span>${name}</span><span class="conn-status-badge is-${st.code}">${st.label}</span></dt>`;
  };
  $('#connection-state').innerHTML = bases ? '<p>Open an app to see its connections.</p>' : `
    <p>${entry?.title ?? (financeOn ? 'Gallery' : 'Local preview')}</p>
    <dl>${connTerm('Workspace and items', initialConn.workspace)}<dd>${initialConn.workspace}</dd>
    ${connTerm('Analyst', initialConn.analyst)}<dd>${initialConn.analyst}</dd>
    ${connTerm('Agent MCP', initialConn.agentMcp)}<dd>${initialConn.agentMcp}</dd>
    ${connTerm('Studio', initialConn.studio)}<dd>${initialConn.studio}</dd>
    ${connTerm('Ontology MCP', initialConn.ontologyMcp)}<dd>${initialConn.ontologyMcp}</dd></dl>
    <p>${lakeOn ? 'Direct Lake and Fabric IQ use your Fabric sign-in. Agent MCP and Ontology MCP require a compatible signed-in client.' : finance ? 'Only the finance close read uses Fabric, after sign-in. Other channels have no verified bindings. Copy and export are unavailable.' :
      'No verified bindings or permissions. Ask the operator for an authorised connected session. Copy and export are unavailable.'}</p>
    ${entry ? '<div data-conn-playground-slot></div>' : ''}`;
  if (!bases && entry && !lakeOn) {
    const connPg = $('#connection-state')?.querySelector?.('[data-conn-playground-slot]');
    if (connPg) attachPlayground(connPg, entry, { collapsible: true });
  }
  if (entry) experience(entry, view);
  else if (view === 'home') {
    search = visit.home?.search ?? '';
    activeLens = visit.home?.activeLens ?? 'all';
    selected.clear();
    for (const index of visit.home?.indices ?? []) selected.add(choices[index]);
    home();
  }
  else main.innerHTML = standalone ?
    `<h1>Page unavailable</h1><nav class="row" aria-label="Experience">
    <a id="home-link" href="${galleryUrl}"${outside}>Back to gallery</a>
    <a id="explore-link" href="#/${child.slug}/explore">Open ${child.title}</a></nav>` :
    '<h1>Page unavailable</h1><a href="#/">Back to Home</a>';
  const target = position?.id && document.getElementById(position.id);
  (target || (position && $('#count')) || main).focus({ preventScroll: true });
  scrollTo(0, position?.y ?? 0);
}

function closeFacet(restore = false) {
  const facet = $('.filters details[open]');
  if (!facet) return;
  facet.open = false;
  if (restore) facet.querySelector('summary').focus();
}

// D76a Quick Switcher: Ctrl/Cmd+K or the header button opens a combobox over the catalogue and surfaces.
const switcherInput = $('#qs-input');
const switcherList = $('#qs-listbox');
const switcherEmpty = $('#qs-empty');
let switcherInvoker;
let switcherActive = 0;
if (standalone) $('#switcher-btn').hidden = true; // A standalone child serves one experience; there is nothing to jump to.
else if (/Mac|iPhone|iPad/.test(navigator.platform ?? '')) $('.qs-kbd').textContent = '⌘ K';

const switcherOptions = () => [...switcherList.querySelectorAll('.qs-option')];

function switcherSelect(index) {
  const options = switcherOptions();
  if (!options.length) {
    switcherActive = 0;
    switcherInput.removeAttribute('aria-activedescendant');
    return;
  }
  switcherActive = (index + options.length) % options.length;
  options.forEach((option, i) => {
    option.setAttribute('aria-selected', String(i === switcherActive));
    option.classList.toggle('is-active', i === switcherActive);
  });
  switcherInput.setAttribute('aria-activedescendant', options[switcherActive].id);
  options[switcherActive].scrollIntoView?.({ block: 'nearest' });
}

function switcherPaint() {
  const { entry } = resolveRoute(catalogue, location.hash);
  const result = rankSwitcherItems(catalogue, switcherInput.value, { standalone, currentEntry: entry });
  const span = (className, text) => Object.assign(document.createElement('span'), { className, textContent: text });
  const nodes = [];
  let group;
  let groupWrap;
  let groupIdx = 0;
  result.items.forEach((item, i) => {
    if (item.group !== group) {
      group = item.group;
      const labelId = `qs-grp-${groupIdx++}`;
      const label = document.createElement('div');
      label.id = labelId;
      label.className = 'qs-group-label';
      label.setAttribute('role', 'presentation');
      label.textContent = group;
      groupWrap = document.createElement('div');
      groupWrap.setAttribute('role', 'group');
      groupWrap.setAttribute('aria-labelledby', labelId);
      groupWrap.append(label);
      nodes.push(groupWrap);
    }
    const option = document.createElement('div');
    option.id = `qs-opt-${i}`;
    option.className = 'qs-option';
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    option.dataset.href = item.href;
    option.append(span('qs-opt-id', item.entry && !item.surface ? item.entry.id : ''), span('qs-opt-title', item.label), span('qs-opt-meta', item.subtitle));
    if (item.badges.length) option.append(span('qs-opt-badges', item.badges.join(' · ')));
    groupWrap.append(option);
  });
  switcherList.replaceChildren(...nodes);
  // textContent only: the query text is untrusted and never becomes markup.
  if (switcherEmpty.textContent !== result.emptyMessage) {
    switcherEmpty.textContent = result.emptyMessage;
  }
  switcherEmpty.hidden = !result.emptyMessage;
  switcherSelect(0);
}

function openSwitcher() {
  if (standalone) return;
  if (!quickSwitcher.open) {
    switcherInvoker = document.activeElement;
    try { quickSwitcher.showModal(); } catch { quickSwitcher.setAttribute('open', ''); }
  }
  switcherInput.value = '';
  switcherPaint();
  switcherInput.focus();
}

function chooseSwitcher(option) {
  const hash = option?.dataset.href;
  if (!hash) return;
  if (hash === location.hash && hash !== '#/') {
    quickSwitcher.close();
    return;
  }
  // The destination page takes focus, so the invoker must not.
  switcherInvoker = undefined;
  quickSwitcher.close();
  saveVisit(undefined);
  visits.length = visits.indexOf(visit) + 1;
  startVisit(hash);
  render();
}

$('#switcher-btn').onclick = openSwitcher;
$('#qs-close').onclick = () => quickSwitcher.close();
quickSwitcher.addEventListener('close', () => switcherInvoker?.focus?.());
quickSwitcher.addEventListener('click', event => {
  if (event.target === quickSwitcher) quickSwitcher.close();
  const option = event.target.closest?.('.qs-option');
  if (option) chooseSwitcher(option);
});
switcherInput.addEventListener('input', switcherPaint);
switcherInput.addEventListener('keydown', event => {
  if (event.key === 'ArrowDown') switcherSelect(switcherActive + 1);
  else if (event.key === 'ArrowUp') switcherSelect(switcherActive - 1);
  else if (event.key === 'Enter') chooseSwitcher(switcherOptions()[switcherActive]);
  else return;
  event.preventDefault();
});

document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openSwitcher();
    return;
  }
  if (event.key === 'Escape') closeFacet(true);
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const tag = document.activeElement?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      const box = $('#search');
      if (box) {
        event.preventDefault();
        box.focus();
      }
    }
  }
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('.filters details[open]')) closeFacet();
});
document.addEventListener('click', event => {
  const target = event.target;
  if (!target.closest('.filters details')) closeFacet();
  if (target.matches('[data-visual-mode]')) {
    const rawMode = target.dataset.visualMode;
    const nextMode = rawMode === 'photo' || rawMode === 'matrix' ? rawMode : 'blueprint';
    if (nextMode !== homeVisualMode) {
      homeVisualMode = nextMode;
      for (const btn of main.querySelectorAll('[data-visual-mode]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.visualMode === homeVisualMode));
      }
      results();
    }
    return;
  }
  const tourStartBtn = target.closest?.('[data-tour-start]');
  if (tourStartBtn && !standalone) {
    const tour = guidedTours.find(t => t.id === tourStartBtn.dataset.tourStart);
    const first = tour?.stops[0];
    const stopEntry = first && catalogue.find(e => e.id === first.id);
    if (tour && stopEntry) {
      activeTour = { id: tour.id, index: 0 };
      syncTourStorage();
      const dest = `${bases?.[stopEntry.id] ?? ''}#/${stopEntry.slug}/${first.surface}`;
      if (bases?.[stopEntry.id]) { location.assign(dest); return; }
      saveVisit(tourStartBtn);
      visits.length = visits.indexOf(visit) + 1;
      startVisit(dest);
      render();
    }
    return;
  }
  const tourJumpBtn = target.closest?.('[data-tour-jump]');
  if (tourJumpBtn && activeTour) {
    const tour = guidedTours.find(t => t.id === activeTour.id);
    const jumpIdx = Number(tourJumpBtn.dataset.tourJump);
    const stop = tour?.stops[jumpIdx];
    const stopEntry = stop && catalogue.find(e => e.id === stop.id);
    if (tour && stopEntry) {
      activeTour = { id: tour.id, index: jumpIdx };
      syncTourStorage();
      const dest = `${bases?.[stopEntry.id] ?? ''}#/${stopEntry.slug}/${stop.surface}`;
      if (bases?.[stopEntry.id]) { location.assign(dest); return; }
      saveVisit(undefined);
      visits.length = visits.indexOf(visit) + 1;
      startVisit(dest);
      render();
    }
    return;
  }
  const tourStepBtn = target.closest?.('[data-tour-step]');
  if (tourStepBtn && activeTour) {
    const tour = guidedTours.find(t => t.id === activeTour.id);
    const nextIdx = activeTour.index + Number(tourStepBtn.dataset.tourStep);
    const stop = tour?.stops[nextIdx];
    const stopEntry = stop && catalogue.find(e => e.id === stop.id);
    if (tour && stopEntry) {
      activeTour = { id: tour.id, index: nextIdx };
      syncTourStorage();
      const dest = `${bases?.[stopEntry.id] ?? ''}#/${stopEntry.slug}/${stop.surface}`;
      if (bases?.[stopEntry.id]) { location.assign(dest); return; }
      saveVisit(undefined);
      visits.length = visits.indexOf(visit) + 1;
      startVisit(dest);
      render();
    }
    return;
  }
  if (target.closest?.('[data-tour-exit]')) {
    activeTour = null;
    syncTourStorage();
    main.querySelector('[data-tour-bar]')?.remove();
    return;
  }
  if (target.matches('[data-lens]')) {
    activeLens = target.dataset.lens || 'all';
    results();
    $('#count').focus();
    return;
  }
  if (target.matches('[data-clear]')) {
    search = $('#search').value = '';
    activeLens = 'all';
    selected.clear();
    results();
    $('#search').focus();
  }
  if (target.matches('[data-guide-ask]')) {
    const { entry } = route();
    const qText = entry?.guide?.questions?.[Number(target.dataset.guideAsk)];
    if (qText) {
      const slot = target.closest('section') ?? main;
      askFabricIq(slot, { id: entry.id, title: entry.title, question: qText }, { slug: entry.slug });
    }
    return;
  }
  if (target.matches('[data-copy-prompt]')) {
    const { entry } = route();
    const qText = entry?.guide?.questions?.[Number(target.dataset.copyPrompt)];
    if (qText) {
      navigator.clipboard?.writeText?.(qText).then(() => { target.textContent = 'Copied'; }).catch(() => {});
    }
    return;
  }
  if (target.matches('[data-choice]')) {
    const choice = choices[target.dataset.choice];
    if (selected.has(choice)) selected.delete(choice);
    else selected.add(choice);
    results();
    if (target.tagName === 'BUTTON') $('#count').focus();
  }
  if (target.matches('[data-connections]')) {
    settings.showModal();
    $('#connections').focus();
  }
  const link = target.closest('a');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (link.origin !== location.origin) return; // External links navigate natively.
  event.preventDefault();
  if (link.hash === '#main') return main.focus();
  if (link.hash === location.hash && link.hash !== '#/') return;
  saveVisit(link);
  visits.length = visits.indexOf(visit) + 1;
  startVisit(link.hash);
  render();
});

history.scrollRestoration = 'manual';
window.onpopstate = event => {
  saveVisit(document.activeElement);
  const destination = event.state?.session === performance.timeOrigin && visits[event.state.index];
  if (destination) visit = destination;
  else startVisit();
  render();
};
startVisit();
render();

if (
  'serviceWorker' in navigator
  && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')
) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let swReloaded = false;
  let activeReg = null;
  const reloadForUpdatedSw = cacheName => {
    if (!hadController || swReloaded) return;
    if (assetVersion && typeof cacheName === 'string' && cacheName === `fabric-demos-static-${assetVersion}`) return;
    swReloaded = true;
    try {
      const guardKey = `fabric-demos-sw-reload:${cacheName || assetVersion || 'next'}`;
      if (globalThis.sessionStorage?.getItem?.(guardKey) === '1') return;
      globalThis.sessionStorage?.setItem?.(guardKey, '1');
    } catch {
      // Ignore restricted storage contexts.
    }
    location.reload();
  };
  navigator.serviceWorker.addEventListener?.('message', event => {
    if (event.data?.type === 'SW_ACTIVE') reloadForUpdatedSw(event.data.cacheName);
  });
  navigator.serviceWorker.addEventListener?.('controllerchange', () => {
    if (!hadController || swReloaded) return;
    if (navigator.serviceWorker.controller?.postMessage) {
      navigator.serviceWorker.controller.postMessage({ type: 'GET_SW_VERSION' });
    } else {
      reloadForUpdatedSw('');
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') activeReg?.update?.().catch(() => {});
  });
  const warmIdleAssets = worker => {
    if (!worker) return;
    const loadedStatic = (performance.getEntriesByType?.('resource') ?? [])
      .map(entry => entry.name)
      .filter(href => typeof href === 'string' && href.startsWith(location.origin) && /\.(?:mjs|css|webp|svg)(?:\?v=[a-z0-9._-]+)?$/i.test(href));
    const demoModules = bases ? [] : [
      './system-twins.mjs',
      './workflow-workbench.mjs',
      './industry.mjs',
      './rehearsal.mjs',
      './studio.mjs',
      './ontology-graph.mjs',
      ...(financeOn ? ['./briefing.mjs'] : []),
    ].map(versionedSpec);
    const coverPhotos = standalone
      ? [`./photos/${standalone}.webp`]
      : catalogue.map(item => `./photos/${item.id}.webp`);
    const urls = [...new Set(['./favicon.svg', ...loadedStatic, ...demoModules, ...coverPhotos])];
    worker.postMessage({ type: 'WARM_STATIC', urls });
  };
  const schedule = typeof requestIdleCallback === 'function'
    ? fn => requestIdleCallback(fn, { timeout: 2500 })
    : fn => setTimeout(fn, 900);
  schedule(() => {
    navigator.serviceWorker.register('./sw.mjs', { updateViaCache: 'none' }).then(reg => {
      activeReg = reg;
      reg.update?.().catch(() => {});
      const worker = reg.active || reg.waiting || reg.installing;
      if (reg.active) warmIdleAssets(reg.active);
      else worker?.addEventListener?.('statechange', () => {
        if (worker.state === 'activated') warmIdleAssets(worker);
      });
    }).catch(() => {
      // Ignore environments where Service Workers are disabled or intercepted.
    });
  });
}
