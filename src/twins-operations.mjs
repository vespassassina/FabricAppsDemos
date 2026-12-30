// Maritime, AI serving, clinical, sustainment and bitemporal civic 3D CAD system twins:
// 05 Global Logistics · 07 ML Model Fleet · 10 Hospital Capacity · 11 Defence Sustainment · 13 Palafabric

import { mountTwinWorkbench, deskFrame, deskSegment, deskStepper, deskSvg, deskLedger, deskFoot } from './twin-stage.mjs';
import {
  PORT_COORDS,
  buildEquirectangularMapDom,
  buildOrthographicGlobeDom,
} from './globe.mjs';

const TVD_REVIEW = 0.2;
const LABEL_GATE = 0.8;
const plain = n => (n < 0 ? `\u2212${Math.abs(n)}` : String(n));

// Two-bin PSI from the snapshot reference and observed percentages; TVD stays beside it as the gate measure.
const psi2 = (refPct, obsPct) => {
  const p = refPct / 100;
  const q = obsPct / 100;
  return (p > 0 && p < 1 && q > 0 && q < 1) ? (q - p) * Math.log(q / p) + ((1 - q) - (1 - p)) * Math.log((1 - q) / (1 - p)) : 0;
};

// All-grades PSI splits into the mean within-grade PSI and the remaining mix shift.
export function mlDeskMetrics(facts, version, grade) {
  const find = g => facts.find(r => r.Version === version && r.Grade === g);
  const row = find(grade) ?? find('All grades');
  if (!row) return null;
  const p = row.ReferencePercent / 100;
  const q = row.ObservedPercent / 100;
  const tvd = Math.abs(p - q);
  const psi = psi2(row.ReferencePercent, row.ObservedPercent);
  let within = psi;
  if (row.Grade === 'All grades') {
    const a = find('A');
    const b = find('B');
    if (a && b) within = Math.min(psi, (psi2(a.ReferencePercent, a.ObservedPercent) + psi2(b.ReferencePercent, b.ObservedPercent)) / 2);
  }
  const mix = Math.max(0, psi - within);
  const coverage = row.Due ? row.Labels / row.Due : 0;
  const gate = coverage < LABEL_GATE ? 'Insufficient coverage' : tvd >= TVD_REVIEW - 1e-9 ? 'Hold' : 'Promote';
  return { row, tvd, within, mix, psi, coverage, gate, awaiting: row.Due - row.Labels, fallback: row.Grade !== grade };
}

function weekSlots(due, labels) {
  const per = [0, 1, 2, 3].map(i => Math.floor(due / 4) + (i < due % 4 ? 1 : 0));
  let left = labels;
  return per.map(d => { const l = Math.min(d, left); left -= l; return [l, d]; });
}

function renderMlDesk({ host, makeEl, makeSvg, requestRender }, facts, lv) {
  const m = mlDeskMetrics(facts, lv.variant, lv.grade);
  const wrap = deskFrame(makeEl, {
    attr: 'data-ml-desk', value: 'drift', label: 'Drift attribution and label coverage desk',
    title: 'Drift Attribution & Label Coverage Desk', hint: 'Mix shift vs within-grade drift · 80% label gate',
  });
  const bar = makeEl('div', { class: 'tw-desk-toolbar' });
  bar.append(
    deskSegment(makeEl, { label: 'Grade', attr: 'ml-grade', options: [['All grades', 'All grades'], ['A', 'Grade A'], ['B', 'Grade B']], current: lv.grade, onPick: v => { lv.grade = v; requestRender(); } }),
    deskSegment(makeEl, { label: 'Champion or challenger', attr: 'ml-variant', options: [['Sorter v3', 'Champion \u00b7 Sorter v3'], ['Vision v2', 'Challenger \u00b7 Vision v2']], current: lv.variant, onPick: v => { lv.variant = v; requestRender(); } }),
  );
  wrap.append(bar);
  if (!m) {
    wrap.append(deskFoot(makeEl, `${lv.variant} \u00b7 ${lv.grade}: Unknown, no snapshot row.`));
    host.replaceChildren(wrap);
    return;
  }

  const { svg, hatch } = deskSvg(makeSvg, { key: 'ml', label: `${lv.variant} drift decomposition and weekly label coverage`, attrs: { viewBox: '0 0 520 216' } });
  const tx = (x, y, t, anchor = 'start', cls = 'tw-desk-svg-meta') => makeSvg('text', { x, y, class: cls, 'text-anchor': anchor }, t);
  const k = 700;
  svg.append(
    tx(20, 22, `PSI ${m.psi.toFixed(2)} \u00b7 TVD ${m.tvd.toFixed(2)}`),
    makeSvg('rect', { x: 20, y: 50, width: Math.max(1, m.mix * k), height: 30, class: 'tw-desk-bar', 'data-ml-part': 'mix' }),
    makeSvg('rect', { x: 20 + m.mix * k, y: 50, width: Math.max(1, m.within * k), height: 30, class: 'tw-d-block', fill: hatch, 'data-ml-part': 'within' }),
    tx(20, 126, `Mix shift ${m.mix.toFixed(2)}`),
    tx(20, 150, `Within-grade ${m.within.toFixed(2)}`),
  );
  const cols = [340, 382, 424, 466];
  cols.forEach((x, i) => svg.append(tx(x + 20, 38, `W${i + 1}`, 'middle')));
  const awaitingByVersion = [];
  [['Sorter v3', 'Sorter', 50], ['Vision v2', 'Vision', 100]].forEach(([version, short, y]) => {
    const r = facts.find(f => f.Version === version && f.Grade === 'All grades');
    svg.append(tx(262, y + 26, short));
    if (!r) return;
    awaitingByVersion.push(`${short} ${r.Due - r.Labels}`);
    weekSlots(r.Due, r.Labels).forEach(([l, d], i) => {
      const lw = d ? (l / d) * 40 : 0;
      // Labelled share is solid; every unlabelled remainder is hatched as Awaiting label, never an error.
      if (lw > 0) svg.append(makeSvg('rect', { x: cols[i], y, width: lw, height: 38, rx: 4, class: 'tw-desk-bar' }));
      if (l < d) svg.append(makeSvg('rect', { x: cols[i] + lw, y, width: 40 - lw, height: 38, rx: 4, class: 'tw-d-block is-cmp', fill: hatch, 'data-ml-awaiting': 'true' }));
      svg.append(
        makeSvg('rect', { x: cols[i], y, width: 40, height: 38, rx: 4, class: 'tw-d-block', fill: 'none', 'data-ml-week': `${version}:W${i + 1}` }),
        tx(cols[i] + 20, y + 26, `${l}/${d}`, 'middle'),
      );
    });
  });
  svg.append(tx(262, 174, 'Hatched: Awaiting label'), tx(262, 198, `Awaiting ${awaitingByVersion.join(' \u00b7 ')}`));
  wrap.append(svg);

  const r = m.row;
  const awaitingText = m.awaiting > 0 ? `Awaiting label (${m.awaiting} \u00b7 not counted as error)` : 'None awaiting';
  wrap.append(deskLedger(makeEl, `Drift ledger ${lv.variant}`, [['Measure'], ['Value', true]], [
    ['Reference vs observed', `${r.ReferencePercent}% vs ${r.ObservedPercent}%`],
    ['Total variation distance (TVD)', m.tvd.toFixed(3)],
    ['PSI (2-bin)', m.psi.toFixed(3)],
    ['Mix shift (PSI)', m.mix.toFixed(3)],
    ['Within-grade drift (PSI)', m.within.toFixed(3)],
    ['Labels', `${r.Labels} / ${r.Due} (${(m.coverage * 100).toFixed(1)}%)`],
    ['Outcomes', { t: awaitingText, cls: m.awaiting > 0 ? 'tw-desk-unknown' : '' }],
    ['Gate', m.gate],
  ]));
  const why = m.gate === 'Insufficient coverage' ? `labels ${(m.coverage * 100).toFixed(1)}% below 80%, ${m.awaiting} outcomes awaiting label, accuracy withheld`
    : m.gate === 'Hold' ? `TVD ${m.tvd.toFixed(2)} reaches 0.20; PSI mix shift ${m.mix.toFixed(2)} vs within-grade drift ${m.within.toFixed(2)}, review grade mix before retraining`
      : `TVD ${m.tvd.toFixed(2)} under 0.20 and labels ${(m.coverage * 100).toFixed(1)}% at or above 80%`;
  wrap.append(deskFoot(makeEl, `${lv.variant} \u00b7 ${r.Grade}: ${m.gate}, ${why}.`));
  host.replaceChildren(wrap);
}

