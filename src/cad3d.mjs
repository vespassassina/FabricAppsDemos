// Zero-dependency interactive 3D orthographic/trimetric camera rig for CAD & industrial digital twins.
// Preserves exact calibrated trimetric coordinates at rest while supporting full 360-degree yaw orbit,
// elevation tilt (plan to front section), wheel/button zoom, Shift/middle pan, and preset views.

const SVG_NS = 'http://www.w3.org/2000/svg';
const r1 = n => Math.round(n * 10) / 10;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function bindEvent(node, type, handler, options) {
  if (!node) return;
  if (typeof node.addEventListener === 'function') node.addEventListener(type, handler, options);
  else node[`on${type}`] = handler;
}

function prefersReducedMotion() {
  if (typeof document !== 'undefined' && document.documentElement?.classList?.contains?.('reduced')) return true;
  const mm = globalThis.window?.matchMedia ?? globalThis.matchMedia;
  if (typeof mm === 'function') {
    return Boolean(mm('(prefers-reduced-motion: reduce)')?.matches);
  }
  return false;
}

// Honest offline wording. Nothing is "loaded" unless a live Fabric IQ input received the question.
export const OFFLINE_ASK_MESSAGE = 'Offline preview: grounded prompt staged (and copied when permitted) for Fabric IQ / MCP. Open Connections for endpoint details.';
const CONNECTED_ASK_MESSAGE = 'Question loaded for Fabric IQ. Open the panel to run.';
const MAX_STAGED = 1000;

function findIqInput(doc) {
  const direct = doc.querySelector?.('#iq-question') ?? doc.querySelector?.('[data-iq-input]');
  if (direct) return direct;
  // No spaces inside an attribute selector, so the label is compared in code.
  const inputs = doc.querySelectorAll?.('.history-panel input') ?? [];
  return [...inputs].find(input => input.getAttribute?.('aria-label') === 'Question about this model') ?? null;
}

const copyQuietly = text => { try { globalThis.navigator?.clipboard?.writeText?.(text)?.catch?.(() => {}); } catch { /* clipboard unavailable */ } };

function stagedBox(doc, container, bounded, slug, opener) {
  // Only one staged prompt may exist in the document at a time.
  for (const old of doc.querySelectorAll?.('[data-staged-prompt]') ?? []) old.remove?.();
  const box = doc.createElement('section');
  box.className = 'staged-prompt';
  box.setAttribute('data-staged-prompt', 'true');
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Staged Fabric IQ prompt');
  const head = doc.createElement('div');
  head.className = 'staged-prompt-head';
  const title = doc.createElement('strong');
  title.className = 'staged-prompt-title';
  title.textContent = 'Staged prompt';
  const badge = doc.createElement('span');
  badge.className = 'staged-prompt-badge';
  badge.textContent = 'Offline preview · Not sent';
  head.append(title, badge);
  const status = doc.createElement('p');
  status.className = 'staged-prompt-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.textContent = OFFLINE_ASK_MESSAGE;
  const area = doc.createElement('textarea');
  area.className = 'staged-prompt-text';
  area.setAttribute('readonly', '');
  area.setAttribute('rows', '4');
  area.setAttribute('aria-label', 'Grounded prompt for Fabric IQ');
  area.readOnly = true;
  area.value = bounded;
  area.textContent = bounded;
  const actions = doc.createElement('div');
  actions.className = 'staged-prompt-actions';
  const copy = doc.createElement('button');
  copy.setAttribute('type', 'button');
  copy.className = 'btn-ghost';
  copy.setAttribute('data-copy-staged', 'true');
  copy.textContent = 'Copy';
  bindEvent(copy, 'click', () => {
    const write = globalThis.navigator?.clipboard?.writeText;
    // Without a working clipboard, select the text so Ctrl+C works at once.
    if (typeof write !== 'function') { area.select?.(); return; }
    try {
      Promise.resolve(write.call(globalThis.navigator.clipboard, area.value)).catch(() => area.select?.());
    } catch { area.select?.(); }
  });
  const link = doc.createElement('a');
  link.className = 'btn-ghost';
  link.setAttribute('data-staged-connections', 'true');
  link.setAttribute('href', slug ? `#/${slug}/connections` : '#/connections');
  link.textContent = 'Open Connections';
  const dismiss = doc.createElement('button');
  dismiss.setAttribute('type', 'button');
  dismiss.className = 'btn-ghost';
  dismiss.setAttribute('data-dismiss-staged', 'true');
  dismiss.setAttribute('aria-label', 'Dismiss staged prompt');
  dismiss.textContent = 'Dismiss';
  const close = () => { box.remove(); opener?.focus?.(); };
  bindEvent(dismiss, 'click', close);
  bindEvent(box, 'keydown', ev => { if (ev?.key === 'Escape') close(); });
  actions.append(copy, link, dismiss);
  box.append(head, status, area, actions);
  container.append(box);
  return box;
}

