// Shared zero-dependency 3D CAD stage, depth-sorted solid primitives, replay scrubber
// and domain ontology workbench built on src/cad3d.mjs. Token-pure; zero raw colours.

import { applySvgScaleFloor, createCadRig, bindEvent, createSpatialActions, createStressControl } from './cad3d.mjs';
import { FOLIO_DASHBOARD_IDS } from './catalogue.mjs';
import { parseScenarioQuery } from './url-state.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';
let suppressBusinessSvgHeader = false;

const KPI_NUM = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
const KPI_QUALIFIER = '(\\s+(?:vs|versus)\\s+[A-Za-z][A-Za-z ]{0,23})?';
const FOLIO_KPI_SYMBOL = new RegExp(`^(?:([€£$])([+\\u2212-]?)|([+\\u2212-]?)([€£$]?))${KPI_NUM}${KPI_QUALIFIER}$`);
const FOLIO_KPI_CODE_SUFFIX = new RegExp(`^([+\\u2212-]?)${KPI_NUM}\\s*(EUR|USD|GBP)(?:\\s*([kKmMbB]))?${KPI_QUALIFIER}$`);
const FOLIO_KPI_CODE_PREFIX = new RegExp(`^([+\\u2212-]?)(EUR|USD|GBP)\\s*${KPI_NUM}(?:\\s*([kKmMbB]))?${KPI_QUALIFIER}$`);
const KPI_CODE_SYMBOL = { EUR: '€', USD: '$', GBP: '£' };
const KPI_SCALE = { k: 1e3, m: 1e6, b: 1e9 };

// Normalises the three accepted shapes to { sign, currency, num, scale, qualifier } or null.
function parseFolioKpi(text) {
  let m = FOLIO_KPI_SYMBOL.exec(text);
  if (m) return { sign: m[2] || m[3] || '', currency: m[1] || m[4] || '', num: m[5], scale: 1, qualifier: m[6] ?? '', plain: !(m[1] || m[4]) };
  m = FOLIO_KPI_CODE_SUFFIX.exec(text);
  if (m) return { sign: m[1], currency: KPI_CODE_SYMBOL[m[3]], num: m[2], scale: m[4] ? KPI_SCALE[m[4].toLowerCase()] : 1, qualifier: m[5] ?? '', plain: false };
  m = FOLIO_KPI_CODE_PREFIX.exec(text);
  if (m) return { sign: m[1], currency: KPI_CODE_SYMBOL[m[2]], num: m[3], scale: m[4] ? KPI_SCALE[m[4].toLowerCase()] : 1, qualifier: m[5] ?? '', plain: false };
  return null;
}

// D100.3 + D101.3: deterministic compact KPI figure (3 significant digits from 10,000). Matches the whole string
// (optional leading sign, symbol or currency code, optional "vs <phrase>" qualifier); anything else, any figure
// under 100 and any bare year comes back unchanged so ratios and units keep their format.
export function formatFolioKpiValue(raw) {
  const text = String(raw ?? '');
  const parsed = parseFolioKpi(text.trim());
  if (!parsed) return text;
  const { sign, currency, num, scale, qualifier, plain } = parsed;
  if (plain && !sign && /^\d{4}$/.test(num) && Number(num) >= 1900 && Number(num) <= 2099) return text;
  const magnitude = Number(num.replaceAll(',', '')) * scale;
  if (!Number.isFinite(magnitude) || magnitude < 100) return text;
  const prefix = `${sign ? (sign === '+' ? '+' : '\u2212') : ''}${currency}`;
  return `${compactMagnitude(prefix, magnitude)}${qualifier}`;
}

function compactMagnitude(prefix, magnitude) {
  if (magnitude < 10000) return `${prefix}${String(Math.round(magnitude)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
  const units = [[1e9, 'B'], [1e6, 'M'], [1e3, 'k']];
  let index = units.findIndex(([size]) => magnitude >= size);
  for (;;) {
    const [size, suffix] = units[index];
    const scaled = Number((magnitude / size).toPrecision(12));
    const decimals = Math.max(0, 3 - (Math.floor(Math.log10(scaled)) + 1));
    const factor = 10 ** decimals;
    const rounded = Math.round(scaled * factor) / factor;
    if (rounded >= 1000 && index > 0) { index -= 1; continue; }
    return `${prefix}${rounded.toFixed(decimals)}${suffix}`;
  }
}

const PROSE_SYMBOL_FIGURE = /(?<=^|[\s(])[+\u2212-]?[€£$]\d{1,3}(?:,\d{3})+(?:\.\d+)?|[€£$]\d{1,3}(?:,\d{3})+(?:\.\d+)?/g;
const PROSE_CODE_FIGURE = /(?<=^|[\s(])[+\u2212-]?\d+(?:\.\d+)?\s*(?:EUR|USD|GBP)\s*[kmbKMB]\b/g;

// D101.3: compacts inline currency figures in headline prose; every other character stays byte-identical.
export function compactFolioProseFigures(text) {
  return String(text ?? '')
    .replace(PROSE_SYMBOL_FIGURE, figure => formatFolioKpiValue(figure))
    .replace(PROSE_CODE_FIGURE, figure => formatFolioKpiValue(figure));
}

function isDomChild(value) {
  return value !== null && typeof value === 'object' && ('nodeType' in value || 'tagName' in value);
}

export function makeEl(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = String(v);
    else node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child === undefined || child === null || child === false) continue;
    if (isDomChild(child)) {
      node.appendChild(child);
    } else if (children.length === 1) {
      node.textContent = String(child);
    } else if (typeof document?.createTextNode === 'function') {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      const span = document.createElement('span');
      span.textContent = String(child);
      node.appendChild(span);
    }
  }
  return node;
}

export function makeSvg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child === undefined || child === null || child === false) continue;
    if (isDomChild(child)) {
      node.appendChild(child);
    } else if (children.length === 1) {
      node.textContent = String(child);
    } else if (typeof document?.createTextNode === 'function') {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      const tspan = document.createElementNS(SVG_NS, 'tspan');
      tspan.textContent = String(child);
      node.appendChild(tspan);
    }
  }
  return node;
}

// ---------------------------------------------------------------------------
// D75 companion desk kit: frame, controls, SVG shell, ledger and verdict footer.
// Geometry is SVG attributes only; state colours come from classes, never style attributes.
// ---------------------------------------------------------------------------
export const REHEARSAL_BADGE = 'Rehearsal · session only';
export const signedInt = n => (n < 0 ? `\u2212${Math.abs(n)}` : n > 0 ? `+${n}` : '0');
// Desk figures spell the currency so they read "EUR 114.00" and stay greppable.
export const eurText = cents => `${cents < 0 ? '\u2212' : ''}EUR ${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const signedEurText = cents => `${cents > 0 ? '+' : ''}${eurText(cents)}`;

function parseSlotMetricValue(str) {
  const text = String(str ?? '').trim();
  if (!text || /\b(?:unknown|suppressed|withheld|silent|missing|unestimated)\b|^< ?5\b/i.test(text)) {
    return { missing: true, num: null, unit: '', raw: text || 'Unknown' };
  }
  const m = /^([+-]?\d+(?:,\d{3})*(?:\.\d+)?)\s*(.*)$/.exec(text.replace(/\u2212/g, '-').replace(/^[€$£]/, ''));
  if (!m) return { missing: false, num: null, unit: '', raw: text };
  const num = Number(m[1].replaceAll(',', ''));
  return Number.isFinite(num)
    ? { missing: false, num, unit: m[2].trim(), raw: text }
    : { missing: false, num: null, unit: '', raw: text };
}

// D80c pure 3-slot KPI comparison matrix. Unknown / silent / <5 cells stay explicit and never coerce to 0.
export function compareScenarioSlots(slotState = {}, currentKpis = []) {
  const labels = [];
  const addLabels = list => {
    for (const item of list ?? []) {
      if (item?.label && !labels.includes(item.label)) labels.push(item.label);
    }
  };
  addLabels(slotState.base?.kpis);
  addLabels(slotState.stress?.kpis);
  addLabels(slotState.mitigated?.kpis);
  addLabels(currentKpis);

  const findVal = (snap, label) => {
    if (!snap || !Array.isArray(snap.kpis)) return 'Not pinned';
    const hit = snap.kpis.find(k => k.label === label);
    return hit ? String(hit.value ?? 'Unknown') : 'Unknown';
  };

  return labels.slice(0, 6).map(label => {
    const base = findVal(slotState.base, label);
    const stress = findVal(slotState.stress, label);
    const mitigated = findVal(slotState.mitigated, label);
    const curHit = (currentKpis ?? []).find(k => k.label === label);
    const current = curHit ? String(curHit.value ?? 'Unknown') : 'Unknown';

    let deltaVsBase = 'Set Base';
    if (slotState.base) {
      const targetRaw = slotState.mitigated ? mitigated : current;
      const a = parseSlotMetricValue(base);
      const b = parseSlotMetricValue(targetRaw);
      if (a.missing || b.missing) {
        deltaVsBase = 'Unknown';
      } else if (base === targetRaw) {
        deltaVsBase = '0 (unchanged)';
      } else if (a.num !== null && b.num !== null && a.unit === b.unit) {
        const diff = Math.round((b.num - a.num) * 100) / 100;
        const sign = diff > 0 ? '+' : '';
        deltaVsBase = `${sign}${diff}${a.unit ? ` ${a.unit}` : ''}`;
      } else {
        deltaVsBase = `${base} \u2192 ${targetRaw}`;
      }
    }
    return { label, base, stress, mitigated, current, deltaVsBase };
  });
}

export function deskFrame(makeEl, { attr, value, label, title, hint, badges = [] }) {
  const wrap = makeEl('section', { class: 'tw-companion-card tw-d75', [attr]: value, 'aria-label': label });
  const head = makeEl('div', { class: 'tw-companion-head' });
  head.append(makeEl('strong', {}, title), makeEl('span', { class: 'tw-companion-hint' }, hint), ...badges);
  wrap.append(head);
  return wrap;
}

export function deskSegment(makeEl, { label, attr, options, current, onPick }) {
  const group = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': label });
  for (const [value, text] of options) {
    const on = String(value) === String(current);
    const btn = makeEl('button', {
      type: 'button', class: `chip tw-desk-btn${on ? ' is-active' : ''}`, 'aria-pressed': String(on), [`data-${attr}`]: value,
    }, text);
    btn.addEventListener('click', () => {
      onPick(value);
      refocus(`[data-${attr}="${value}"]`);
    });
    group.append(btn);
  }
  return group;
}

// Companion desks are rebuilt on every render, so keyboard focus is restored to the same lever.
function refocus(selector) {
  if (typeof document === 'undefined') return;
  document.querySelector?.(selector)?.focus?.();
}

export function deskStepper(makeEl, { label, attr, value, min, max, text, onChange, by = 1 }) {
  const group = makeEl('div', { class: 'tw-ctrl-group tw-desk-stepper', role: 'group', 'aria-label': label });
  const step = (delta, selector) => {
    onChange(Math.max(min, Math.min(max, value + delta * by)));
    refocus(selector);
  };
  const dec = makeEl('button', { type: 'button', class: 'chip tw-desk-btn', 'aria-label': `Decrease ${label}`, [`data-${attr}-dec`]: '', disabled: value <= min }, '\u2212');
  const inc = makeEl('button', { type: 'button', class: 'chip tw-desk-btn', 'aria-label': `Increase ${label}`, [`data-${attr}-inc`]: '', disabled: value >= max }, '+');
  const out = makeEl('span', {
    class: 'tw-desk-readout', role: 'spinbutton', tabindex: '0', 'aria-label': label,
    'aria-valuenow': value, 'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuetext': text, [`data-${attr}-val`]: value,
  }, text);
  const valSel = `[data-${attr}-val]`;
  dec.addEventListener('click', () => step(-1, value - by <= min ? valSel : `[data-${attr}-dec]`));
  inc.addEventListener('click', () => step(1, value + by >= max ? valSel : `[data-${attr}-inc]`));
  out.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowRight') { ev.preventDefault?.(); step(1, valSel); }
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowLeft') { ev.preventDefault?.(); step(-1, valSel); }
  });
  group.append(dec, out, inc);
  return group;
}