// ---------------------------------------------------------------------------
// 05 GLOBAL LOGISTICS · Signature 3D Orthographic Globe + Linked Flat Map + STS Quay Detail
// ---------------------------------------------------------------------------
export function mountLogisticsPortTwin(root, facts, options = {}) {
  const hours = [0, 12, 24, 32, 40, 48, 56];
  const steps = hours.map(h => ({ hour: h, label: `T+${h}h Corridor Replay` }));
  const wrapYaw = y => ((((y + 180) % 360) + 360) % 360) - 180;

  let logisticsView = 'globe'; // 'globe' | 'quay'
  let globeCam = { yaw: 0, pitch: 8, zoom: 1 };
  let spinning = false;
  let spinTimer = null;
  let spinBtn = null;
  let globeBtn = null;
  let quayBtn = null;
  let globeToolbar = null;
  let dragState = null;
  let paintNow = () => {};

  function stopSpin() {
    spinning = false;
    if (spinTimer !== null) {
      clearInterval(spinTimer);
      spinTimer = null;
    }
    if (spinBtn) {
      spinBtn.setAttribute('aria-pressed', 'false');
      spinBtn.textContent = 'Rotate';
    }
  }

  return mountTwinWorkbench(root, {
    id: '05',
    cadTitle: 'GLOBAL SEA CORRIDOR GLOBE, FLAT MAP & ORIGIN TERMINAL QUAYS',
    cadSubtitle: 'Orthographic 3D Globe · Antimeridian Flat Map · Rotterdam & Santos STS Berths',
    taxonomyLabel: 'UN/LOCODE Port & Berth Hierarchy',
    sliderLabel: 'Corridor elapsed hours',
    initialStep: 4, // T+40h
    modes: [
      { id: 'initial', label: 'Cut 1: Initial carrier estimate' },
      { id: 'revised', label: 'Cut 2: Revised ETA cut' },
    ],
    legend: [
      ['action', 'On-promise voyage / positive slack'],
      ['warn', 'Late ETA or negative customs slack'],
      ['muted', 'Missing carrier estimate (withheld)'],
    ],
    rigConfig: { originX: 165, datumY: 320, sy: 0.22, dx: -50, dy: -27, pivot: [275, 45, 78] },
    steps,
    signal: options.signal,
    onBeforePickNode(nid, state) {
      stopSpin();
      const target = state?.nodes?.find(n => n.id === nid);
      if (target?.from && target?.to) {
        globeCam.yaw = wrapYaw(26 - (target.from[0] + target.to[0]) / 2);
        globeCam.pitch = Math.max(-55, Math.min(55, (target.from[1] + target.to[1]) / 2));
      }
    },
    onDispose() {
      stopSpin();
    },
    renderHeaderControls({ makeEl, controls, reducedMotion, requestRender, requestPaint }) {
      paintNow = requestPaint;
      const viewGroup = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Logistics spatial view' });
      globeBtn = makeEl('button', {
        type: 'button',
        class: 'chip tw-submode-btn',
        'data-logistics-view': 'globe',
        'aria-pressed': 'true',
      }, '3D Globe + Map');
      quayBtn = makeEl('button', {
        type: 'button',
        class: 'chip tw-submode-btn',
        'data-logistics-view': 'quay',
        'aria-pressed': 'false',
      }, 'Origin Quay & STS');

      const setView = next => {
        logisticsView = next;
        if (next !== 'globe') stopSpin();
        globeBtn.setAttribute('aria-pressed', String(next === 'globe'));
        quayBtn.setAttribute('aria-pressed', String(next === 'quay'));
        if (globeToolbar) globeToolbar.hidden = next !== 'globe';
        requestRender();
      };
      globeBtn.addEventListener('click', () => setView('globe'));
      quayBtn.addEventListener('click', () => setView('quay'));
      viewGroup.append(globeBtn, quayBtn);
      controls.append(viewGroup);

      globeToolbar = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Globe orbit controls' });
      spinBtn = makeEl('button', {
        type: 'button',
        class: 'chip tw-submode-btn',
        'data-globe-spin': 'toggle',
        'aria-pressed': 'false',
      }, 'Rotate');
      const zoomIn = makeEl('button', { type: 'button', class: 'chip tw-submode-btn', 'aria-label': 'Zoom in globe' }, '+');
      const zoomOut = makeEl('button', { type: 'button', class: 'chip tw-submode-btn', 'aria-label': 'Zoom out globe' }, '−');
      const resetGlobe = makeEl('button', { type: 'button', class: 'chip tw-submode-btn' }, 'Reset globe');

      spinBtn.addEventListener('click', () => {
        if (spinning) {
          stopSpin();
          return;
        }
        spinning = true;
        spinBtn.setAttribute('aria-pressed', 'true');
        spinBtn.textContent = 'Pause';
        if (reducedMotion()) {
          // Under reduced motion, explicit click steps yaw once without starting background animation unless toggled again
          globeCam.yaw = wrapYaw(globeCam.yaw + 18);
          requestPaint();
          return;
        }
        spinTimer = setInterval(() => {
          globeCam.yaw = wrapYaw(globeCam.yaw + 2.5);
          requestPaint();
        }, 90);
      });
      zoomIn.addEventListener('click', () => {
        globeCam.zoom = Math.min(1.9, Math.round(globeCam.zoom * 115) / 100);
        requestPaint();
      });
      zoomOut.addEventListener('click', () => {
        globeCam.zoom = Math.max(0.8, Math.round((globeCam.zoom / 1.15) * 100) / 100);
        requestPaint();
      });
      resetGlobe.addEventListener('click', () => {
        stopSpin();
        globeCam = { yaw: 0, pitch: 8, zoom: 1 };
        requestPaint();
      });
      globeToolbar.append(spinBtn, zoomIn, zoomOut, resetGlobe);
      controls.append(globeToolbar);
    },
    evaluate({ step, mode }) {
      const useRev = mode === 'revised';
      const nodes = facts.map((r, idx) => {
        const eta = useRev ? r.RevisionHours : r.EstimateHours;
        const missing = eta === null;
        const delta = missing ? null : eta - r.PromiseHours;
        const late = !missing && (delta > 0 || r.SlackHours < 0);
        const progress = eta ? Math.min(1, step.hour / eta) : Math.min(0.72, step.hour / r.PromiseHours);
        const from = PORT_COORDS[r.Origin] ?? [0, 0];
        const to = PORT_COORDS[r.Destination] ?? [0, 0];
        return {
          id: r.Shipment,
          row: r,
          idx,
          origin: r.Origin,
          destination: r.Destination,
          from,
          to,
          eta,
          missing,
          delta,
          late,
          progress,
          label: `${r.Shipment} · ${r.Origin} → ${r.Destination}`,
          badge: missing ? 'No ETA' : `${delta > 0 ? `+${delta}` : delta}h vs promise`,
          tone: missing ? 'muted' : late ? 'warn' : 'action',
          summary: missing
            ? `Promise ${r.PromiseHours}h · Initial carrier estimate missing · Slack ${r.SlackHours}h`
            : `Promise ${r.PromiseHours}h · ${useRev ? 'Revised' : 'Initial'} ${eta}h · Handoff slack ${r.SlackHours}h`,
          path: `Port.${r.Origin} → SeaCorridor → Port.${r.Destination} → Voyage.${r.Shipment}`,
          facts: [
            ['Promised transit', `${r.PromiseHours} h`],
            ['Initial carrier estimate', r.EstimateHours === null ? 'Missing (not imputed)' : `${r.EstimateHours} h`],
            ['Revised carrier cut', `${r.RevisionHours} h`],
            ['Customs / handoff slack', `${r.SlackHours >= 0 ? `+${r.SlackHours}` : r.SlackHours} h`],
          ],
          rule: 'Forecast coverage divides reported estimates by total shipments (5/6 = 83.3% at Cut 1). Missing estimates remain explicit, never 0h.',
        };
      });

      const reported = nodes.filter(n => !n.missing);
      const lateCount = nodes.filter(n => n.late).length;
      const coveragePct = `${((reported.length / nodes.length) * 100).toFixed(1)}%`;

      return {
        stepLabel: `${step.label} · ${useRev ? 'Revised cut' : 'Initial cut'}`,
        subtitle: logisticsView === 'globe'
          ? 'Orthographic 3D Sea Corridors · Hub Volume Radii · Dashed Missing-ETA Gate'
          : 'Rotterdam & Santos Quays · 6 Deep-Sea Berths & STS Gantry Cranes',
        cadNote: logisticsView === 'globe'
          ? `Yaw ${Math.round(globeCam.yaw)}° · Pitch ${Math.round(globeCam.pitch)}° · Orthographic`
          : `${step.label} · 3D Spatial View`,
        hour: step.hour,
        nodes,
        kpis: [
          { label: 'Forecast coverage', value: `${reported.length} / ${nodes.length} (${coveragePct})`, sub: useRev ? 'All 6 revised' : 'S-403 missing ETA' },
          { label: 'At-risk / late voyages', value: `${lateCount}`, sub: 'ETA > promise or slack < 0', alert: lateCount > 0 },
          { label: 'Negative handoff slack', value: `${facts.filter(r => r.SlackHours < 0).length} corridors`, sub: 'S-403 (−2h), S-404 (−3h)', alert: true },
          { label: 'Origin terminals', value: 'RTM · SSZ', sub: logisticsView === 'globe' ? '3 voyages per origin hub' : 'Ship-to-shore crane twin' },
        ],
      };
    },
    renderCustomStage({ makeSvg, svg, sceneLayer, pinLayer, camBar, state, selectedId, reduced, pickNode }) {
      if (camBar) camBar.hidden = logisticsView === 'globe';
      if (!svg.dataset?.globeBound) {
        if (svg.dataset) svg.dataset.globeBound = '1';
        svg.addEventListener('pointerdown', ev => {
          if (logisticsView !== 'globe' || (ev.button ?? 0) !== 0) return;
          dragState = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, moved: false };
        });
        svg.addEventListener('pointermove', ev => {
          if (logisticsView !== 'globe' || !dragState || ev.pointerId !== dragState.id) return;
          if (!dragState.moved && Math.hypot((ev.clientX ?? 0) - dragState.sx, (ev.clientY ?? 0) - dragState.sy) < 4) return;
          dragState.moved = true;
          stopSpin();
          globeCam.yaw = wrapYaw(globeCam.yaw + ((ev.clientX ?? 0) - dragState.x) * 0.45);
          globeCam.pitch = Math.max(-75, Math.min(75, globeCam.pitch + ((ev.clientY ?? 0) - dragState.y) * 0.35));
          dragState.x = ev.clientX ?? 0;
          dragState.y = ev.clientY ?? 0;
          paintNow();
        });
        svg.addEventListener('pointerup', () => { dragState = null; });
      }
      if (logisticsView !== 'globe') return false;
      pinLayer.replaceChildren();
      const globeGroup = buildOrthographicGlobeDom({
        makeSvg,
        corridors: state.nodes,
        selectedId,
        camera: globeCam,
        uid: 'tw-05-globe',
        reduced,
        onSelectCorridor: id => pickNode(id),
      });
      sceneLayer.replaceChildren(globeGroup);
      return true;
    },
    renderCompanion({ host, makeEl, makeSvg, state, selectedId, reduced, pickNode }) {
      const wrap = makeEl('section', { class: 'tw-companion-card tw-corridor-companion', 'aria-label': 'Linked flat corridor map' });
      const head = makeEl('div', { class: 'tw-companion-head' });
      head.append(
        makeEl('h3', { class: 'tw-side-title' }, 'Global Corridor Strip · Linked Flat Map'),
        makeEl('span', { class: 'tw-companion-hint' }, 'Click any sea lane to focus the 3D globe and pause rotation'),
      );
      const mapSvg = buildEquirectangularMapDom({
        makeSvg,
        corridors: state.nodes,
        selectedId,
        reduced,
        onSelectCorridor: id => pickNode(id),
      });
      wrap.append(head, mapSvg);
      host.replaceChildren(wrap);
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);

      // Left Origin Quay Wall (Rotterdam & Santos) + 2 Ship-to-Shore (STS) Gantry Cranes
      painter.box(-10, -0.2, 0, 78, 2.15, 24, { tone: 'neutral' });
      for (const [craneName, cv] of [['RTM STS-01', 1.48], ['SSZ STS-02', 0.42]]) {
        painter.box(10, cv - 0.16, 24, 14, 0.32, 74, { tone: 'action' });
        painter.box(4, cv - 0.12, 92, 108, 0.24, 10, { tone: 'action' });
        painter.badge([32, cv, 104], craneName, 'Origin quay', { tone: 'action', lift: 12 });
      }

      // Right Destination Quay Wall
      painter.box(508, -0.2, 0, 68, 2.15, 24, { tone: 'neutral' });
      painter.badge([542, 0.95, 28], 'DEST. BERTHS', 'SIN · DXB · DUR · LOS', { tone: 'neutral', lift: 14 });

      // gantry-trolley: overhead container-crane bridge with a trolley parked over the selected (or first) berth bay
      const focus = Math.max(0, state.nodes.findIndex(n => n.id === selectedId));
      painter.box(262, -0.1, 98, 8, 2.1, 6, { tone: 'neutral' });
      painter.box(258, 1.72 - focus * 0.34 - 0.02, 92, 16, 0.26, 10, { tone: 'action', nodeId: state.nodes[focus]?.id });
      painter.badge([266, 1.72 - focus * 0.34 + 0.1, 104], 'GANTRY TROLLEY', state.nodes[focus]?.id ?? '', { tone: 'action', lift: 10 });

      // 6 Deep-Sea Shipping Lanes & Moving 3D Container Vessels (S-401 .. S-406)
      state.nodes.forEach((n, idx) => {
        const v = 1.72 - idx * 0.34;
        const laneStart = 82;
        const laneEnd = 442;
        const shipU = laneStart + n.progress * (laneEnd - laneStart);
        painter.pipe([[laneStart, v + 0.11, 8], [498, v + 0.11, 8]], {
          tone: n.tone,
          dashed: n.missing,
          pulse: !n.missing && n.progress < 1,
        });
        painter.box(shipU, v, 8, 54, 0.22, 16, {
          tone: n.tone,
          hatched: n.missing,
          nodeId: n.id,
          selected: selectedId === n.id,
        });
        painter.box(shipU + 8, v + 0.03, 24, 28, 0.16, 14, {
          tone: n.missing ? 'muted' : 'neutral',
          hatched: n.missing,
          nodeId: n.id,
        });
        painter.box(shipU + 40, v + 0.04, 24, 10, 0.14, 20, { tone: 'surface', nodeId: n.id });
        if (n.missing || n.late || selectedId === n.id || idx === 0) {
          painter.badge([shipU + 27, v + 0.11, 44], n.id, n.missing ? 'ETA unknown' : `${n.eta}h/${n.row.PromiseHours}h`, {
            tone: n.tone,
            nodeId: n.id,
            selected: selectedId === n.id,
            lift: 12,
          });
        }
      });
    },
  });
}