// Routes a grounded question: into a live Fabric IQ input when one exists, otherwise staged inline.
// Returns true only when the question reached a live input.
export function askFabricIq(container, detail, { statusEl, slug, opener } = {}) {
  const doc = globalThis.document;
  if (!doc) return false;
  const question = String(detail?.question ?? '').trim().slice(0, MAX_STAGED);
  if (typeof CustomEvent === 'function' && doc.dispatchEvent) {
    try { doc.dispatchEvent(new CustomEvent('fabric-iq:prefill', { detail: { ...detail, question } })); } catch { /* listener failure must not block staging */ }
  }
  const input = findIqInput(doc);
  if (input) {
    const panel = doc.querySelector?.('.history-panel');
    if (panel) panel.open = true;
    input.value = question;
    input.dispatchEvent?.(typeof Event === 'function' ? new Event('input', { bubbles: true }) : { type: 'input' });
    input.focus?.();
    panel?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    container.querySelector?.('[data-staged-prompt]')?.remove();
    if (statusEl) statusEl.textContent = CONNECTED_ASK_MESSAGE;
    return true;
  }
  copyQuietly(question);
  const box = stagedBox(doc, container, question, slug ?? catalogue.find(e => e.id === detail?.id)?.slug ?? '', opener ?? doc.activeElement);
  box.querySelector('textarea').focus?.();
  if (statusEl) statusEl.textContent = OFFLINE_ASK_MESSAGE;
  return false;
}

// Always stages the grounded prompt inline, in local and connected modes, and never sends it.
export function stagePromptCard(container, question, { slug, opener } = {}) {
  const doc = globalThis.document;
  if (!doc || !container) return null;
  const bounded = String(question ?? '').trim().slice(0, MAX_STAGED);
  copyQuietly(bounded);
  const box = stagedBox(doc, container, bounded, slug ?? '', opener ?? doc.activeElement);
  box.querySelector('textarea')?.focus?.();
  return box;
}

import { estimateTextBox, boxToTextPoint, placeLabelsGreedy } from './label-layout.mjs';
import { catalogue } from './catalogue.mjs';

// Shared 2035 closed-loop action bar: Ask Fabric IQ context bridge + ISO-8601 Decision Brief snapshot.
export function createSpatialActions(makeEl, getContext) {
  const wrap = makeEl('div', {
    class: 'tw-spatial-actions',
    role: 'group',
    'aria-label': 'Decision actions',
  });
  const row = makeEl('div', { class: 'tw-spatial-btn-row' });
  const askBtn = makeEl('button', {
    type: 'button',
    class: 'chip tw-iq-btn',
    'data-ask-iq': 'true',
  }, 'Ask Fabric IQ ↗');
  const briefBtn = makeEl('button', {
    type: 'button',
    class: 'chip tw-brief-btn',
    'data-decision-brief-btn': 'true',
    'aria-expanded': 'false',
  }, 'Decision Brief');
  row.append(askBtn, briefBtn);

  const iqEcho = makeEl('p', { class: 'tw-iq-echo', 'data-iq-echo': 'true' }, '');
  iqEcho.hidden = true;

  const briefBox = makeEl('div', { class: 'tw-brief-card', 'data-decision-brief': 'true' });
  briefBox.hidden = true;

  function formatBrief(ctx) {
    const stamp = '2026-12-22T10:30:00+01:00';
    const lines = [
      `DECISION BRIEF · EXP-${ctx.id ?? '00'} · ${stamp}`,
      `Surface: ${ctx.title ?? 'Spatial Twin'}`,
      `Selected node: ${ctx.nodeLabel ?? 'Primary scope'}`,
      `Ontology path: ${ctx.path ?? 'Model relationship'}`,
      `Scenario / Stress: ${ctx.delta ?? 'Booked baseline (0% counterfactual shift)'}`,
      `Guardrail: ${ctx.guardrail ?? 'Read-only synthetic Fabric projection; zero operational writeback.'}`,
    ];
    return lines.join('\n');
  }

  function refreshBrief() {
    if (briefBox.hidden) return;
    const ctx = getContext() ?? {};
    const text = formatBrief(ctx);
    const pre = makeEl('pre', { class: 'tw-brief-pre' }, text);
    const copyBtn = makeEl('button', { type: 'button', class: 'chip tw-brief-copy' }, 'Copy brief');
    bindEvent(copyBtn, 'click', () => {
      globalThis.navigator?.clipboard?.writeText?.(text)?.catch?.(() => {});
      copyBtn.textContent = 'Copied ✓';
    });
    briefBox.replaceChildren(pre, copyBtn);
  }

  bindEvent(askBtn, 'click', () => {
    const ctx = getContext() ?? {};
    const question = ctx.question || `Explain ${ctx.nodeLabel ?? 'the selected scope'} (${ctx.path ?? 'current model'}) and verify its variance drivers.`;
    // Offline the staged box carries the honest status; the echo only reports a real load.
    const connected = askFabricIq(wrap, { ...ctx, question });
    iqEcho.hidden = !connected;
    iqEcho.textContent = connected ? `Loaded into Fabric IQ: "${question}"` : '';
  });

  bindEvent(briefBtn, 'click', () => {
    briefBox.hidden = !briefBox.hidden;
    briefBtn.setAttribute('aria-expanded', String(!briefBox.hidden));
    refreshBrief();
  });

  wrap.append(row, iqEcho, briefBox);
  return { el: wrap, refresh: refreshBrief };
}

