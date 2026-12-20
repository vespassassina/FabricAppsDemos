// Mounts one industry page. The controls stay in place while the finding, visual and evidence are redrawn,
// so keyboard focus survives a change. Data comes from the model passed in; nothing is substituted here.
import { esc } from './insights.mjs';
import { controlsFor, pages } from './industry-pages.mjs';
import { table } from './industry-visuals.mjs';

export async function mountIndustry(host, entry, view, model) {
  const spec = pages[entry.id][view];
  const controls = controlsFor(entry.id, view, model);
  // The last option is the default: periods end on the latest one.
  const state = controls.map(control => control.options.at(-1));
  const root = document.createElement('section');
  root.dataset.industryPage = view;
  root.className = 'industry';
  root.innerHTML = `<header><small>${esc(entry.industry)} · ${esc(entry.persona)} · ${view === 'report' ? 'Report' : 'Detail'}</small>
    <h1>${esc(entry.title)}</h1><p class="ip-view">${esc(spec.name)}</p></header>
    <h2 class="ip-ask">${esc(spec.ask)}</h2>
    <div class="ip-ctls">${controls.map((control, i) => `<div class="ip-ctl" role="group" aria-label="${esc(control.label)}">
      <span>${esc(control.label)}</span>${control.options.map(option =>
        `<button type="button" class="chip" data-control="${i}" data-option="${esc(option)}"></button>`).join('')}</div>`).join('')}</div>
    <div class="ip-out"></div>`;
  for (const button of root.querySelectorAll('button')) {
    button.textContent = button.dataset.option;
  }
  const out = root.querySelector('.ip-out');
  let latest = 0;
  const paint = async () => {
    const mine = ++latest;
    for (const button of root.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(state[button.dataset.control] === button.dataset.option));
    }
    let result;
    try {
      result = await spec.run(model, state);
    } catch {
      if (mine === latest) {
        out.innerHTML = `<p class="ip-hold" role="alert">This view could not be read from ${entry.id === '05' ? 'Fabric SQL' : 'the model'}. Check your Fabric sign-in and ${entry.id === '05' ? 'SQL' : 'model'} access, then choose it again.</p>`;
      }
      return;
    }
    if (mine !== latest) return;
    out.innerHTML = `<p class="ip-finding" role="status"><strong>${esc(result.finding)}</strong>
      <small>${esc(model.source)} · ${esc(result.period)}</small></p>
      <figure class="ip-fig">${result.svg}</figure>
      <div class="ip-scroll" role="region" tabindex="0" aria-label="Evidence table">${table(`${spec.name} · ${state.join(' · ')}`, result.head, result.rows)}</div>`;
  };
  await paint();
  root.onclick = event => {
    const button = event.target.closest('button[data-control]');
    if (!button) return;
    state[button.dataset.control] = button.dataset.option;
    paint();
  };
  host.replaceChildren(root);
}