// ---------------------------------------------------------------------------
// 07 ML MODEL FLEET MANAGER — 3D Inference Cluster, Drift Towers & Label Gate
// ---------------------------------------------------------------------------
export function mountMlTwin(root, facts, options = {}) {
  const mlLevers = { grade: 'All grades', variant: 'Sorter v3' };
  const grades = [
    { grade: 'All grades', label: 'Pooled fleet traffic · All grades (mix-shift exposed)' },
    { grade: 'A', label: 'Cohort slice · Grade A traffic only' },
    { grade: 'B', label: 'Cohort slice · Grade B traffic only' },
  ];

  return mountTwinWorkbench(root, {
    id: '07',
    cadTitle: 'INFERENCE SERVING CLUSTER, DRIFT TOWERS & LABEL MATURITY GATE',
    cadSubtitle: 'Sorter v3 · Yield v5 · Vision v2 · Total Variation Distance & 80% Label Gate',
    taxonomyLabel: 'MLOps Champion / Challenger Registry',
    sliderLabel: 'Traffic grade slice',
    initialStep: 0,
    modes: [
      { id: 'strict80', label: 'Enforce 80% label gate' },
      { id: 'raw', label: 'Inspect raw label backlog' },
    ],
    legend: [
      ['action', 'Stable within threshold & >= 80% labels'],
      ['warn', 'TVD >= 0.20 drift alert'],
      ['muted', 'Label coverage < 80% (accuracy withheld)'],
    ],
    rigConfig: { originX: 165, datumY: 320, sy: 0.23, dx: -50, dy: -27, pivot: [275, 45, 80] },
    steps: grades,
    signal: options.signal,
    evaluate({ step, mode }) {
      const slice = facts.filter(r => r.Grade === step.grade);
      const allGradeMap = new Map(facts.filter(r => r.Grade === 'All grades').map(r => [r.Version, r]));

      const nodes = slice.map((r, idx) => {
        const tvd = Math.abs(r.ReferencePercent - r.ObservedPercent) / 100;
        const coverage = r.Labels / r.Due;
        const mature = coverage >= 0.8;
        const pooled = allGradeMap.get(r.Version) ?? r;
        const pooledTvd = Math.abs(pooled.ReferencePercent - pooled.ObservedPercent) / 100;
        const mixShiftOnly = pooledTvd >= 0.2 && tvd < 0.05;
        return {
          id: r.Version,
          row: r,
          idx,
          tvd,
          coverage,
          mature,
          mixShiftOnly,
          label: `${r.Version} (${step.grade})`,
          badge: !mature && mode === 'strict80' ? 'Labels < 80%' : `TVD ${tvd.toFixed(2)}`,
          tone: !mature && mode === 'strict80' ? 'muted' : tvd >= 0.2 ? 'warn' : 'action',
          summary: `Ref ${r.ReferencePercent}% vs Obs ${r.ObservedPercent}% · Labels ${r.Labels}/${r.Due} (${(coverage * 100).toFixed(1)}%)`,
          path: `ModelRegistry → Endpoint.${r.Version.replace(' ', '_')} → Cohort.${step.grade}`,
          facts: [
            ['Total variation distance', `${tvd.toFixed(2)} (threshold 0.20)`],
            ['Reference vs observed', `${r.ReferencePercent}% vs ${r.ObservedPercent}%`],
            ['Delayed label maturity', `${r.Labels} / ${r.Due} (${(coverage * 100).toFixed(1)}% vs 80.0% gate)`],
            ['Diagnosis', !mature
              ? 'Immature label window — drift visible, accuracy claim withheld'
              : mixShiftOnly
                ? 'Workload-mix shift: pooled TVD 0.30 collapses to 0.02 inside grade'
                : tvd >= 0.2 ? 'Feature shift requires review' : 'Healthy endpoint'],
          ],
          rule: 'Delayed ground-truth labels gate supervised accuracy below 80% coverage (Vision v2 = 57.1%). Always slice by grade before retraining on pooled TVD.',
        };
      });

      return {
        stepLabel: step.label,
        grade: step.grade,
        mode,
        nodes,
        kpis: [
          { label: 'Active slice', value: step.grade, sub: '3 serving endpoints' },
          { label: 'Drift alerts (TVD >= 0.20)', value: `${nodes.filter(n => n.tvd >= 0.2).length} / 3`, sub: step.grade === 'All grades' ? 'Sorter v3 + Vision v2' : 'Collapsed in A/B!', alert: nodes.some(n => n.tvd >= 0.2) },
          { label: 'Mature label windows', value: `${nodes.filter(n => n.mature).length} / 3`, sub: 'Vision v2 at 8/14 (57.1%)' },
          { label: 'Retrain gate', value: 'Human gated', sub: 'Mix-shift isolated first' },
        ],
      };
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);

      // Traffic Router Ingress Spine on left
      painter.box(0, 0.45, 0, 56, 1.05, 68, { tone: 'neutral' });
      painter.badge([28, 0.98, 72], 'INGRESS ROUTER', state.grade, { tone: 'action', lift: 14 });

      // tvd-plane: translucent 0.20 drift threshold; each model's TVD pillar (height = TVD x 200) pierces it when breaching
      const tvdZ = 40;
      painter.quad([[100, 0.2, tvdZ], [100 + 2 * 158 + 98, 0.2, tvdZ], [100 + 2 * 158 + 98, 0.86, tvdZ], [100, 0.86, tvdZ]], { tone: 'warn', translucent: true });
      painter.badge([100, 0.2, tvdZ], 'TVD 0.20', 'Drift threshold', { tone: 'warn', lift: 8 });

      // 3 GPU Serving Racks + Reference vs Observed Distribution Pillars + Label Vault
      state.nodes.forEach((n, idx) => {
        const u = 108 + idx * 158;
        const selected = selectedId === n.id;

        // Back: GPU Inference Blade Rack
        painter.box(u, 1.25, 0, 96, 0.56, 86, {
          tone: n.tone,
          hatched: !n.mature && state.mode === 'strict80',
          nodeId: n.id,
          selected,
        });
        painter.pipe([[56, 0.98, 28], [u, 1.53, 28]], { tone: n.tone, pulse: true });

        // Front-left of rack: Reference % pillar; Front-right: Observed % pillar
        const refH = Math.max(16, Math.round(n.row.ReferencePercent * 0.95));
        const obsH = Math.max(16, Math.round(n.row.ObservedPercent * 0.95));
        painter.box(u + 6, 0.28, 0, 34, 0.52, refH, { tone: 'neutral', nodeId: n.id });
        painter.box(u + 48, 0.28, 0, 34, 0.52, obsH, {
          tone: n.tvd >= 0.2 ? 'warn' : 'action',
          nodeId: n.id,
          selected,
        });

        // TVD pillar (height = TVD x 200, so 0.20 sits exactly on the plane)
        painter.box(u + 86, 0.28, 0, 8, 0.52, Math.max(3, Math.round(n.tvd * 200)), {
          tone: n.tvd >= 0.2 ? 'warn' : 'action',
          nodeId: n.id,
        });

        // Label Maturity Collar Ring around serving rack base + Gate Plinth
        const collarH = Math.max(8, Math.round(n.coverage * 26));
        painter.cylinderV(u + 48, 1.53, 2, 54, 0.34, collarH, {
          tone: n.mature ? 'action' : 'warn',
          hatched: !n.mature,
          nodeId: n.id,
          noShadow: true,
          attrs: { 'data-ml-collar': n.id },
        });
        const covW = Math.max(14, Math.round(n.coverage * 88));
        painter.box(u + 4, -0.12, 0, 88, 0.24, 14, { tone: 'muted', hatched: !n.mature });
        painter.box(u + 4, -0.12, 14, covW, 0.24, 8, { tone: n.mature ? 'action' : 'warn' });

        painter.badge([u + 48, 1.53, 90], n.row.Version, `TVD ${n.tvd.toFixed(2)} · ${Math.round(n.coverage * 100)}% lbl`, {
          tone: n.tone,
          nodeId: n.id,
          selected,
          lift: 15,
        });
      });
    },
    renderCompanion(ctx) {
      renderMlDesk(ctx, facts, mlLevers);
    },
  });
}

// The census snapshot carries no Physical column, so physical beds stay Unknown and never get a ratio.
const PHYSICAL_UNKNOWN = 'Unknown (not in census snapshot)';

