// Maritime 3D globe/quay twin (05) and Strada operational UI dashboards (07, 10, 11, 13):
// 05 Global Logistics · 07 ML Model Fleet · 10 Hospital Capacity · 11 Defence Sustainment · 13 Palafabric

import {
  mountTwinWorkbench, deskFrame, deskSegment, deskStepper, deskSvg, deskLedger, deskFoot,
  createDashSvg, renderDashBarsSvg, renderDashColumnsSvg, renderDashTable,
} from './twin-stage.mjs';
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
    surfaceMode: 'dashboard',
    dashKicker: 'MLOPS GOVERNANCE · DRIFT & DELAYED LABEL MATURITY BOARD',
    dashProvenance: ({ state }) => `3 Serving Endpoints · Slice: ${state.grade} · 80% Label Gate`,
    cadTitle: 'ML FLEET DRIFT ATTRIBUTION & DELAYED LABEL MATURITY GATE',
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
    buildSections({ state, selectedId, makeEl, makeSvg, uid }) {
      // Bespoke 2D MLOps endpoint comparison: Ref vs Obs bars, 0.20 tvd-plane threshold, and 3 data-ml-collar maturity rings
      const buildDriftSvg = () => {
        const { svg, hatchId } = createDashSvg(makeSvg, {
          uid: `${uid}-ml`,
          label: `ML fleet TVD drift and 80% label maturity across ${state.grade}`,
          height: 244,
        });
        svg.append(
          makeSvg('text', { class: 'tw-dash-svg-title', x: '20', y: '22' }, `ENDPOINT DRIFT (TVD) & 80% LABEL MATURITY · ${state.grade.toUpperCase()}`),
          makeSvg('text', { class: 'tw-dash-svg-sub', x: '20', y: '40' }, 'Dashed line marks 0.20 TVD review gate; hatched ring marks < 80% ground-truth coverage'),
        );
        const baseY = 194;
        const maxH = 124;
        const tvdY = Math.round(baseY - (0.20 / 0.40) * maxH);
        svg.append(
          makeSvg('line', { class: 'tw-dash-zero', x1: '24', y1: String(baseY), x2: '796', y2: String(baseY) }),
          makeSvg('line', { class: 'tw-dash-ref tvd-plane', x1: '24', y1: String(tvdY), x2: '796', y2: String(tvdY) }),
          makeSvg('text', { class: 'tw-dash-axis', x: '792', y: String(tvdY - 6), 'text-anchor': 'end' }, '0.20 TVD gate'),
        );

        state.nodes.forEach((n, idx) => {
          const gx = 48 + idx * 252;
          const sel = selectedId === n.id;
          const g = makeSvg('g', {
            class: `tw-dash-mark${sel ? ' is-selected' : ''}`,
            'data-node-id': n.id,
          });
          const refH = Math.max(8, Math.round((n.row.ReferencePercent / 100) * maxH));
          const obsH = Math.max(8, Math.round((n.row.ObservedPercent / 100) * maxH));
          const tvdH = Math.max(6, Math.round(Math.min(1, n.tvd / 0.40) * maxH));
          g.append(
            makeSvg('rect', { class: 'tw-dash-bar is-neutral', x: String(gx), y: String(baseY - refH), width: '34', height: String(refH), rx: '4' }),
            makeSvg('rect', { class: `tw-dash-bar is-${n.tvd >= 0.2 ? 'warn' : 'action'}`, x: String(gx + 40), y: String(baseY - obsH), width: '34', height: String(obsH), rx: '4' }),
            makeSvg('rect', { class: `tw-dash-bar is-${n.tone}`, x: String(gx + 82), y: String(baseY - tvdH), width: '24', height: String(tvdH), rx: '4' }),
          );
          if (!n.mature && state.mode === 'strict80') {
            g.append(makeSvg('rect', { class: 'tw-hatch-veil', x: String(gx + 82), y: String(baseY - tvdH), width: '24', height: String(tvdH), rx: '4', fill: `url(#${hatchId})` }));
          }
          // 2D label-maturity gauge collar
          const cx = gx + 158;
          const cy = 132;
          const r = 28;
          const circ = 2 * Math.PI * r;
          const dash = Math.round(circ * Math.min(1, n.coverage));
          const collar = makeSvg('g', {
            class: 'tw-dash-collar',
            'data-ml-collar': n.id,
            'data-node-id': n.id,
          });
          collar.append(
            makeSvg('circle', { class: 'tw-dash-track', cx: String(cx), cy: String(cy), r: String(r), fill: !n.mature ? `url(#${hatchId})` : 'none' }),
            makeSvg('circle', {
              class: `tw-dash-arc is-${n.mature ? 'action' : 'warn'}`,
              cx: String(cx),
              cy: String(cy),
              r: String(r),
              'stroke-dasharray': `${dash} ${Math.ceil(circ)}`,
              transform: `rotate(-90 ${cx} ${cy})`,
            }),
            makeSvg('text', { class: 'tw-dash-val', x: String(cx), y: String(cy + 4), 'text-anchor': 'middle' }, `${Math.round(n.coverage * 100)}%`),
            makeSvg('text', { class: 'tw-dash-axis', x: String(cx), y: String(cy + 44), 'text-anchor': 'middle' }, `${n.row.Labels}/${n.row.Due} lbl`),
          );
          g.append(
            collar,
            makeSvg('text', { class: 'tw-dash-val', x: String(gx + 53), y: String(baseY - Math.max(refH, obsH, tvdH) - 8), 'text-anchor': 'middle' }, `TVD ${n.tvd.toFixed(2)}`),
            makeSvg('text', { class: 'tw-dash-cat', x: String(gx + 92), y: '218', 'text-anchor': 'middle' }, n.row.Version),
          );
          svg.append(g);
        });
        return svg;
      };

      const endpointRows = state.nodes.map(n => ({
        id: n.id,
        tone: n.tone,
        cells: [
          n.row.Version,
          `${n.row.ReferencePercent}% → ${n.row.ObservedPercent}%`,
          n.tvd.toFixed(2),
          `${n.row.Labels} / ${n.row.Due} (${(n.coverage * 100).toFixed(1)}%)`,
          {
            pill: !n.mature && state.mode === 'strict80'
              ? 'Withheld (< 80% labels)'
              : n.mixShiftOnly ? 'Mix-shift only' : n.tvd >= 0.2 ? 'Review drift' : 'Promote / healthy',
            tone: n.tone,
          },
        ],
      }));

      const covBars = state.nodes.map(n => ({
        id: n.id,
        label: `${n.row.Version} (${n.row.Labels}/${n.row.Due})`,
        value: Math.round(n.coverage * 1000) / 10,
        text: `${(n.coverage * 100).toFixed(1)}% coverage`,
        tone: n.mature ? 'action' : 'muted',
        suppressed: !n.mature,
      }));

      const covRows = state.nodes.map(n => ({
        id: n.id,
        tone: n.tone,
        cells: [
          n.row.Version,
          String(n.row.Due),
          String(n.row.Labels),
          `${n.row.Due - n.row.Labels} awaiting`,
          { pill: n.mature ? 'Mature (>= 80%)' : 'Accuracy withheld', tone: n.mature ? 'action' : 'muted' },
        ],
      }));

      const cohortCols = facts.filter(r => r.Version === (selectedId || 'Sorter v3')).map(r => {
        const tvd = Math.abs(r.ReferencePercent - r.ObservedPercent) / 100;
        return {
          label: `${r.Version} · ${r.Grade}`,
          value: Math.round(tvd * 100),
          text: `TVD ${tvd.toFixed(2)}`,
          tone: tvd >= 0.2 ? 'warn' : 'action',
        };
      });

      const cohortRows = facts.map(r => {
        const tvd = Math.abs(r.ReferencePercent - r.ObservedPercent) / 100;
        const cov = r.Labels / r.Due;
        return {
          id: r.Version,
          tone: cov < 0.8 ? 'muted' : tvd >= 0.2 ? 'warn' : 'action',
          cells: [
            r.Version,
            r.Grade,
            `${r.ReferencePercent}% vs ${r.ObservedPercent}%`,
            tvd.toFixed(2),
            `${(cov * 100).toFixed(1)}%`,
          ],
        };
      });

      return [
        {
          label: 'Drift & Maturity',
          summary: `Across ${state.grade}, ${state.nodes.filter(n => n.tvd >= 0.2).length} of 3 serving endpoints breach 0.20 TVD, while Vision v2 remains gated at 57.1% ground-truth label maturity.`,
          visual: buildDriftSvg(),
          table: renderDashTable(makeEl, {
            caption: `Endpoint drift and label maturity ledger (${state.grade})`,
            columns: [
              { label: 'Model endpoint' },
              { label: 'Ref → Obs %', numeric: true },
              { label: 'TVD', numeric: true },
              { label: 'Label coverage', numeric: true },
              { label: 'Retrain gate' },
            ],
            rows: endpointRows,
            selectedId,
          }),
          footnote: 'Pooled Sorter v3 TVD (0.30) collapses to 0.02 inside Grade A and Grade B — proving workload mix-shift rather than within-grade model decay.',
        },
        {
          label: 'Cohort Mix-Shift',
          summary: 'Slicing traffic by Grade A and Grade B separates genuine within-cohort feature drift from harmless volume mix-shift.',
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: `POOLED VS WITHIN-GRADE TVD DECOMPOSITION · ${(selectedId || 'Sorter v3').toUpperCase()}`,
            subtitle: 'Compare All grades pooled TVD against isolated Grade A and Grade B slices before triggering retraining',
            items: cohortCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Full cross-grade drift matrix across all serving versions',
            columns: [
              { label: 'Endpoint' },
              { label: 'Traffic cohort' },
              { label: 'Ref vs Obs', numeric: true },
              { label: 'TVD', numeric: true },
              { label: 'Label %', numeric: true },
            ],
            rows: cohortRows,
            selectedId,
          }),
        },
        {
          label: 'Label Backlog Gate',
          summary: 'Delayed ground-truth outcomes are tracked as Awaiting label rather than misclassified errors; supervised accuracy stays withheld below 80% coverage.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: 'GROUND-TRUTH LABEL MATURITY COVERAGE (%)',
            subtitle: '80.0% minimum coverage required before publishing supervised precision/recall claims',
            items: covBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Ground-truth label arrival and backlog status',
            columns: [
              { label: 'Endpoint' },
              { label: 'Outcomes due', numeric: true },
              { label: 'Labels arrived', numeric: true },
              { label: 'Pending labels', numeric: true },
              { label: 'Accuracy gate' },
            ],
            rows: covRows,
            selectedId,
          }),
        },
      ];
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
    surfaceMode: 'dashboard',
    dashKicker: 'CLINICAL CAPACITY · WARD BED DENOMINATOR & CENSUS GATE',
    dashProvenance: ({ state }) => `Ward-Grain Only · ${state.complete ? '4/4 Wards Reporting' : '3/4 Wards (North Missing)'}`,
    cadTitle: 'CLINICAL WARD CAPACITY · USABLE VS BLOCKED BEDS & CENSUS GATE',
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
    buildSections({ state, selectedId, makeEl, makeSvg, uid }) {
      // Bespoke 2D Ward Bed Matrix with 24 countable [data-bed-wing] slots + transfer-corridor balancing hint
      const buildWardMatrixSvg = () => {
        const { svg, hatchId } = createDashSvg(makeSvg, {
          uid: `${uid}-hosp`,
          label: 'Clinical ward bed matrix: occupied, free usable, blocked, and missing census',
          height: 248,
        });
        const reporting = state.nodes.filter(n => !n.missing);
        const hot = reporting.length ? reporting.reduce((a, b) => (b.occPct > a.occPct ? b : a)) : null;
        const cool = reporting.length ? reporting.reduce((a, b) => (b.occPct < a.occPct ? b : a)) : null;
        const transferNote = hot && cool && hot !== cool
          ? ` · transfer-corridor balance: ${hot.row.Ward} → ${cool.row.Ward}`
          : '';
        svg.append(
          makeSvg('text', { class: 'tw-dash-svg-title', x: '20', y: '22' }, `WARD BED BAY MATRIX & USABLE OCCUPANCY · CAMPUS ${state.campusPct.toUpperCase()}`),
          makeSvg('text', { class: 'tw-dash-svg-sub', x: '20', y: '40' }, `Each ward displays 6 proportional bed-bay clusters (Occupied, Spare, Blocked, or Hatched Missing)${transferNote}`),
        );

        const totalBays = 6;
        state.nodes.forEach((n, idx) => {
          const ry = 58 + idx * 44;
          const sel = selectedId === n.id;
          const g = makeSvg('g', {
            class: `tw-dash-mark${sel ? ' is-selected' : ''}`,
            'data-node-id': n.id,
          });
          g.append(makeSvg('text', { class: 'tw-dash-cat', x: '20', y: String(ry + 18) }, `${n.row.Ward} Wing`));

          const blkBays = n.row.Blocked > 0 ? 1 : 0;
          const occBays = n.missing
            ? 0
            : Math.min(totalBays - blkBays, Math.max(1, Math.round((n.row.Occupied / Math.max(1, n.row.Staffed)) * (totalBays - blkBays))));

          for (let bi = 0; bi < totalBays; bi++) {
            const bx = 140 + bi * 74;
            const isBlk = bi >= totalBays - blkBays && blkBays > 0;
            const isOcc = !n.missing && !isBlk && bi < occBays;
            const stateKind = n.missing ? 'missing' : isBlk ? 'blocked' : isOcc ? 'occupied' : 'spare';
            const cls = n.missing ? 'is-muted' : isBlk ? 'is-warn' : isOcc ? `is-${n.tone}` : 'is-neutral';
            g.append(makeSvg('rect', {
              class: `tw-dash-bar ${cls}`,
              x: String(bx),
              y: String(ry + 2),
              width: '64',
              height: '24',
              rx: '4',
              'data-bed-wing': n.row.Ward,
              'data-bed-state': stateKind,
            }));
            if (n.missing || isBlk) {
              g.append(makeSvg('rect', {
                class: 'tw-hatch-veil',
                x: String(bx),
                y: String(ry + 2),
                width: '64',
                height: '24',
                rx: '4',
                fill: `url(#${hatchId})`,
              }));
            }
          }
          g.append(makeSvg('text', { class: 'tw-dash-val', x: '598', y: String(ry + 18) }, n.badge));
          svg.append(g);
        });
        return svg;
      };

      const wardRows = state.nodes.map(n => ({
        id: n.id,
        tone: n.tone,
        cells: [
          `${n.row.Ward} Wing`,
          String(n.row.Staffed),
          `−${n.row.Blocked}`,
          String(n.usable),
          n.missing ? 'Missing census' : String(n.row.Occupied),
          { pill: n.badge, tone: n.tone },
        ],
      }));

      const usableCols = state.nodes.map(n => ({
        id: n.id,
        label: `${n.row.Ward} Wing`,
        value: n.usable,
        text: `${n.usable} usable (−${n.row.Blocked} blk)`,
        tone: n.row.Blocked > 0 ? 'warn' : 'action',
      }));

      const denomRows = state.nodes.map(n => ({
        id: n.id,
        tone: n.tone,
        cells: [
          `${n.row.Ward} Wing`,
          n.missing ? 'Withheld' : `${((n.row.Occupied / n.usable) * 100).toFixed(1)}%`,
          n.missing ? 'Withheld' : `${((n.row.Occupied / n.row.Staffed) * 100).toFixed(1)}%`,
          PHYSICAL_UNKNOWN,
        ],
      }));

      const gateBars = state.nodes.map(n => ({
        id: n.id,
        label: `${n.row.Ward} feed`,
        value: n.missing ? 0 : 100,
        text: n.missing ? 'Late / missing (campus % withheld)' : 'Reported on schedule',
        tone: n.missing ? 'muted' : 'action',
        suppressed: n.missing,
      }));

      const gateRows = [
        { cells: ['Census completeness', `${state.nodes.filter(n => !n.missing).length} / ${state.nodes.length} wards`, state.campusPct, { pill: state.complete ? 'Complete' : 'Campus total gated', tone: state.complete ? 'action' : 'warn' }] },
        { cells: ['Blocked isolation/maint. beds', `${state.sumBlocked} beds`, `${state.sumUsable} usable remaining`, { pill: 'Deducted before %', tone: 'action' }] },
        { cells: ['Patient privacy boundary', 'Aggregate ward grain', 'Zero person-level rows', { pill: 'Enforced', tone: 'action' }] },
      ];

      return [
        {
          label: 'Campus Census',
          summary: state.complete
            ? `All 4 clinical wings reported: campus occupancy stands at ${state.campusPct} across ${state.sumUsable} usable beds (${state.sumBlocked} blocked beds deducted).`
            : `Hospital-wide occupancy percentage is withheld because North Wing has not reported its hourly census; reporting wards remain individually inspectable.`,
          visual: buildWardMatrixSvg(),
          table: renderDashTable(makeEl, {
            caption: 'Hourly ward bed capacity and census status',
            columns: [
              { label: 'Clinical wing' },
              { label: 'Staffed', numeric: true },
              { label: 'Blocked', numeric: true },
              { label: 'Usable', numeric: true },
              { label: 'Occupied', numeric: true },
              { label: 'Availability' },
            ],
            rows: wardRows,
            selectedId,
          }),
          footnote: 'Missing ward feeds are never coerced to 0 occupied patients; campus-wide availability waits until 4 of 4 wings report.',
        },
        {
          label: 'Denominator Audit',
          summary: 'Comparing Usable (Staffed minus Blocked), Staffed, and Physical denominators prevents overstating free clinical capacity.',
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: 'USABLE BED POOL BY CLINICAL WING (STAFFED MINUS BLOCKED)',
            subtitle: 'Isolation and maintenance closures reduce bookable ward capacity prior to occupancy calculation',
            items: usableCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Occupancy rate sensitivity by bed denominator',
            columns: [
              { label: 'Wing' },
              { label: 'Usable %', numeric: true },
              { label: 'Staffed %', numeric: true },
              { label: 'Physical denominator' },
            ],
            rows: denomRows,
            selectedId,
          }),
        },
        {
          label: 'Completeness & Privacy',
          summary: 'Hourly ward telemetry health and ward-grain privacy verification.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: 'HOURLY CENSUS FEED COMPLETENESS BY WING (%)',
            subtitle: 'Hatched row indicates late ward feed blocking hospital-wide aggregation',
            items: gateBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Clinical capacity governance checks',
            columns: [
              { label: 'Governance check' },
              { label: 'Observed state' },
              { label: 'Published output' },
              { label: 'Status' },
            ],
            rows: gateRows,
            selectedId,
          }),
        },
      ];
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
    surfaceMode: 'dashboard',
    dashKicker: 'DEFENCE SUSTAINMENT · CONSUMABLE RUNWAY & QA GATE BOARD',
    dashProvenance: ({ state }) => `Day 1 → Day ${state.day} · Non-Combat Class IX · No Writeback`,
    cadTitle: 'QUARTERMASTER CONSUMABLE RUNWAY & RECEIPT QA ACCEPTANCE BOARD',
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
    buildSections({ state, selectedId, makeEl, makeSvg, uid }) {
      // receipt-gate & hoist-rig: 4-day QA acceptance boundary and depot handling capacity
      const runwayBars = state.nodes.map(n => ({
        id: n.id,
        label: `${n.item} (Day ${state.day})`,
        value: n.net,
        text: `${n.net >= 0 ? `+${n.net}` : `−${Math.abs(n.net)}`} units`,
        tone: n.tone,
        suppressed: n.net < 0,
        shortfallAttr: n.net < 0 ? n.id : null,
      }));

      const stockRows = state.nodes.map(n => ({
        id: n.id,
        tone: n.tone,
        cells: [
          n.item,
          `${n.opening} u`,
          state.includeSched ? `+${n.scheduled} u` : `Held (+${schedPerLine} u)`,
          `−${n.demand} u`,
          `${n.net >= 0 ? `+${n.net}` : `−${Math.abs(n.net)}`} u`,
          { pill: n.net < 0 ? 'Shortfall' : 'Covered', tone: n.tone },
        ],
      }));

      const qaCols = state.nodes.map(n => ({
        id: n.id,
        label: `${n.item} · receipt-gate`,
        value: state.includeSched ? n.scheduled : 0,
        text: state.includeSched ? `+${n.scheduled} u accepted` : `${schedPerLine} u in QA hold`,
        tone: state.includeSched ? 'action' : 'muted',
        suppressed: !state.includeSched,
      }));

      const qaRows = state.nodes.map(n => ({
        id: n.id,
        tone: n.tone,
        cells: [
          n.item,
          'Day 2 convoy (hoist-rig bay)',
          `${schedPerLine} u`,
          state.includeSched ? 'Released to bookable stock' : 'Excluded (QA hold)',
          `${n.opening - n.demand >= 0 ? '+' : '−'}${Math.abs(n.opening - n.demand)} u without receipt`,
        ],
      }));

      const burnBars = state.nodes.map(n => ({
        id: n.id,
        label: `${n.item} cumulative demand`,
        value: n.demand,
        text: `−${n.demand} u across ${state.day} d`,
        tone: 'neutral',
      }));

      const burnRows = [1, 2, 3, 4].filter(d => d <= state.day).map(d => {
        const dayRows = facts.filter(r => r.Day === d);
        return {
          cells: [
            `Day ${d}`,
            ...dayRows.map(r => `−${r.Demand} u${r.Scheduled > 0 ? ` (+${r.Scheduled} sched)` : ''}`),
          ],
        };
      });

      return [
        {
          label: 'Stock Runway',
          summary: `Through Day ${state.day}, ${state.nodes.filter(n => n.net < 0).length} of ${state.nodes.length} housekeeping lines breach zero floor (${state.includeSched ? 'with scheduled Day-2 receipts included' : 'when unaccepted Day-2 receipts are held at QA'}).`,
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: `PROJECTED DAY-${state.day} CLOSING BALANCE BY CONSUMABLE LINE (UNITS)`,
            subtitle: state.includeSched
              ? `Includes +${schedPerLine} units/line scheduled Day-2 convoy receipt`
              : 'Stress test: excludes unaccepted Day-2 receipts to expose raw stockout risk',
            items: runwayBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: `Quartermaster stock projection through Day ${state.day}`,
            columns: [
              { label: 'Consumable line' },
              { label: 'Day 1 open', numeric: true },
              { label: 'Day 2 receipt', numeric: true },
              { label: `Demand (D1..D${state.day})`, numeric: true },
              { label: 'Closing balance', numeric: true },
              { label: 'Posture' },
            ],
            rows: stockRows,
            selectedId,
          }),
          footnote: 'Fictional non-combat Class IX housekeeping stores only. Scenario toggles never write back to depot ERP.',
        },
        {
          label: 'Receipt QA Gate',
          summary: 'Scheduled inbound deliveries sit behind a 4-day receipt-gate until physical QA inspection releases them into bookable stock.',
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: 'DAY-2 SCHEDULED CONVOY RELEASE STATUS (UNITS)',
            subtitle: 'Toggle stress mode above to hold all inbound pallets in QA quarantine',
            items: qaCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Inbound convoy QA release vs raw stockout exposure',
            columns: [
              { label: 'Line' },
              { label: 'Inbound bay' },
              { label: 'Scheduled qty', numeric: true },
              { label: 'QA gate state' },
              { label: 'Unassisted runway', numeric: true },
            ],
            rows: qaRows,
            selectedId,
          }),
        },
        {
          label: 'Daily Burn Ledger',
          summary: 'Cumulative ward & depot drawdowns across Linen, Gloves, and Saline.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: `CUMULATIVE CONSUMPTION THROUGH DAY ${state.day} (UNITS)`,
            subtitle: 'Deterministic daily burn schedule across non-combat medical housekeeping stores',
            items: burnBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Day-by-day drawdown and scheduled convoy arrivals',
            columns: [
              { label: 'Forecast day' },
              ...state.nodes.map(n => ({ label: n.item, numeric: true })),
            ],
            rows: burnRows,
            selectedId,
          }),
        },
      ];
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
    surfaceMode: 'dashboard',
    dashKicker: 'BITEMPORAL CIVIC AUDIT · RECORDED-AT KNOWLEDGE CUT BOARD',
    dashProvenance: ({ state }) => `Knowledge Cut ${state.cut} CET · Event vs Recorded Time`,
    cadTitle: 'CIVIC SERVICE RECONCILIATION & BITEMPORAL NOTICE LINEAGE BOARD',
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
    buildSections({ state, selectedId, makeEl, makeSvg, uid }) {
      // conflict-border: independent conflicting civic notices stay visible side-by-side until superseded
      const statusCols = state.nodes.map(n => ({
        id: n.id,
        label: n.row.Service,
        value: n.row.Status === 'Unknown' ? 25 : n.row.Status === 'Conflicting' ? 95 : 70,
        text: n.badge,
        tone: n.tone,
        suppressed: n.row.Status === 'Unknown',
      }));

      const statusRows = state.nodes.map(n => ({
        id: n.id,
        tone: n.tone,
        cells: [
          n.row.Service,
          `${state.cut} CET`,
          String(n.row.Offers),
          n.row.Evidence,
          { pill: n.row.Status, tone: n.tone },
        ],
      }));

      const offerBars = state.nodes.map(n => ({
        id: n.id,
        label: `${n.row.Service} (${n.row.Status === 'Conflicting' ? 'conflict-border' : n.row.Status.toLowerCase()})`,
        value: n.row.Offers,
        text: `${n.row.Offers} competing offers`,
        tone: n.tone,
        suppressed: n.row.Status === 'Unknown',
      }));

      const citeRows = state.nodes.map(n => {
        const cites = SERVICE_CITATIONS[n.row.Service]?.[state.cut] ?? [];
        return {
          id: n.id,
          tone: n.tone,
          cells: [
            n.row.Service,
            cites.length ? cites.join(' · ') : '0 active notices',
            { pill: n.row.Status === 'Unknown' ? 'Silence = Unknown' : n.row.Status, tone: n.tone },
          ],
        };
      });

      const cutDiffRows = ['Library', 'Reading room', 'Archives', 'Bookmobile'].map(svc => {
        const r09 = facts.find(r => r.Cut === '09:30' && r.Service === svc);
        const r10 = facts.find(r => r.Cut === '10:30' && r.Service === svc);
        return {
          id: `svc-${svc}`,
          tone: (state.cut === '09:30' ? r09 : r10)?.Status === 'Conflicting' ? 'warn' : svc === 'Archives' ? 'muted' : 'action',
          cells: [
            svc,
            r09 ? `${r09.Status} (${r09.Offers})` : '—',
            state.cut === '10:30' && r10 ? `${r10.Status} (${r10.Offers})` : 'Withheld at 09:30 cut',
            svc === 'Reading room' ? '10:15 N21 v2 withdraws v1 closure' : svc === 'Archives' ? 'Zero notices stays Unknown' : 'Unchanged across cuts',
          ],
        };
      });

      return [
        {
          label: 'Knowledge Cut',
          summary: `At the ${state.cut} CET recorded-time cutoff, ${state.nodes.reduce((s, n) => s + n.row.Offers, 0)} service offers require human review while Archives remains explicitly Unknown (0 notices).`,
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: `CIVIC SERVICE POSTURE AT ${state.cut} CET RECORDED-TIME CUT`,
            subtitle: 'Conflicting independent notices are preserved side-by-side; zero notices render hatched Unknown',
            items: statusCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: `Reconciled civic service status at ${state.cut} CET`,
            columns: [
              { label: 'Municipal service' },
              { label: 'Recorded cut' },
              { label: 'Queued offers', numeric: true },
              { label: 'Provenance summary' },
              { label: 'Status' },
            ],
            rows: statusRows,
            selectedId,
          }),
          footnote: 'Event time and recorded time are separated strictly: a 10:15 correction never retroactively mutates the 09:30 knowledge cut.',
        },
        {
          label: 'Competing Claims',
          summary: 'Copies of an existing notice do not count as independent corroboration; genuine conflicts hold competing offers for clerk review.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: `COMPETING SERVICE OFFERS HELD FOR REVIEW (${state.cut} CET)`,
            subtitle: 'Library holds 2 contested offers in both cuts; Reading room resolves after 10:15 N21 v2 withdrawal',
            items: offerBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Active notice citations by municipal service',
            columns: [
              { label: 'Service' },
              { label: 'Recorded notice lineage' },
              { label: 'Adjudication' },
            ],
            rows: citeRows,
            selectedId,
          }),
        },
        {
          label: 'Cut Comparison',
          summary: 'Bitemporal audit ledger contrasting the 09:30 CET snapshot against the 10:30 CET post-withdrawal cut.',
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: 'QUEUED REVIEW OFFERS BY SERVICE',
            subtitle: 'Select any service to inspect its version and copy lineage in the Civic Correction Desk below',
            items: offerBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: '09:30 CET vs 10:30 CET bitemporal knowledge cut audit',
            columns: [
              { label: 'Service' },
              { label: '09:30 CET cut' },
              { label: '10:30 CET cut' },
              { label: 'Lineage rule' },
            ],
            rows: cutDiffRows,
            selectedId,
          }),
        },
      ];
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
