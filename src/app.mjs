import { catalogue } from './catalogue.mjs';
import { facets, filterCatalogue, labels, pageNames, resolveRoute, searchLimit } from './shell.mjs';
import { art } from './art.mjs';

const $ = selector => document.querySelector(selector);
const main = $('main');
const financeOn = document.documentElement.dataset.finance === 'on';
const lakeOn = document.documentElement.dataset.lakes === 'on';
const settings = $('dialog');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const choices = Object.entries(facets).flatMap(([key, name]) =>
  [...new Set(catalogue.flatMap(entry => labels(entry, key)))].sort()
    .map(value => ({ key, name, value })));
const selected = new Set();
let search = '';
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
appearance();
if (financeOn) $('.notice').textContent = lakeOn ? 'Synthetic data · Fabric Direct Lake' : 'Synthetic demos · Finance connected via Fabric sign-in';

function chip(choice, remove = false) {
  const pressed = selected.has(choice);
  const label = `${choice.name}: ${choice.value}`;
  return `<button class="chip" data-choice="${choices.indexOf(choice)}"
    aria-label="${remove ? 'Remove ' : ''}${label}" ${remove ? '' : `aria-pressed="${pressed}"`}>
    ${choice.value}${remove ? ' ×' : ''}
  </button>`;
}

function panorama(entry) {
  return `<div class="photo"><img src="./photos/${entry.id}.webp" alt=""><span>${entry.id}</span></div>`;
}

function card(entry) {
  const tags = choices.filter(choice => labels(entry, choice.key).includes(choice.value));
  const primary = choice => choice.key === 'industry' || choice.key === 'persona';
  return `<article data-id="${entry.id}" aria-labelledby="title-${entry.id}">
    ${panorama(entry)}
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
        <small>${lakeOn ? `Direct Lake · ${['04','08','09'].includes(entry.id) ? 'Telemetry' : entry.rehearsal ? 'Demo workflow' : 'Explore'}` : entry.rehearsal ? 'Workflow rehearsal' : financeOn && entry.id === '01' ? 'Finance close · Fabric sign-in' : entry.stream ? 'Signal replay' : 'Interactive scenario'}</small>
        <div class="row">
          <a id="open-${entry.id}" class="primary" href="#/${entry.slug}/explore" aria-label="Open ${entry.title}">Open</a>
          <a id="guide-${entry.id}" href="#/${entry.slug}/guide" aria-label="Guide for ${entry.title}">Guide</a>
        </div>
      </div>
    </div>
  </article>`;
}

function results() {
  const options = { search };
  for (const choice of selected) (options[choice.key] ??= []).push(choice.value);
  const matches = filterCatalogue(catalogue, options);
  const active = Boolean(search.trim() || selected.size);
  $('#clear').hidden = !active;
  $('#applied').innerHTML = [...selected].map(choice => chip(choice, true)).join('');
  $('#count').textContent = `${matches.length} ${matches.length === 1 ? 'result' : 'results'}`;
  $('#cards').classList.toggle('full', !active);
  $('#cards').innerHTML = matches.length ? matches.map(card).join('') :
    '<div class="empty"><h3>No matching experiences</h3><button data-clear>Clear filters</button></div>';
  for (const input of main.querySelectorAll('input[data-choice]')) {
    input.checked = selected.has(choices[input.dataset.choice]);
  }
}

function home() {
  main.innerHTML = `<div class="hero row">
    <h1>What would you like to explore?</h1>
    <input id="search" type="search" placeholder="Search experiences" aria-label="Search experiences" maxlength="${searchLimit}">
  </div>
  <div class="filters row" role="group" aria-label="Filters">
    ${Object.entries(facets).map(([key, name]) => `
      <details name="facet">
        <summary>${name}</summary>
        <div class="options" role="group" aria-label="${name}">
          ${choices.map((choice, index) => choice.key === key ?
            `<label><input type="checkbox" data-choice="${index}">${choice.value}</label>` : '').join('')}
        </div>
      </details>`).join('')}
    <h2 id="count" tabindex="-1" aria-live="polite" aria-atomic="true"></h2>
    <button id="clear" data-clear>Clear filters</button>
  </div>
  <div id="applied" class="chips"></div>
  <section id="cards" aria-label="Experiences"></section>`;
  $('#search').value = search;
  $('#search').oninput = event => {
    search = event.target.value;
    results();
  };
  results();
}