function renderHospitalDesk({ host, makeEl, makeSvg, requestRender, setStep, state }, facts, lv) {
  const hours = [...new Set(facts.map(r => r.Hour))].sort((a, b) => a - b);
  const hour = state.nodes[0]?.row.Hour ?? hours[0];
  const rows = facts.filter(r => r.Hour === hour);
  const reporting = rows.filter(r => r.Occupied !== null).length;
  const complete = reporting === rows.length;
  const clock = h => `${String(h).padStart(2, '0')}:00`;
  const sum = key => rows.reduce((s, r) => s + r[key], 0);
  const staffed = sum('Staffed');
  const blocked = sum('Blocked');
  const usable = staffed - blocked;
  const occupied = rows.reduce((s, r) => s + (r.Occupied ?? 0), 0);
  const physicalPick = lv.denom === 'Physical';
  const denom = physicalPick ? null : lv.denom === 'Staffed' ? staffed : usable;
  const denomName = physicalPick ? 'physical' : lv.denom === 'Staffed' ? 'staffed' : 'usable';
  const pct = denom ? ((occupied / denom) * 100).toFixed(1) : null;
  const gateText = `Hospital-wide availability blocked \u00b7 ${reporting} of ${rows.length} wards reporting`;

  const wrap = deskFrame(makeEl, {
    attr: 'data-hosp-desk', value: 'census', label: 'Bed denominator and census completeness desk',
    title: 'Bed Denominator & Census Desk', hint: 'Physical \u2192 staffed \u2192 blocked \u2192 usable, gated by census completeness',
  });
  const bar = makeEl('div', { class: 'tw-desk-toolbar' });
  bar.append(
    deskSegment(makeEl, { label: 'Denominator', attr: 'hosp-denom', options: [['Usable', 'Usable'], ['Staffed', 'Staffed'], ['Physical', 'Physical']], current: lv.denom, onPick: v => { lv.denom = v; requestRender(); } }),
    deskSegment(makeEl, {
      label: 'Census cut', attr: 'hosp-census', current: String(hour),
      options: hours.map(h => [String(h), `${clock(h)} \u00b7 ${facts.filter(r => r.Hour === h && r.Occupied !== null).length}/${facts.filter(r => r.Hour === h).length} wards`]),
      onPick: v => setStep(hours.indexOf(Number(v))),
    }),
  );
  wrap.append(bar);

  const { svg, hatch } = deskSvg(makeSvg, { key: 'hosp', label: `Bed waterfall at ${clock(hour)}: Physical \u00b7 Unknown, Unstaffed \u00b7 Unknown, Staffed ${staffed}, Blocked ${plain(-blocked)}, Usable ${usable}`,   attrs: { viewBox: '0 0 520 204' } });
  const tx = (x, y, t, anchor = 'middle', cls = 'tw-desk-svg-meta') => makeSvg('text', { x, y, class: cls, 'text-anchor': anchor }, t);
    // Horizontal waterfall: 16.5 px mobile labels need a left label column, so rows replace columns.
    const x0 = 104;
    const bx = v => (v / Math.max(1, staffed)) * 133;
    const ry = i => 18 + i * 36;
    const rect = (i, x, w, extra = {}) => makeSvg('rect', { x, y: ry(i), width: w, height: 24, class: 'tw-desk-bar', ...extra });
    const unknownBar = (i, step) => rect(i, x0, 84, { class: 'tw-d-block is-cmp', fill: hatch, 'stroke-dasharray': '4 3', 'data-hosp-step': step });
  svg.append(
      unknownBar(0, 'physical-unknown'), unknownBar(1, 'unstaffed-unknown'),
      rect(2, x0, bx(staffed)),
      rect(3, x0 + bx(usable), bx(blocked), { class: 'tw-desk-bar is-critical', 'data-hosp-step': 'blocked' }),
      rect(4, x0, bx(usable)),
      tx(8, ry(0) + 18, 'Physical', 'start'), tx(x0 + 90, ry(0) + 18, 'Unknown', 'start'),
      tx(8, ry(1) + 18, 'Unstaffed', 'start'), tx(x0 + 90, ry(1) + 18, 'Unknown', 'start'),
      tx(8, ry(2) + 18, 'Staffed', 'start'), tx(x0 + bx(staffed) + 6, ry(2) + 18, String(staffed), 'start'),
      tx(8, ry(3) + 18, 'Blocked', 'start'), tx(x0 + bx(staffed) + 6, ry(3) + 18, plain(-blocked), 'start'),
      tx(8, ry(4) + 18, 'Usable', 'start'), tx(x0 + bx(usable) + 6, ry(4) + 18, String(usable), 'start'),
  );
  if (complete && !physicalPick) {
    const occW = Math.min(208, (occupied / denom) * 208);
    svg.append(
      tx(296, 56, `Occupied ${occupied} / ${denom}`, 'start'),
      makeSvg('rect', { x: 296, y: 70, width: 208, height: 34, rx: 4, class: 'tw-desk-slack' }),
      makeSvg('rect', { x: 296, y: 70, width: occW, height: 34, rx: 4, class: 'tw-desk-bar', 'data-hosp-total-bar': 'true' }),
      tx(296, 140, `${pct}%`, 'start', 'tw-desk-svg-label'),
      tx(296, 170, `${usable - occupied} available`, 'start'),
    );
  } else if (complete) {
    svg.append(
      tx(296, 56, `Occupied ${occupied} / Unknown`, 'start'),
      makeSvg('rect', { x: 296, y: 70, width: 208, height: 34, rx: 4, class: 'tw-d-block is-cmp', fill: hatch, 'stroke-dasharray': '4 3', 'data-hosp-physical-unknown': 'true' }),
      tx(296, 140, 'Unknown', 'start', 'tw-desk-svg-label'),
      tx(296, 170, 'No physical bed count', 'start'),
    );
  } else {
    svg.append(
      makeSvg('rect', { x: 296, y: 50, width: 208, height: 110, rx: 6, class: 'tw-d-block is-dotted', fill: hatch, 'stroke-dasharray': '4 3', 'data-hosp-blocked-gate': 'true' }),
      tx(400, 96, 'Total blocked', 'middle', 'tw-desk-svg-label'),
      tx(400, 124, `${reporting}/${rows.length} wards`, 'middle', 'tw-desk-svg-label'),
    );
  }
  wrap.append(svg);

  wrap.append(deskLedger(makeEl, `Ward ledger at ${clock(hour)}`, [['Ward'], ['Physical', true], ['Staffed', true], ['Blocked', true], ['Usable', true], ['Occupied', true], ['Free', true]],
    rows.map(r => {
      const u = r.Staffed - r.Blocked;
      const missing = r.Occupied === null;
      return [r.Ward, physicalPick ? { t: PHYSICAL_UNKNOWN, cls: 'tw-desk-unknown' } : { t: 'Unknown', cls: 'tw-desk-unknown' }, String(r.Staffed), plain(-r.Blocked), String(u),
        missing ? { t: 'Missing census', cls: 'tw-desk-unknown' } : String(r.Occupied),
        missing ? { t: 'Unknown', cls: 'tw-desk-unknown' } : String(u - r.Occupied)];
    })));
  const ratio = physicalPick
    ? `Physical denominator ${PHYSICAL_UNKNOWN}: no occupancy ratio shown. Staffed ${staffed}, blocked ${blocked}, usable ${usable}.`
    : `${clock(hour)} \u00b7 ${reporting} of ${rows.length} wards reporting: ${occupied} occupied of ${denom} ${denomName} (${pct}%), ${usable - occupied} available.`;
  wrap.append(deskFoot(makeEl, complete ? ratio : gateText));
  host.replaceChildren(wrap);
}