// Shared counterfactual stress lever factory for 04, 08, 09 and mountTwinWorkbench.
export function createStressControl(makeEl, config, onStressChange) {
  const {
    label = 'Counterfactual stress',
    min = -20,
    max = 20,
    step = 5,
    initial = 0,
    formatDelta = val => (val === 0 ? 'Baseline · 0% shift' : `Simulated ${val > 0 ? '+' : ''}${val}%`),
  } = config;

  let value = initial;
  const bar = makeEl('div', { class: 'tw-stress-bar', role: 'group', 'aria-label': label });
  const titleEl = makeEl('span', { class: 'tw-stress-label' }, label);
  const slider = makeEl('input', {
    type: 'range',
    class: 'tw-stress-slider',
    'data-stress-slider': 'true',
    min: String(min),
    max: String(max),
    step: String(step),
    value: String(initial),
    'aria-label': label,
  });
  const deltaOut = makeEl('span', { class: 'tw-stress-delta', 'data-stress-delta': 'true', role: 'status' }, formatDelta(initial));
  const resetBtn = makeEl('button', {
    type: 'button',
    class: 'chip tw-stress-reset',
    'data-stress-reset': 'true',
  }, 'Baseline');

  function update(next) {
    value = Number(next) || 0;
    slider.value = String(value);
    deltaOut.textContent = formatDelta(value);
    deltaOut.classList?.toggle?.('is-active', value !== 0);
    onStressChange(value);
  }

  bindEvent(slider, 'input', () => update(slider.value));
  bindEvent(resetBtn, 'click', () => update(initial));

  bar.append(titleEl, slider, deltaOut, resetBtn);
  return {
    el: bar,
    get value() { return value; },
    refreshText(text) { deltaOut.textContent = text; },
  };
}

// Computes and binds --svg-font-floor on SVG viewports so scaled <text> never drops below 11px (>=640px) or 10px (<640px).
export function applySvgScaleFloor(root) {
  if (!root) return;
  const svgs = [];
  if (String(root.tagName ?? '').toUpperCase() === 'SVG') svgs.push(root);
  if (typeof root.querySelectorAll === 'function') {
    for (const s of root.querySelectorAll('svg')) {
      if (!svgs.includes(s)) svgs.push(s);
    }
  }
  const vpW = Number(globalThis.innerWidth ?? globalThis.window?.innerWidth ?? 1366) || 1366;
  const minScreenPx = vpW < 640 ? 10.2 : 11.2;
  for (const svg of svgs) {
    if (typeof svg.querySelector === 'function' && !svg.querySelector('text')) continue;
    const vb = String(svg.getAttribute?.('viewBox') ?? '').trim().split(/[\s,]+/);
    const vbW = Number(vb[2]);
    const rect = svg.getBoundingClientRect?.();
    const width = Number(rect?.width ?? 0);
    if (vbW > 0 && width > 0) {
      const scale = width / vbW;
      const floorPx = Math.max(11, Math.ceil((minScreenPx / scale) * 10) / 10);
      svg.style?.setProperty?.('--svg-font-floor', `${floorPx}px`);
    }
  }
}

