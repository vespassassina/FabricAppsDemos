import { scenario } from './scenarios.mjs';
import { esc, renderChart, renderInsight } from './insights.mjs';
import { applySvgScaleFloor, askFabricIq } from './cad3d.mjs';
import { mountOntologyGraph } from './ontology-graph.mjs';

const reduced = () => document.documentElement.classList.contains('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;

const links = {
  '03': ['Line', 'Event', r => `${r.Event} · ${r.Kind} · ${r.StartMinute} to ${r.EndMinute} min`],
  '05': ['Destination', 'Shipment', r => `${r.Shipment} · from ${r.Origin} · ETA ${r.EstimateHours == null ? 'unknown' : `${r.EstimateHours} h`}`],
  '07': ['Version', 'Deployment results', r => `${r.Grade} · reference ${r.ReferencePercent}% · observed ${r.ObservedPercent}%`],
  '08': ['Depot', 'Vehicle', r => `${r.Vehicle} · ${r.Hour}:00 · ${r.State} · ${r.Charge}%`],
  '09': ['Floor', 'Room and meter', r => `${r.Room} · ${r.Meter} · ${r.Hour}:00 · ${r.Occupancy} · ${r.EnergyKWh} kWh`],
  '11': ['Item', 'Supply', r => `Day ${r.Day} · scheduled ${r.Scheduled} · demand ${r.Demand}`],
  '13': ['Service', 'Notice evidence', r => `${r.Cut} · ${r.Status} · ${r.Evidence}`],
  '16': ['Bus', 'Feeder telemetry', r => `${r.Cut} · ${r.Feeder} · ${r.ActiveKW === null ? 'RTU silent (Unknown)' : `${(r.ActiveKW / 1000).toFixed(1)} MW / ${(r.ReactiveKVAR / 1000).toFixed(1)} MVAr`}`],
  '17': ['Lot', 'Custody leg', r => `${r.Leg} · ${r.CertValid ? `${r.HoursAt11C} h above 8 °C · min ${(r.MinDeciC / 10).toFixed(1)} °C` : 'NIST cert expired (Quarantined)'}`],
  '18': ['Span', 'gNodeB sector', r => `${r.Window} · ${r.Sector} · ${r.SinrDeciDB === null ? 'TWAMP silent (Unknown)' : `SINR ${(r.SinrDeciDB / 10).toFixed(1)} dB · span ${r.SpanUtil}%`}`],
  '19': ['Clause', 'Treaty layer', r => `${r.Occurrence} · ${r.Layer} · ${r.Status} · ceded ${(r.CededK / 1000).toFixed(2)} EUR m of net ${(r.NetSubjectK / 1000).toFixed(0)} EUR m`],
  '20': ['Turn', 'Turn task', r => `${r.Task} · ${r.Stand} · ${r.SlackMin === null ? 'GSE silent (Unknown)' : `${r.SlackMin} min slack`} · ${r.GseState}`],
  '21': ['Store', 'Inventory allocation', r => `${r.Move} · ${r.Style} · ${r.ExportableUnits === null ? 'RFID stale (Unknown)' : `${r.ExportableUnits}u exportable · ${r.NetMarginEur} EUR`}`],
  '22': ['Region', 'GPU pod', r => `${r.Policy} · ${r.Pod} · ${r.KvCachePct === null ? 'PDU silent (Unknown)' : `KV ${r.KvCachePct}% · ${r.PowerKW} kW · ${r.SpilloverEur} EUR/h`}`],
};

export function relationships(id, facts) {
  const [key, target, describe] = links[id];
  const groups = Map.groupBy(facts, row => row[key]);
  return [...groups].map(([value, rows]) => ({
    source: `${key} · ${value}`, target, evidence: rows.map(describe),
  }));
}

function mountRelationships(root, entry, facts, connected) {
  const groups = relationships(entry.id, facts);
  mountOntologyGraph(root, { entry, facts, relGroups: groups, connected });
}

const homeCamera = () => ({ yaw: -18, pitch: 18, zoom: 1 });
const clampPitch = pitch => Math.max(-80, Math.min(80, pitch));
const clampZoom = zoom => Math.max(0.8, Math.min(2, Math.round(zoom * 100) / 100));
const wrapYaw = yaw => ((((yaw + 180) % 360) + 360) % 360) - 180;

export function mountStudio(root, entry, facts, connected) {
  const [calculate,...fields] = scenario(entry.id, facts);
  const values = fields.map(f => f.initial);
  let selected = 0;
  let picked = -1;
  let globeCam = homeCamera();
  let globeDragged = false;
  let playing = false;
  let hold = false;
  let current;
  let briefOpen = false;
  let data;
  let extra;
  root.innerHTML = `<div class="control-strip">${fields.map(({name,options},i) => `<label>${esc(name)}
    <select>${options.map((option,j) => `<option ${values[i] === j ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select></label>`).join('')}
    <button data-reset>Reset</button><small>Synthetic · ${entry.stream ? 'replay, not live' : connected ? 'Direct Lake' : 'scenario V1'}</small></div>
    <div class="figures"></div><div class="desk"><section class="scene"><div class="row"><h2></h2>
    ${entry.id === '05' ? '<div class="globe-bar" role="toolbar" aria-label="3D globe camera controls"><output class="globe-readout" data-globe-readout aria-label="Globe camera"></output><button type="button" class="chip" data-spin>Rotate</button><button type="button" class="chip" data-globe-zoom="in" aria-label="Zoom in globe">+</button><button type="button" class="chip" data-globe-zoom="out" aria-label="Zoom out globe">−</button><button type="button" class="chip" data-globe-reset>Reset globe</button></div>' : ''}</div><div class="plot"></div>
    <div class="insight" hidden><div class="insight-plot plot"></div>
    <div class="insight-list"></div></div></section>
    <section class="register"><h3>Inspect evidence</h3><div class="records"></div>
    <div class="studio-actions" role="group" aria-label="Decision actions"><button type="button" class="chip" data-studio-ask>Ask Fabric IQ ↗</button><button type="button" class="chip" data-studio-brief aria-expanded="false">Decision Brief</button><small class="studio-status" role="status"></small></div>
    <div class="evidence" aria-live="polite"></div><div class="studio-brief"></div></section></div>
    <details><summary>Presenter notes</summary><p></p><p></p></details>`;
  const get = selector => root.querySelector(selector);
  const inputs = [...root.querySelectorAll('select')];
  const spin = get('[data-spin]');
  get('details p').textContent = entry.guide.decision;
  get('details p:last-child').textContent = entry.guide.terms;
  const plot = get('.plot');
  const readout = get('[data-globe-readout]');
  function draw(fresh = false) {
    plot.classList.toggle('fresh', fresh);
    plot.innerHTML = renderChart(data, selected, data.chart === 'globe' ? globeCam : 0);
    applySvgScaleFloor(plot);
    if (readout) readout.textContent = `Yaw ${Math.round(globeCam.yaw)}° · Pitch ${Math.round(globeCam.pitch)}° · Zoom ${globeCam.zoom.toFixed(2)}×`;
  }
  const status = get('.studio-status');
  const say = message => { status.textContent = message; };
  const selection = () => fields.map(({ name, options }, i) => `${name}: ${options[values[i]]}`);
  // Prefill only: askFabricIq dispatches `fabric-iq:prefill` on `document` and never submits the question.
  function ask() {
    if (!current) return;
    const question = `In ${entry.title}, what explains ${current.name} at ${current.display}? Selection: ${selection().join('; ')}. Do not treat unknown values as zero.`.slice(0, 500);
    askFabricIq(get('.register'), { id: entry.id, title: entry.title, question }, { statusEl: status, slug: entry.slug });
  }
  function briefLines() {
    const [metric, value] = data.metrics[0] ?? ['', ''];
    return [`Decision Brief · ${entry.id} ${entry.title}`, `Generated ${new Date().toISOString()}`,
      `Snapshot: ${connected ? 'Fabric Direct Lake' : 'Synthetic scenario V1'}${entry.stream ? ' · replay, not live' : ''}`,
      `Selection: ${selection().join(' · ') || 'none'}`, `Headline: ${metric} ${value}`,
      `Evidence: ${current.name} · ${current.display} · ${current.detail}`];
  }
  function drawBrief() {
    const card = get('.studio-brief');
    get('[data-studio-brief]').setAttribute('aria-expanded', briefOpen);
    if (!briefOpen || !current) {
      card.innerHTML = '';
      return;
    }
    const [title, ...rest] = briefLines();
    card.innerHTML = `<article class="studio-brief-card"><strong>${esc(title)}</strong><ul>${rest.map(l => `<li>${esc(l)}</li>`).join('')}</ul></article>`;
  }
  function brief() {
    briefOpen = !briefOpen;
    drawBrief();
    if (!briefOpen) return say('Decision Brief closed.');
    const copy = navigator.clipboard?.writeText?.(briefLines().join('\n'));
    if (copy) copy.then(() => say('Decision Brief copied to the clipboard.'), () => say('Decision Brief shown. Clipboard copy was blocked.'));
    else say('Decision Brief shown.');
  }
  get('[data-studio-ask]').onclick = ask;
  get('[data-studio-brief]').onclick = brief;
  function evidence(r) {
    current = r;
    get('.evidence').innerHTML = `<h3>${esc(r.name)} · ${esc(r.display)}</h3><p>${esc(r.detail)}</p>`;
    drawBrief();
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
    applySvgScaleFloor(get('.insight-plot'));
    get('.insight-list').innerHTML = (extra.rows ?? []).map((r,i) =>
      `<button data-point="${i}" aria-pressed="${i === picked}"><span>${esc(r.name)}</span><b>${esc(r.display)}</b></button>`).join('');
  }
  function inspect(index, fresh = false) {
    selected = index;
    picked = -1;
    if (spin && data.rows[index]?.from && data.rows[index]?.to) {
      playing = false;
      spin.textContent = 'Rotate';
      globeCam.yaw = 30 - (data.rows[index].from[0] + data.rows[index].to[0]) / 2;
      globeCam.pitch = Math.max(-55, Math.min(55, (data.rows[index].from[1] + data.rows[index].to[1]) / 2));
    }
    draw(fresh);
    drawInsight(fresh);
    [...get('.records').children].forEach((button,i) => button.setAttribute('aria-pressed',i === selected));
    evidence(data.rows[selected]);
  }
  function pick(index) {
    picked = index;
    get('.insight-plot').innerHTML = renderInsight(extra, picked);
    applySvgScaleFloor(get('.insight-plot'));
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
  function syncHover(idx) {
    for (const el of root.querySelectorAll('.plot [data-point], .records button[data-point]')) {
      el.classList.toggle('is-hovered', idx !== null && el.getAttribute('data-point') === String(idx));
    }
  }
  root.addEventListener('pointerenter', ev => {
    const pt = ev.target?.closest?.('[data-point]');
    if (pt && !pt.closest('.insight')) syncHover(pt.getAttribute('data-point'));
  }, true);
  root.addEventListener('pointerleave', ev => {
    const pt = ev.target?.closest?.('[data-point]');
    if (pt && !pt.closest('.insight')) syncHover(null);
  }, true);
  root.onclick = event => {
    if (globeDragged) {
      globeDragged = false;
      return;
    }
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
    globeCam = homeCamera();
    refresh();
  };
  if (spin) {
    let last = 0;
    let drag = null;
    function frame(time) {
      if (!playing || !root.isConnected) return;
      // Gentle auto-rotation pauses while the pointer or focus is on the globe, or while dragging.
      if (hold || drag) last = time;
      else if (time-last >= 50) {
        globeCam.yaw = wrapYaw(globeCam.yaw + (time - last) / 250);
        last = time;
        draw();
      }
      requestAnimationFrame(frame);
    }
    spin.onclick = () => {
      if (reduced()) {
        playing = false;
        spin.textContent = 'Rotate';
        globeCam.yaw = wrapYaw(globeCam.yaw + 20);
        draw();
        return;
      }
      playing = !playing;
      spin.textContent = playing ? 'Pause' : 'Rotate';
      last = performance.now();
      if (playing) requestAnimationFrame(frame);
    };
    root.querySelectorAll('[data-globe-zoom]').forEach(btn => {
      btn.onclick = () => {
        globeCam.zoom = clampZoom(globeCam.zoom * (btn.dataset.globeZoom === 'in' ? 1.18 : 1 / 1.18));
        draw();
      };
    });
    const resetGlobe = get('[data-globe-reset]');
    if (resetGlobe) {
      resetGlobe.onclick = () => {
        playing = false;
        spin.textContent = 'Rotate';
        globeCam = homeCamera();
        draw();
      };
    }
    const scene = get('.scene');
    plot.addEventListener('pointerenter', () => { hold = true; });
    plot.addEventListener('pointerleave', () => { hold = false; });
    scene.addEventListener('focusin', () => { hold = true; });
    scene.addEventListener('focusout', () => { hold = false; });
    plot.addEventListener('pointerdown', ev => {
      if (ev.button !== 0) return;
      globeDragged = false;
      drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, startX: ev.clientX, startY: ev.clientY, moved: false };
    });
    plot.addEventListener('pointermove', ev => {
      if (!drag || ev.pointerId !== drag.id) return;
      // Under 4 px stays a click, so a tap on an arc still selects that corridor.
      if (!drag.moved && Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) < 4) return;
      if (!drag.moved) {
        drag.moved = true;
        playing = false;
        spin.textContent = 'Rotate';
        try { plot.setPointerCapture?.(ev.pointerId); } catch {}
      }
      globeCam.yaw = wrapYaw(globeCam.yaw + (ev.clientX - drag.x) * 0.45);
      globeCam.pitch = clampPitch(globeCam.pitch + (ev.clientY - drag.y) * 0.38);
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      draw();
    });
    const stopDrag = ev => {
      if (!drag || ev.pointerId !== drag.id) return;
      if (drag.moved) globeDragged = true;
      try { plot.releasePointerCapture?.(ev.pointerId); } catch {}
      drag = null;
    };
    plot.addEventListener('pointerup', stopDrag);
    plot.addEventListener('pointercancel', stopDrag);
    plot.addEventListener('wheel', ev => {
      ev.preventDefault();
      globeCam.zoom = clampZoom(globeCam.zoom * (ev.deltaY < 0 ? 1.12 : 1 / 1.12));
      draw();
    }, { passive: false });
  }
  refresh();
  if (entry.ontology) mountRelationships(root, entry, facts, connected);
}