// ---------------------------------------------------------------------------
// 10 HOSPITAL CAPACITY — 3D 4-Wing Clinical Campus & Usable vs Blocked Beds
// ---------------------------------------------------------------------------
export function mountHospitalTwin(root, facts, options = {}) {
  const hospLevers = { denom: 'Usable' };
  const hours = [...new Set(facts.map(r => r.Hour))].sort((a, b) => a - b);
  const steps = hours.map(h => ({
    hour: h,
    label: `${String(h).padStart(2, '0')}:00 Ward Census Cut`,
  }));

  return mountTwinWorkbench(root, {
    id: '10',
    cadTitle: 'FOUR-WING CLINICAL WARD PAVILIONS · USABLE VS BLOCKED BEDS',
    cadSubtitle: 'Aggregate Ward Grain Only · East · West · North · South · Missing Census Veil',
    taxonomyLabel: 'Clinical Campus Bed Ontology',
    sliderLabel: 'Hourly ward census cut',
    initialStep: 0,
    modes: [
      { id: 'usable', label: 'Denominator: Usable beds (Staffed − Blocked)' },
      { id: 'staffed', label: 'Denominator: Total staffed beds' },
    ],
    legend: [
      ['action', 'Reporting ward within usable capacity'],
      ['warn', 'High pressure (>= 88% occupancy) / Blocked bays'],
      ['muted', 'Missing ward census (never 0 occupied)'],
    ],
    rigConfig: { originX: 170, datumY: 320, sy: 0.23, dx: -52, dy: -28, pivot: [270, 48, 78] },
    steps,
    signal: options.signal,
    evaluate({ step, mode }) {
      const slice = facts.filter(r => r.Hour === step.hour);
      const nodes = slice.map((r, idx) => {
        const usable = r.Staffed - r.Blocked;
        const denom = mode === 'staffed' ? r.Staffed : usable;
        const missing = r.Occupied === null;
        const occPct = missing ? null : (r.Occupied / denom) * 100;
        const avail = missing ? null : usable - r.Occupied;
        return {
          id: `ward-${r.Ward}`,
          row: r,
          idx,
          usable,
          denom,
          missing,
          occPct,
          avail,
          label: `${r.Ward} Wing`,
          badge: missing ? 'Census missing' : `${occPct.toFixed(1)}% (${avail} free)`,
          tone: missing ? 'muted' : occPct >= 88 ? 'warn' : 'action',
          summary: missing
            ? `Staffed ${r.Staffed} · Blocked ${r.Blocked} → Usable ${usable} · Occupied reading late`
            : `Occupied ${r.Occupied} / ${denom} ${mode} · Blocked ${r.Blocked} · Free usable ${avail}`,
          path: `ClinicalCampus → Wing.${r.Ward} → Hour.${String(r.Hour).padStart(2, '0')}:00`,
          facts: [
            ['Occupied beds', missing ? 'Missing (stale feed — withheld)' : `${r.Occupied} beds`],
            ['Staffed vs blocked', `${r.Staffed} staffed − ${r.Blocked} blocked = ${usable} usable`],
            ['Selected occupancy', missing ? 'Withheld until census reports' : `${occPct.toFixed(1)}% (${mode} denominator)`],
            ['Privacy boundary', 'Aggregate ward counts only; zero patient identifiers'],
          ],
          rule: 'Blocked beds reduce usable capacity before availability is shown. Missing ward census blocks campus-wide % rather than treating null as zero patients.',
        };
      });

      const complete = nodes.every(n => !n.missing);
      const sumStaffed = nodes.reduce((s, n) => s + n.row.Staffed, 0);
      const sumBlocked = nodes.reduce((s, n) => s + n.row.Blocked, 0);
      const sumUsable = sumStaffed - sumBlocked;
      const sumDenom = mode === 'staffed' ? sumStaffed : sumUsable;
      const sumOcc = nodes.reduce((s, n) => s + (n.row.Occupied ?? 0), 0);
      const campusPct = complete ? `${((sumOcc / sumDenom) * 100).toFixed(1)}%` : 'Withheld (3/4 wards)';

      return {
        stepLabel: `${step.label} · ${complete ? 'Complete 4/4' : 'North census missing'}`,
        complete,
        sumUsable,
        sumBlocked,
        campusPct,
        nodes,
        kpis: [
          { label: `Campus occupancy (${mode})`, value: campusPct, sub: complete ? `${sumOcc} / ${sumDenom} beds` : 'North Wing feed missing', alert: !complete },
          { label: 'Usable campus beds', value: `${sumUsable}`, sub: `${sumStaffed} staffed − ${sumBlocked} blocked` },
          { label: 'Blocked isolation/maint.', value: `${sumBlocked} beds`, sub: 'Excluded from usable pool', alert: sumBlocked > 0 },
          { label: 'Reporting wards', value: `${nodes.filter(n => !n.missing).length} / ${nodes.length}`, sub: 'Ward-grain privacy boundary' },
        ],
      };
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);

      // Central Admissions Core Rotunda
      painter.cylinderV(275, 0.92, 0, 38, 0.34, 92, { tone: 'neutral' });
      painter.badge([275, 0.92, 96], 'CENTRAL CORE', state.campusPct, {
        tone: state.complete ? 'action' : 'warn',
        lift: 14,
      });

      // transfer-corridor: elevated glazed skyway linking the west and east wings over the core
      painter.quad([[190, 1.5, 112], [368, 1.5, 112], [368, 1.62, 112], [190, 1.62, 112]], { tone: 'neutral', translucent: true });
      painter.pipe([[190, 1.56, 112], [368, 1.56, 112]], { tone: 'neutral' });
      // bed-flow pulse from the most pressured reporting ward toward the one with most headroom
      const reporting = state.nodes.filter(n => !n.missing);
      if (reporting.length > 1) {
        const hot = reporting.reduce((a, b) => (b.occPct > a.occPct ? b : a));
        const cool = reporting.reduce((a, b) => (b.occPct < a.occPct ? b : a));
        if (hot !== cool) {
          const pos = n => ({ 'ward-East': 368, 'ward-West': 62 }[n.id] ?? 215);
          painter.pipe([[pos(hot) + 64, 1.56, 112], [pos(cool) + 64, 1.56, 112]], { tone: 'warn', pulse: true, thick: true });
          painter.badge([215, 1.56, 112], 'TRANSFER CORRIDOR', `${hot.row.Ward} → ${cool.row.Ward}`, { tone: 'warn', lift: 10 });
        }
      }

      // 4 Radial Clinical Ward Wings around the Core (East, West, North, South)
      const coords = [
        [368, 1.32], // East
        [62, 1.32],  // West
        [62, 0.16],  // North
        [368, 0.16], // South
      ];
      state.nodes.forEach((n, idx) => {
        const [u, v] = coords[idx] ?? [62 + idx * 120, 0.8];
        const selected = selectedId === n.id;
        const usableH = Math.max(36, n.usable * 3.4);
        const occH = n.missing ? usableH : Math.max(12, n.row.Occupied * 3.4);

        // Wing structural envelope (usable height) + occupied volume + blocked bay cap
        painter.box(u, v, 0, 128, 0.62, usableH, {
          tone: n.missing ? 'muted' : 'neutral',
          hatched: n.missing,
          nodeId: n.id,
          selected,
        });
        if (!n.missing) {
          painter.box(u + 6, v + 0.05, 0, 92, 0.52, occH, {
            tone: n.tone,
            nodeId: n.id,
            selected,
          });
        }
        // Rooftop cutaway bed-cell bays (Occupied, Spare, Blocked, or Hatched Missing)
        const totalBays = 6;
        const occBays = n.missing ? 0 : Math.min(totalBays, Math.max(1, Math.round((n.row.Occupied / Math.max(1, n.row.Staffed)) * (totalBays - (n.row.Blocked > 0 ? 1 : 0)))));
        const blkBays = n.row.Blocked > 0 ? 1 : 0;
        for (let bi = 0; bi < totalBays; bi++) {
          const bu = u + 6 + bi * 19.5;
          const isBlk = bi >= totalBays - blkBays && blkBays > 0;
          const isOcc = !n.missing && !isBlk && bi < occBays;
          const bayTone = n.missing ? 'muted' : isBlk ? 'warn' : isOcc ? n.tone : 'surface';
          painter.box(bu, v + 0.11, usableH + 1, 16, 0.40, 6, {
            tone: bayTone,
            hatched: n.missing || isBlk,
            nodeId: n.id,
            noShadow: true,
            attrs: { 'data-bed-wing': n.row.Ward, 'data-bed-state': n.missing ? 'missing' : isBlk ? 'blocked' : isOcc ? 'occupied' : 'spare' },
          });
        }
        if (n.row.Blocked > 0) {
          painter.box(u + 102, v + 0.06, 0, 22, 0.50, Math.max(18, n.row.Blocked * 10), {
            tone: 'warn',
            hatched: true,
            nodeId: n.id,
          });
        }
        painter.pipe([[275, 0.92, 24], [u + 64, v + 0.31, 24]], {
          tone: n.tone,
          dashed: n.missing,
          pulse: !n.missing,
        });
        painter.badge([u + 64, v + 0.31, usableH + 6], `${n.row.Ward.toUpperCase()} WING`, n.badge, {
          tone: n.tone,
          nodeId: n.id,
          selected,
          lift: 15,
        });
      });
    },
    renderCompanion(ctx) {
      renderHospitalDesk(ctx, facts, hospLevers);
    },
  });
}

// Receipts arrive on their original day plus the convoy delay, and only count inside the 4-day window.
export function sustainmentBalances(facts, item, includeSched, delay) {
  const rows = facts.filter(r => r.Item === item).sort((a, b) => a.Day - b.Day);
  const sched = rows.filter(r => r.Scheduled > 0);
  const qty = sched.reduce((s, r) => s + r.Scheduled, 0);
  const due = (sched[0]?.Day ?? 2) + delay;
  const maxDay = rows.at(-1)?.Day ?? 4;
  let bal = 0;
  return rows.map(r => {
    bal += r.Opening - r.Demand + (includeSched && r.Day === due && due <= maxDay ? qty : 0);
    return bal;
  });
}

function renderSustainmentDesk({ host, makeEl, makeSvg, requestRender }, facts, lv) {
  const items = [...new Set(facts.map(r => r.Item))];
  const include = lv.sched === 'include';
  const series = items.map(item => ({ item, bal: sustainmentBalances(facts, item, include, lv.delay) }));
  const all = series.flatMap(s => s.bal);
  const lo = Math.min(0, ...all);
  const hi = Math.max(1, ...all);
  const days = series[0]?.bal.length ?? 4;
  const arrival = 2 + lv.delay;

  const wrap = deskFrame(makeEl, {
    attr: 'data-sust-desk', value: 'convoy', label: 'Convoy delay and runway desk',
    title: 'Convoy Delay & Runway Desk', hint: 'Day 1..4 stock burn with a movable Day-2 convoy',
    badges: [makeEl('span', { class: 'tw-desk-badge', 'data-sust-badge': 'no-writeback' }, 'No writeback')],
  });
  const bar = makeEl('div', { class: 'tw-desk-toolbar' });
  bar.append(
    deskSegment(makeEl, { label: 'Scheduled shipment', attr: 'sust-sched', options: [['include', 'Include'], ['exclude', 'Exclude']], current: lv.sched, onPick: v => { lv.sched = v; requestRender(); } }),
    deskStepper(makeEl, { label: 'Convoy delay', attr: 'sust-delay', value: lv.delay, min: 0, max: 3, text: `${lv.delay} d`, onChange: v => { lv.delay = v; requestRender(); } }),
  );
  wrap.append(bar);

  const { svg, hatchCmp } = deskSvg(makeSvg, { key: 'sust', label: 'Day 1 to 4 stock balance per item against the zero floor' });
  const span = hi - lo;
  const y = v => 170 - ((v - lo) / span) * 130;
  const x = d => 60 + d * (400 / Math.max(1, days - 1));
  const tx = (px, py, t, anchor = 'middle', cls = 'tw-desk-svg-meta') => makeSvg('text', { x: px, y: py, class: cls, 'text-anchor': anchor }, t);
  if (lo < 0) svg.append(makeSvg('rect', { x: 60, y: y(0), width: 400, height: y(lo) - y(0), class: 'tw-d-block is-cmp', fill: hatchCmp, 'data-sust-zone': 'shortfall' }));
  svg.append(
    makeSvg('line', { x1: 60, y1: y(0), x2: 460, y2: y(0), class: 'tw-desk-datum', 'data-sust-floor': '0' }),
    makeSvg('line', { x1: 50, y1: y(0), x2: 60, y2: y(0), class: 'tw-desk-datum' }),
    tx(460, y(0) - 6, '0 u floor', 'end'),
  );
  const dashes = [undefined, '6 3', '2 3'];
  series.forEach(({ item, bal }, i) => {
    svg.append(makeSvg('polyline', {
      points: bal.map((v, d) => `${x(d)},${y(v).toFixed(1)}`).join(' '), class: 'tw-d-line', fill: 'none', 'stroke-dasharray': dashes[i], 'data-sust-line': item,
    }));
    bal.forEach((v, d) => { if (v < 0) svg.append(makeSvg('circle', { cx: x(d), cy: y(v).toFixed(1), r: 5, class: 'tw-d-dot', 'data-sust-short': `${item}:${d + 1}` })); });
    svg.append(
      makeSvg('line', { x1: 20 + i * 130, y1: 15, x2: 50 + i * 130, y2: 15, class: 'tw-d-line', 'stroke-dasharray': dashes[i] }),
      tx(58 + i * 130, 20, item, 'start', 'tw-desk-svg-label'),
    );
  });
  for (let d = 0; d < days; d++) svg.append(tx(x(d), 192, `D${d + 1}`));
  wrap.append(svg);

  const signed = v => (v < 0 ? `\u2212${Math.abs(v)}` : `+${v}`);
  wrap.append(deskLedger(makeEl, 'Closing balance by item and day', [['Item'], ...series[0].bal.map((_, d) => [`Day ${d + 1}`, true]), ['Status']],
    series.map(({ item, bal }) => [item, ...bal.map(v => (v < 0 ? { t: signed(v), cls: 'tw-desk-short' } : signed(v))),
      bal.at(-1) < 0 ? { t: `${signed(bal.at(-1))} units \u00b7 Shortfall`, cls: 'tw-desk-short' } : 'Covered'])));
  const short = series.filter(s => s.bal.at(-1) < 0);
  const when = include ? (arrival <= days ? `arrives Day ${arrival}` : `Day ${arrival} is beyond the Day-${days} window`) : 'excluded';
  wrap.append(deskFoot(makeEl, short.length
    ? `Shortfall by Day ${days}: ${short.map(s => `${s.item} ${signed(s.bal.at(-1))} units`).join(', ')} \u00b7 Day-2 convoy ${when}.`
    : `No shortfall by Day ${days}: ${series.map(s => `${s.item} ${signed(s.bal.at(-1))}`).join(', ')} \u00b7 Day-2 convoy ${when}.`));
  host.replaceChildren(wrap);
}