export function deskSvg(makeSvg, { key, label, attrs = {} }) {
  const svg = makeSvg('svg', { class: 'tw-desk-svg', 'data-d75-visual': key, viewBox: '0 0 520 200', role: 'img', 'aria-label': label, ...attrs });
  const defs = makeSvg('defs');
  for (const [suffix, cls] of [['n', 'tw-d-hatch-line'], ['c', 'tw-d-hatch-line is-cmp']]) {
    const pattern = makeSvg('pattern', { id: `tw-dh-${suffix}-${key}`, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    pattern.append(makeSvg('line', { x1: 0, y1: 0, x2: 0, y2: 6, class: cls }));
    defs.append(pattern);
  }
  svg.append(defs);
  return { svg, hatch: `url(#tw-dh-n-${key})`, hatchCmp: `url(#tw-dh-c-${key})` };
}

export function deskLedger(makeEl, label, cols, rows) {
  const wrap = makeEl('div', { class: 'tw-desk-ledger-wrap' });
  const table = makeEl('table', { class: 'tw-desk-ledger', 'aria-label': label });
  const headRow = makeEl('tr');
  cols.forEach(([text, num]) => headRow.append(makeEl('th', { scope: 'col', class: num ? 'is-num' : undefined }, text)));
  const thead = makeEl('thead');
  thead.append(headRow);
  const tbody = makeEl('tbody');
  for (const row of rows) {
    const tr = makeEl('tr');
    row.forEach((cell, i) => {
      const { t, cls } = typeof cell === 'object' ? cell : { t: cell };
      const classes = [cols[i]?.[1] ? 'is-num' : '', cls ?? ''].filter(Boolean).join(' ') || undefined;
      tr.append(makeEl(i === 0 ? 'th' : 'td', { scope: i === 0 ? 'row' : undefined, class: classes }, t));
    });
    tbody.append(tr);
  }
  table.append(thead, tbody);
  wrap.append(table);
  return wrap;
}

export function deskFoot(makeEl, verdict, extras = []) {
  const foot = makeEl('div', { class: 'tw-desk-foot' });
  foot.append(
    makeEl('p', { class: 'tw-desk-verdict', role: 'status', 'aria-live': 'polite' }, verdict),
    ...extras,
    makeEl('span', { class: 'tw-desk-rehearsal-badge', 'data-rehearsal-badge': 'session' }, REHEARSAL_BADGE),
  );
  return foot;
}

const MAX_WAVE = 10;
// signals_model.py emits 14 to 15 rows per wave for 16, 18 and 20, so 64 leaves ample headroom.
const MAX_FRAME_ROWS = 64;
const ENTITY_ID = /^[A-Za-z0-9_.:-]{1,32}$/;
const isPlainObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// Throws before any state or DOM changes, so a bad frame leaves the last good snapshot untouched.
export function validateWaveFrame(frame, expectedDomain) {
  if (!isPlainObject(frame)) throw Error('Telemetry frame must be an object');
  if (frame.domain !== expectedDomain) throw Error(`Telemetry frame is for "${frame.domain}", expected "${expectedDomain}"`);
  if (!Number.isInteger(frame.wave) || frame.wave < 1 || frame.wave > MAX_WAVE) throw Error(`Telemetry wave must be 1 to ${MAX_WAVE}`);
  if (!Array.isArray(frame.rows) || frame.rows.length < 1 || frame.rows.length > MAX_FRAME_ROWS) throw Error(`Telemetry frame must hold 1 to ${MAX_FRAME_ROWS} rows`);
  if (!frame.rows.every(isPlainObject)) throw Error('Telemetry rows must be objects');
  for (const row of frame.rows) {
    const eid = row.EntityId ?? row.DeviceId;
    if (typeof eid !== 'string' || !ENTITY_ID.test(eid)) throw Error('Telemetry row has a missing or malformed entity identifier');
  }
  return frame;
}

// Silent or stale means Unknown, never zero.
const isSilentRow = row => row.Value === null || row.Value === undefined || row.State === 'silent' ||
  Number(row.SilentSec) > 60 || String(row.Quality).toLowerCase() === 'stale';

const fmtPts = pts => pts.map(([x, y]) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`).join(' ');

function reducedMotion() {
  if (typeof document !== 'undefined' && document.documentElement?.classList?.contains('reduced')) return true;
  if (typeof matchMedia === 'function') return matchMedia('(prefers-reduced-motion: reduce)').matches;
  return false;
}

import { estimateTextBox, boxToTextPoint, placeLabelsGreedy } from './label-layout.mjs';

// Scene builder executed on each frame/camera refresh. All primitives are depth-sorted
// back-to-front using rig.depthAt so full 360-degree yaw orbit renders cleanly.
export function createScenePainter(rig, ox, oy, painterOpts = {}) {
  const items = [];
  const placedBadges = [];
  const placedDims = [];
  const pinItems = [];
  let htmlPinsMode = false;
  const stressPct = Number(painterOpts.stress ?? 0);
  const p = (u, v, w) => rig.pt(ox, oy, u, v, w);
  const d = (u, v, w) => rig.depthAt(ox, oy, u, v, w);

  function addRaw(depth, build) {
    items.push({ depth, build });
  }

  function addGroundShadow(u, v, w, du, dv, dw) {
    if ((rig.shader ?? 'cad') !== 'cad') return;
    if (dw <= 1 && w <= 0.2) return;
    const lift = Math.max(2, w + dw * 0.55);
    const su = Math.min(22, lift * 0.14 + 3.5);
    const sv = Math.min(0.28, lift * 0.0018 + 0.03);
    const shadowPts = [
      p(u + su, v + sv, 0.08),
      p(u + du + su, v + sv, 0.08),
      p(u + du + su, v + dv + sv, 0.08),
      p(u + su, v + dv + sv, 0.08),
    ];
    addRaw(d(u + du * 0.5, v + dv * 0.5, 0) + 335, () =>
      makeSvg('polygon', { class: 'cad-shadow', fill: 'url(#tw-ground-shadow-grad)', points: fmtPts(shadowPts), 'aria-hidden': 'true' }));
  }

  function addReticle(u, v, w, du, dv, dw, baseDepth) {
    const padU = Math.max(3, du * 0.08);
    const padV = Math.max(0.05, dv * 0.08);
    const topW = w + dw + 4;
    const topRing = [
      p(u - padU, v - padV, topW),
      p(u + du + padU, v - padV, topW),
      p(u + du + padU, v + dv + padV, topW),
      p(u - padU, v + dv + padV, topW),
    ];
    const baseRing = [
      p(u - padU, v - padV, 0.3),
      p(u + du + padU, v - padV, 0.3),
      p(u + du + padU, v + dv + padV, 0.3),
      p(u - padU, v + dv + padV, 0.3),
    ];
    const topMid = p(u + du * 0.5, v + dv * 0.5, topW);
    const botMid = p(u + du * 0.5, v + dv * 0.5, 0.3);
    addRaw(baseDepth - 215, () => {
      const g = makeSvg('g', { class: 'cad-reticle', 'aria-hidden': 'true' });
      g.append(
        makeSvg('polygon', { class: 'cad-reticle-base', points: fmtPts(baseRing) }),
        makeSvg('line', { class: 'cad-reticle-plumb', x1: topMid[0], y1: topMid[1], x2: botMid[0], y2: botMid[1] }),
        makeSvg('circle', { class: 'cad-reticle-dot', cx: botMid[0], cy: botMid[1], r: 2.6 }),
        makeSvg('polygon', { class: 'cad-reticle-ring', points: fmtPts(topRing) }),
      );
      return g;
    });
  }

  function addStressEnvelope(u, v, w, du, dv, dw, baseDepth) {
    if (!stressPct) return;
    const targetDw = Math.max(4, dw * (1 + stressPct * 0.012));
    const topW = w + targetDw;
    const envRing = [
      p(u, v, topW),
      p(u + du, v, topW),
      p(u + du, v + dv, topW),
      p(u, v + dv, topW),
    ];
    addRaw(baseDepth - 140, () =>
      makeSvg('polygon', { class: 'cad-stress-envelope', points: fmtPts(envRing), 'aria-hidden': 'true' }));
  }

  function slab(u0, v0, du, dv, thickness = 10, gridU = 60, gridV = 1) {
    const faces = rig.boxFaces(ox, oy, [u0, v0, -thickness, du, dv, thickness]);
    addRaw(d(u0 + du * 0.5, v0 + dv * 0.5, -thickness) + 400, () => {
      const g = makeSvg('g', { class: 'tw-slab-group', 'aria-hidden': 'true' });
      g.append(
        makeSvg('polygon', { class: 'tw-slab-side', points: fmtPts(faces[0]) }),
        makeSvg('polygon', { class: 'tw-slab-front', points: fmtPts(faces[1]) }),
        makeSvg('polygon', { class: 'tw-slab-top', points: fmtPts(faces[2]) }),
      );
      if (gridU > 0) {
        for (let u = u0 + gridU; u < u0 + du - 1; u += gridU) {
          const a = p(u, v0, 0.2);
          const b = p(u, v0 + dv, 0.2);
          g.append(makeSvg('line', { class: 'tw-grid-line', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }));
        }
      }
      if (gridV > 0) {
        for (let v = v0 + gridV; v < v0 + dv - 0.02; v += gridV) {
          const a = p(u0, v, 0.2);
          const b = p(u0 + du, v, 0.2);
          g.append(makeSvg('line', { class: 'tw-grid-line', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }));
        }
      }
      return g;
    });
  }

  function box(u, v, w, du, dv, dw, opts = {}) {
    const tone = opts.tone ?? 'neutral';
    const nodeId = opts.nodeId;
    const selected = Boolean(opts.selected);
    const hatched = Boolean(opts.hatched);
    const faces = rig.boxFaces(ox, oy, [u, v, w, du, dv, dw]);
    const depth = d(u + du * 0.5, v + dv * 0.5, w + dw * 0.5) + (opts.depthBias ?? 0);
    if (!opts.noShadow) addGroundShadow(u, v, w, du, dv, dw);
    if (nodeId && stressPct) addStressEnvelope(u, v, w, du, dv, dw, depth);
    if (selected) addReticle(u, v, w, du, dv, dw, depth);
    addRaw(depth, () => {
      const cls = `tw-solid tw-tone-${tone}${selected ? ' is-selected' : ''}${hatched ? ' is-hatched' : ''}${nodeId ? ' is-interactive' : ''}`;
      const g = makeSvg('g', { class: cls, 'data-node-id': nodeId, ...(opts.attrs ?? {}) });
      g.append(
        makeSvg('polygon', { class: 'tw-face-side', points: fmtPts(faces[0]) }),
        makeSvg('polygon', { class: 'tw-face-front', points: fmtPts(faces[1]) }),
        makeSvg('polygon', { class: 'tw-face-top', points: fmtPts(faces[2]) }),
      );
      if (hatched) {
        g.append(makeSvg('polygon', { class: 'tw-hatch-veil', points: fmtPts(faces[2]) }));
        g.append(makeSvg('polygon', { class: 'tw-hatch-veil', points: fmtPts(faces[1]) }));
      }
      return g;
    });
  }

  // Vertical faceted 3D cylinder (silos, vessels, turrets, columns, beacons).
  function cylinderV(cu, cv, w, rU, rV, h, opts = {}) {
    const sides = opts.sides ?? 16;
    const tone = opts.tone ?? 'neutral';
    const nodeId = opts.nodeId;
    const selected = Boolean(opts.selected);
    const hatched = Boolean(opts.hatched);
    const radV = opts.elliptical ? rV : (rU / (rig.depth || 59));
    const depth = d(cu, cv, w + h * 0.5) + (opts.depthBias ?? 0);
    if (!opts.noShadow) addGroundShadow(cu - rU, cv - radV, w, rU * 2, radV * 2, h);
    if (nodeId && stressPct) addStressEnvelope(cu - rU, cv - radV, w, rU * 2, radV * 2, h, depth);
    if (selected) addReticle(cu - rU, cv - radV, w, rU * 2, radV * 2, h, depth);
    addRaw(depth, () => {
      const cls = `tw-solid tw-cyl tw-tone-${tone}${selected ? ' is-selected' : ''}${hatched ? ' is-hatched' : ''}${nodeId ? ' is-interactive' : ''}`;
      const g = makeSvg('g', { class: cls, 'data-node-id': nodeId, ...(opts.attrs ?? {}) });
      const ringBot = [];
      const ringTop = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const u = cu + Math.cos(a) * rU;
        const v = cv + Math.sin(a) * radV;
        ringBot.push({ u, v, nx: Math.cos(a), ny: Math.sin(a), pt: p(u, v, w) });
        ringTop.push({ u, v, pt: p(u, v, w + h) });
      }
      const cam = rig.basis ? rig.basis() : null;
      const facets = [];
      for (let i = 0; i < sides; i++) {
        const n = (i + 1) % sides;
        const mu = (ringBot[i].u + ringBot[n].u) * 0.5;
        const mv = (ringBot[i].v + ringBot[n].v) * 0.5;
        const nx = (ringBot[i].nx + ringBot[n].nx) * 0.5;
        const ny = (ringBot[i].ny + ringBot[n].ny) * 0.5;
        if (cam && (nx * cam.Vx + ny * cam.Vy) < -0.15) continue;
        const fd = d(mu, mv, w + h * 0.5);
        const light = cam ? (nx * cam.Rx - ny * cam.Ry * 0.35) : (ringBot[n].pt[0] - ringBot[i].pt[0]);
        const shade = light <= 0.15 ? 'tw-face-front' : 'tw-face-side';
        facets.push({
          fd,
          shade,
          pts: [ringBot[i].pt, ringBot[n].pt, ringTop[n].pt, ringTop[i].pt],
        });
      }
      facets.sort((a, b) => b.fd - a.fd);
      for (const f of facets) {
        g.append(makeSvg('polygon', { class: f.shade, points: fmtPts(f.pts) }));
      }
      g.append(makeSvg('polygon', { class: 'tw-face-top', points: fmtPts(ringTop.map(x => x.pt)) }));
      if (hatched) {
        g.append(makeSvg('polygon', { class: 'tw-hatch-veil', points: fmtPts(ringTop.map(x => x.pt)) }));
      }
      return g;
    });
  }

  // Horizontal/axial 3D cylinder or hollow ring along U axis (shafts, bearings, seals, bores).
  function cylinderU(u0, u1, cv, cw, rW, rV, opts = {}) {
    const sides = opts.sides ?? 14;
    const innerRatio = opts.innerRatio ?? 0;
    const tone = opts.tone ?? 'neutral';
    const nodeId = opts.nodeId;
    const selected = Boolean(opts.selected);
    const depth = d((u0 + u1) * 0.5, cv, cw) + (opts.depthBias ?? 0);
    if (!opts.noShadow) addGroundShadow(Math.min(u0, u1), cv - rV, Math.max(0, cw - rW), Math.abs(u1 - u0), rV * 2, rW * 2);
    if (selected) addReticle(Math.min(u0, u1), cv - rV, Math.max(0, cw - rW), Math.abs(u1 - u0), rV * 2, rW * 2, depth);
    addRaw(depth, () => {
      const cls = `tw-solid tw-cyl tw-tone-${tone}${selected ? ' is-selected' : ''}${nodeId ? ' is-interactive' : ''}`;
      const g = makeSvg('g', { class: cls, 'data-node-id': nodeId });
      const leftOuter = [];
      const rightOuter = [];
      const leftInner = [];
      const rightInner = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const dv = Math.cos(a) * rV;
        const dw = Math.sin(a) * rW;
        leftOuter.push({ v: cv + dv, w: cw + dw, pt: p(u0, cv + dv, cw + dw) });
        rightOuter.push({ v: cv + dv, w: cw + dw, pt: p(u1, cv + dv, cw + dw) });
        if (innerRatio > 0) {
          leftInner.push(p(u0, cv + dv * innerRatio, cw + dw * innerRatio));
          rightInner.push(p(u1, cv + dv * innerRatio, cw + dw * innerRatio));
        }
      }
      const parts = [];
      for (let i = 0; i < sides; i++) {
        const n = (i + 1) % sides;
        const mv = (leftOuter[i].v + leftOuter[n].v) * 0.5;
        const mw = (leftOuter[i].w + leftOuter[n].w) * 0.5;
        const fd = d((u0 + u1) * 0.5, mv, mw);
        const isTop = mw >= cw;
        parts.push({
          fd,
          cls: isTop ? 'tw-face-top' : 'tw-face-side',
          pts: [leftOuter[i].pt, rightOuter[i].pt, rightOuter[n].pt, leftOuter[n].pt],
        });
      }
      parts.sort((a, b) => b.fd - a.fd);
      const dLeft = d(u0, cv, cw);
      const dRight = d(u1, cv, cw);
      const drawCap = (outerPts, innerPts) => {
        if (!innerPts.length) {
          return makeSvg('polygon', { class: 'tw-face-front', points: fmtPts(outerPts.map(x => x.pt)) });
        }
        const outerPath = outerPts.map((x, idx) => `${idx ? 'L' : 'M'}${rig.r1(x.pt[0])},${rig.r1(x.pt[1])}`).join(' ') + ' Z';
        const revInner = [...innerPts].reverse();
        const innerPath = revInner.map((pt, idx) => `${idx ? 'L' : 'M'}${rig.r1(pt[0])},${rig.r1(pt[1])}`).join(' ') + ' Z';
        return makeSvg('path', { class: 'tw-face-front', d: `${outerPath} ${innerPath}`, 'fill-rule': 'evenodd' });
      };
      const farCap = dLeft > dRight ? drawCap(leftOuter, leftInner) : drawCap(rightOuter, rightInner);
      const nearCap = dLeft > dRight ? drawCap(rightOuter, rightInner) : drawCap(leftOuter, leftInner);
      g.append(farCap);
      for (const part of parts) g.append(makeSvg('polygon', { class: part.cls, points: fmtPts(part.pts) }));
      g.append(nearCap);
      return g;
    });
  }

  // 3D polyline conduit / skybridge / cable / lineage arc.
  function pipe(points3d, opts = {}) {
    if (points3d.length < 2) return;
    const mid = points3d[Math.floor(points3d.length / 2)];
    const tone = opts.tone ?? 'action';
    const dashed = Boolean(opts.dashed);
    const pulse = Boolean(opts.pulse);
    const thick = opts.thick ?? false;
    addRaw(d(mid[0], mid[1], mid[2]) + (opts.depthBias ?? -2), () => {
      const pts = fmtPts(points3d.map(([u, v, w]) => p(u, v, w)));
      const g = makeSvg('g', { class: 'tw-pipe-group', 'aria-hidden': 'true', ...(opts.attrs ?? {}) });
      g.append(makeSvg('polyline', {
        class: `tw-pipe tw-pipe-${tone}${dashed ? ' is-dashed' : ''}${thick ? ' is-thick' : ''}`,
        points: pts,
      }));
      if (pulse) {
        g.append(makeSvg('polyline', { class: `tw-pipe-pulse tw-pipe-${tone}`, points: pts }));
      }
      return g;
    });
  }

  // Sloped canopy / pitched roof / ramp quad in 3D space.
  function quad(corners3d, opts = {}) {
    const avg = corners3d.reduce((acc, c) => [acc[0] + c[0] / 4, acc[1] + c[1] / 4, acc[2] + c[2] / 4], [0, 0, 0]);
    const tone = opts.tone ?? 'neutral';
    const nodeId = opts.nodeId;
    addRaw(d(avg[0], avg[1], avg[2]) + (opts.depthBias ?? 0), () =>
      makeSvg('polygon', {
        class: `tw-quad tw-tone-${tone}${opts.translucent ? ' is-translucent' : ''}${nodeId ? ' is-interactive' : ''}`,
        points: fmtPts(corners3d.map(([u, v, w]) => p(u, v, w))),
        'data-node-id': nodeId,
        ...(opts.attrs ?? {}),
      }));
  }

  // ISO engineering dimension line with arrowheads, extension ticks, and collision-free callout.
  function dimension(a3d, b3d, label, opts = {}) {
    const offsetY = opts.offsetY ?? 0;
    const mid = [(a3d[0] + b3d[0]) * 0.5, (a3d[1] + b3d[1]) * 0.5, (a3d[2] + b3d[2]) * 0.5];
    addRaw(d(mid[0], mid[1], mid[2]) - 180, () => {
      const a0 = p(a3d[0], a3d[1], a3d[2]);
      const b0 = p(b3d[0], b3d[1], b3d[2]);
      const a = [a0[0], a0[1] + offsetY];
      const b = [b0[0], b0[1] + offsetY];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const aw = 6.5;
      const ah = 2.6;
      const arrowPts = (tip, dir) => fmtPts([
        tip,
        [tip[0] - dir * ux * aw + nx * ah, tip[1] - dir * uy * aw + ny * ah],
        [tip[0] - dir * ux * aw - nx * ah, tip[1] - dir * uy * aw - ny * ah],
      ]);

      const rawX = (a[0] + b[0]) * 0.5;
      const rawY = (a[1] + b[1]) * 0.5 + (offsetY >= 0 ? 15 : -6);
      const est = estimateTextBox(rawX, rawY, label, { fontSize: 12, anchor: 'middle', padX: 3, padY: 1.5 });
      const [placed] = placeLabelsGreedy(
        [
          ...placedDims.map((prev, idx) => ({ ...prev, id: `prev-${idx}`, fixed: true })),
          { id: 'cur', ...est },
        ],
        { x: 12, y: 20, width: 856, height: 426 },
        { gap: 4, pad: 4 },
      ).filter(it => it.id === 'cur');
      placedDims.push(placed);
      const [tx, ty] = boxToTextPoint(placed, { fontSize: 12, anchor: 'middle', padX: 3, padY: 1.5 });

      const g = makeSvg('g', { class: 'tw-dim', 'aria-hidden': 'true' });
      if (Math.abs(offsetY) >= 2) {
        g.append(
          makeSvg('line', { class: 'tw-dim-ext', x1: a0[0], y1: a0[1], x2: a[0], y2: a[1] }),
          makeSvg('line', { class: 'tw-dim-ext', x1: b0[0], y1: b0[1], x2: b[0], y2: b[1] }),
        );
      }
      g.append(
        makeSvg('line', { class: 'tw-dim-line', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }),
        makeSvg('polygon', { class: 'tw-dim-arrow', points: arrowPts(a, -1) }),
        makeSvg('polygon', { class: 'tw-dim-arrow', points: arrowPts(b, 1) }),
        makeSvg('text', { class: 'tw-dim-text', x: tx, y: ty, 'text-anchor': 'middle' }, label),
      );
      return g;
    });
  }

  // Billboard plaque anchored to a 3D coordinate (always upright, legible, and collision-free during 360 orbit).
  function badge(anchor3d, title, subtitle, opts = {}) {
    const tone = opts.tone ?? 'neutral';
    const nodeId = opts.nodeId;
    const selected = Boolean(opts.selected);
    const lift = opts.lift ?? 18;
    addRaw(d(anchor3d[0], anchor3d[1], anchor3d[2]) - 260, () => {
      const [ax, ay] = p(anchor3d[0], anchor3d[1], anchor3d[2]);
      const w = Math.max(76, Math.min(156, Math.max(title.length, (subtitle ?? '').length) * 6.1 + 18));
      const h = subtitle ? 30 : 19;
      let bx = Math.max(20 + w / 2, Math.min(860 - w / 2, Math.round(ax)));
      let by = Math.max(54 + h, Math.min(442, Math.round(ay - lift)));
      const padX = 5;
      const padY = 4;
      for (let pass = 0; pass < 12; pass += 1) {
        const hit = placedBadges.find(r =>
          Math.abs(bx - r.bx) < (w + r.w) * 0.5 + padX &&
          by - h - padY < r.by &&
          by + padY > r.by - r.h,
        );
        if (!hit) break;
        const nextUp = hit.by - hit.h - padY;
        if (nextUp - h >= 52) {
          by = nextUp;
        } else {
          const dir = bx >= hit.bx ? 1 : -1;
          bx = Math.max(20 + w / 2, Math.min(860 - w / 2, Math.round(hit.bx + dir * ((w + hit.w) * 0.5 + padX + 2))));
        }
      }
      placedBadges.push({ bx, by, w, h });
      const g = makeSvg('g', {
        class: `tw-pin tw-pin-${tone}${selected ? ' is-selected' : ''}${nodeId ? ' is-interactive' : ''}`,
        'data-node-id': nodeId,
      });
      const stemEl = makeSvg('line', { class: 'tw-pin-stem', x1: ax, y1: ay, x2: bx, y2: by });
      const anchorEl = makeSvg('circle', { class: 'tw-pin-anchor', cx: ax, cy: ay, r: 2.5 });
      g.append(stemEl, anchorEl);
      if (htmlPinsMode) {
        pinItems.push({ ax, ay, bx, by, lift, stemEl, anchorEl, title, subtitle, tone, nodeId, selected });
      } else {
        g.append(
          makeSvg('rect', { class: 'tw-pin-bg', x: bx - w / 2, y: by - h, width: w, height: h, rx: 4 }),
          makeSvg('text', { class: 'tw-pin-title', x: bx, y: by - (subtitle ? 16 : 6), 'text-anchor': 'middle' }, title),
        );
        if (subtitle) {
          g.append(makeSvg('text', { class: 'tw-pin-sub', x: bx, y: by - 5, 'text-anchor': 'middle' }, subtitle));
        }
      }
      return g;
    });
  }

  function flushInto(layer, hostSvg, pinLayer = null, makeElFn = null, onPinClick = null) {
    placedBadges.length = 0;
    placedDims.length = 0;
    pinItems.length = 0;
    htmlPinsMode = Boolean(pinLayer && makeElFn);
    items.sort((a, b) => b.depth - a.depth);
    const built = items.map(item => ({ depth: item.depth, el: item.build() }));
    const solidItems = built.filter(b => b.el?.classList?.contains?.('tw-solid'));
    if (solidItems.length >= 4) {
      const farCount = Math.max(1, Math.floor(solidItems.length * 0.35));
      for (let i = 0; i < farCount; i++) {
        const el = solidItems[i].el;
        if (!el.classList.contains('is-selected')) {
          el.classList.add('is-far-depth');
        }
      }
    }
    layer.replaceChildren(...built.map(b => b.el));
    if (htmlPinsMode) {
      const entries = pinItems.map((item, idx) => {
        const interactive = Boolean(item.nodeId);
        const chip = makeElFn(interactive ? 'button' : 'div', {
          type: interactive ? 'button' : undefined,
          class: `tw-pin-chip tw-pin-${item.tone}${item.selected ? ' is-selected' : ''}${interactive ? ' is-interactive' : ''}`,
          'data-node-id': item.nodeId,
          'aria-pressed': interactive ? String(Boolean(item.selected)) : undefined,
          'aria-hidden': interactive ? undefined : 'true',
        });
        chip.append(makeElFn('strong', { class: 'tw-pin-chip-title' }, item.title));
        if (item.subtitle) {
          chip.append(makeElFn('span', { class: 'tw-pin-chip-sub' }, item.subtitle));
        }
        if (interactive && typeof onPinClick === 'function') {
          chip.addEventListener?.('click', () => onPinClick(item.nodeId));
        }
        const priority = item.selected ? 4 : item.tone === 'warn' ? 3 : item.tone === 'action' ? 2 : interactive ? 1 : 0;
        return { item, chip, idx, priority };
      });
      pinLayer.replaceChildren(...entries.map(e => e.chip));

      const vpRect = hostSvg?.getBoundingClientRect?.();
      const liveDom = Boolean(
        typeof SVGElement === 'function' &&
        hostSvg instanceof SVGElement &&
        vpRect &&
        vpRect.width > 20 &&
        vpRect.height > 20,
      );
      const vpW = liveDom ? vpRect.width : 780;
      const vpH = liveDom ? vpRect.height : 408;
      const scaleX = vpW / 880;
      const scaleY = vpH / 460;

      const setChipCoords = (m, cxPx, byPx) => {
        const clampedX = Math.max(0, Math.min(vpW, cxPx));
        const clampedY = Math.max(0, Math.min(vpH, byPx));
        m.chip.style?.setProperty?.('--pin-x', `${((clampedX / vpW) * 100).toFixed(2)}%`);
        m.chip.style?.setProperty?.('--pin-y', `${((clampedY / vpH) * 100).toFixed(2)}%`);
        m.item.stemEl?.setAttribute?.('x2', String(rig.r1(clampedX / scaleX)));
        m.item.stemEl?.setAttribute?.('y2', String(rig.r1(clampedY / scaleY)));
      };

      const measured = entries.map(e => {
        const cRect = liveDom ? e.chip.getBoundingClientRect?.() : null;
        const maxChars = Math.max(String(e.item.title ?? '').length, String(e.item.subtitle ?? '').length);
        const wPx = cRect && cRect.width > 4 && cRect.width < vpW * 0.9 ? cRect.width : Math.max(48, Math.min(184, maxChars * 7.5 + 18));
        const hPx = cRect && cRect.height > 4 && cRect.height < 96 ? cRect.height : (e.item.subtitle ? 42 : 28);
        const anchorXPx = e.item.ax * scaleX;
        const anchorYPx = (e.item.ay - e.item.lift) * scaleY;
        return {
          ...e,
          wPx,
          hPx,
          rawX: anchorXPx - wPx * 0.5,
          rawY: anchorYPx - hPx,
        };
      });

      const isCompact = vpW < 560;
      const ordered = [...measured].sort((a, b) => b.priority - a.priority || a.idx - b.idx);
      const activeEntries = isCompact ? ordered.slice(0, 3) : ordered;
      const hiddenEntries = isCompact ? ordered.slice(3) : [];
      for (const hEntry of hiddenEntries) {
        setChipCoords(hEntry, hEntry.rawX + hEntry.wPx * 0.5, hEntry.rawY + hEntry.hPx);
        hEntry.chip.hidden = true;
        hEntry.item.stemEl?.setAttribute?.('display', 'none');
        hEntry.item.anchorEl?.setAttribute?.('display', 'none');
      }

      const topReserve = Math.max(28, Math.round(50 * scaleY));
      const botReserve = Math.max(18, Math.round(22 * scaleY));
      const pinBounds = {
        x: 0,
        y: topReserve,
        width: vpW,
        height: Math.max(48, vpH - topReserve - botReserve),
      };
      const placed = placeLabelsGreedy(
        activeEntries.map((m, i) => ({
          id: i,
          x: m.rawX,
          y: m.rawY,
          width: m.wPx,
          height: m.hPx,
          anchorX: m.item.ax * scaleX,
          anchorY: m.item.ay * scaleY,
        })),
        pinBounds,
        { gap: 5, pad: 4, maxPasses: 48 },
      );

      const keptBoxes = [];
      placed.forEach((box, i) => {
        const m = activeEntries[i];
        const cxPx = box.x + box.width * 0.5;
        const byPx = box.y + box.height;
        setChipCoords(m, cxPx, byPx);
        if (isCompact && keptBoxes.length > 0) {
          const collides = keptBoxes.some(prev =>
            box.x < prev.x + prev.width + 4 &&
            box.x + box.width + 4 > prev.x &&
            box.y < prev.y + prev.height + 4 &&
            box.y + box.height + 4 > prev.y,
          );
          if (collides) {
            m.chip.hidden = true;
            m.item.stemEl?.setAttribute?.('display', 'none');
            m.item.anchorEl?.setAttribute?.('display', 'none');
            return;
          }
        }
        keptBoxes.push(box);
        m.chip.hidden = false;
      });
    }
    const svgTarget = hostSvg ?? (String(layer.parentNode?.tagName).toUpperCase() === 'SVG' ? layer.parentNode : null);
    svgTarget?.setAttribute?.('data-shader', rig.shader ?? 'cad');
  }

  return { p, d, slab, box, cylinderV, cylinderU, pipe, quad, dimension, badge, flushInto };
}

const DOMAIN_STRESS_SPECS = {
  '01': { label: 'OpEx recovery lever', min: -25, max: 25, step: 5, describe: s => `Unbooked OpEx trim ${s > 0 ? '+' : ''}${s}% (${s >= 0 ? '−' : '+'}€${Math.abs(s * 4120).toLocaleString('en-US')} variance shift)` },
  '02': { label: 'Hiring velocity shift', min: -20, max: 20, step: 5, describe: s => `Simulated intake ${s > 0 ? '+' : ''}${s}% (${(s * 1.4).toFixed(1)} FTE net delta · <5 still masked)` },
  '03': { label: 'Micro-stop frequency', min: -30, max: 30, step: 5, describe: s => `Simulated stop load ${s > 0 ? '+' : ''}${s}% (${Math.max(0, Math.round(30 * (1 + s / 100)))}m Filler unioned)` },
  '05': { label: 'Port dwell shock', min: -20, max: 30, step: 5, describe: s => `Corridor dwell ${s > 0 ? '+' : ''}${s}% (${(s * 0.45).toFixed(1)}h ETA impact; S-403 stays unestimated)` },
  '06': { label: 'Cocoa futures shock', min: -25, max: 25, step: 5, describe: s => `ICE London shock ${s > 0 ? '+' : ''}${s}% (${s >= 0 ? '+' : '−'}€${Math.abs(s * 14800).toLocaleString('en-US')} MTM revaluation)` },
  '07': { label: 'Feature drift stress', min: -20, max: 40, step: 10, describe: s => `Input shift ${s > 0 ? '+' : ''}${s}% (${(s * 0.012).toFixed(2)} PSI drift envelope · champion gates active)` },
  '10': { label: 'ED admissions surge', min: -20, max: 30, step: 5, describe: s => `Unscheduled intake ${s > 0 ? '+' : ''}${s}% (${Math.round(Math.abs(s) * 0.4)} beds ${s >= 0 ? 'absorbed' : 'released'}; unstaffed beds stay excluded)` },
  '11': { label: 'Sortie burn surge', min: -20, max: 30, step: 5, describe: s => `Daily issue rate ${s > 0 ? '+' : ''}${s}% (${(s * -0.18).toFixed(1)} days depot cover shift)` },
  '12': { label: 'Return rate shock', min: -20, max: 30, step: 5, describe: s => `Fulfilment & returns ${s > 0 ? '+' : ''}${s}% (${(s * -0.22).toFixed(1)} pts contribution margin shift)` },
  '13': { label: 'Notice recording lag', min: -20, max: 30, step: 5, describe: s => `Filing delay ${s > 0 ? '+' : ''}${s}% (${Math.round(s * 0.6)}m knowledge-cut shift · conflicts stay preserved)` },
  '14': { label: 'Safety stock buffer', min: -20, max: 25, step: 5, describe: s => `Buffer target ${s > 0 ? '+' : ''}${s}% (${s >= 0 ? '+' : ''}${Math.round(s * 1.4)} units sandbox reserve)` },
  '15': { label: 'Crew recovery pace', min: -20, max: 25, step: 5, describe: s => `Recovery cadence ${s > 0 ? '+' : ''}${s}% (${s >= 0 ? '+' : ''}${Math.round(s * 1.1)} units projected shift close)` },
  '16': { label: 'Capacitor bank kVAr support', min: -20, max: 30, step: 5, describe: s => `Reactive compensation ${s > 0 ? '+' : ''}${s}% (${(1 - s * 0.015).toFixed(2)}x MVAr inductive load; silent RTU stays Unknown)` },
  '17': { label: 'Ambient excursion shift', min: -15, max: 25, step: 5, describe: s => `Thermal profile ${s > 0 ? '+' : ''}${(s * 0.06).toFixed(1)} °C (${s >= 0 ? 'accelerated' : 'cooled'} Arrhenius MKT rehearsal)` },
  '18': { label: 'Enterprise URLLC burst', min: -20, max: 30, step: 5, describe: s => `Packet burst load ${s > 0 ? '+' : ''}${s}% (pooled histogram p99 stress; MW-409 stays excluded)` },
  '19': { label: 'Ground-up loss stress', min: 0, max: 20, step: 10, describe: s => `Gross loss +${s}% (CZ-03 storm surge stays Unknown; unverified risks never become 0)` },
  '20': { label: 'Taxi queue delay', min: 0, max: 8, step: 2, describe: s => `Queue +${s} min (holdover elapsed ${32 + s} of 35 min; protected only while elapsed ≤ floor)` },
  '21': { label: 'BOPIS ringfence surge', min: 0, max: 25, step: 5, describe: s => `BOPIS reserve +${s}% (STR-04 stale 47 d RFID stays Unknown and excluded from transfer picks)` },
  '22': { label: 'Long-context prompt surge', min: 0, max: 30, step: 10, describe: s => `Context window +${s}% (HBM KV-cache pressure; silent PDU-SE04 stays Unknown, never 0 kW)` },
};

// Options for the twin being mounted by mountSystemTwin (initialScenario, onScenarioChange, suppressLiveStrip,
// onReplayFrame). The mounters call mountTwinWorkbench synchronously, so a scoped ambient value avoids
// threading options through every domain file.
let ambientTwinOptions = null;
export function withTwinOptions(options, run) {
  const previous = ambientTwinOptions;
  ambientTwinOptions = options ?? null;
  try {
    return run();
  } finally {
    ambientTwinOptions = previous;
  }
}

function truncLabel(text, max = 14) {
  const s = String(text ?? '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

// Truncates at a word boundary when one exists past the midpoint, otherwise falls back to a hard cut.
function truncAtWord(text, max) {
  const s = String(text ?? '');
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

function normalizeDashArgs(uidOrOpts, maybeOpts) {
  if (uidOrOpts && typeof uidOrOpts === 'object') {
    return { uid: uidOrOpts.uid ?? 'dash', opts: uidOrOpts };
  }
  return { uid: String(uidOrOpts ?? 'dash'), opts: maybeOpts ?? {} };
}

export function createDashSvg(makeSvg, uidOrOpts, maybeOpts) {
  const { uid, opts } = normalizeDashArgs(uidOrOpts, maybeOpts);
  const {
    title = '',
    subtitle = '',
    height = 236,
    viewBox = `0 0 820 ${height}`,
    label = '',
    ariaLabel = label || [title, subtitle].filter(Boolean).join('. ') || 'Executive analytical chart',
    attrs = {},
  } = opts;
  const hasHeader = !suppressBusinessSvgHeader && Boolean(title || subtitle);
  const svg = makeSvg('svg', {
    class: 'tw-dash-svg',
    viewBox,
    role: 'img',
    'aria-label': ariaLabel,
    ...attrs,
  });
  const defs = makeSvg('defs');
  const hatchId = `${uid}-dash-hatch`;
  const hatch = makeSvg('pattern', {
    id: hatchId,
    width: '5',
    height: '5',
    patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(45)',
  });
  hatch.append(
    makeSvg('rect', { class: 'tw-hatch-bg', width: '5', height: '5' }),
    makeSvg('line', { class: 'tw-hatch-line', x1: '0', y1: '0', x2: '0', y2: '5' }),
  );
  defs.append(hatch);
  svg.append(defs);
  if (hasHeader && title) {
    svg.append(makeSvg('text', { class: 'tw-dash-svg-title', x: '16', y: '19' }, truncLabel(title, 82)));
  }
  if (hasHeader && subtitle) {
    svg.append(makeSvg('text', { class: 'tw-dash-svg-sub', x: '16', y: '35' }, truncLabel(subtitle, 96)));
  }
  return { svg, hatchId, hatchUrl: `url(#${hatchId})`, hasHeader };
}

export function renderDashBridgeSvg(makeSvg, uidOrOpts, maybeOpts) {
  const { uid, opts } = normalizeDashArgs(uidOrOpts, maybeOpts);
  const {
    title = '',
    subtitle = '',
    steps = [],
    selectedId = null,
    ariaLabel = title,
    stepAttr = null,
    connectorAttr = null,
    attrs = {},
  } = opts;
  const showHeader = !suppressBusinessSvgHeader && Boolean(title || subtitle);
  const connAttrName = connectorAttr ?? stepAttr;
  const { svg, hatchUrl } = createDashSvg(makeSvg, uid, {
    title,
    subtitle,
    viewBox: showHeader ? '0 0 820 244' : '0 0 820 216',
    ariaLabel,
    attrs,
  });
  if (!steps.length) return svg;

  let running = 0;
  const computed = steps.map(s => {
    if (s.from !== undefined && s.to !== undefined) {
      const v0 = Number(s.from) || 0;
      const v1 = Number(s.to) || 0;
      if (!s.suppressed && !s.unknown) running = v1;
      return { ...s, v0, v1, isTotal: Boolean(s.isTotal || s.kind === 'total') };
    }
    if (s.kind === 'total' || s.isTotal) {
      const v = Number(s.value) || 0;
      if (!s.suppressed && !s.unknown) running = v;
      return { ...s, v0: 0, v1: v, isTotal: true };
    }
    const delta = Number(s.value) || 0;
    const v0 = running;
    const v1 = s.suppressed || s.unknown ? running : running + delta;
    running = v1;
    return { ...s, v0, v1, isTotal: false };
  });

  const vals = [0, ...computed.flatMap(c => [c.v0, c.v1])];
  const minRaw = Math.min(...vals);
  const maxRaw = Math.max(...vals);
  const totals = computed.filter(c => c.isTotal && !c.suppressed && !c.unknown).map(c => c.v1);
  const floats = computed.filter(c => !c.isTotal && !c.suppressed && !c.unknown).flatMap(c => [c.v0, c.v1]);
  const minTotal = totals.length ? Math.min(...totals) : 0;
  const maxTotal = totals.length ? Math.max(...totals) : Math.max(1e-6, maxRaw);
  const floatMin = floats.length ? Math.min(...floats) : minTotal;
  const floatMax = floats.length ? Math.max(...floats) : maxTotal;
  const floatSpan = Math.max(0, floatMax - floatMin);
  const broken = totals.length > 0 && minTotal > 0 && floats.length > 0 && floatMin > 0 && floatSpan < 0.45 * maxTotal;

  const yTop = showHeader ? 58 : 28;
  const yBot = showHeader ? 198 : 186;
  const yBreakTop = Math.round(yTop + (yBot - yTop) * 0.72);
  const yBreakBot = yBreakTop + 8;

  const appendBreakTicks = (parent, x1, x2) => {
    parent.append(
      makeSvg('polygon', {
        class: 'tw-dash-axis-gap',
        points: `${x1.toFixed(1)},${(yBreakTop + 2.5).toFixed(1)} ${x2.toFixed(1)},${(yBreakTop - 2.5).toFixed(1)} ${x2.toFixed(1)},${(yBreakBot - 2.5).toFixed(1)} ${x1.toFixed(1)},${(yBreakBot + 2.5).toFixed(1)}`,
      }),
      makeSvg('line', {
        class: 'tw-dash-axis-break',
        x1: x1.toFixed(1),
        y1: (yBreakTop + 2.5).toFixed(1),
        x2: x2.toFixed(1),
        y2: (yBreakTop - 2.5).toFixed(1),
      }),
      makeSvg('line', {
        class: 'tw-dash-axis-break',
        x1: x1.toFixed(1),
        y1: (yBreakBot + 2.5).toFixed(1),
        x2: x2.toFixed(1),
        y2: (yBreakBot - 2.5).toFixed(1),
      }),
    );
  };

  let yOf;
  let yZero;
  if (broken) {
    const activeMin = Math.min(floatMin, minTotal);
    const activeMax = Math.max(floatMax, maxTotal);
    const pad = Math.max((activeMax - activeMin) * 0.16, maxTotal * 0.004, 1e-6);
    const focusFloor = Math.max(0, activeMin - pad);
    const focusCeil = activeMax + pad;
    yOf = v => (yBreakTop - 5) - ((v - focusFloor) / Math.max(1e-6, focusCeil - focusFloor)) * ((yBreakTop - 5) - yTop);
    yZero = yBot;
    svg.append(
      makeSvg('line', { class: 'tw-dash-zero', x1: '28', y1: String(yTop - 4), x2: '28', y2: String(yBot) }),
      makeSvg('line', { class: 'tw-dash-zero', x1: '28', y1: String(yBot), x2: '792', y2: String(yBot) }),
    );
    appendBreakTicks(svg, 22, 34);
  } else {
    const span = Math.max(1e-6, maxRaw - minRaw);
    const lo = minRaw < 0 ? minRaw - span * 0.14 : 0;
    const hi = maxRaw + span * 0.18;
    yOf = v => yBot - ((v - lo) / Math.max(1e-6, hi - lo)) * (yBot - yTop);
    yZero = yOf(0);
    svg.append(makeSvg('line', {
      class: 'tw-dash-zero',
      x1: '28',
      y1: yZero.toFixed(1),
      x2: '792',
      y2: yZero.toFixed(1),
    }));
  }

  const slotW = 748 / computed.length;
  const barW = Math.max(24, Math.min(64, slotW * 0.56));
  const maxChars = computed.length >= 7 ? 11 : computed.length >= 6 ? 13 : 16;

  computed.forEach((c, idx) => {
    const cx = 36 + slotW * (idx + 0.5);
    const x = cx - barW / 2;
    const yA = yOf(c.v0);
    const yB = yOf(c.v1);
    const topY = c.suppressed || c.unknown
      ? Math.min(yZero - 28, yA - 28)
      : (broken && c.isTotal ? yB : Math.min(yA, yB));
    const h = c.suppressed || c.unknown ? 28 : Math.max(4, Math.abs(yB - yA));

    if (idx > 0) {
      const prev = computed[idx - 1];
      const prevCx = 36 + slotW * (idx - 0.5);
      const connY = yOf(prev.v1);
      const lineAttrs = {
        class: 'tw-dash-connector',
        x1: (prevCx + barW / 2).toFixed(1),
        y1: connY.toFixed(1),
        x2: x.toFixed(1),
        y2: connY.toFixed(1),
      };
      if (typeof connAttrName === 'string' && connAttrName) lineAttrs[connAttrName] = String(idx);
      svg.append(makeSvg('line', lineAttrs));
    }

    const isSel = Boolean(c.id && c.id === selectedId);
    const tone = c.suppressed || c.unknown ? 'muted' : (c.isTotal ? 'neutral' : (c.tone ?? (c.v1 >= c.v0 ? 'action' : 'warn')));
    const gAttrs = {
      class: `tw-dash-mark is-${tone}${isSel ? ' is-selected' : ''}`,
      ...(c.id ? { 'data-node-id': c.id } : {}),
      ...(c.attrs ?? c.extraAttr ?? {}),
    };
    const g = makeSvg('g', gAttrs);
    if (broken && c.isTotal && !c.suppressed && !c.unknown) {
      g.append(
        makeSvg('rect', {
          class: 'tw-dash-bar',
          x: x.toFixed(1),
          y: topY.toFixed(1),
          width: barW.toFixed(1),
          height: Math.max(4, yBreakTop - topY).toFixed(1),
          rx: '0',
        }),
        makeSvg('rect', {
          class: 'tw-dash-bar',
          x: x.toFixed(1),
          y: yBreakBot.toFixed(1),
          width: barW.toFixed(1),
          height: Math.max(4, yBot - yBreakBot).toFixed(1),
          rx: '0',
        }),
      );
      appendBreakTicks(g, x - 3, x + barW + 3);
    } else {
      g.append(makeSvg('rect', {
        class: 'tw-dash-bar',
        x: x.toFixed(1),
        y: topY.toFixed(1),
        width: barW.toFixed(1),
        height: h.toFixed(1),
        rx: '0',
      }));
    }
    if (c.suppressed || c.unknown) {
      g.append(makeSvg('rect', {
        class: 'tw-hatch-veil',
        x: x.toFixed(1),
        y: topY.toFixed(1),
        width: barW.toFixed(1),
        height: h.toFixed(1),
        rx: '0',
        fill: hatchUrl,
      }));
    }
    const labelVal = c.text ?? c.display ?? String(c.value ?? c.v1 ?? '');
    g.append(
      makeSvg('text', {
        class: 'tw-dash-val',
        x: cx.toFixed(1),
        y: Math.max(showHeader ? 48 : 16, topY - 6).toFixed(1),
        'text-anchor': 'middle',
      }, truncLabel(labelVal, maxChars + 4)),
      makeSvg('text', {
        class: 'tw-dash-cat',
        x: cx.toFixed(1),
        y: showHeader ? '224' : '206',
        'text-anchor': 'middle',
      }, truncLabel(c.label, maxChars)),
    );
    svg.append(g);
  });

  return svg;
}

export function renderDashBarsSvg(makeSvg, uidOrOpts, maybeOpts) {
  const { uid, opts } = normalizeDashArgs(uidOrOpts, maybeOpts);
  const {
    title = '',
    subtitle = '',
    items = [],
    minValue = null,
    maxValue = null,
    threshold = null,
    thresholdLabel = '',
    selectedId = null,
    ariaLabel = title,
    attrs = {},
  } = opts;
  const showHeader = !suppressBusinessSvgHeader && Boolean(title || subtitle);
  const rowH = 32;
  const topPad = showHeader ? 50 : 24;
  const height = Math.max(showHeader ? 196 : 156, topPad + items.length * rowH + 18);
  const { svg, hatchUrl } = createDashSvg(makeSvg, uid, {
    title,
    subtitle,
    viewBox: `0 0 820 ${height}`,
    ariaLabel,
    attrs,
  });
  if (!items.length) return svg;

  const numericVals = items.filter(it => !it.suppressed && !it.unknown).map(it => Number(it.value) || 0);
  const lo = minValue !== null ? minValue : Math.min(0, ...numericVals);
  const hi = maxValue !== null ? maxValue : Math.max(1, ...numericVals, threshold ?? 0);
  // D100.5: the category gutter follows the longest label (0.6em per character plus 12 units), capped at 40% of the plot width.
  const gutterCap = Math.round(0.4 * (804 - 16));
  const longestLabel = Math.max(0, ...items.map(it => String(it.label ?? '').length));
  const gutterW = Math.min(gutterCap, Math.round(longestLabel * 7.8 + 12));
  const trackX = Math.max(196, 16 + gutterW);
  const trackW = 552 - trackX;
  const labelFit = Math.max(8, Math.floor((trackX - 16 - 12) / 7.8));
  const xOf = v => trackX + ((Math.max(lo, Math.min(hi, v)) - lo) / Math.max(1e-6, hi - lo)) * trackW;
  const xZero = xOf(0);

  if (lo < 0) {
    svg.append(makeSvg('line', {
      class: 'tw-dash-zero',
      x1: xZero.toFixed(1),
      y1: String(topPad - 6),
      x2: xZero.toFixed(1),
      y2: String(height - 14),
    }));
  }
  if (threshold !== null && Number.isFinite(threshold)) {
    const tx = xOf(threshold);
    svg.append(makeSvg('line', {
      class: 'tw-dash-threshold',
      x1: tx.toFixed(1),
      y1: String(topPad - 6),
      x2: tx.toFixed(1),
      y2: String(height - 14),
    }));
    if (thresholdLabel) {
      svg.append(makeSvg('text', {
        class: 'tw-dash-axis',
        x: Math.min(616, Math.max(trackX + 24, tx)).toFixed(1),
        y: String(topPad - 10),
        'text-anchor': 'middle',
      }, truncLabel(thresholdLabel, 24)));
    }
  }

  items.forEach((it, idx) => {
    const y = topPad + idx * rowH;
    const isSel = Boolean(it.id && it.id === selectedId);
    const tone = it.suppressed || it.unknown ? 'muted' : (it.tone ?? 'action');
    const gAttrs = {
      class: `tw-dash-mark is-${tone}${isSel ? ' is-selected' : ''}`,
      ...(it.id ? { 'data-node-id': it.id } : {}),
      ...(it.attrs ?? it.extraAttr ?? {}),
    };
    const g = makeSvg('g', gAttrs);
    const fullLabel = String(it.label ?? '');
    const shownLabel = truncAtWord(fullLabel, labelFit);
    const catText = makeSvg('text', { class: 'tw-dash-cat', x: '16', y: String(y + 15) }, shownLabel);
    if (shownLabel !== fullLabel) catText.append(makeSvg('title', {}, fullLabel));
    g.append(
      catText,
      makeSvg('rect', { class: 'tw-dash-track', x: String(trackX), y: String(y + 4), width: String(trackW), height: '16', rx: '0' }),
    );
    if (it.suppressed || it.unknown) {
      const supBarAttrs = {
        class: 'tw-dash-bar',
        x: String(trackX),
        y: String(y + 4),
        width: String(Math.round(trackW * 0.36)),
        height: '16',
        rx: '0',
        ...(it.shortfallAttr ? { 'data-sustainment-shortfall': it.shortfallAttr } : {}),
      };
      g.append(
        makeSvg('rect', supBarAttrs),
        makeSvg('rect', { class: 'tw-hatch-veil', x: String(trackX), y: String(y + 4), width: String(Math.round(trackW * 0.36)), height: '16', rx: '0', fill: hatchUrl }),
      );
    } else {
      const v = Number(it.value) || 0;
      const xA = Math.min(xZero, xOf(v));
      const w = Math.max(4, Math.abs(xOf(v) - xZero));
      const barAttrs = {
        class: 'tw-dash-bar',
        x: xA.toFixed(1),
        y: String(y + 4),
        width: w.toFixed(1),
        height: '16',
        rx: '0',
      };
      if (it.shortfallAttr) barAttrs['data-sustainment-shortfall'] = it.shortfallAttr;
      g.append(makeSvg('rect', barAttrs));
      if (it.target !== undefined && Number.isFinite(it.target)) {
        const tx = xOf(it.target);
        g.append(makeSvg('line', {
          class: 'tw-dash-target-tick',
          x1: tx.toFixed(1),
          y1: String(y + 1),
          x2: tx.toFixed(1),
          y2: String(y + 23),
        }));
      }
    }
    const labelVal = it.text ?? it.display ?? String(it.value ?? '');
    g.append(makeSvg('text', {
      class: 'tw-dash-val',
      x: '804',
      y: String(y + 15),
      'text-anchor': 'end',
    }, truncLabel(labelVal, 33)));
    svg.append(g);
  });

  return svg;
}

export function renderDashColumnsSvg(makeSvg, uidOrOpts, maybeOpts) {
  const { uid, opts } = normalizeDashArgs(uidOrOpts, maybeOpts);
  const showHeader = !suppressBusinessSvgHeader && Boolean(opts.title || opts.subtitle);
  const {
    title = '',
    subtitle = '',
    items = [],
    yMax = null,
    refLine = null,
    viewBox = showHeader ? '0 0 820 240' : '0 0 820 212',
    selectedId = null,
    ariaLabel = title,
    attrs = {},
  } = opts;
  const { svg, hatchUrl } = createDashSvg(makeSvg, uid, {
    title,
    subtitle,
    viewBox,
    ariaLabel,
    attrs,
  });
  if (!items.length) return svg;

  const vals = items.filter(it => !it.suppressed && !it.unknown).flatMap(it => [0, Number(it.value) || 0, Number(it.target) || 0, Number(refLine?.value) || 0]);
  const hi = yMax !== null && Number.isFinite(yMax) && yMax > 0 ? yMax : Math.max(1, ...vals) * 1.18;
  const yTop = showHeader ? 58 : 28;
  const yBot = showHeader ? 196 : 184;
  const yOf = v => yBot - (Math.max(0, Math.min(hi, v)) / hi) * (yBot - yTop);

  svg.append(makeSvg('line', { class: 'tw-dash-zero', x1: '28', y1: String(yBot), x2: '792', y2: String(yBot) }));
  if (refLine && Number.isFinite(refLine.value)) {
    const ry = yOf(refLine.value);
    svg.append(makeSvg('line', {
      class: 'tw-dash-threshold',
      x1: '28',
      y1: ry.toFixed(1),
      x2: '792',
      y2: ry.toFixed(1),
    }));
    if (refLine.label) {
      svg.append(makeSvg('text', {
        class: 'tw-dash-axis',
        x: '790',
        y: Math.max(showHeader ? 36 : 16, ry - 4).toFixed(1),
        'text-anchor': 'end',
      }, truncLabel(refLine.label, 34)));
    }
  }

  const slotW = 748 / items.length;
  const barW = Math.max(24, Math.min(56, slotW * 0.56));
  const maxChars = items.length >= 7 ? 11 : 14;

  items.forEach((it, idx) => {
    const cx = 36 + slotW * (idx + 0.5);
    const x = cx - barW / 2;
    const isSel = Boolean(it.id && it.id === selectedId);
    const tone = it.suppressed || it.unknown ? 'muted' : (it.tone ?? 'action');
    const g = makeSvg('g', {
      class: `tw-dash-mark is-${tone}${isSel ? ' is-selected' : ''}`,
      ...(it.id ? { 'data-node-id': it.id } : {}),
      ...(it.attrs ?? it.extraAttr ?? {}),
    });
    const topY = it.suppressed || it.unknown ? yBot - 36 : yOf(Number(it.value) || 0);
    const h = Math.max(4, yBot - topY);
    g.append(makeSvg('rect', {
      class: 'tw-dash-bar',
      x: x.toFixed(1),
      y: topY.toFixed(1),
      width: barW.toFixed(1),
      height: h.toFixed(1),
      rx: '0',
    }));
    if (it.suppressed || it.unknown) {
      g.append(makeSvg('rect', {
        class: 'tw-hatch-veil',
        x: x.toFixed(1),
        y: topY.toFixed(1),
        width: barW.toFixed(1),
        height: h.toFixed(1),
        rx: '0',
        fill: hatchUrl,
      }));
    }
    if (!it.suppressed && !it.unknown && Number.isFinite(it.target) && it.target > 0) {
      const ty = yOf(it.target);
      g.append(makeSvg('line', {
        class: 'tw-dash-target-tick',
        x1: (x - 4).toFixed(1),
        y1: ty.toFixed(1),
        x2: (x + barW + 4).toFixed(1),
        y2: ty.toFixed(1),
      }));
    }
    const labelVal = it.text ?? it.display ?? String(it.value ?? '');
    g.append(
      makeSvg('text', { class: 'tw-dash-val', x: cx.toFixed(1), y: Math.max(showHeader ? 48 : 16, topY - 6).toFixed(1), 'text-anchor': 'middle' }, truncLabel(labelVal, maxChars + 4)),
      makeSvg('text', { class: 'tw-dash-cat', x: cx.toFixed(1), y: showHeader ? '220' : '204', 'text-anchor': 'middle' }, truncLabel(it.label, maxChars)),
    );
    svg.append(g);
  });

  return svg;
}

export function renderDashTable(makeEl, {
  caption = '',
  columns = [],
  rows = [],
  selectedId = null,
} = {}) {
  const wrap = makeEl('div', { class: 'tw-dash-table-wrap' });
  const tbl = makeEl('table', { class: 'tw-dash-table' });
  if (caption) {
    tbl.append(makeEl('caption', { class: 'visually-hidden' }, caption));
  }
  const thead = makeEl('thead');
  const headRow = makeEl('tr');
  for (const col of columns) {
    const isNum = Boolean(col.numeric || col.num);
    const thAttrs = { scope: 'col', ...(isNum ? { 'data-num': 'true' } : {}) };
    headRow.append(makeEl('th', thAttrs, col.label));
  }
  thead.append(headRow);
  const tbody = makeEl('tbody');
  for (const row of rows) {
    const isSel = Boolean(row.id && row.id === selectedId);
    const trAttrs = {
      class: `tw-dash-row${row.tone ? ` is-${row.tone}` : ''}${isSel ? ' is-selected' : ''}`,
      ...(row.id ? { 'data-node-id': row.id, 'aria-selected': String(isSel) } : {}),
      ...(row.attrs ?? row.extraAttr ?? {}),
    };
    const tr = makeEl('tr', trAttrs);
    row.cells.forEach((cell, cIdx) => {
      const col = columns[cIdx] ?? {};
      const isRowHead = cIdx === 0;
      const isNum = Boolean(col.numeric || col.num);
      const cellEl = makeEl(isRowHead ? 'th' : 'td', {
        ...(isRowHead ? { scope: 'row' } : {}),
        ...(isNum ? { 'data-num': 'true' } : {}),
      });
      if (cell && typeof cell === 'object') {
        if ('pill' in cell && !('text' in cell)) {
          const pillTone = cell.tone ?? 'neutral';
          cellEl.append(makeEl('span', { class: `tw-dash-pill is-${pillTone}` }, String(cell.pill)));
        } else if ('text' in cell) {
          if (cell.pill) {
            cellEl.append(makeEl('span', { class: `tw-dash-pill is-${cell.pill}` }, String(cell.text)));
          } else if (cell.code) {
            cellEl.append(makeEl('code', { class: 'tw-dash-code' }, String(cell.text)));
          } else {
            cellEl.textContent = String(cell.text);
          }
        } else {
          cellEl.textContent = String(cell);
        }
      } else {
        cellEl.textContent = String(cell ?? '');
      }
      tr.append(cellEl);
    });
    tbody.append(tr);
  }
  tbl.append(thead, tbody);
  wrap.append(tbl);
  return wrap;
}

// Mounts a full 3D CAD system twin workbench:
// - Top replay/simulation bar (Play/Pause, step buttons, slider, optional counterfactual toggle)
// - KPI proof strip
// - Left: 3D rotatable/zoomable SVG viewport with CAD titleblock & camera preset bar
// - Right: Ranked interactive node list + Domain Ontology & Provenance Inspector
export function mountTwinWorkbench(root, spec) {
  if (typeof document === 'undefined' || typeof document.createElementNS !== 'function') {
    return () => {};
  }
  const ambient = ambientTwinOptions ?? {};
  const {
    id,
    cadTitle,
    cadSubtitle,
    taxonomyLabel,
    rigConfig = {},
    steps,
    initialStep = 0,
    modes = [],
    initialMode = modes[0]?.id ?? 'default',
    legend = [],
    onSelectNode,
    evaluate,
    drawScene,
  } = spec;

  if (!Array.isArray(steps) || !steps.length) throw Error(`Twin ${id} requires at least one replay step`);

  let stepIndex = Math.max(0, Math.min(steps.length - 1, initialStep));
  let mode = initialMode;
  let selectedId = null;
  let stress = 0;
  let timer = null;
  let disposed = false;

  const stressSpec = spec.stress ?? DOMAIN_STRESS_SPECS[id] ?? {
    label: 'Counterfactual stress',
    min: -20,
    max: 20,
    step: 5,
    describe: s => `Simulated ${s > 0 ? '+' : ''}${s}% counterfactual delta`,
  };

  // Deep-link scenario: re-validated here so a caller can never push an off-range lever into the twin.
  const defaultScenario = { step: stepIndex, mode, stress: 0 };
  const exploreSchema = {
    surface: 'explore',
    stepsCount: steps.length,
    modes: modes.map(m => m.id),
    stress: { min: stressSpec.min, max: stressSpec.max, step: stressSpec.step },
  };
  const seed = typeof ambient.rawQuery === 'string' ? (() => {
    const parsed = parseScenarioQuery(ambient.rawQuery, exploreSchema);
    ambient.onIgnoredParams?.(parsed.ignoredCount);
    return parsed.params;
  })() : ambient.initialScenario;
  if (seed && typeof seed === 'object') {
    if (Number.isInteger(seed.step)) stepIndex = Math.max(0, Math.min(steps.length - 1, seed.step));
    if (modes.some(m => m.id === seed.mode)) mode = seed.mode;
    if (Number.isInteger(seed.stress)) {
      const stepSize = stressSpec.step > 0 ? stressSpec.step : 1;
      const clamped = Math.max(stressSpec.min, Math.min(stressSpec.max, seed.stress));
      stress = Math.max(stressSpec.min, Math.min(stressSpec.max, stressSpec.min + Math.round((clamped - stressSpec.min) / stepSize) * stepSize));
    }
  }
  const notifyScenario = () => ambient.onScenarioChange?.({ step: stepIndex, mode, stress }, defaultScenario, exploreSchema);

  const isDashboard = spec.surfaceMode === 'dashboard';
  const isBusinessFolio = FOLIO_DASHBOARD_IDS.includes(String(id ?? ''));
  let activeDashTab = 0;

  const uid = `tw-${id}-${Math.random().toString(36).slice(2, 7)}`;
  const section = makeEl('section', {
    class: 'tw-root',
    'data-twin-id': id,
    ...(isDashboard ? { 'data-surface-mode': 'dashboard' } : {}),
    ...(isBusinessFolio ? { 'data-folio-mode': 'business' } : {}),
    tabindex: '0',
    'aria-label': isDashboard ? `${cadTitle} executive dashboard` : `${cadTitle} 3D system twin`,
  });

  // Top control bar: Replay scrubber + Play/Pause + optional mode chips
  const controls = makeEl('div', { class: 'tw-controls' });
  const playGroup = makeEl('div', { class: 'tw-ctrl-group' });
  const playBtn = makeEl('button', { type: 'button', class: 'chip tw-play-btn', 'aria-pressed': 'false' }, 'Play');
  const prevBtn = makeEl('button', { type: 'button', class: 'chip', 'aria-label': 'Previous step' }, '◀');
  const slider = makeEl('input', {
    type: 'range',
    class: 'tw-slider',
    min: '0',
    max: String(steps.length - 1),
    step: '1',
    value: String(stepIndex),
    'aria-label': spec.sliderLabel ?? 'Replay step',
  });
  const nextBtn = makeEl('button', { type: 'button', class: 'chip', 'aria-label': 'Next step' }, '▶');
  const stepReadout = makeEl('span', { class: 'tw-step-readout', role: 'status' }, '');
  playGroup.append(playBtn, prevBtn, slider, nextBtn, stepReadout);
  if (steps.length === 1) {
    playBtn.disabled = prevBtn.disabled = nextBtn.disabled = slider.disabled = true;
  }
  if (!isBusinessFolio) {
    controls.append(playGroup);
  }

  const modeButtons = [];
  if (modes.length > 1) {
    const modeGroup = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': spec.modeLabel ?? 'View mode' });
    for (const m of modes) {
      const btn = makeEl('button', {
        type: 'button',
        class: 'chip tw-mode-btn',
        'data-mode-id': m.id,
        'aria-pressed': String(m.id === mode),
      }, m.label);
      bindEvent(btn, 'click', () => {
        stopPlay();
        mode = m.id;
        for (const item of modeButtons) item.btn.setAttribute('aria-pressed', String(item.id === mode));
        render();
        notifyScenario();
      });
      modeButtons.push({ id: m.id, btn });
      modeGroup.append(btn);
    }
    controls.append(modeGroup);
  }

  const stressControl = createStressControl(makeEl, {
    label: stressSpec.label,
    min: stressSpec.min,
    max: stressSpec.max,
    step: stressSpec.step,
    initial: stress,
    formatDelta: val => (val === 0 ? 'Baseline · 0% shift' : stressSpec.describe(val)),
  }, nextVal => {
    stress = nextVal;
    render();
    notifyScenario();
  });

  // Baseline pinning & live delta comparison across time steps, modes, and counterfactual stress
  let pinnedBaseline = null;
  const pinBtn = makeEl('button', {
    type: 'button',
    class: 'chip tw-pin-btn',
    'data-pin-baseline': 'true',
    'aria-pressed': 'false',
  }, 'Pin baseline');
  const pinDeltaEl = makeEl('div', {
    class: 'tw-pin-delta',
    'data-pin-delta': 'true',
    role: 'status',
    'aria-live': 'polite',
  });
  pinDeltaEl.hidden = true;

  // D80c 3-Slot Scenario Compare (Base, Stress, Mitigated)
  const slotState = { base: null, stress: null, mitigated: null };
  const slotDefs = [
    ['base', 'Base'],
    ['stress', 'Stress'],
    ['mitigated', 'Mitigated'],
  ];
  const slotGroup = makeEl('div', {
    class: 'tw-ctrl-group tw-slot-group',
    role: 'group',
    'aria-label': 'Scenario comparison slots',
  });
  const slotButtons = {};
  const clearSlotsBtn = makeEl('button', {
    type: 'button',
    class: 'btn-ghost tw-slot-clear',
    'data-slot-clear': 'true',
  }, 'Clear slots');
  clearSlotsBtn.hidden = true;

  const scenarioSlotsEl = makeEl('section', {
    class: 'tw-scenario-slots',
    'data-scenario-slots': id,
    'aria-label': '3-slot scenario KPI comparison',
  });
  scenarioSlotsEl.hidden = true;

  function parseKpiNumber(str) {
    const text = String(str ?? '').trim();
    if (!text || /\b(?:unknown|suppressed|withheld|silent|missing|unestimated)\b|^< ?5\b/i.test(text)) return null;
    const m = /^([+-]?\d+(?:,\d{3})*(?:\.\d+)?)\s*(.*)$/.exec(text.replace(/\u2212/g, '-').replace(/^[€$£]/, ''));
    if (!m) return null;
    const num = Number(m[1].replaceAll(',', ''));
    return Number.isFinite(num) ? { num, unit: m[2].trim() } : null;
  }

  function updatePinDelta() {
    if (!pinnedBaseline || !currentState) {
      pinDeltaEl.hidden = true;
      pinDeltaEl.textContent = '';
      return;
    }
    const nowLabel = currentState.stepLabel ?? steps[stepIndex]?.label ?? 'Current';
    const nowStress = stress === 0 ? '0% shift' : stressSpec.describe(stress);
    const diffs = (currentState.kpis ?? []).slice(0, 4).map((kpi, idx) => {
      const baseKpi = pinnedBaseline.kpis.find(b => b.label === kpi.label) ?? pinnedBaseline.kpis[idx];
      if (!baseKpi) return `${kpi.label}: ${kpi.value}`;
      if (baseKpi.value === kpi.value) return `${kpi.label}: ${kpi.value} (unchanged)`;
      const a = parseKpiNumber(baseKpi.value);
      const b = parseKpiNumber(kpi.value);
      if (a && b && a.unit === b.unit) {
        const delta = Math.round((b.num - a.num) * 100) / 100;
        const sign = delta > 0 ? '+' : '';
        return `${kpi.label}: ${baseKpi.value} → ${kpi.value} (Δ ${sign}${delta}${b.unit ? ` ${b.unit}` : ''})`;
      }
      return `${kpi.label}: ${baseKpi.value} → ${kpi.value}`;
    });
    pinDeltaEl.hidden = false;
    pinDeltaEl.textContent = `Pinned baseline (${pinnedBaseline.stepLabel} · ${pinnedBaseline.stressLabel}) → Current (${nowLabel} · ${nowStress}): ${diffs.join(' · ')}`;
  }

  function updateScenarioSlots() {
    const activeSlots = slotDefs.filter(([key]) => Boolean(slotState[key]));
    clearSlotsBtn.hidden = activeSlots.length === 0;
    for (const [key, label] of slotDefs) {
      const btn = slotButtons[key];
      if (!btn) continue;
      const snap = slotState[key];
      btn.setAttribute('aria-pressed', String(Boolean(snap)));
      btn.textContent = snap ? `${label} ✓` : `Pin ${label}`;
    }
    if (!activeSlots.length || !currentState) {
      scenarioSlotsEl.hidden = true;
      scenarioSlotsEl.replaceChildren();
      return;
    }
    const matrix = compareScenarioSlots(slotState, currentState.kpis ?? []);
    const headRow = makeEl('tr');
    headRow.append(
      makeEl('th', { scope: 'col' }, 'KPI'),
      makeEl('th', { scope: 'col' }, slotState.base ? `Base (${slotState.base.stepLabel})` : 'Base'),
      makeEl('th', { scope: 'col' }, slotState.stress ? `Stress (${slotState.stress.stepLabel})` : 'Stress'),
      makeEl('th', { scope: 'col' }, slotState.mitigated ? `Mitigated (${slotState.mitigated.stepLabel})` : 'Mitigated'),
      makeEl('th', { scope: 'col' }, 'Current'),
      makeEl('th', { scope: 'col' }, 'Delta vs Base'),
    );
    const thead = makeEl('thead');
    thead.append(headRow);
    const tbody = makeEl('tbody');
    for (const row of matrix) {
      const tr = makeEl('tr');
      tr.append(
        makeEl('th', { scope: 'row' }, row.label),
        makeEl('td', { 'data-num': 'true' }, row.base),
        makeEl('td', { 'data-num': 'true' }, row.stress),
        makeEl('td', { 'data-num': 'true' }, row.mitigated),
        makeEl('td', { 'data-num': 'true' }, row.current),
        makeEl('td', { 'data-num': 'true' }, row.deltaVsBase),
      );
      tbody.append(tr);
    }
    const tbl = makeEl('table', { class: 'tw-slots-table' });
    tbl.append(thead, tbody);
    scenarioSlotsEl.hidden = false;
    scenarioSlotsEl.replaceChildren(tbl);
  }

  for (const [slotKey, slotLabel] of slotDefs) {
    const sBtn = makeEl('button', {
      type: 'button',
      class: 'chip tw-slot-btn',
      'data-slot-pin': slotKey,
      'aria-pressed': 'false',
    }, `Pin ${slotLabel}`);
    bindEvent(sBtn, 'click', () => {
      if (!currentState) return;
      slotState[slotKey] = {
        stepLabel: currentState.stepLabel ?? steps[stepIndex]?.label ?? slotLabel,
        stressLabel: stress === 0 ? '0% shift' : stressSpec.describe(stress),
        mode,
        kpis: (currentState.kpis ?? []).map(k => ({ label: k.label, value: k.value })),
      };
      updateScenarioSlots();
    });
    slotButtons[slotKey] = sBtn;
    slotGroup.append(sBtn);
  }
  bindEvent(clearSlotsBtn, 'click', () => {
    slotState.base = null;
    slotState.stress = null;
    slotState.mitigated = null;
    updateScenarioSlots();
  });
  slotGroup.append(clearSlotsBtn);

  bindEvent(pinBtn, 'click', () => {
    if (pinnedBaseline) {
      pinnedBaseline = null;
      pinBtn.setAttribute('aria-pressed', 'false');
      pinBtn.textContent = 'Pin baseline';
    } else if (currentState) {
      pinnedBaseline = {
        stepLabel: currentState.stepLabel ?? steps[stepIndex]?.label ?? 'Baseline',
        stressLabel: stress === 0 ? '0% shift' : stressSpec.describe(stress),
        kpis: (currentState.kpis ?? []).map(k => ({ label: k.label, value: k.value })),
      };
      pinBtn.setAttribute('aria-pressed', 'true');
      pinBtn.textContent = 'Clear baseline';
    }
    updatePinDelta();
  });
  // pinBtn and slotGroup live in the Compare & camera disclosure (see commandDeck below).

  // KPI strip
  const kpiStrip = makeEl('div', { class: 'tw-kpis' });

  // Main 2-column workspace
  const workspace = makeEl('div', { class: 'tw-workspace' });
  const stageCard = makeEl('div', { class: 'tw-stage-card' });
  const stageViewport = makeEl('div', { class: 'tw-stage-viewport' });

  const originX = (rigConfig.originX ?? 190) + 52;
  const datumY = (rigConfig.datumY ?? 305) - 68;
  let rig = null;
  let svg = null;
  let camBar = null;
  let sceneLayer = null;
  let titleBlock = null;
  let sheetMeta = null;
  let triad = null;
  let pinLayer = null;
  let dashSurface = null;
  let dashTheaterBtn = null;

  if (isDashboard) {
    dashSurface = makeEl('div', {
      class: 'tw-dash-surface',
      'data-tw-dashboard': 'true',
      ...(spec.dashAttrs ?? {}),
    });
    stageViewport.append(dashSurface);

    dashTheaterBtn = makeEl('button', {
      type: 'button',
      class: 'chip cad-theater-btn',
      'data-theater-toggle': 'true',
      'aria-pressed': 'false',
    }, 'Expand board');
    bindEvent(dashTheaterBtn, 'click', () => {
      const on = !section.classList.contains('tw-theater');
      section.classList.toggle('tw-theater', on);
      dashTheaterBtn.setAttribute('aria-pressed', String(on));
      dashTheaterBtn.textContent = on ? 'Exit full width' : 'Expand board';
    });

    bindEvent(dashSurface, 'click', event => {
      let cur = event.target;
      while (cur && cur !== dashSurface) {
        const tabIdx = cur.getAttribute?.('data-dash-tab');
        if (tabIdx !== null && tabIdx !== undefined) {
          activeDashTab = Math.max(0, Number(tabIdx) || 0);
          paintDashboard();
          return;
        }
        const nid = cur.getAttribute?.('data-node-id');
        if (nid) {
          pickNode(nid);
          return;
        }
        cur = cur.parentNode;
      }
    });

    bindEvent(dashSurface, 'keydown', event => {
      const tabAttr = event.target?.getAttribute?.('data-dash-tab');
      if (tabAttr === null || tabAttr === undefined) return;
      const tabs = dashSurface.querySelectorAll?.('button.tw-dash-tab[data-dash-tab]') ?? [];
      if (!tabs.length) return;
      let next = activeDashTab;
      if (event.key === 'ArrowRight') next = (activeDashTab + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (activeDashTab - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault?.();
      event.stopPropagation?.();
      activeDashTab = next;
      paintDashboard();
      const refreshed = dashSurface.querySelectorAll?.('button.tw-dash-tab[data-dash-tab]')?.[next];
      refreshed?.focus?.();
    });
  } else {
    rig = createCadRig({
      originX,
      datumY,
      sy: rigConfig.sy ?? 0.24,
      dx: rigConfig.dx ?? -52,
      dy: rigConfig.dy ?? -28,
      pivot: rigConfig.pivot ?? [250, 46, 85],
      defaultPitch: rigConfig.defaultPitch ?? 0.5,
    });

    svg = makeSvg('svg', {
      class: 'tw-svg',
      viewBox: '0 0 880 460',
      role: 'img',
      'aria-label': `${cadTitle} interactive 3D CAD cutaway`,
      'data-shader': 'cad',
    });
    camBar = rig.createToolbar(makeEl, 'tw', { svg, theaterRoot: section, signal: spec.signal });

    // Reusable diagonal hatch pattern for suppressed / missing / unknown zones
    const defs = makeSvg('defs');
    const hatch = makeSvg('pattern', {
      id: `${uid}-hatch`,
      width: '8',
      height: '8',
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)',
    });
    hatch.append(
      makeSvg('rect', { class: 'tw-hatch-bg', width: '8', height: '8' }),
      makeSvg('line', { class: 'tw-hatch-line', x1: '0', y1: '0', x2: '0', y2: '8' }),
    );
    const shadowGrad = makeSvg('linearGradient', {
      id: 'tw-ground-shadow-grad',
      x1: '0%',
      y1: '0%',
      x2: '100%',
      y2: '100%',
    });
    shadowGrad.append(
      makeSvg('stop', { class: 'tw-shadow-stop0', offset: '0%' }),
      makeSvg('stop', { class: 'tw-shadow-stop1', offset: '100%' }),
    );
    defs.append(hatch, shadowGrad);

    const frameBorder = makeSvg('rect', { class: 'tw-sheet-border', x: '10', y: '10', width: '860', height: '440', rx: '6' });
    const hudCorners = makeSvg('path', {
      class: 'tw-hud-corners',
      d: 'M18 32 V18 H32 M848 18 H862 V32 M18 428 V442 H32 M848 442 H862 V428',
      'aria-hidden': 'true',
    });
    const horizonLine = makeSvg('line', {
      class: 'tw-horizon-datum',
      x1: '18',
      y1: String(Math.max(76, Math.min(220, datumY - 122))),
      x2: '862',
      y2: String(Math.max(76, Math.min(220, datumY - 122))),
      'aria-hidden': 'true',
    });
    sceneLayer = makeSvg('g', { class: 'tw-scene-layer' });
    titleBlock = makeSvg('g', { class: 'tw-titleblock', 'aria-hidden': 'true' });
    const sheetTitle = makeSvg('text', { class: 'tw-sheet-title', x: '24', y: '30' }, cadTitle);
    sheetMeta = makeSvg('text', { class: 'tw-sheet-meta', x: '24', y: '45' }, cadSubtitle);
    triad = makeSvg('text', { class: 'tw-sheet-meta', x: '854', y: '438', 'text-anchor': 'end' }, '');
    titleBlock.append(sheetTitle, sheetMeta, triad);
    svg.append(defs, frameBorder, horizonLine, hudCorners, sceneLayer, titleBlock);
    rig.mountGizmo(makeSvg, svg, { x: 838, y: 78, scale: 18 });

    rig.attachStage(svg);
    bindEvent(svg, 'click', event => {
      if (rig.consumeDrag()) return;
      let cur = event.target;
      while (cur && cur !== svg) {
        const nid = cur.getAttribute?.('data-node-id');
        if (nid) {
          pickNode(nid);
          return;
        }
        cur = cur.parentNode;
      }
    });

    pinLayer = makeEl('div', { class: 'tw-pin-layer' });
    stageViewport.append(svg, pinLayer);
  }

  const legendRow = makeEl('div', { class: 'tw-legend' });
  for (const [tone, text] of legend) {
    legendRow.append(makeEl('span', { class: `tw-leg tw-leg-${tone}` }, text));
  }

  // D101.4: folio dashboards carry the legend inside the exhibit, above the Source line.
  stageCard.append(stageViewport, ...(isBusinessFolio && isDashboard ? [] : [legendRow]));

  // Right column: Interactive Node Wall + Ontology & Provenance Inspector
  const sideCol = makeEl('div', { class: 'tw-side' });
  const wallTitle = makeEl('h3', { class: 'tw-side-title' }, taxonomyLabel);
  const nodeList = makeEl('div', { class: 'tw-node-list', role: 'listbox', 'aria-label': taxonomyLabel });
  const inspector = makeEl('div', { class: 'tw-inspector', 'aria-live': 'polite' });

  let currentState = null;

  const spatialActions = createSpatialActions(makeEl, () => {
    const nodes = currentState?.nodes ?? [];
    const active = nodes.find(n => n.id === selectedId) ?? nodes[0];
    const deltaText = stress === 0
      ? `Booked baseline (${currentState?.stepLabel ?? steps[stepIndex]?.label ?? ''})`
      : stressSpec.describe(stress);
    return {
      id,
      title: cadTitle,
      nodeLabel: active?.label ?? cadTitle,
      path: active?.path ?? taxonomyLabel,
      delta: deltaText,
      guardrail: active?.rule ?? 'Read-only synthetic Fabric twin; counterfactual simulation never alters booked tables.',
      question: `In ${cadTitle}, inspect ${active?.label ?? 'the selected scope'} (${active?.path ?? taxonomyLabel}) at ${currentState?.stepLabel ?? steps[stepIndex]?.label ?? 'current step'}${stress !== 0 ? ` under ${stressSpec.describe(stress)}` : ''} and explain its primary driver.`,
    };
  });

  const commandDeck = makeEl('div', { class: 'tw-command-deck' });
  commandDeck.append(controls);
  // D100.4: on folio dashboards the scenario scrubber sits in a closed, quiet playback drawer.
  const compareCamera = makeEl('details', { class: 'tw-compare-camera', 'data-tw-compare-camera': 'true' });
  const compareBody = makeEl('div', { class: 'tw-compare-camera-body' });
  compareBody.append(pinBtn, slotGroup, ...(isBusinessFolio ? [] : [stressControl.el]), isDashboard ? dashTheaterBtn : camBar);
  compareCamera.append(
    makeEl('summary', { class: 'chip tw-compare-camera-summary' }, isDashboard ? 'Compare scenarios' : 'Compare & camera'),
    compareBody,
  );
  commandDeck.append(compareCamera);
  if (isBusinessFolio) {
    commandDeck.append(makeEl(
      'details',
      { class: 'tw-playback-drawer' },
      makeEl('summary', { class: 'tw-playback-summary' }, 'Scenario playback'),
      playGroup,
      stressControl.el,
    ));
  }
  if (isBusinessFolio) {
    workspace.append(stageCard);
  } else {
    workspace.append(stageCard, sideCol);
  }
  const companionHost = makeEl('div', { class: 'tw-companion' });
  companionHost.hidden = true;
  // Live telemetry strip (stream twins only). Frames are validated before anything is drawn or kept.
  const streamDomain = spec.streamDomain;
  const canonicalSilent = Array.isArray(spec.silentAssets) ? spec.silentAssets.map(String) : [];
  // The Python telecom stream names the GNB-09 / MW-409 sector Docklands-09.
  const silentAlias = { 'GNB-09': 'Docklands-09', 'MW-409': 'Docklands-09' };
  let streamWave = null;
  let streamStatus = '';
  let streamState = 'Snapshot';
  let streamEntities = null;
  let streamSource = '';
  let streamSilent = canonicalSilent;
  let streamEl = null;
  let lastRunId = null;
  let lastWave = 0;
  const HEALTHY_LIVE_STATUS = /^(?:[A-Za-z0-9_.:-]+ · )?Eventhouse wave (?:10|[1-9])\/10(?: · Final snapshot)?$/;
  const paintStream = () => {
    if (!streamEl) return;
    const badgeText = streamState === 'Live' ? 'Live · Synthetic' : `${streamState} · Synthetic · Not live`;
    const waveLabel = streamWave === null ? 'Unknown' : `${streamWave} of 10`;
    const badge = makeEl('span', { class: 'tw-stream-badge', 'data-stream-state': streamState.toLowerCase() }, badgeText);
    // Only this short span is announced, so screen readers do not re-read the silent list each tick.
    const announce = makeEl('span', { class: 'tw-stream-announce', 'aria-live': 'polite' },
      `Wave ${waveLabel}${streamStatus ? ` · ${streamStatus}` : ''}`);
    const ticks = makeSvg('svg', { class: 'tw-wave-ticks', viewBox: '0 0 100 10', 'aria-hidden': 'true', focusable: 'false' });
    for (let i = 1; i <= MAX_WAVE; i++) {
      ticks.append(makeSvg('rect', {
        class: `tw-wave-tick${streamWave !== null && i <= streamWave ? ' tw-wave-tick-done' : ''}`,
        x: (i - 1) * 10 + 1, y: 2, width: 8, height: 6,
      }));
    }
    const parts = [badge, ' · ', announce, ticks];
    if (streamEntities) {
      const countAttrs = { class: 'tw-stream-counts' };
      if (streamSource) countAttrs.title = 'Source ' + streamSource;
      parts.push(makeEl('span', countAttrs,
        ` Entities: Live ${streamEntities.live} · Silent ${streamSilent.length}`));
      if (streamSource) {
        parts.push(makeEl('span', { class: 'tw-stream-source' }, ` · Source ${streamSource}`));
        parts.push(makeEl('abbr', { class: 'tw-stream-time-info', title: `Source ${streamSource}` }, 'time'));
      }
    }
    if (streamDomain === 'telecom' && !streamSilent.includes('Docklands-09')) {
      parts.push(makeEl('span', { class: 'tw-stream-alias' }, ' · Stream alias: Docklands-09'));
    }
    // Silent assets come last: an Unknown asset must never sit next to a figure that reads as 0.
    if (streamSilent.length) {
      parts.push(makeEl('span', { class: 'tw-stream-silent' }, ` Silent: ${streamSilent.map(a => `${a}: Unknown`).join(' · ')}`));
    }
    streamEl.replaceChildren(...parts);
  };
  const onStatus = text => {
    const s = String(text ?? '').slice(0, 240);
    streamStatus = s;
    // Strict allowlist: only a healthy Eventhouse wave status may show Live.
    if (HEALTHY_LIVE_STATUS.test(s)) streamState = 'Live';
    else if (/checking|loading|connecting/i.test(s)) streamState = 'Checking';
    else if (/interrupt|delay|stale|slow|Snapshot retained/i.test(s)) streamState = 'Delayed';
    else if (s.length > 0) streamState = 'Unavailable';
    paintStream();
  };
  const onFrame = frame => {
    validateWaveFrame(frame, streamDomain);
    const runKey = typeof frame.runId === 'string' && frame.runId ? frame.runId : (lastRunId ?? '');
    if (lastRunId !== null) {
      if (runKey === lastRunId && frame.wave < lastWave) throw Error('Out-of-order telemetry wave');
      if (runKey !== lastRunId && frame.wave !== 1) throw Error('New run must start at wave 1');
    }
    // One unit throughout: an entity is silent when any of its rows is silent or Unknown.
    const byEntity = new Map();
    let latest = 0;
    for (const row of frame.rows) {
      const entity = row.EntityId ?? row.DeviceId;
      byEntity.set(entity, (byEntity.get(entity) ?? false) || isSilentRow(row));
      const seen = Date.parse(row.LastSeen ?? row.EventTime);
      if (Number.isFinite(seen) && seen > latest) latest = seen;
    }
    const silentIds = new Set([...byEntity].filter(([, silent]) => silent).map(([id]) => id));
    for (const asset of canonicalSilent) {
      if (byEntity.has(asset) || byEntity.has(silentAlias[asset])) continue;
      silentIds.add(asset);
    }
    lastRunId = runKey;
    lastWave = frame.wave;
    streamWave = frame.wave;
    streamEntities = { live: [...byEntity.values()].filter(silent => !silent).length };
    streamSource = latest ? new Date(latest).toISOString() : '';
    streamSilent = [...silentIds];
    paintStream();
  };
  const streamHandlers = [];
  if (streamDomain && !ambient.suppressLiveStrip) {
    streamEl = makeEl('div', { class: 'tw-stream', 'data-twin-stream': 'true' });
    paintStream();
    const doc = globalThis.document;
    const listen = (type, handle) => {
      const handler = ev => {
        if (ev?.detail?.domain !== streamDomain) return;
        // A malformed event is dropped, as a malformed frame is: nothing on screen changes.
        try { handle(ev.detail); } catch { /* rejected frame */ }
      };
      doc.addEventListener?.(type, handler);
      streamHandlers.push([type, handler]);
    };
    listen('fabric-telemetry:frame', detail => onFrame(detail.frame));
    listen('fabric-telemetry:status', detail => onStatus(detail.text));
  }
  const execSummaryEl = makeEl('div', {
    class: 'tw-exec-summary',
    'data-tw-exec-summary': 'true',
    role: 'region',
    'aria-label': 'Executive KPI summary',
  });

  // Side-by-side split on technical experiences; single-column Exhibit 1 -> Exhibit 2 -> Scope drawer on business folios.
  let scopeDrawer = null;
  if (isBusinessFolio) {
    const scopeCol = makeEl('div', { class: 'tw-hierarchy-col' });
    scopeCol.append(wallTitle, nodeList);
    sideCol.append(pinDeltaEl, scenarioSlotsEl, scopeCol, inspector);
    scopeDrawer = makeEl(
      'details',
      { class: 'tw-scope-drawer' },
      makeEl('summary', { class: 'tw-scope-summary' }, 'Scope index and provenance'),
      sideCol,
    );
  } else {
    sideCol.append(pinDeltaEl, scenarioSlotsEl, wallTitle, nodeList, inspector);
  }

  const hasCompanion = typeof spec.renderCompanion === 'function';
  const stageSplit = makeEl('div', { class: 'tw-stage-split', 'data-tw-split': hasCompanion ? 'companion' : 'solo' });
  stageSplit.append(workspace);
  if (hasCompanion) {
    companionHost.setAttribute('data-tw-companion', 'true');
    companionHost.hidden = false;
    stageSplit.append(companionHost);
  }
  if (scopeDrawer) {
    stageSplit.append(scopeDrawer);
  }

  if (isBusinessFolio) {
    section.append(
      execSummaryEl,
      kpiStrip,
      commandDeck,
      ...(streamEl ? [streamEl] : []),
      stageSplit,
    );
  } else {
    section.append(
      execSummaryEl,
      commandDeck,
      ...(streamEl ? [streamEl] : []),
      kpiStrip,
      stageSplit,
    );
  }

  function pickNode(nid) {
    if (!currentState?.nodes?.some(n => n.id === nid)) return;
    selectedId = nid;
    if (typeof spec.onBeforePickNode === 'function') spec.onBeforePickNode(nid, currentState);
    render();
    const chosen = currentState.nodes.find(n => n.id === nid);
    if (chosen && onSelectNode) onSelectNode(chosen, currentState);
  }

  if (typeof spec.renderHeaderControls === 'function') {
    spec.renderHeaderControls({
      makeEl,
      makeSvg,
      controls,
      camBar,
      section,
      reducedMotion,
      requestRender: () => render(),
      requestPaint: () => paintSvg(),
      getSelectedId: () => selectedId,
      pickNode,
      setStep: idx => {
        stopPlay();
        stepIndex = Math.max(0, Math.min(steps.length - 1, idx));
        render();
      },
    });
  }
  root.replaceChildren(section);

  function paintDashboard() {
    if (!currentState || disposed || !dashSurface) return;
    const prevSuppress = suppressBusinessSvgHeader;
    suppressBusinessSvgHeader = isBusinessFolio;
    let sections;
    try {
      sections = typeof spec.buildSections === 'function'
        ? spec.buildSections({
          state: currentState,
          selectedId,
          stepIndex,
          mode,
          stress,
          uid,
          makeEl,
          makeSvg,
          pickNode,
        })
        : (currentState.sections ?? []);
    } finally {
      suppressBusinessSvgHeader = prevSuppress;
    }

    const safeIdx = sections.length ? Math.max(0, Math.min(sections.length - 1, activeDashTab)) : 0;
    activeDashTab = safeIdx;

    const activeSec = sections[safeIdx] ?? null;
    const actionTitle = isBusinessFolio ? compactFolioProseFigures(String(activeSec?.summary || cadTitle)) : '';
    const provText = typeof spec.dashProvenance === 'function'
      ? spec.dashProvenance({ state: currentState, stepIndex, mode, stress })
      : (spec.dashProvenance ?? 'Synthetic · Read-only Fabric Lakehouse');

    const head = makeEl('header', { class: 'tw-dash-head' });
    const titleWrap = makeEl('div', { class: 'tw-dash-title-wrap' });
    titleWrap.append(
      makeEl('span', { class: 'tw-dash-kicker' }, spec.dashKicker ?? 'Executive Reporting Workbench'),
      // D100.2: folio exhibits carry the section finding as the h2 action title.
      isBusinessFolio
        ? makeEl('h2', { class: 'tw-dash-title' }, actionTitle)
        : makeEl('h3', { class: 'tw-dash-title' }, cadTitle),
      makeEl('p', { class: 'tw-dash-sub' }, currentState.subtitle ?? cadSubtitle),
    );
    const metaWrap = makeEl('div', { class: 'tw-dash-meta' });
    metaWrap.append(makeEl('span', { class: 'tw-dash-period' }, currentState.stepLabel ?? steps[stepIndex]?.label ?? 'Current snapshot'));
    if (!isBusinessFolio) metaWrap.append(makeEl('span', { class: 'tw-dash-provenance' }, provText));
    head.append(titleWrap, metaWrap);

    const tablist = makeEl('div', {
      class: 'tw-dash-tabs',
      role: 'tablist',
      'aria-label': `${cadTitle} sections`,
    });
    sections.forEach((sec, idx) => {
      const isAct = idx === safeIdx;
      const tabBtn = makeEl('button', {
        type: 'button',
        role: 'tab',
        class: `tw-dash-tab${isAct ? ' is-active' : ''}`,
        id: `${uid}-tab-${idx}`,
        'aria-controls': `${uid}-panel`,
        'aria-selected': String(isAct),
        tabindex: isAct ? '0' : '-1',
        'data-dash-tab': String(idx),
      }, sec.label);
      bindEvent(tabBtn, 'click', event => {
        event?.stopPropagation?.();
        activeDashTab = idx;
        paintDashboard();
      });
      tablist.append(tabBtn);
    });

    const panel = makeEl('div', {
      class: 'tw-dash-panel',
      role: 'tabpanel',
      id: `${uid}-panel`,
      ...(sections.length ? { 'aria-labelledby': `${uid}-tab-${safeIdx}` } : {}),
    });
    if (activeSec) {
      if (activeSec.summary && !isBusinessFolio) {
        panel.append(makeEl('p', { class: 'tw-dash-takeaway' }, activeSec.summary));
      }
      if (activeSec.visual) {
        if (String(activeSec.visual.tagName ?? '').toUpperCase() === 'SVG') {
          const visWrap = makeEl('div', { class: 'tw-dash-visual-wrap' });
          visWrap.append(activeSec.visual);
          panel.append(visWrap);
        } else {
          panel.append(activeSec.visual);
        }
        if (isBusinessFolio) {
          const chart = String(activeSec.visual.tagName ?? '').toUpperCase() === 'SVG'
            ? activeSec.visual
            : activeSec.visual.querySelector?.('svg.tw-dash-svg');
          const name = chart?.getAttribute('aria-label') ?? cadTitle;
          if (chart && !name.includes(actionTitle)) chart.setAttribute('aria-label', `${name}. ${actionTitle}`);
        }
      }
      if (activeSec.table) panel.append(activeSec.table);
      if (!isBusinessFolio && activeSec.footnote) {
        panel.append(makeEl('p', { class: 'tw-dash-foot' }, activeSec.footnote));
      }
    }
    const foot = isBusinessFolio
      ? makeEl(
        'p',
        { class: 'tw-dash-foot' },
        makeEl('span', {}, 'Source: '),
        makeEl('span', { class: 'tw-dash-provenance' }, provText),
        activeSec?.footnote ? makeEl('span', {}, ` · ${activeSec.footnote}`) : null,
      )
      : null;

    // Bind direct click handlers on [data-node-id] descendants so non-bubbling test harnesses match real DOM.
    const walkNodes = node => {
      if (!node || typeof node !== 'object') return;
      const nid = node.getAttribute?.('data-node-id');
      if (nid) {
        bindEvent(node, 'click', event => {
          event?.stopPropagation?.();
          pickNode(nid);
        });
      }
      for (const ch of node.children ?? node.childNodes ?? []) walkNodes(ch);
    };
    walkNodes(panel);

    dashSurface.replaceChildren(head, tablist, panel, ...(foot ? [legendRow, foot] : []));
    applySvgScaleFloor(dashSurface);
  }

  function paintSvg() {
    if (!currentState || disposed || isDashboard || !svg) return;
    if (typeof spec.renderCustomStage === 'function') {
      const handled = spec.renderCustomStage({
        makeSvg,
        makeEl,
        svg,
        sceneLayer,
        pinLayer,
        camBar,
        titleBlock,
        state: currentState,
        selectedId,
        stepIndex,
        mode,
        stress,
        reduced: reducedMotion(),
        pickNode,
      });
      if (handled) {
        triad.textContent = currentState.cadNote ?? `${steps[stepIndex]?.label ?? ''}`;
        return;
      }
    }
    const painter = createScenePainter(rig, originX, datumY, { stress });
    drawScene(painter, currentState, { selectedId, stepIndex, mode, stress, hatchUrl: `url(#${uid}-hatch)` });
    painter.flushInto(sceneLayer, svg, pinLayer, makeEl, pickNode);
    // Bind hatch fill URL on any hatched overlays
    for (const veil of sceneLayer.querySelectorAll?.('.tw-hatch-veil') ?? []) {
      veil.setAttribute('fill', `url(#${uid}-hatch)`);
    }
    triad.textContent = currentState.cadNote ?? `${steps[stepIndex]?.label ?? ''} · 3D Spatial View`;
  }

  function render() {
    if (disposed) return;
    const step = steps[stepIndex];
    currentState = evaluate({ step, stepIndex, mode, selectedId, stress });
    const nodes = currentState.nodes ?? [];
    if (!selectedId || !nodes.some(n => n.id === selectedId)) {
      selectedId = nodes[0]?.id ?? null;
    }

    slider.value = String(stepIndex);
    stepReadout.textContent = currentState.stepLabel ?? step.label;
    if (sheetMeta) sheetMeta.textContent = currentState.subtitle ?? cadSubtitle;

    const kpisToShow = [...(currentState.kpis ?? [])];
    if (stress !== 0) {
      kpisToShow.push({
        label: 'Counterfactual Δ',
        value: `${stress > 0 ? '+' : ''}${stress}%`,
        sub: stressSpec.describe(stress),
        alert: Math.abs(stress) >= 15,
      });
    }

    if (isBusinessFolio) {
      const rawPeriod = String(currentState.stepLabel ?? step.label ?? '').split(' · ')[0].trim();
      const dateline = `${rawPeriod || (currentState.stepLabel ?? step.label)} · Synthetic snapshot in Microsoft Fabric · Read-only`;
      execSummaryEl.setAttribute('title', dateline);
      execSummaryEl.textContent = dateline;
    } else {
      const kickerText = `Executive Headline · ${currentState.stepLabel ?? step.label}`;
      const headline = kpisToShow.slice(0, 3).map(k => `${k.label}: ${k.value}`).join(' · ');
      execSummaryEl.setAttribute('title', `${kickerText} · ${headline}`);
      execSummaryEl.replaceChildren(
        makeEl('span', { class: 'tw-exec-kicker' }, kickerText),
        makeEl('span', { class: 'tw-exec-metrics' }, headline),
      );
    }

    // KPIs
    kpiStrip.replaceChildren(...kpisToShow.map(k => {
      const card = makeEl('div', { class: `tw-kpi${k.alert ? ' is-alert' : ''}` });
      if (k.tooltip) card.setAttribute('title', k.tooltip);
      const valEl = makeEl('strong', { class: 'tw-kpi-val' }, isBusinessFolio ? formatFolioKpiValue(k.value) : k.value);
      if (isBusinessFolio && valEl.textContent !== String(k.value)) valEl.setAttribute('title', String(k.value));
      card.append(
        makeEl('span', { class: 'tw-kpi-label' }, k.label),
        valEl,
      );
      if (k.sub) card.append(makeEl('span', { class: 'tw-kpi-sub' }, k.sub));
      return card;
    }));
    updatePinDelta();
    updateScenarioSlots();

    // Node wall
    nodeList.replaceChildren(...nodes.map(node => {
      const active = node.id === selectedId;
      const btn = makeEl('button', {
        type: 'button',
        role: 'option',
        'aria-selected': String(active),
        class: `tw-node-row tw-row-${node.tone ?? 'neutral'}${active ? ' is-selected' : ''}`,
        'data-node-row': node.id,
      });
      const top = makeEl('span', { class: 'tw-node-top' });
      top.append(
        makeEl('strong', {}, node.label),
        makeEl('span', { class: 'tw-node-badge' }, node.badge),
      );
      btn.append(top);
      if (node.summary) btn.append(makeEl('span', { class: 'tw-node-sub' }, node.summary));
      bindEvent(btn, 'click', () => pickNode(node.id));
      return btn;
    }));

    // Ontology & Provenance inspector
    const activeNode = nodes.find(n => n.id === selectedId) ?? nodes[0];
    inspector.replaceChildren();
    if (activeNode) {
      inspector.append(
        makeEl('h4', { class: 'tw-insp-title' }, activeNode.label),
        makeEl('p', { class: 'tw-insp-path' }, activeNode.path),
      );
      const dl = makeEl('dl', { class: 'tw-insp-dl' });
      for (const [dtText, ddText] of activeNode.facts ?? []) {
        dl.append(makeEl('dt', {}, dtText), makeEl('dd', {}, ddText));
      }
      if (stress !== 0) {
        dl.append(makeEl('dt', {}, 'What-if simulation'), makeEl('dd', {}, stressSpec.describe(stress)));
      }
      inspector.append(dl);
      if (activeNode.rule) {
        inspector.append(makeEl('p', { class: 'tw-insp-rule' }, activeNode.rule));
      }
      inspector.append(spatialActions.el);
      spatialActions.refresh();
    }

    if (isDashboard) paintDashboard();
    else paintSvg();
    if (typeof spec.renderCompanion === 'function') {
      spec.renderCompanion({
        host: companionHost,
        makeEl,
        makeSvg,
        state: currentState,
        selectedId,
        stepIndex,
        mode,
        stress,
        reduced: reducedMotion(),
        pickNode,
        requestRender: () => render(),
        setStep: idx => {
          stopPlay();
          stepIndex = Math.max(0, Math.min(steps.length - 1, idx));
          render();
        },
      });
    }
  }

  rig?.onChange(() => paintSvg());

  function stopPlay() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    playBtn.textContent = 'Play';
    playBtn.setAttribute('aria-pressed', 'false');
  }

  function stepBy(delta) {
    stepIndex = (stepIndex + delta + steps.length) % steps.length;
    render();
    notifyScenario();
  }

  bindEvent(playBtn, 'click', () => {
    if (timer !== null) {
      stopPlay();
      return;
    }
    if (stepIndex >= steps.length - 1) stepIndex = 0;
    playBtn.textContent = 'Pause';
    playBtn.setAttribute('aria-pressed', 'true');
    render();
    const intervalMs = reducedMotion() ? 1500 : (spec.intervalMs ?? 950);
    timer = setInterval(() => {
      if (disposed || !section.isConnected) {
        stopPlay();
        return;
      }
      if (stepIndex >= steps.length - 1) {
        stopPlay();
        return;
      }
      stepIndex += 1;
      render();
      notifyScenario();
    }, intervalMs);
  });

  bindEvent(prevBtn, 'click', () => {
    stopPlay();
    stepBy(-1);
  });
  bindEvent(nextBtn, 'click', () => {
    stopPlay();
    stepBy(1);
  });
  bindEvent(slider, 'input', () => {
    stopPlay();
    stepIndex = Math.max(0, Math.min(steps.length - 1, Number(slider.value) || 0));
    render();
    notifyScenario();
  });

  bindEvent(section, 'keydown', event => {
    if (event.target === slider) return;
    if (event.key === 'ArrowRight' && steps.length > 1) {
      event.preventDefault?.();
      stopPlay();
      stepBy(1);
    } else if (event.key === 'ArrowLeft' && steps.length > 1) {
      event.preventDefault?.();
      stopPlay();
      stepBy(-1);
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && currentState?.nodes?.length) {
      event.preventDefault?.();
      const list = currentState.nodes;
      const cur = Math.max(0, list.findIndex(n => n.id === selectedId));
      const next = (cur + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      pickNode(list[next].id);
    }
  });

  if (spec.signal) {
    bindEvent(spec.signal, 'abort', () => dispose(), { once: true });
  }

  let resizeObs = null;
  if (!isDashboard && svg && typeof globalThis.ResizeObserver === 'function') {
    let lastW = 0;
    resizeObs = new globalThis.ResizeObserver(entries => {
      const w = entries?.[0]?.contentRect?.width ?? 0;
      if (w > 20 && Math.abs(w - lastW) > 1) {
        lastW = w;
        paintSvg();
      }
    });
    resizeObs.observe(svg);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopPlay();
    for (const [type, handler] of streamHandlers) globalThis.document?.removeEventListener?.(type, handler);
    spec.onDispose?.();
    resizeObs?.disconnect?.();
    rig?.dispose();
  }
  dispose.dispose = dispose;
  dispose.onFrame = onFrame;
  dispose.onStatus = onStatus;
  // A recorded replay may seek backwards, so each replay frame starts a fresh ordering baseline.
  dispose.onReplayFrame = frame => {
    lastRunId = null;
    lastWave = 0;
    onFrame(frame);
  };

  render();
  return dispose;
}