function guide(entry) {
  const { decision, steps, components, challenge, terms, questions } = entry.guide;
  return `<div class="reader">
    <section><h2>Decision</h2><p>${decision}</p></section>
    <section><h2>Try it</h2>
      <p class="hint">${lakeOn ? 'Explore reads synthetic Fabric data. Local actions do not change the model. Ask uses Fabric IQ. For the separate Analyst, open Connections.' : entry.rehearsal ? 'Fixed fictional example. Roles are simulated. Fabric and Ask are not connected.' : financeOn && entry.id === '01' ? 'Presenter walkthrough. Explore reads the signed monthly close from Fabric after sign-in. Ask and agent are not connected.' : 'Explore uses a synthetic scenario. The connected walkthrough below also describes planned capabilities.'}</p>
      <ol>${steps.map(step => `<li>${step}</li>`).join('')}</ol>
      <aside><h3>Challenge</h3>${challenge}</aside>
    </section>
    <section><h2>Under the surface</h2>
      ${art(entry)}
      <p>Seed creates repeatable synthetic records. Facts stores the rows. Measures defines the totals and filters.
      ${lakeOn && ['04','08','09'].includes(entry.id) ? 'Start telemetry runs this demo’s Spark notebook for ten waves. The live panel reads Eventhouse results separately from the model snapshot.' : ''}</p>
      <p>${components}</p>
      <p>In a connected session, select a number to check its definition and source. Run, seed version, source cutoff and definition version are unavailable here.</p>
      <button data-connections>Connections</button>
    </section>
    <section><h2>Ask and connect</h2>
      <p>${entry.id} Analyst is scoped to ${entry.title}.
      Agent MCP lets a compatible signed-in client ask it directly. Copying an address does not grant access.</p>
      <p>${entry.ontology ? 'Context relates the objects. Ontology MCP explores links, not the agent’s answers.' : 'Relationships are defined in Measures. No separate ontology is needed.'}</p>
      <h3>Example questions</h3><ul>${questions.map(question => `<li>${question}</li>`).join('')}</ul>
    </section>
    <section><h2>Terms and limits</h2><p>${terms}</p>
      <p>If data stops, check the last source time, retry and ask the operator to check the run. Do not present old results as current.</p>
      <a href="#/${entry.slug}/explore">Return to Explore</a>
    </section>
  </div>`;
}

let briefing;
let disposeConnected;
let industryModel;
const disposeBriefing = () => {
  disposeConnected?.();
  disposeConnected = undefined;
  industryModel?.dispose?.();
  industryModel = undefined;
  briefing?.dispose();
  briefing = undefined;
};