// ---------------------------------------------------------------------------
// 11 DEFENCE SUSTAINMENT — 3D Quartermaster Stores Depot & Receipt Buffer
// ---------------------------------------------------------------------------
export function mountSustainmentTwin(root, facts, options = {}) {
  const sustLevers = { sched: 'include', delay: 0 };
  const days = [1, 2, 3, 4];
  const steps = days.map(d => ({ day: d, label: `Day ${d} Sustainment Stock Projection` }));
  const schedPerLine = facts.find(r => r.Scheduled > 0)?.Scheduled ?? 700;
  const totalSched = schedPerLine * 3;

  return mountTwinWorkbench(root, {
    id: '11',
    cadTitle: 'QUARTERMASTER HOUSEKEEPING DEPOT · RECEIPT QA & SHORTFALL RIG',
    cadSubtitle: 'Fictional Non-Combat Stores · Linen · Gloves · Saline · Day 1..4 Runway',
    taxonomyLabel: 'NATO Stock Class IX Housekeeping',
    sliderLabel: 'Sustainment forecast day',
    initialStep: 3, // Day 4 end-of-window view
    modes: [
      { id: 'withReceipts', label: `Include scheduled Day-2 (+${schedPerLine}) receipts` },
      { id: 'excludeReceipts', label: 'Stress test: Exclude unaccepted receipts' },
    ],
    legend: [
      ['action', 'Positive bookable stock'],
      ['warn', 'Projected shortfall (< 0 units)'],
      ['neutral', 'Inbound dock / QA acceptance hold'],
    ],
    rigConfig: { originX: 165, datumY: 320, sy: 0.23, dx: -50, dy: -27, pivot: [275, 45, 78] },
    steps,
    signal: options.signal,
    evaluate({ step, mode }) {
      const includeSched = mode === 'withReceipts';
      const items = [...new Set(facts.map(r => r.Item))];

      const nodes = items.map((item, idx) => {
        const rows = facts.filter(r => r.Item === item && r.Day <= step.day).sort((a, b) => a.Day - b.Day);
        const opening = rows.reduce((s, r) => s + r.Opening, 0);
        const scheduled = rows.reduce((s, r) => s + r.Scheduled, 0);
        const demand = rows.reduce((s, r) => s + r.Demand, 0);
        const net = opening + (includeSched ? scheduled : 0) - demand;
        return {
          id: `item-${item}`,
          item,
          idx,
          opening,
          scheduled,
          demand,
          net,
          label: `${item} bay`,
          badge: `${net >= 0 ? `+${net}` : `−${Math.abs(net)}`} units`,
          tone: net < 0 ? 'warn' : 'action',
          summary: `Open ${opening} ${includeSched ? `+ Sched ${scheduled}` : `(+${schedPerLine} held in QA)`} − Demand ${demand} = ${net}`,
          path: `QuartermasterDepot → HighBay.${item} → Day_${step.day}`,
          facts: [
            ['Opening stock (Day 1)', `${opening} units`],
            ['Scheduled Day-2 receipt', includeSched ? `+${scheduled} units counted` : `+${scheduled} units excluded (awaiting QA)`],
            [`Cumulative demand (Day 1..${step.day})`, `−${demand} units`],
            [`Projected Day-${step.day} balance`, `${net} units`],
          ],
          rule: 'Unconfirmed or QA-held inbound deliveries can be excluded instantaneously to expose true consumable stockout day.',
        };
      });

      const shortfalls = nodes.filter(n => n.net < 0);
      return {
        stepLabel: `Day ${step.day} · ${includeSched ? 'Scheduled receipts included' : 'Receipts excluded'}`,
        day: step.day,
        includeSched,
        nodes,
        kpis: [
          { label: 'Projection horizon', value: `Day 1 → Day ${step.day}`, sub: 'Non-combat housekeeping' },
          { label: 'Linen balance', value: `${nodes[0].net} units`, sub: includeSched ? `With +${schedPerLine} Day-2 receipt` : 'Shortfall without Day-2!', alert: nodes[0].net < 0 },
          { label: 'Shortfall lines', value: `${shortfalls.length} / ${nodes.length}`, sub: shortfalls.map(s => `${s.item} (${s.net})`).join(', ') || 'All positive', alert: shortfalls.length > 0 },
          { label: 'Day-2 QA dock', value: includeSched ? `Accepted (+${totalSched})` : `Held in QA (${totalSched})`, sub: `${schedPerLine} per consumable line` },
        ],
      };
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);

      // Left: Inbound Receiving Dock & QA Inspection Cage
      painter.box(0, 0.55, 0, 96, 0.95, 52, {
        tone: state.includeSched ? 'action' : 'muted',
        hatched: !state.includeSched,
      });
      painter.badge([48, 1.02, 56], 'DAY-2 QA DOCK', state.includeSched ? `+${schedPerLine}/line released` : `+${schedPerLine}/line held`, {
        tone: state.includeSched ? 'action' : 'muted',
        lift: 15,
      });

      // receipt-gate: 4-day QA acceptance boundary across the inbound apron; hoist-rig: overhead maintenance gantry over repair bays
      painter.quad([[104, 0.2, 0], [104, 1.5, 0], [104, 1.5, 70], [104, 0.2, 70]], { tone: 'warn', translucent: true });
      painter.badge([104, 1.5, 72], 'RECEIPT GATE', '4-day QA window', { tone: 'warn', lift: 10 });
      painter.box(148, 1.58, 92, 408, 0.08, 5, { tone: 'neutral' });
      painter.box(148, 1.58, 0, 5, 0.08, 92, { tone: 'neutral' });
      painter.box(551, 1.58, 0, 5, 0.08, 92, { tone: 'neutral' });
      painter.badge([352, 1.62, 97], 'HOIST RIG', 'Depot repair bays', { tone: 'neutral', lift: 8 });

      // 3 High-Bay Pallet Racking Aisles with multi-tier shelves
      const maxPosNet = Math.max(1, ...state.nodes.map(x => Math.max(0, x.net)));
      state.nodes.forEach((n, idx) => {
        const u = 148 + idx * 142;
        const selected = selectedId === n.id;
        // Steel rack plinth + upright corner posts + 3 shelf tiers
        painter.box(u, 0.35, 0, 108, 1.18, 12, { tone: 'neutral', nodeId: n.id, selected });
        painter.box(u, 0.35, 12, 6, 0.14, 72, { tone: 'neutral', noShadow: true });
        painter.box(u + 102, 0.35, 12, 6, 0.14, 72, { tone: 'neutral', noShadow: true });
        for (const shelfZ of [34, 58, 80]) {
          painter.box(u + 4, 0.38, shelfZ, 100, 1.12, 3, { tone: 'surface', noShadow: true });
        }
        const stockH = n.net > 0 ? Math.min(76, Math.round(18 + (n.net / maxPosNet) * 56)) : 26;
        painter.box(u + 10, 0.48, 14, 88, 0.92, stockH, {
          tone: n.tone,
          hatched: n.net < 0,
          nodeId: n.id,
          selected,
          attrs: n.net < 0 ? { 'data-sustainment-shortfall': n.id } : undefined,
        });
        painter.pipe([[96, 1.02, 20], [u, 0.94, 20]], {
          tone: state.includeSched ? 'action' : 'muted',
          dashed: !state.includeSched,
          pulse: state.includeSched && state.day >= 2,
        });
        painter.badge([u + 54, 0.94, 14 + stockH], n.item.toUpperCase(), n.badge, {
          tone: n.tone,
          nodeId: n.id,
          selected,
          lift: 16,
        });
      });
    },
    renderCompanion(ctx) {
      renderSustainmentDesk(ctx, facts, sustLevers);
    },
  });
}