export function createCadRig({
  originX = 400,
  datumY = 260,
  sy = 0.14,
  dx = 64,
  dy = -34,
  pivot = [0, 0, 0],
  defaultPitch = 0.49,
  defaultYaw,
  focal = 1850,
  minZoom = 0.6,
  maxZoom = 2.6,
}) {
  const syVal = Number.isFinite(sy) ? sy : 0.14;
  const dxVal = Number.isFinite(dx) ? dx : 64;
  const dyVal = Number.isFinite(dy) ? dy : -34;
  const depth = Math.hypot(dxVal, dyVal) || 72;
  const [cx, cy, cz] = pivot ?? [0, 0, 0];
  const anchorX = originX + cx + (cy / depth) * dxVal;
  const anchorY = datumY + cx * syVal - cz + (cy / depth) * dyVal;
  // True 3D camera rest azimuth: negative places camera front-right-above (+Y recedes up-right);
  // positive places camera front-left-above (+Y recedes up-left), with zero 2D oblique shear.
  const baseYaw = Number.isFinite(defaultYaw) ? defaultYaw : (dxVal < 0 ? 0.38 : -0.34);

  const state = {
    yaw: 0,
    pitch: defaultPitch,
    zoom: 1,
    panX: 0,
    panY: 0,
    preset: 'cutaway',
    shader: 'cad',
    orbiting: false,
  };

  const updaters = [];
  const listeners = [];
  const toolbarCleanups = [];
  const shaderTargets = new Set();
  const observedSvgs = new Set();
  let orbitTimer = null;

  // Orthonormal right-handed 3D camera basis (R = screen right, U = screen up, V = toward camera pinhole).
  function basis() {
    const az = baseYaw + state.yaw;
    const el = clamp(state.pitch, 0.06, 1.48);
    const cA = Math.cos(az);
    const sA = Math.sin(az);
    const cE = Math.cos(el);
    const sE = Math.sin(el);
    const Rx = cA;
    const Ry = -sA;
    const Ux = sA * sE;
    const Uy = cA * sE;
    const Uz = cE;
    const Vx = -sA * cE;
    const Vy = -cA * cE;
    const Vz = sE;
    return {
      Rx, Ry, Ux, Uy, Uz, Vx, Vy, Vz,
      camX: cx + focal * Vx,
      camY: cy + focal * Vy,
      camZ: cz + focal * Vz,
    };
  }

  function worldOf(ox, oy, u, v, w) {
    const xBase = ox - originX;
    return [
      xBase + u,
      v * depth,
      datumY + xBase * syVal - oy + w,
    ];
  }

  function projectWorld(X, Y, Z) {
    const { Rx, Ry, Ux, Uy, Uz, Vx, Vy, Vz } = basis();
    const rx = X - cx;
    const ry = Y - cy;
    const rz = Z - cz;
    const vDot = rx * Vx + ry * Vy + rz * Vz;
    const persp = focal / Math.max(focal * 0.35, focal - vDot);
    const sx = (rx * Rx + ry * Ry) * persp;
    const syProj = -(rx * Ux + ry * Uy + rz * Uz) * persp;
    return [
      anchorX + state.panX + state.zoom * sx,
      anchorY + state.panY + state.zoom * syProj,
    ];
  }

  function pt(ox, oy, u, v, w) {
    const [X, Y, Z] = worldOf(ox, oy, u, v, w);
    return projectWorld(X, Y, Z);
  }

  // Exact Euclidean distance from camera pinhole to world point (larger = farther, painted earlier).
  function depthAt(ox, oy, u, v, w) {
    const [X, Y, Z] = worldOf(ox, oy, u, v, w);
    const { camX, camY, camZ } = basis();
    return Math.hypot(camX - X, camY - Y, camZ - Z);
  }

  // True 6-face outward-normal culling: returns [sideFace(±X), frontOrBackFace(±Y), topOrBottomFace(±Z)].
  function boxFaces(ox, oy, [u, v, w, du, dv, dw]) {
    const [bx, by, bz] = worldOf(ox, oy, u + du * 0.5, v + dv * 0.5, w + dw * 0.5);
    const { camX, camY, camZ } = basis();
    const sideU = (camX - bx) >= 0 ? du : 0;
    const frontV = (camY - by) <= 0 ? 0 : dv;
    const topW = (camZ - bz) >= 0 ? dw : 0;
    const q = (a, b, c) => pt(ox, oy, u + a, v + b, w + c);
    return [
      [q(sideU, 0, 0), q(sideU, dv, 0), q(sideU, dv, dw), q(sideU, 0, dw)],
      [q(0, frontV, 0), q(du, frontV, 0), q(du, frontV, dw), q(0, frontV, dw)],
      [q(0, 0, topW), q(du, 0, topW), q(du, dv, topW), q(0, dv, topW)],
    ];
  }

  function track(fn) {
    fn();
    updaters.push(fn);
  }

  function onChange(fn) {
    listeners.push(fn);
  }

  function refresh() {
    for (let i = 0; i < updaters.length; i++) updaters[i]();
    for (let i = 0; i < listeners.length; i++) listeners[i](state);
  }

  function setPreset(name) {
    state.preset = name;
    if (name === 'plan') {
      state.yaw = -baseYaw;
      state.pitch = 1.42;
      state.zoom = 0.92;
      state.panX = 0;
      state.panY = 8;
    } else if (name === 'front') {
      state.yaw = -baseYaw;
      state.pitch = 0.08;
      state.zoom = 0.98;
      state.panX = 0;
      state.panY = -4;
    } else if (name === 'iso') {
      state.yaw = (dxVal < 0 ? 0.785 : -0.785) - baseYaw;
      state.pitch = 0.615;
      state.zoom = 0.94;
      state.panX = 0;
      state.panY = 6;
    } else {
      state.preset = 'cutaway';
      state.yaw = 0;
      state.pitch = defaultPitch;
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
    }
    refresh();
  }

  function adjustZoom(factor) {
    state.preset = 'custom';
    state.zoom = clamp(Math.round(state.zoom * factor * 100) / 100, minZoom, maxZoom);
    refresh();
  }

  function orbitBy(dYaw, dPitch) {
    state.preset = 'custom';
    let nextYaw = state.yaw + dYaw;
    while (nextYaw > Math.PI) nextYaw -= Math.PI * 2;
    while (nextYaw < -Math.PI) nextYaw += Math.PI * 2;
    state.yaw = nextYaw;
    state.pitch = clamp(state.pitch + dPitch, 0.07, 1.38);
    refresh();
  }

  function panBy(dxPx, dyPx) {
    state.preset = 'custom';
    state.panX = clamp(state.panX + dxPx, -360, 360);
    state.panY = clamp(state.panY + dyPx, -260, 260);
    refresh();
  }

  let justDragged = false;

  function consumeDrag() {
    const v = justDragged;
    justDragged = false;
    return v;
  }

  function registerSvg(node) {
    if (!node) return;
    const svg = String(node.tagName).toUpperCase() === 'SVG'
      ? node
      : node.querySelector?.('svg') ?? null;
    if (svg) {
      shaderTargets.add(svg);
      svg.setAttribute?.('data-shader', state.shader);
      applySvgScaleFloor(svg);
      if (!observedSvgs.has(svg) && typeof ResizeObserver === 'function') {
        observedSvgs.add(svg);
        const ro = new ResizeObserver(() => applySvgScaleFloor(svg));
        try { ro.observe(svg); } catch { /* mock DOM nodes */ }
        toolbarCleanups.push(() => {
          try { ro.disconnect(); } catch { /* noop */ }
        });
      }
    }
  }

  function setShader(mode) {
    state.shader = (mode === 'xray' || mode === 'variance') ? mode : 'cad';
    for (const svg of shaderTargets) svg.setAttribute?.('data-shader', state.shader);
    refresh();
  }

  function stopOrbit() {
    if (orbitTimer !== null) {
      clearInterval(orbitTimer);
      orbitTimer = null;
    }
    if (state.orbiting) {
      state.orbiting = false;
      for (let i = 0; i < listeners.length; i++) listeners[i](state);
    }
  }

  function toggleOrbit() {
    if (orbitTimer !== null) {
      stopOrbit();
      return false;
    }
    if (prefersReducedMotion()) return false;
    state.orbiting = true;
    orbitTimer = setInterval(() => {
      if (prefersReducedMotion()) {
        stopOrbit();
        return;
      }
      orbitBy(0.022, 0);
    }, 48);
    for (let i = 0; i < listeners.length; i++) listeners[i](state);
    return true;
  }

  // Mounts a live rotating 3D X-Y-Z axis triad in the corner of an SVG viewport.
  function mountGizmo(makeSvgFn, svg, { x = 838, y = 76, scale = 18 } = {}) {
    registerSvg(svg);
    const g = makeSvgFn('g', { class: 'cad-gizmo', 'aria-hidden': 'true' });
    const ring = makeSvgFn('circle', { class: 'cad-gizmo-ring', cx: x, cy: y, r: scale + 7 });
    g.append(ring);
    const axes = [
      ['X', [1, 0, 0]],
      ['Y', [0, 1, 0]],
      ['Z', [0, 0, 1]],
    ].map(([name, vec]) => {
      const line = makeSvgFn('line', { class: `cad-gizmo-axis cad-axis-${name.toLowerCase()}`, 'data-axis': name, x1: x, y1: y, x2: x, y2: y });
      const label = makeSvgFn('text', { class: 'cad-gizmo-label', 'text-anchor': 'middle', x, y }, name);
      g.append(line, label);
      return { name, vec, line, label };
    });
    svg.append(g);

    track(() => {
      const { Rx, Ry, Ux, Uy, Uz } = basis();
      const labelInputs = [];
      for (const axis of axes) {
        const [ux, uy, uz] = axis.vec;
        const px = ux * Rx + uy * Ry;
        const py = -(ux * Ux + uy * Uy + uz * Uz);
        const ex = r1(x + px * scale);
        const ey = r1(y + py * scale);
        const mag = Math.max(0.25, Math.hypot(px, py));
        const lx = r1(x + (px / mag) * (scale * Math.max(0.45, mag) + 7));
        const ly = r1(y + (py / mag) * (scale * Math.max(0.45, mag) + 7) + 4);
        axis.line.setAttribute('x2', ex);
        axis.line.setAttribute('y2', ey);
        labelInputs.push({
          id: axis.name,
          axis,
          ...estimateTextBox(lx, ly, axis.name, { fontSize: 12, anchor: 'middle', padX: 2, padY: 1 }),
        });
      }
      const span = scale + 20;
      const placed = placeLabelsGreedy(
        labelInputs,
        { x: x - span, y: y - span, width: span * 2, height: span * 2 },
        { gap: 2, pad: 1 },
      );
      for (const p of placed) {
        const [tx, ty] = boxToTextPoint(p, { fontSize: 12, anchor: 'middle', padX: 2, padY: 1 });
        p.axis.label.setAttribute('x', tx);
        p.axis.label.setAttribute('y', ty);
      }
    });
    return g;
  }

  function attachStage(stageEl) {
    registerSvg(stageEl);
    if (stageEl?.getAttribute && stageEl.getAttribute('tabindex') === null) {
      stageEl.setAttribute('tabindex', '0');
    }
    stageEl?.setAttribute?.('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown + - 0 r');
    let drag = null;
    bindEvent(stageEl, 'keydown', event => {
      if (event.target && event.target !== stageEl && event.target.closest?.('button, input, select, a, [role="button"]')) {
        return;
      }
      const key = event.key;
      if (key === 'ArrowLeft') { stopOrbit(); orbitBy(-0.085, 0); event.preventDefault?.(); }
      else if (key === 'ArrowRight') { stopOrbit(); orbitBy(0.085, 0); event.preventDefault?.(); }
      else if (key === 'ArrowUp') { stopOrbit(); orbitBy(0, 0.065); event.preventDefault?.(); }
      else if (key === 'ArrowDown') { stopOrbit(); orbitBy(0, -0.065); event.preventDefault?.(); }
      else if (key === '+' || key === '=') { adjustZoom(1.16); event.preventDefault?.(); }
      else if (key === '-' || key === '_') { adjustZoom(1 / 1.16); event.preventDefault?.(); }
      else if (key === '0') { stopOrbit(); setShader('cad'); setPreset('cutaway'); event.preventDefault?.(); }
      else if (key === 'r' || key === 'R') { toggleOrbit(); event.preventDefault?.(); }
    });
    bindEvent(stageEl, 'pointerdown', event => {
      if (event.button !== undefined && event.button !== 0 && event.button !== 1) return;
      stopOrbit();
      justDragged = false;
      const sx = event.clientX ?? 0;
      const sy0 = event.clientY ?? 0;
      drag = {
        id: event.pointerId ?? 1,
        startX: sx,
        startY: sy0,
        x: sx,
        y: sy0,
        pan: Boolean(event.shiftKey || event.button === 1),
        moved: false,
        captured: false,
      };
    });
    bindEvent(stageEl, 'pointermove', event => {
      if (!drag || (event.pointerId !== undefined && event.pointerId !== drag.id)) return;
      const nx = event.clientX ?? drag.x;
      const ny = event.clientY ?? drag.y;
      if (!drag.moved && Math.hypot(nx - drag.startX, ny - drag.startY) < 3) return;
      if (!drag.captured) {
        try {
          stageEl.setPointerCapture?.(drag.id);
          drag.captured = true;
        } catch {}
      }
      const mx = nx - drag.x;
      const my = ny - drag.y;
      drag.moved = true;
      drag.x = nx;
      drag.y = ny;
      if (drag.pan) panBy(mx, my);
      else orbitBy(mx * 0.0075, -my * 0.006);
    });
    const endDrag = event => {
      if (!drag || (event?.pointerId !== undefined && event.pointerId !== drag.id)) return;
      if (drag.moved) justDragged = true;
      if (drag.captured) {
        try { stageEl.releasePointerCapture?.(drag.id); } catch {}
      }
      drag = null;
    };
    bindEvent(stageEl, 'pointerup', endDrag);
    bindEvent(stageEl, 'pointercancel', endDrag);
    bindEvent(stageEl, 'wheel', event => {
      event.preventDefault?.();
      const dyWheel = Number(event.deltaY ?? 0);
      adjustZoom(dyWheel < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });
  }

  function createToolbar(makeEl, classPrefix = 'tw', toolbarOpts = {}) {
    if (classPrefix && typeof classPrefix === 'object') {
      toolbarOpts = classPrefix;
      classPrefix = 'tw';
    }
    if (toolbarOpts.svg) registerSvg(toolbarOpts.svg);
    const bar = makeEl('div', { class: `${classPrefix}-cam-bar cad-hud-bar`, role: 'toolbar', 'aria-label': '3D viewport camera and shader controls' });
    const readout = makeEl('span', { class: `${classPrefix}-cam-readout cad-hud-readout` }, '3D Cutaway · 100%');
    const presetButtons = [
      ['cutaway', '3D Cutaway'],
      ['iso', 'Orbit 3D'],
      ['plan', 'Top plan'],
      ['front', 'Section'],
    ].map(([id, label]) => {
      const btn = makeEl('button', {
        type: 'button',
        class: `chip ${classPrefix}-cam-btn`,
        'data-cam-preset': id,
        'aria-pressed': id === 'cutaway' ? 'true' : 'false',
      }, label);
      bindEvent(btn, 'click', () => { stopOrbit(); setPreset(id); });
      return { id, btn };
    });

    const shaderButtons = [
      ['cad', 'CAD'],
      ['xray', 'X-Ray'],
      ['variance', 'Variance'],
    ].map(([id, label]) => {
      const btn = makeEl('button', {
        type: 'button',
        class: `chip ${classPrefix}-cam-btn cad-shader-btn`,
        'data-shader-mode': id,
        'aria-pressed': id === state.shader ? 'true' : 'false',
      }, label);
      bindEvent(btn, 'click', () => {
        if (bar.parentNode) registerSvg(bar.parentNode);
        setShader(id);
      });
      return { id, btn };
    });

    const autoOrbitBtn = makeEl('button', {
      type: 'button',
      class: `chip ${classPrefix}-cam-btn`,
      'data-cam-action': 'auto-orbit',
      'aria-pressed': 'false',
      'aria-label': 'Auto-orbit 3D turntable',
    }, 'Turntable');
    function syncOrbitMotionGuard() {
      const blocked = prefersReducedMotion();
      if (blocked) {
        autoOrbitBtn.setAttribute('aria-disabled', 'true');
        autoOrbitBtn.setAttribute('title', 'Turntable disabled while reduced motion is active');
      } else {
        autoOrbitBtn.removeAttribute?.('aria-disabled');
        autoOrbitBtn.setAttribute('title', 'Auto-orbit 3D turntable');
      }
      return blocked;
    }
    syncOrbitMotionGuard();
    bindEvent(autoOrbitBtn, 'click', () => {
      if (syncOrbitMotionGuard()) {
        autoOrbitBtn.setAttribute('aria-pressed', 'false');
        const pct = Math.round(state.zoom * 100);
        readout.textContent = `Reduced motion · ${pct}%`;
        return;
      }
      toggleOrbit();
    });

    const zoomOut = makeEl('button', {
      type: 'button',
      class: `chip ${classPrefix}-cam-btn`,
      'data-cam-action': 'zoom-out',
      'aria-label': 'Zoom out 3D view',
    }, '−');
    bindEvent(zoomOut, 'click', () => adjustZoom(1 / 1.18));

    const zoomIn = makeEl('button', {
      type: 'button',
      class: `chip ${classPrefix}-cam-btn`,
      'data-cam-action': 'zoom-in',
      'aria-label': 'Zoom in 3D view',
    }, '+');
    bindEvent(zoomIn, 'click', () => adjustZoom(1.18));

    const reset = makeEl('button', {
      type: 'button',
      class: `chip ${classPrefix}-cam-btn`,
      'data-cam-action': 'reset',
    }, 'Reset 3D');
    bindEvent(reset, 'click', () => { stopOrbit(); setShader('cad'); setPreset('cutaway'); });

    const theaterBtn = makeEl('button', {
      type: 'button',
      class: `chip ${classPrefix}-cam-btn cad-theater-btn`,
      'data-theater-toggle': 'true',
      'aria-pressed': 'false',
    }, 'Theater ⤢');

    function resolveTheaterRoot() {
      if (toolbarOpts.theaterRoot) return toolbarOpts.theaterRoot;
      let cur = bar.parentNode;
      let fallback = cur;
      while (cur) {
        const cls = String(cur.className ?? '');
        if (/\b(?:tw-root|pl-root|cf-root|bt-root)\b/.test(cls)) return cur;
        fallback = cur;
        cur = cur.parentNode;
      }
      return fallback;
    }

    function setTheater(active) {
      const target = resolveTheaterRoot();
      if (!target?.classList) return;
      const next = active === undefined ? !target.classList.contains('tw-theater') : Boolean(active);
      target.classList.toggle('tw-theater', next);
      theaterBtn.setAttribute('aria-pressed', String(next));
      theaterBtn.textContent = next ? 'Exit theater' : 'Theater ⤢';
    }

    const presetGroup = makeEl('div', { class: 'cad-seg-group', role: 'group', 'aria-label': 'Camera presets' });
    for (const p of presetButtons) presetGroup.append(p.btn);

    const shaderGroup = makeEl('div', { class: 'cad-seg-group', role: 'group', 'aria-label': '3D shader modes' });
    for (const s of shaderButtons) shaderGroup.append(s.btn);

    const moreMenu = makeEl('details', { class: 'cad-more-menu' });
    const moreSummary = makeEl('summary', { class: `chip ${classPrefix}-cam-btn cad-more-btn` }, 'More');
    const morePop = makeEl('div', { class: 'cad-more-pop', role: 'group', 'aria-label': 'Additional 3D controls' });
    const hint = makeEl('span', { class: `${classPrefix}-cam-hint` }, 'Drag or Arrows to rotate · Scroll or +/− to zoom · 0 reset');
    morePop.append(autoOrbitBtn, zoomOut, zoomIn, reset, theaterBtn, hint);
    moreMenu.append(moreSummary, morePop);

    const closeMoreMenu = restoreFocus => {
      if (moreMenu.getAttribute?.('open') !== null || moreMenu.open) {
        moreMenu.removeAttribute?.('open');
        moreMenu.open = false;
        if (restoreFocus) moreSummary.focus?.();
      }
    };
    bindEvent(moreMenu, 'keydown', ev => {
      if (ev.key === 'Escape') {
        ev.stopPropagation?.();
        closeMoreMenu(true);
      }
    });

    const cleanups = [];
    bindEvent(theaterBtn, 'click', () => setTheater());
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      const onEsc = ev => {
        if (ev.key === 'Escape') {
          closeMoreMenu(false);
          setTheater(false);
        }
      };
      document.addEventListener('keydown', onEsc);
      const removeEsc = () => document.removeEventListener?.('keydown', onEsc);
      cleanups.push(removeEsc);
      toolbarOpts.signal?.addEventListener?.('abort', () => {
        removeEsc();
        stopOrbit();
      }, { once: true });
    }
    toolbarCleanups.push(...cleanups);

    bar.append(
      presetGroup,
      shaderGroup,
      moreMenu,
      readout,
    );

    onChange(s => {
      syncOrbitMotionGuard();
      for (const p of presetButtons) {
        p.btn.setAttribute('aria-pressed', String(s.preset === p.id));
      }
      for (const sh of shaderButtons) {
        sh.btn.setAttribute('aria-pressed', String(s.shader === sh.id));
      }
      autoOrbitBtn.setAttribute('aria-pressed', String(Boolean(s.orbiting)));
      const azDeg = Math.round((s.yaw * 180) / Math.PI);
      const elDeg = Math.round((s.pitch * 180) / Math.PI);
      const pct = Math.round(s.zoom * 100);
      readout.textContent = s.preset === 'cutaway' && pct === 100 && azDeg === 0
        ? '3D Cutaway · 100%'
        : `Yaw ${azDeg >= 0 ? '+' : ''}${azDeg}° · Pitch ${elDeg}° · ${pct}%`;
    });

    return bar;
  }

  return {
    SVG_NS,
    r1,
    depth,
    basis,
    worldOf,
    projectWorld,
    state,
    get shader() { return state.shader; },
    get orbiting() { return state.orbiting; },
    pt,
    depthAt,
    boxFaces,
    track,
    onChange,
    refresh,
    setPreset,
    setShader,
    toggleOrbit,
    stopOrbit,
    mountGizmo,
    registerSvg,
    adjustZoom,
    orbitBy,
    orbit: orbitBy,
    panBy,
    consumeDrag,
    attachStage,
    createToolbar,
    dispose() {
      stopOrbit();
      while (toolbarCleanups.length) toolbarCleanups.pop()();
    },
  };
}