// Report and Detail pages. Fabric builds read the existing models only and never fall back to samples.
// The local edition imports the packaged sample scenarios and says so on the page.
async function industryPage(entry, view) {
  const area = document.createElement('div');
  const message = document.createElement('p');
  message.textContent = 'Opening the industry page…';
  area.append(message);
  main.append(area);
  try {
    const fabric = lakeOn || (financeOn && entry.id === '01');
    const model = fabric ? await (await import('./briefing.mjs')).readIndustry(entry.id, view)
      : await (await import('./industry-data.mjs')).localIndustry(entry.id);
    if (!area.isConnected) return model.dispose?.();
    industryModel = model;
    const { mountIndustry } = await import('./industry.mjs');
    if (area.isConnected) await mountIndustry(area, entry, view, model);
  } catch {
    if (!area.isConnected) return;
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

async function showData(entry, panel) {
  panel.replaceChildren();
  const message = document.createElement('p');
  const reload = document.createElement('button');
  const content = document.createElement('div');
  content.className = entry.rehearsal ? 'rehearsal' : 'studio';
  const connected = lakeOn && entry.id !== '01';
  message.textContent = connected ? 'Reading Fabric…' : 'Opening scenario…';
  reload.onclick = () => showData(entry,panel);
  panel.append(message, content);
  let phase = 'module';
  let notice;
  try {
    let facts;
    if (connected) {
      const {readLake} = await import('./briefing.mjs');
      if (!content.isConnected) return;
      phase = 'read';
      facts = await readLake(entry.id, {logisticsSql: entry.id === '05'});
      notice = facts.notice;
    } else if (entry.id !== '01') {
      const {default:samples} = await import('./sample-data.mjs');
      const {fields,rows} = samples[entry.id];
      facts = rows.map(row => Object.fromEntries(fields.map((f,i) => [f.name,row[i]])));
    }
    if (!content.isConnected) return;
    phase = 'render';
    if (entry.rehearsal) {
      const {mountRehearsal} = await import('./rehearsal.mjs');
      if (content.isConnected) mountRehearsal(content,entry.id,facts,connected);
    } else {
      const {mountStudio} = await import('./studio.mjs');
      if (content.isConnected) mountStudio(content,entry,facts,connected);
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
          const {mountHistory} = await import('./briefing.mjs');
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
  }
  message.className = 'row';
  message.append(reload);
}

function experience(entry, view) {
  main.dataset.id = entry.id;
  const [report, detail] = pageNames[entry.id];
  const industry = view === 'report' || view === 'detail';
  const current = name => view === name ? 'aria-current="page"' : '';
  main.innerHTML = `<nav class="row" aria-label="Experience">
    <a id="home-link" href="#/">Back to Home</a>
    <a id="explore-link" href="#/${entry.slug}/explore" ${current('explore')}>Explore</a>
    <a id="report-link" href="#/${entry.slug}/report" ${current('report')}>${report}</a>
    <a id="detail-link" href="#/${entry.slug}/detail" ${current('detail')}>${detail}</a>
    <a id="guide-link" href="#/${entry.slug}/guide" ${current('guide')}>Guide</a>
  </nav>${industry ? '' : `
  <div class="cover">
    ${panorama(entry)}
    <div><small>${entry.industry} · ${entry.persona}</small>
    <h1>${entry.title}</h1><p>${entry.question}</p></div>
  </div>`}`;
  if (view === 'guide') {
    main.insertAdjacentHTML('beforeend', guide(entry));
  }
  if (lakeOn) {
    const tools = document.createElement('div');
    main.append(tools);
    Promise.all([import('./briefing.mjs'), import('./bindings.mjs')]).then(([sdk, {bindings}]) => {
      if (!tools.isConnected) return;
      const binding = bindings[entry.id];
      const fields = $('#connection-state').querySelectorAll('dd');
      fields[0].textContent = entry.id === '05' ? SQL_SOURCE : `${entry.id} Measures Direct Lake · ${binding.model}`;
      fields[1].textContent = `${entry.id} Analyst · ${binding.mcp ? 'Published' : 'Draft'} · ${binding.agent}`;
      if (binding.mcp) {
        fields[2].textContent = binding.mcp;
        const copy = document.createElement('button');
        copy.textContent = 'Copy MCP address';
        copy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(binding.mcp);
            copy.textContent = 'Copied';
          } catch {
            copy.textContent = 'Select and copy the address above';
          }
        };
        fields[2].append(document.createElement('br'), copy);
      }
      if (view === 'explore') disposeConnected = sdk.mountConnected(tools, entry, binding);
    }).catch(() => {
      tools.textContent = 'Cannot load Fabric tools. Reload the gallery or check deployment bindings.';
    });
  }
  if (industry) return industryPage(entry, view);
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
    main.append(panel);
    import('./briefing.mjs').then(({ mountBriefing }) => {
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
      ...visit.position, search,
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

function render() {
  settings.close();
  disposeBriefing();
  delete main.dataset.id;
  const { view, entry } = resolveRoute(catalogue, location.hash);
  const position = visit.position ?? (view === 'home' ? visit.home : undefined);
  document.title = `${entry ? `${entry.title} · ${{ guide: 'Guide', report: 'Report', detail: 'Detail' }[view] ?? 'Explore'}` :
    view === 'home' ? 'Home' : 'Page unavailable'} | Fabric App Demos`;
  const finance = financeOn && entry?.id === '01';
  $('#connection-state').innerHTML = `
    <p>${entry?.title ?? (financeOn ? 'Gallery' : 'Local preview')}</p>
    <dl>${['Workspace and items', 'Analyst', 'Agent MCP', 'Studio', 'Ontology MCP'].map(channel =>
      `<dt>${channel}</dt><dd>${finance && channel === 'Workspace and items' ? 'Finance close read after Fabric sign-in' : lakeOn && entry && channel === 'Workspace and items' ? (entry.id === '05' ? 'Fabric SQL · journeys and history' : `F${entry.id}_Facts · ${entry.id} Measures Direct Lake`) :
        channel === 'Ontology MCP' && entry?.ontology === false ? 'Not applicable' : 'Unavailable'}</dd>`).join('')}</dl>
    <p>${lakeOn ? 'Direct Lake and Fabric IQ use your Fabric sign-in. Agent MCP requires a compatible signed-in client.' : finance ? 'Only the finance close read uses Fabric, after sign-in. Other channels have no verified bindings. Copy and export are unavailable.' :
      'No verified bindings or permissions. Ask the operator for an authorised connected session. Copy and export are unavailable.'}</p>`;
  if (entry) experience(entry, view);
  else if (view === 'home') {
    search = visit.home?.search ?? '';
    selected.clear();
    for (const index of visit.home?.indices ?? []) selected.add(choices[index]);
    home();
  }
  else main.innerHTML = '<h1>Page unavailable</h1><a href="#/">Back to Home</a>';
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

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeFacet(true);
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('.filters details[open]')) closeFacet();
});
document.addEventListener('click', event => {
  const target = event.target;
  if (!target.closest('.filters details')) closeFacet();
  if (target.matches('[data-clear]')) {
    search = $('#search').value = '';
    selected.clear();
    results();
    $('#search').focus();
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