// ---------------------------------------------------------------------------
// 13 PALAFABRIC — 3D Municipal Civic Services Plaza & Bitemporal Cut Switch
// ---------------------------------------------------------------------------
export function mountPalafabricTwin(root, facts, options = {}) {
  const cuts = [
    { cut: '09:30', label: '09:30 Knowledge Cut (Before 10:15 N21 v2 withdrawal)' },
    { cut: '10:30', label: '10:30 Knowledge Cut (After 10:15 N21 v2 correction)' },
  ];

  const SERVICE_OFFERS = {
    Library: [
      { name: 'Book returns', orig: 'Conflicting (N12 closed vs N14 open)', corr: 'Conflicting (N12 closed vs N14 open)' },
      { name: 'Study seats', orig: 'Conflicting (N12 closed vs N14 open)', corr: 'Conflicting (N12 closed vs N14 open)' },
    ],
    'Reading room': [
      { name: 'Reading seats', orig: 'Conflicting (N21 v1 vs N22)', corr: 'Open (N21 v2 withdrew closure; N22 stands)' },
      { name: 'Periodicals desk', orig: 'Conflicting (N21 v1 copy non-independent)', corr: 'Open (N22 confirmed open)' },
    ],
    Archives: [
      { name: 'Archive boxes', orig: 'Unknown (0 current notices)', corr: 'Unknown (0 current notices)' },
      { name: 'Microfilm reader', orig: 'Unknown (silence is not closure)', corr: 'Unknown (silence is not closure)' },
    ],
    Bookmobile: [
      { name: 'North route', orig: 'Open (N31 at 08:50)', corr: 'Open (N31 at 08:50)' },
      { name: 'Harbour stop', orig: 'Open (N31 at 08:50)', corr: 'Open (N31 at 08:50)' },
    ],
  };

  const SERVICE_CITATIONS = {
    Library: {
      '09:30': ['N12 (08:10 closure notice)', 'N14 (08:40 open notice)'],
      '10:30': ['N12 (08:10 closure notice)', 'N14 (08:40 open notice)'],
    },
    'Reading room': {
      '09:30': ['N21 v1 (09:05 closed)', 'N21 Copy R-1 (09:12 copy of v1)', 'N22 (09:10 open)'],
      '10:30': ['N21 v2 (10:15 withdraws v1)', 'N22 (09:10 open)'],
    },
    Archives: { '09:30': [], '10:30': [] },
    Bookmobile: {
      '09:30': ['N31 (08:50 route open)'],
      '10:30': ['N31 (08:50 route open)'],
    },
  };

  const expandedServices = new Set();
  const briefState = {
    cut: '09:30',
    serviceName: 'Library',
    checkedCites: new Set(),
    question: '',
    reviewed: false,
    pendingDiscard: null,
  };

  const hasBriefWork = () =>
    briefState.checkedCites.size > 0 || Boolean(briefState.question) || briefState.reviewed;

  const clearBrief = nextCut => {
    briefState.cut = nextCut;
    briefState.checkedCites.clear();
    briefState.question = '';
    briefState.reviewed = false;
    briefState.pendingDiscard = null;
  };

  return mountTwinWorkbench(root, {
    id: '13',
    cadTitle: 'MUNICIPAL CIVIC SERVICES PLAZA · BITEMPORAL EVIDENCE HALLS',
    cadSubtitle: 'Library · Reading Room · Archives · Bookmobile · Event vs Recorded Time',
    taxonomyLabel: 'Civic Service & Evidence Graph',
    sliderLabel: 'Recorded-at knowledge cut',
    initialStep: 0,
    modes: [
      { id: 'strict', label: 'Strict provenance (preserve conflicts)' },
      { id: 'audit', label: 'Highlight lineage supersession' },
    ],
    legend: [
      ['action', 'Confirmed Open (uncontested / superseded)'],
      ['warn', 'Conflicting active claims (human review)'],
      ['muted', 'Unknown (no current notice, never closed)'],
    ],
    rigConfig: { originX: 165, datumY: 320, sy: 0.23, dx: -50, dy: -27, pivot: [275, 45, 78] },
    steps: cuts,
    signal: options.signal,
    evaluate({ step }) {
      const slice = facts.filter(r => r.Cut === step.cut);
      const nodes = slice.map((r, idx) => {
        const tone = r.Status === 'Open' ? 'action' : r.Status === 'Conflicting' ? 'warn' : 'muted';
        return {
          id: `svc-${r.Service}`,
          row: r,
          idx,
          label: `${r.Service}`,
          badge: r.Status === 'Conflicting' ? `Conflicting (${r.Offers})` : r.Status,
          tone,
          summary: r.Evidence,
          path: `Municipality → Cut(${r.Cut}) → CivicService.${r.Service.replace(' ', '')}`,
          facts: [
            ['Knowledge cut', `${r.Cut} recorded-time cutoff`],
            ['Reconciled status', r.Status],
            ['Competing offers queued', `${r.Offers}`],
            ['Provenance evidence', r.Evidence],
          ],
          rule: r.Service === 'Reading room'
            ? 'At 09:30, N21 v1 (closed) conflicts with N22 (open). At 10:15, N21 v2 withdraws v1 so 10:30 resolves to Open.'
            : r.Service === 'Archives'
              ? 'Zero notices means Unknown; silence never implies closure.'
              : 'Independent conflicting claims stay side-by-side until an authorised steward resolves them.',
        };
      });

      const totalOffers = nodes.reduce((s, n) => s + n.row.Offers, 0);
      return {
        stepLabel: step.label,
        cut: step.cut,
        nodes,
        kpis: [
          { label: 'Knowledge cut', value: step.cut, sub: step.cut === '09:30' ? 'N21 v2 not yet recorded' : 'Includes 10:15 N21 v2' },
          { label: 'Offers to review', value: `${totalOffers}`, sub: step.cut === '09:30' ? 'Library (2) + Reading (2)' : 'Library (2) only', alert: totalOffers > 0 },
          { label: 'Reading room', value: nodes.find(n => n.row.Service === 'Reading room')?.row.Status ?? 'Unknown', sub: step.cut === '09:30' ? 'N21 v1 vs N22' : 'N21 v2 withdrew closure' },
          { label: 'Archives status', value: 'Unknown', sub: 'No current notice' },
        ],
      };
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);

      // Bitemporal Ledger Clock Tower at Plaza Rear Center
      painter.box(248, 1.52, 0, 64, 0.44, 108, { tone: 'neutral' });
      painter.badge([280, 1.74, 112], `CUT ${state.cut}`, `${state.nodes.reduce((s, n) => s + n.row.Offers, 0)} offers queued`, {
        tone: 'action',
        lift: 14,
      });

      // Conflict dual-framing (conflict-border) and civic recorded-time strata across the municipal plaza
      state.nodes.forEach((n, idx) => {
        if (n.row.Status !== 'Conflicting') return;
        const u = 12 + idx * 144;
        painter.quad([[u - 4, 0.3, 0], [u + 118, 0.3, 0], [u + 118, 0.3, 90], [u - 4, 0.3, 90]], { tone: 'warn', translucent: true, nodeId: n.id });
      });
      [
        ['09:00 CET', 40, 'Origin notice cut'],
        ['09:30 CET', 80, 'Counter-notice cut'],
        ['10:30 CET', 120, 'Verified clerk cut'],
      ].forEach(([cutLabel, z, cutSub]) => {
        painter.pipe([[0, 1.9, z], [570, 1.9, z]], { tone: 'muted', dashed: true });
        painter.badge([570, 1.9, z], cutLabel, cutSub, { tone: 'muted', lift: 6 });
      });

      // 4 Civic Buildings across the Municipal Plaza (Library, Reading room, Archives, Bookmobile)
      state.nodes.forEach((n, idx) => {
        const u = 12 + idx * 144;
        const v = 0.34;
        const selected = selectedId === n.id;
        const isUnknown = n.row.Status === 'Unknown';
        const isConflict = n.row.Status === 'Conflicting';
        const h = idx === 3 ? 48 : 74;

        painter.box(u, v, 0, 114, 0.88, h, {
          tone: n.tone,
          hatched: isUnknown,
          nodeId: n.id,
          selected,
        });

        // Competing claim beacons on rooftop when Conflicting (2 offers!)
        if (isConflict) {
          painter.cylinderV(u + 32, v + 0.44, h, 14, 0.16, 26, { tone: 'warn', nodeId: n.id });
          painter.cylinderV(u + 82, v + 0.44, h, 14, 0.16, 26, { tone: 'action', nodeId: n.id });
        } else if (!isUnknown) {
          painter.box(u + 28, v + 0.22, h, 58, 0.44, 12, { tone: 'action', nodeId: n.id });
        }

        painter.pipe([[280, 1.52, 22], [u + 57, v + 0.88, 22]], {
          tone: n.tone,
          dashed: isUnknown,
          pulse: !isUnknown,
        });

        painter.badge([u + 57, v + 0.44, h + (isConflict ? 28 : 12)], n.row.Service.toUpperCase(), n.badge, {
          tone: n.tone,
          nodeId: n.id,
          selected,
          lift: 15,
        });
      });
    },
    renderCompanion({ host, makeEl, makeSvg, state, selectedId, pickNode, requestRender, setStep }) {
      const selectedNode = state.nodes.find(n => n.id === selectedId) ?? state.nodes[0];
      const activeService = selectedNode?.row?.Service ?? 'Library';

      if (state.cut !== briefState.cut) {
        if (hasBriefWork() && !briefState.pendingDiscard) {
          briefState.pendingDiscard = { kind: 'cut', fromCut: briefState.cut };
        } else if (!hasBriefWork()) {
          briefState.cut = state.cut;
        }
      }
      if (activeService !== briefState.serviceName && !briefState.reviewed && !briefState.pendingDiscard) {
        briefState.serviceName = activeService;
        briefState.checkedCites.clear();
      }

      let wrap = host.childNodes?.[0];
      if (!wrap || wrap.getAttribute?.('data-palafabric-desk') !== 'correction') {
        wrap = makeEl('section', {
          class: 'tw-companion-card tw-pala-desk',
          'data-palafabric-desk': 'correction',
          'aria-label': 'Civic notice correction desk',
        });
        host.replaceChildren(wrap);
      } else {
        wrap.replaceChildren();
      }

      const head = makeEl('div', { class: 'tw-companion-head' });
      head.append(
        makeEl('strong', {}, `Civic Correction Desk · Active Cut ${state.cut} CET`),
        makeEl('span', { class: 'tw-companion-hint' }, 'Read-only tabletop exercise · Silence is Unknown, never Closed'),
      );
      wrap.append(head);

      const cutBar = makeEl('div', { class: 'tw-desk-toolbar' });
      const cutGroup = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Knowledge cut slice' });
      [
        ['09:30', 0, 'Original (09:30 CET)'],
        ['10:30', 1, 'Corrected (10:30 CET)'],
      ].forEach(([cutId, idx, label]) => {
        const active = state.cut === cutId;
        const cBtn = makeEl('button', {
          type: 'button',
          class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
          'data-pala-cut': cutId,
          'aria-pressed': active ? 'true' : 'false',
        }, label);
        cBtn.addEventListener('click', () => setStep(idx));
        cutGroup.append(cBtn);
      });
      cutBar.append(cutGroup);
      wrap.append(cutBar);

      // Discard confirmation banner when changing cut or resetting an active tabletop brief
      if (briefState.pendingDiscard) {
        const banner = makeEl('div', { class: 'tw-pala-discard', role: 'alert' });
        banner.append(
          makeEl('span', {}, `Tabletop brief for ${briefState.serviceName} (${briefState.cut} cut) has unsaved review marks. Discard brief?`),
        );
        const actions = makeEl('div', { class: 'tw-ctrl-group' });
        const confirmBtn = makeEl('button', {
          type: 'button',
          class: 'chip tw-desk-btn is-active',
          'data-brief-confirm-discard': 'true',
        }, 'Confirm discard');
        confirmBtn.addEventListener('click', () => {
          clearBrief(state.cut);
          briefState.serviceName = activeService;
          requestRender();
        });
        const cancelBtn = makeEl('button', {
          type: 'button',
          class: 'chip tw-desk-btn',
          'data-brief-cancel-discard': 'true',
        }, 'Keep prior brief');
        cancelBtn.addEventListener('click', () => {
          const prevCut = briefState.pendingDiscard.fromCut;
          briefState.pendingDiscard = null;
          if (prevCut && prevCut !== state.cut) {
            setStep(prevCut === '09:30' ? 0 : 1);
          } else {
            requestRender();
          }
        });
        actions.append(confirmBtn, cancelBtn);
        banner.append(actions);
        wrap.append(banner);
      }

      const grid = makeEl('div', { class: 'tw-desk-grid' });

      // 1) Divided Original (09:30) | Corrected (10:30) Service Strip
      const stripPane = makeEl('div', { class: 'tw-desk-pane', 'data-pala-strip': 'comparison' });
      stripPane.append(makeEl('h4', { class: 'tw-desk-title' }, 'Original (09:30) vs Corrected (10:30) service strip'));

      const origRows = facts.filter(r => r.Cut === '09:30');
      const corrRows = facts.filter(r => r.Cut === '10:30');

      for (const orig of origRows) {
        const svc = orig.Service;
        const corr = corrRows.find(r => r.Service === svc) ?? orig;
        const isOpenOffers = expandedServices.has(svc);
        const rowCard = makeEl('div', {
          class: `tw-pala-row${activeService === svc ? ' is-selected' : ''}`,
          'data-pala-service': svc,
        });

        const topBar = makeEl('div', { class: 'tw-pala-row-head' });
        const pickBtn = makeEl('button', {
          type: 'button',
          class: 'chip tw-desk-btn',
          'data-pala-pick': svc,
        }, svc);
        pickBtn.addEventListener('click', () => pickNode(`svc-${svc}`));

        const expBtn = makeEl('button', {
          type: 'button',
          class: 'chip tw-desk-btn',
          'data-pala-expand': svc,
          'aria-expanded': isOpenOffers ? 'true' : 'false',
        }, isOpenOffers ? 'Hide offers' : `Offers (${ (SERVICE_OFFERS[svc] ?? []).length })`);
        expBtn.addEventListener('click', () => {
          if (expandedServices.has(svc)) expandedServices.delete(svc);
          else expandedServices.add(svc);
          requestRender();
        });
        topBar.append(pickBtn, expBtn);
        rowCard.append(topBar);

        const cols = makeEl('div', { class: 'tw-pala-cols' });
        const origCell = makeEl('div', { class: 'tw-pala-cell' });
        origCell.append(
          makeEl('span', { class: 'tw-desk-sub' }, `Original 09:30 · ${orig.Status}`),
          makeEl('span', { class: 'tw-desk-meta' }, orig.Evidence),
        );

        const corrCell = makeEl('div', { class: 'tw-pala-cell' });
        if (state.cut === '09:30') {
          corrCell.append(
            makeEl('span', { class: 'tw-desk-sub' }, 'Corrected 10:30 · Withheld'),
            makeEl('span', { class: 'tw-desk-sub' }, 'Future 10:15 correction not yet recorded at 09:30 cut'),
          );
        } else {
          corrCell.append(makeEl('span', { class: 'tw-desk-sub' }, `Corrected 10:30 · ${corr.Status}`));
          const evSpan = makeEl('span', { class: 'tw-desk-meta' });
          if (corr.Evidence !== orig.Evidence) {
            evSpan.append(
              makeEl('u', { class: 'tw-pala-diff' }, 'N21 v2 at 10:15 withdrew the closure.'),
              ' The v1 copy is not independent.',
            );
          } else {
            evSpan.textContent = corr.Evidence;
          }
          corrCell.append(evSpan);
        }
        cols.append(origCell, corrCell);
        rowCard.append(cols);

        if (isOpenOffers) {
          const offerList = makeEl('div', { class: 'tw-pala-offers' });
          for (const off of SERVICE_OFFERS[svc] ?? []) {
            offerList.append(
              makeEl(
                'div',
                { class: 'tw-pala-offer' },
                `${off.name}: ${state.cut === '09:30' ? off.orig : off.corr}`,
              ),
            );
          }
          rowCard.append(offerList);
        }
        stripPane.append(rowCard);
      }

      // 2) Trace notices relationship lane (dashed copies + hooked withdraws/corrects at 10:30)
      const tracePane = makeEl('div', { class: 'tw-desk-pane' });
      tracePane.append(makeEl('h4', { class: 'tw-desk-title' }, 'Trace notices · Version & copy lineage'));
      const svg = makeSvg('svg', {
        class: 'tw-desk-svg',
        viewBox: '0 0 460 192',
        role: 'img',
        'aria-label': 'Time-ordered civic notice lineage with dashed copies and hooked withdrawals',
        'data-pala-trace': 'lanes',
      });
      // Row 1 (Library conflict): N12 (08:10) & N14 (08:40)
      svg.append(
        makeSvg('rect', { x: 12, y: 14, width: 128, height: 32, rx: 6, class: 'tw-desk-gbox' }),
        makeSvg('text', { x: 76, y: 35, 'text-anchor': 'middle', class: 'tw-desk-gtext' }, 'N12 · 08:10'),
        makeSvg('rect', { x: 162, y: 14, width: 128, height: 32, rx: 6, class: 'tw-desk-gbox' }),
        makeSvg('text', { x: 226, y: 35, 'text-anchor': 'middle', class: 'tw-desk-gtext' }, 'N14 · 08:40'),
        makeSvg('text', { x: 312, y: 35, class: 'tw-desk-gsub' }, 'Library (2)'),
      );
      // Row 2 (Reading room v1 + dashed copy R-1):
      svg.append(
        makeSvg('rect', { x: 12, y: 62, width: 128, height: 32, rx: 6, class: 'tw-desk-gbox' }),
        makeSvg('text', { x: 76, y: 83, 'text-anchor': 'middle', class: 'tw-desk-gtext' }, 'N21 v1 · 09:05'),
        makeSvg('line', {
          x1: 140,
          y1: 78,
          x2: 184,
          y2: 78,
          class: 'tw-desk-edge is-dashed',
          'data-edge-kind': 'copies',
        }),
        makeSvg('rect', { x: 184, y: 62, width: 146, height: 32, rx: 6, class: 'tw-desk-gbox' }),
        makeSvg('text', { x: 257, y: 83, 'text-anchor': 'middle', class: 'tw-desk-gsub' }, 'Copy R-1 · 09:12'),
      );
      // Row 3 (N22 at 09:10 + hooked N21 v2 withdrawal at 10:15 ONLY when cut === 10:30)
      svg.append(
        makeSvg('rect', { x: 12, y: 112, width: 128, height: 32, rx: 6, class: 'tw-desk-gbox' }),
        makeSvg('text', { x: 76, y: 133, 'text-anchor': 'middle', class: 'tw-desk-gtext' }, 'N22 · 09:10'),
      );
      if (state.cut === '10:30') {
        svg.append(
          makeSvg('rect', { x: 184, y: 112, width: 146, height: 32, rx: 6, class: 'tw-desk-gbox' }),
          makeSvg('text', { x: 257, y: 133, 'text-anchor': 'middle', class: 'tw-desk-gtext' }, 'N21 v2 · 10:15'),
          makeSvg('path', {
            d: 'M 257 112 C 257 98 112 104 76 94',
            class: 'tw-desk-edge is-alert',
            'data-edge-kind': 'withdraws',
            'data-edge-relation': 'N21 v2-N21 v1',
          }),
        );
      } else {
        svg.append(
          makeSvg('text', { x: 184, y: 133, class: 'tw-desk-gsub' }, 'Cut locked at 09:30'),
        );
      }
      // Row 4 (Archives Unknown + Bookmobile N31)
      svg.append(
        makeSvg('text', { x: 12, y: 174, class: 'tw-desk-gsub' }, 'Archives: 0 notices · N31 Bookmobile 08:50'),
      );
      tracePane.append(svg);

      // 3) Non-persistent Build brief review gate
      const briefPane = makeEl('div', { class: 'tw-desk-pane', 'data-pala-brief': 'panel' });
      briefPane.append(makeEl('h4', { class: 'tw-desk-title' }, `Build brief · ${activeService} (${state.cut})`));

      const activeStatus = selectedNode?.row?.Status ?? 'Unknown';
      const cites = SERVICE_CITATIONS[activeService]?.[state.cut] ?? [];
      const isUnknown = activeStatus === 'Unknown' || cites.length === 0;

      if (isUnknown) {
        briefPane.append(
          makeEl('p', { class: 'tw-desk-sub' }, 'Unknown status has zero current notices. Tabletop review cannot mark Unknown services as verified.'),
        );
      } else {
        briefPane.append(makeEl('span', { class: 'tw-desk-sub' }, '1. Inspect each active source notice:'));
        const citeGroup = makeEl('div', { class: 'tw-ctrl-group' });
        for (const cite of cites) {
          const checked = briefState.checkedCites.has(cite);
          const cBtn = makeEl('button', {
            type: 'button',
            class: `chip tw-desk-btn${checked ? ' is-active' : ''}`,
            'data-cite-check': cite,
            'aria-pressed': checked ? 'true' : 'false',
          }, `${checked ? 'Checked: ' : 'Inspect: '}${cite}`);
          cBtn.addEventListener('click', () => {
            briefState.serviceName = activeService;
            briefState.cut = state.cut;
            if (briefState.checkedCites.has(cite)) briefState.checkedCites.delete(cite);
            else briefState.checkedCites.add(cite);
            requestRender();
          });
          citeGroup.append(cBtn);
        }
        briefPane.append(citeGroup);
      }

      briefPane.append(makeEl('span', { class: 'tw-desk-sub' }, '2. Select tabletop discussion prompt:'));
      const qGroup = makeEl('div', { class: 'tw-ctrl-group' });
      [
        ['scope', 'Discuss scope'],
        ['clarify', 'Request clarification'],
      ].forEach(([qid, qLabel]) => {
        const active = briefState.question === qid;
        const qBtn = makeEl('button', {
          type: 'button',
          class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
          'data-brief-question': qid,
          'aria-pressed': active ? 'true' : 'false',
        }, qLabel);
        qBtn.addEventListener('click', () => {
          briefState.serviceName = activeService;
          briefState.cut = state.cut;
          briefState.question = qid;
          requestRender();
        });
        qGroup.append(qBtn);
      });
      briefPane.append(qGroup);

      const allCitesChecked = cites.length > 0 && cites.every(c => briefState.checkedCites.has(c));
      const canMarkReviewed = !isUnknown && allCitesChecked && Boolean(briefState.question);

      const actionRow = makeEl('div', { class: 'tw-ctrl-group' });
      const markBtn = makeEl('button', {
        type: 'button',
        class: `chip tw-desk-btn${briefState.reviewed ? ' is-active' : ''}`,
        'data-brief-mark-reviewed': 'true',
        disabled: !canMarkReviewed ? 'disabled' : false,
      }, briefState.reviewed ? 'Reviewed (tabletop only, not sent)' : 'Mark reviewed');
      markBtn.addEventListener('click', () => {
        if (!canMarkReviewed) return;
        briefState.serviceName = activeService;
        briefState.cut = state.cut;
        briefState.reviewed = true;
        requestRender();
      });

      const resetBtn = makeEl('button', {
        type: 'button',
        class: 'chip tw-desk-btn',
        'data-brief-reset': 'true',
      }, 'Reset brief');
      resetBtn.addEventListener('click', () => {
        if (hasBriefWork()) {
          briefState.pendingDiscard = { kind: 'reset', fromCut: briefState.cut };
          requestRender();
        } else {
          clearBrief(state.cut);
          requestRender();
        }
      });
      // Reset only appears once there is brief work to discard, keeping the idle desk within the D89b control ceiling.
      actionRow.append(markBtn);
      if (hasBriefWork() || briefState.pendingDiscard) actionRow.append(resetBtn);
      briefPane.append(actionRow);

      grid.append(stripPane, tracePane, briefPane);
      wrap.append(grid);
    },
  });
}
