import { scenario } from './scenarios.mjs';
import { esc, renderChart, renderInsight } from './insights.mjs';

const reduced = () => document.documentElement.classList.contains('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;

const links = {
  '03': ['Line', 'Event', r => `${r.Event} · ${r.Kind} · ${r.StartMinute} to ${r.EndMinute} min`],
  '05': ['Destination', 'Shipment', r => `${r.Shipment} · from ${r.Origin} · ETA ${r.EstimateHours == null ? 'unknown' : `${r.EstimateHours} h`}`],
  '07': ['Version', 'Deployment results', r => `${r.Grade} · reference ${r.ReferencePercent}% · observed ${r.ObservedPercent}%`],
  '08': ['Depot', 'Vehicle', r => `${r.Vehicle} · ${r.Hour}:00 · ${r.State} · ${r.Charge}%`],
  '09': ['Floor', 'Room and meter', r => `${r.Room} · ${r.Meter} · ${r.Hour}:00 · ${r.Occupancy} · ${r.EnergyKWh} kWh`],
  '11': ['Item', 'Supply', r => `Day ${r.Day} · scheduled ${r.Scheduled} · demand ${r.Demand}`],
  '13': ['Service', 'Notice evidence', r => `${r.Cut} · ${r.Status} · ${r.Evidence}`],
};

export function relationships(id, facts) {
  const [key, target, describe] = links[id];
  const groups = Map.groupBy(facts, row => row[key]);
  return [...groups].map(([value, rows]) => ({
    source: `${key} · ${value}`, target, evidence: rows.map(describe),
  }));
}

function mountRelationships(root, id, facts) {
  const groups = relationships(id, facts);
  const panel = document.createElement('details');
  panel.innerHTML = `<summary>Explore relationships · full model snapshot</summary>
    <div class="control-strip"><label>Source<select>${groups.map(g => `<option>${esc(g.source)}</option>`).join('')}</select></label></div>
    <div class="evidence" aria-live="polite"></div>`;
  const picker = panel.querySelector('select');
  picker.onchange = () => {
    const group = groups[picker.selectedIndex];
    panel.querySelector('.evidence').innerHTML = `<h3>${esc(group.source)} → ${esc(group.target)}</h3>
      <ul>${group.evidence.map(text => `<li>${esc(text)}</li>`).join('')}</ul>`;
  };
  picker.onchange();
  root.append(panel);
}

export function mountStudio(root, entry, facts, connected) {
  const [calculate,...fields] = scenario(entry.id, facts);
  const values = fields.map(f => f.initial);
  let selected = 0;
  let picked = -1;
  let rotation = 0;
  let playing = false;
  let data;
  let extra;
  root.innerHTML = `<div class="control-strip">${fields.map(({name,options},i) => `<label>${esc(name)}
    <select>${options.map((option,j) => `<option ${values[i] === j ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select></label>`).join('')}
    <button data-reset>Reset</button><small>Synthetic · ${entry.stream ? 'replay, not live' : connected ? 'Direct Lake' : 'scenario V1'}</small></div>
    <div class="figures"></div><div class="desk"><section class="scene"><div class="row"><h2></h2>
    ${entry.id === '05' ? '<button data-spin>Rotate</button>' : ''}</div><div class="plot"></div>
    <div class="insight" hidden><div class="insight-plot plot"></div>
    <div class="insight-list"></div></div></section>
    <section class="register"><h3>Inspect evidence</h3><div class="records"></div>
    <div class="evidence" aria-live="polite"></div></section></div>
    <details><summary>Presenter notes</summary><p></p><p></p></details>`;
  const get = selector => root.querySelector(selector);
  const inputs = [...root.querySelectorAll('select')];
  const spin = get('[data-spin]');
  get('details p').textContent = entry.guide.decision;
  get('details p:last-child').textContent = entry.guide.terms;
  const plot = get('.plot');
  function draw(fresh = false) {
    plot.classList.toggle('fresh', fresh);
    plot.innerHTML = renderChart(data, selected, rotation);
  }
  function evidence(r) {
    get('.evidence').innerHTML = `<h3>${esc(r.name)} · ${esc(r.display)}</h3><p>${esc(r.detail)}</p>`;
  }
  // The drill panel is bound to the selected record (or to the whole view). Only the svg is redrawn
  // on a pick, so keyboard focus stays on the list button.
  function drawInsight(fresh = false) {
    const panel = get('.insight');
    extra = data.insight ?? data.rows[selected]?.insight;
    panel.hidden = !extra;
    if (!extra) return;
    panel.classList.toggle('fresh', fresh);
    get('.insight-plot').innerHTML = renderInsight(extra, picked);
    get('.insight-list').innerHTML = (extra.rows ?? []).map((r,i) =>
      `<button data-point="${i}" aria-pressed="${i === picked}"><span>${esc(r.name)}</span><b>${esc(r.display)}</b></button>`).join('');
  }
  function inspect(index, fresh = false) {
    selected = index;
    picked = -1;
    if (spin) {
      playing = false;
      spin.textContent = 'Rotate';
      rotation = 30 - (data.rows[index].from[0] + data.rows[index].to[0])/2;
    }
    draw(fresh);
    drawInsight(fresh);
    [...get('.records').children].forEach((button,i) => button.setAttribute('aria-pressed',i === selected));
    evidence(data.rows[selected]);
  }
  function pick(index) {
    picked = index;
    get('.insight-plot').innerHTML = renderInsight(extra, picked);
    [...get('.insight-list').children].forEach((button,i) => button.setAttribute('aria-pressed',i === picked));
    evidence(extra.rows[picked]);
  }
  function refresh() {
    data = calculate(values);
    get('h2').textContent = data.title;
    get('.figures').innerHTML = data.metrics.map(([key,value]) => `<div><small>${esc(key)}</small><strong>${esc(value)}</strong></div>`).join('');
    get('.records').innerHTML = data.rows.map((r,i) => `<button data-point="${i}"><span>${i+1}. ${esc(r.name)}</span><b>${esc(r.display)}</b></button>`).join('');
    inspect(data.chart === 'trend' ? data.rows.length - 1 : Math.min(selected,data.rows.length-1), true);
  }
  root.onclick = event => {
    const point = event.target.closest('[data-point]');
    if (!point) return;
    const index = Number(point.dataset.point);
    if (point.closest('.insight')) pick(index);
    else inspect(index);
  };
  inputs.forEach((select,i) => {
    select.onchange = () => {
      values[i] = select.selectedIndex;
      refresh();
    };
  });
  get('[data-reset]').onclick = () => {
    inputs.forEach((input,i) => { input.selectedIndex = values[i] = fields[i].initial; });
    selected = 0;
    refresh();
  };
  if (spin) {
    let last = 0;
    function frame(time) {
      if (!playing || !root.isConnected) return;
      if (time-last >= 50) {
        rotation += (time-last)/250;
        last = time;
        draw();
      }
      requestAnimationFrame(frame);
    }
    spin.onclick = () => {
      if (reduced()) {
        playing = false;
        spin.textContent = 'Rotate';
        rotation += 20;
        draw();
        return;
      }
      playing = !playing;
      spin.textContent = playing ? 'Pause' : 'Rotate';
      last = performance.now();
      if (playing) requestAnimationFrame(frame);
    };
  }
  refresh();
  if (connected && entry.ontology) mountRelationships(root, entry.id, facts);
}
