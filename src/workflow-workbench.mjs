// D83 Shared 4-Stage Guided Operator Workbench (v1.6.0)
// Unifies all 22 experiences under a progressive 4-stage flow:
//   1. Observe & Triage -> 2. Analyze & Evidence -> 3. Rehearse & Stress-Test -> 4. Decide & Queue
// Strict CSP & token discipline: zero markup string injection, zero inline style attributes, zero raw hex colours.

import { FOLIO_DASHBOARD_IDS } from './catalogue.mjs';
import { WORKFLOW_DOSSIERS_A } from './workflow-dossiers-a.mjs';
import { WORKFLOW_DOSSIERS_B } from './workflow-dossiers-b.mjs';
import { WORKFLOW_DOSSIERS_C } from './workflow-dossiers-c.mjs';
import { WORKFLOW_DOSSIERS_D } from './workflow-dossiers-d.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';
const memoryQueues = new Map();

export const STAGE_IDS = Object.freeze(['observe', 'analyze', 'rehearse', 'decide']);

export const WORKFLOW_DOSSIERS = Object.freeze({
  ...WORKFLOW_DOSSIERS_A,
  ...WORKFLOW_DOSSIERS_B,
  ...WORKFLOW_DOSSIERS_C,
  ...WORKFLOW_DOSSIERS_D,
});

export function getWorkflowDossier(id) {
  const key = String(id ?? '').padStart(2, '0');
  return WORKFLOW_DOSSIERS[key] ?? null;
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'hidden') node.hidden = Boolean(v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === 'string' ? child : child);
  }
  return node;
}

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === 'string' ? child : child);
  }
  return node;
}

const r1 = n => Math.round(n * 10) / 10;

const VALID_QUEUE_STATUSES = new Set(['Staged', 'Verified']);
const capStr = (v, max = 400) => String(v ?? '').slice(0, max);

function sanitizeQueueItem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const uid = capStr(raw.uid, 64).trim();
  const entityId = capStr(raw.entityId, 80).trim();
  const entityLabel = capStr(raw.entityLabel, 120).trim();
  const actionLabel = capStr(raw.actionLabel, 200).trim();
  if (!uid || !entityId || !entityLabel || !actionLabel) return null;
  const status = VALID_QUEUE_STATUSES.has(raw.status) ? raw.status : 'Staged';
  return {
    uid,
    timestamp: capStr(raw.timestamp, 48).trim() || '2026-12-28T14:20:00+01:00',
    entityId,
    entityLabel,
    actionLabel,
    kind: capStr(raw.kind, 40).trim() || 'operational',
    owner: capStr(raw.owner, 120).trim() || 'Operations Lead',
    note: capStr(raw.note, 400).trim(),
    status,
  };
}

function readQueue(expId) {
  const storageKey = `fad.wfQueue.v16.${expId}`;
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage?.getItem) {
      const raw = sessionStorage.getItem(storageKey);
      if (typeof raw === 'string' && raw.length > 0 && raw.length <= 32768) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.slice(0, 24).map(sanitizeQueueItem).filter(Boolean);
        }
      }
    }
  } catch {
    // Fall back to in-memory map in restricted iframe / unit-test contexts.
  }
  return (memoryQueues.get(storageKey) ?? []).slice(0, 24);
}

function writeQueue(expId, items) {
  const capped = items.slice(0, 24).map(sanitizeQueueItem).filter(Boolean);
  const storageKey = `fad.wfQueue.v16.${expId}`;
  memoryQueues.set(storageKey, capped);
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage?.setItem) {
      sessionStorage.setItem(storageKey, JSON.stringify(capped));
    }
  } catch {
    // Keep session-memory copy when storage is unavailable.
  }
}

function cetTimestamp() {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Berlin',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZoneName: 'longOffset',
      }).formatToParts(new Date()).map(p => [p.type, p.value]),
    );
    const rawOffset = (parts.timeZoneName || 'GMT+01:00').replace(/^GMT/, '') || '+01:00';
    const offset = /^[+-]\d{2}:\d{2}$/.test(rawOffset) ? rawOffset : '+01:00';
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
  } catch {
    return '2026-12-28T14:20:00+01:00';
  }
}

function matchEntity(dossier, rawToken) {
  if (!rawToken || !dossier?.entities?.length) return null;
  const needle = String(rawToken).trim();
  if (!needle) return null;
  const lower = needle.toLowerCase();
  for (const ent of dossier.entities) {
    if (ent.id.toLowerCase() === lower) return ent;
    if (Array.isArray(ent.aliases) && ent.aliases.some(a => String(a).toLowerCase() === lower)) return ent;
  }
  for (const ent of dossier.entities) {
    if (lower.includes(ent.id.toLowerCase()) || ent.label.toLowerCase().includes(lower)) return ent;
    if (Array.isArray(ent.aliases) && ent.aliases.some(a => lower.includes(String(a).toLowerCase()))) return ent;
  }
  return null;
}

function normalizeDossierRow(dossier, rawRow) {
  if (!Array.isArray(rawRow)) return rawRow;
  const matched = matchEntity(dossier, rawRow[0])
    ?? matchEntity(dossier, rawRow[1])
    ?? matchEntity(dossier, rawRow[2])
    ?? dossier.entities.find(item => item.id === dossier.defaultEntity)
    ?? dossier.entities[0];
  const hasNull = rawRow.some(cell => cell === null || cell === undefined);
  const hasSuppressed = rawRow.some(cell => String(cell ?? '').startsWith('Suppressed'));
  const status = hasSuppressed
    ? 'suppressed'
    : (hasNull || matched?.unknown)
      ? 'unknown'
      : (matched?.status ?? 'ok');
  return {
    entityId: matched?.id ?? dossier.defaultEntity,
    status,
    cells: rawRow,
  };
}

function statusLabel(ent) {
  if (!ent) return 'Active';
  if (ent.suppressed) return 'Suppressed (<5)';
  if (ent.unknown || ent.status === 'unknown') return 'Unknown telemetry';
  if (ent.status === 'alert') return 'Action priority';
  if (ent.status === 'warn') return 'Watch';
  return 'Nominal';
}

function truncateLabel(str, max = 18) {
  const s = String(str ?? '');
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

// ============================================================================
// 5-Archetype Interactive Analytical SVG Renderer (viewBox 0 0 640 256)
// Minimum SVG text font-size >= 12px via CSS (.wf-svg-*) so effective font >= 10.6px
// ============================================================================
function renderAnalyticalSvg(dossier, state, onPickEntity) {
  const chart = dossier.chart;
  const hatchId = `wf-hatch-${dossier.id}`;
  const root = svg('svg', {
    class: 'wf-chart-svg',
    viewBox: '0 0 640 256',
    role: 'img',
    'aria-label': `${chart.title}. ${chart.subtitle}`,
    'data-wf-archetype': chart.archetype,
  });

  const defs = svg('defs', {},
    svg('pattern', {
      id: hatchId,
      width: '5',
      height: '5',
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)',
    },
      svg('rect', { width: '5', height: '5', class: 'wf-hatch-bg' }),
      svg('line', { x1: '0', y1: '0', x2: '0', y2: '5', class: 'wf-hatch-line' }),
    ),
  );
  root.append(defs);

  const rectRx = FOLIO_DASHBOARD_IDS.includes(String(dossier.id)) ? '0' : '4';

  const bindHit = (g, entityId, labelText) => {
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', labelText);
    g.setAttribute('data-wf-chart-entity', entityId);
    g.addEventListener('click', () => onPickEntity(entityId));
    g.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault?.();
        onPickEntity(entityId);
      }
    });
  };

  if (chart.archetype === 'waterfall') {
    const items = chart.items ?? [];
    const vals = items.flatMap(it => [
      Math.abs(it.cumulative ?? 0),
      Math.abs((it.cumulative ?? 0) - (it.delta ?? 0)),
      Math.abs(it.delta ?? 0),
    ]);
    const maxVal = Math.max(1, ...vals);
    const minCum = Math.min(0, ...items.map(it => Math.min(it.cumulative ?? 0, (it.cumulative ?? 0) - (it.delta ?? 0))));
    const totals = items.filter(it => it.kind === 'start' || it.kind === 'total').map(it => Number(it.cumulative) || 0);
    const floats = items.filter(it => it.kind !== 'start' && it.kind !== 'total')
      .flatMap(it => [Number(it.cumulative) || 0, (Number(it.cumulative) || 0) - (Number(it.delta) || 0)]);
    const minTotal = totals.length ? Math.min(...totals) : 0;
    const maxTotal = totals.length ? Math.max(...totals) : maxVal;
    const floatMin = floats.length ? Math.min(...floats) : minTotal;
    const floatMax = floats.length ? Math.max(...floats) : maxTotal;
    const floatSpan = Math.max(0, floatMax - floatMin);
    const broken = totals.length > 0 && minTotal > 0 && floats.length > 0 && floatMin > 0 && floatSpan < 0.45 * maxTotal;

    const x0 = 56;
    const x1 = 616;
    const yTop = 34;
    const yBot = 204;
    const yBreakTop = Math.round(yTop + (yBot - yTop) * 0.72);
    const yBreakBot = yBreakTop + 8;

    const appendWfBreak = (parent, bx1, bx2) => {
      parent.append(
        svg('polygon', {
          class: 'wf-svg-axis-gap',
          points: `${r1(bx1)},${r1(yBreakTop + 2.5)} ${r1(bx2)},${r1(yBreakTop - 2.5)} ${r1(bx2)},${r1(yBreakBot - 2.5)} ${r1(bx1)},${r1(yBreakBot + 2.5)}`,
        }),
        svg('line', { x1: r1(bx1), y1: r1(yBreakTop + 2.5), x2: r1(bx2), y2: r1(yBreakTop - 2.5), class: 'wf-svg-axis-break' }),
        svg('line', { x1: r1(bx1), y1: r1(yBreakBot + 2.5), x2: r1(bx2), y2: r1(yBreakBot - 2.5), class: 'wf-svg-axis-break' }),
      );
    };

    let yAt;
    if (broken) {
      const activeMin = Math.min(floatMin, minTotal);
      const activeMax = Math.max(floatMax, maxTotal);
      const pad = Math.max((activeMax - activeMin) * 0.16, maxTotal * 0.004, 1e-6);
      const focusFloor = Math.max(0, activeMin - pad);
      const focusCeil = activeMax + pad;
      yAt = v => r1((yBreakTop - 5) - ((v - focusFloor) / Math.max(1e-6, focusCeil - focusFloor)) * ((yBreakTop - 5) - yTop));
      root.append(
        svg('line', { x1: x0, y1: yTop - 4, x2: x0, y2: yBot, class: 'wf-svg-axis' }),
        svg('line', { x1: x0, y1: yBot, x2: x1, y2: yBot, class: 'wf-svg-axis' }),
        svg('text', { x: x0 - 8, y: yTop + 6, 'text-anchor': 'end', class: 'wf-svg-tick' }, `${Math.round(focusCeil)}`),
        svg('text', { x: x0 - 8, y: yBot + 4, 'text-anchor': 'end', class: 'wf-svg-tick' }, '0'),
      );
      appendWfBreak(root, x0 - 5, x0 + 5);
    } else {
      const span = Math.max(1, maxVal - minCum);
      yAt = v => r1(yBot - ((v - minCum) / span) * (yBot - yTop));
      const zeroY = yAt(0);
      root.append(
        svg('line', { x1: x0, y1: zeroY, x2: x1, y2: zeroY, class: 'wf-svg-axis' }),
        svg('text', { x: x0 - 8, y: yTop + 6, 'text-anchor': 'end', class: 'wf-svg-tick' }, `${Math.round(maxVal)}`),
        svg('text', { x: x0 - 8, y: zeroY + 4, 'text-anchor': 'end', class: 'wf-svg-tick' }, '0'),
      );
    }

    const colW = (x1 - x0) / Math.max(1, items.length);
    const barW = Math.min(54, Math.max(28, colW - 22));

    items.forEach((it, idx) => {
      const cx = r1(x0 + idx * colW + colW * 0.5);
      const bx = r1(cx - barW * 0.5);
      const isTotal = it.kind === 'start' || it.kind === 'total';
      const prevCum = isTotal ? 0 : (it.cumulative - it.delta);
      const yA = yAt(prevCum);
      const yB = yAt(it.cumulative);
      const top = broken && isTotal ? yB : Math.min(yA, yB);
      const h = Math.max(5, Math.abs(yB - yA));
      const picked = state.entityId === it.entityId;

      if (idx > 0) {
        const prevX = r1(x0 + (idx - 1) * colW + colW * 0.5 + barW * 0.5);
        const connY = isTotal ? yB : yA;
        root.append(svg('line', { x1: prevX, y1: connY, x2: bx, y2: connY, class: 'wf-svg-connector' }));
      }

      const g = svg('g', {
        class: `wf-svg-item wf-wf-${it.kind}${picked ? ' is-selected' : ''}`,
      });
      if (broken && isTotal) {
        g.append(
          svg('rect', { x: bx, y: top, width: r1(barW), height: r1(Math.max(4, yBreakTop - top)), rx: rectRx, class: `wf-svg-bar is-${it.kind}` }),
          svg('rect', { x: bx, y: yBreakBot, width: r1(barW), height: r1(Math.max(4, yBot - yBreakBot)), rx: rectRx, class: `wf-svg-bar is-${it.kind}` }),
        );
        appendWfBreak(g, bx - 3, bx + barW + 3);
      } else {
        g.append(svg('rect', { x: bx, y: top, width: r1(barW), height: r1(h), rx: rectRx, class: `wf-svg-bar is-${it.kind}` }));
      }
      const maxWfChars = items.length >= 8 ? 12 : 14;
      const wfLabelY = items.length >= 6 && idx % 2 === 1 ? yBot + 38 : yBot + 20;
      const maxWfVal = Math.max(6, Math.floor(colW / 8.2));
      g.append(
        svg('text', { x: cx, y: Math.max(18, top - 7), 'text-anchor': 'middle', class: 'wf-svg-val' }, truncateLabel(it.display, maxWfVal)),
        svg('text', { x: cx, y: wfLabelY, 'text-anchor': 'middle', class: 'wf-svg-label' }, truncateLabel(it.label, maxWfChars)),
      );
      bindHit(g, it.entityId, `${it.label}: ${it.display}`);
      root.append(g);
    });
    return root;
  }

  if (chart.archetype === 'bars') {
    const items = chart.items ?? [];
    const nums = items.flatMap(it => [it.baseline, it.actual, chart.target?.value]).filter(v => typeof v === 'number' && Number.isFinite(v));
    const maxVal = Math.max(1, ...nums) * 1.12;
    const x0 = 58;
    const x1 = 618;
    const yTop = 32;
    const yBot = 204;
    const yAt = v => r1(yBot - (Math.max(0, v) / maxVal) * (yBot - yTop));
    const colW = (x1 - x0) / Math.max(1, items.length);
    const barW = Math.min(54, Math.max(26, colW - 24));

    root.append(
      svg('line', { x1: x0, y1: yBot, x2: x1, y2: yBot, class: 'wf-svg-axis' }),
      svg('line', { x1: x0, y1: yTop, x2: x0, y2: yBot, class: 'wf-svg-axis' }),
      svg('text', { x: x0 - 8, y: yTop + 8, 'text-anchor': 'end', class: 'wf-svg-tick' }, `${Math.round(maxVal / 1.12)}`),
      svg('text', { x: x0 - 8, y: yBot, 'text-anchor': 'end', class: 'wf-svg-tick' }, '0'),
    );

    if (chart.target && typeof chart.target.value === 'number') {
      const ty = yAt(chart.target.value);
      root.append(
        svg('line', { x1: x0, y1: ty, x2: x1, y2: ty, class: 'wf-svg-target' }),
        svg('text', { x: x1 - 4, y: 15, 'text-anchor': 'end', class: 'wf-svg-note' }, chart.target.label),
      );
    }

    const maxValChars = Math.max(9, Math.floor(colW / 8.2));
    items.forEach((it, idx) => {
      const cx = r1(x0 + idx * colW + colW * 0.5);
      const bx = r1(cx - barW * 0.5);
      const picked = state.entityId === it.entityId;
      const isNull = it.actual === null || it.status === 'unknown' || it.status === 'suppressed';
      const g = svg('g', {
        class: `wf-svg-item is-${it.status ?? 'ok'}${picked ? ' is-selected' : ''}`,
      });

      if (typeof it.baseline === 'number') {
        const by = yAt(it.baseline);
        g.append(svg('rect', {
          x: r1(bx - 4),
          y: by,
          width: r1(barW + 8),
          height: r1(Math.max(4, yBot - by)),
          rx: rectRx,
          class: 'wf-svg-baseline',
        }));
      }

      if (isNull) {
        const uh = Math.round((yBot - yTop) * 0.62);
        const uy = yBot - uh;
        g.append(
          svg('rect', {
            x: bx,
            y: uy,
            width: r1(barW),
            height: uh,
            rx: rectRx,
            fill: `url(#${hatchId})`,
            class: 'wf-svg-unknown-bar',
          }),
          svg('text', { x: cx, y: uy - 7, 'text-anchor': 'middle', class: 'wf-svg-val is-unknown' }, truncateLabel(it.display || 'Unknown', maxValChars)),
        );
      } else {
        const ay = yAt(it.actual);
        const ah = Math.max(6, yBot - ay);
        g.append(
          svg('rect', {
            x: bx,
            y: ay,
            width: r1(barW),
            height: r1(ah),
            rx: rectRx,
            class: `wf-svg-bar is-${it.status ?? 'ok'}`,
          }),
          svg('text', { x: cx, y: Math.max(18, ay - 7), 'text-anchor': 'middle',           class: 'wf-svg-val' }, truncateLabel(it.display, maxValChars)),
        );
      }

                const barLabelY = items.length >= 6 && idx % 2 === 1 ? yBot + 38 : yBot + 20;
                g.append(svg('text', { x: cx, y: barLabelY, 'text-anchor': 'middle', class: 'wf-svg-label' }, truncateLabel(it.label, items.length >= 8 ? 12 : 14)));
      bindHit(g, it.entityId, `${it.label}: ${it.display}`);
      root.append(g);
    });
    return root;
  }

  if (chart.archetype === 'curve') {
    const xLabels = chart.xLabels ?? [];
    const series = chart.series ?? [];
    const allVals = [
      ...series.flatMap(s => s.values ?? []),
      ...(chart.pins ?? []).map(p => p.value),
      chart.target?.value,
    ].filter(v => typeof v === 'number' && Number.isFinite(v));
    const minV = Math.min(0, ...allVals);
    const maxV = Math.max(minV + 1, ...allVals) * 1.08;
    const x0 = 62;
    const x1 = 612;
    const yTop = 32;
    const yBot = 202;
    const xAt = i => r1(xLabels.length <= 1 ? (x0 + x1) * 0.5 : x0 + (i / (xLabels.length - 1)) * (x1 - x0));
    const yAt = v => r1(yBot - ((v - minV) / Math.max(1, maxV - minV)) * (yBot - yTop));

    root.append(
      svg('line', { x1: x0, y1: yBot, x2: x1, y2: yBot, class: 'wf-svg-axis' }),
      svg('line', { x1: x0, y1: yTop, x2: x0, y2: yBot, class: 'wf-svg-axis' }),
      svg('text', { x: x0 - 8, y: yTop + 8, 'text-anchor': 'end', class: 'wf-svg-tick' }, `${r1(maxV / 1.08)}`),
      svg('text', { x: x0 - 8, y: yBot, 'text-anchor': 'end', class: 'wf-svg-tick' }, `${r1(minV)}`),
    );

    if (chart.target && typeof chart.target.value === 'number') {
      const ty = yAt(chart.target.value);
      root.append(
        svg('line', { x1: x0, y1: ty, x2: x1, y2: ty, class: 'wf-svg-target' }),
        svg('text', { x: x1 - 4, y: 15, 'text-anchor': 'end', class: 'wf-svg-note' }, chart.target.label),
      );
    }

    xLabels.forEach((lbl, idx) => {
      root.append(svg('text', { x: xAt(idx), y: yBot + 22, 'text-anchor': 'middle', class: 'wf-svg-label' }, truncateLabel(lbl, 11)));
    });

    // Draw contiguous segments only so null readings leave an honest telemetry gap (never bridged to 0).
    for (const s of series) {
      const vals = s.values ?? [];
      for (let i = 1; i < vals.length; i++) {
        if (typeof vals[i - 1] === 'number' && typeof vals[i] === 'number') {
          root.append(svg('line', {
            x1: xAt(i - 1),
            y1: yAt(vals[i - 1]),
            x2: xAt(i),
            y2: yAt(vals[i]),
            class: `wf-svg-line is-${s.tone ?? 'action'}${s.dashed ? ' is-dashed' : ''}`,
          }));
        }
      }
      vals.forEach((v, idx) => {
        if (v === null) {
          root.append(
            svg('rect', {
              x: r1(xAt(idx) - 10),
              y: yTop + 14,
              width: '20',
              height: r1(yBot - yTop - 20),
              rx: rectRx,
              fill: `url(#${hatchId})`,
              class: 'wf-svg-unknown-bar',
            }),
          );
        }
      });
    }

    const placedBoxes = [];
    const boxOf = (tx, ty, anchor, len) => {
      const w = len * 7.8 + 8;
      const left = anchor === 'end' ? tx - w : anchor === 'middle' ? tx - w / 2 : tx;
      return { l: left, r: left + w, t: ty - 13, b: ty + 3 };
    };
    const overlapArea = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
    (chart.pins ?? []).forEach(pin => {
      const px = xAt(Math.max(0, Math.min(xLabels.length - 1, pin.xIndex ?? 0)));
      const isNull = pin.value === null || pin.value === undefined;
      const py = isNull ? r1((yTop + yBot) * 0.5) : yAt(pin.value);
      const picked = state.entityId === pin.entityId;
      const txt = truncateLabel(pin.label, 18);
      const anchor = px > 490 ? 'end' : px < 150 ? 'start' : 'middle';
      const tx = anchor === 'end' ? px - 10 : anchor === 'start' ? px + 10 : px;
      const candidates = [py - 12, py + 20, py - 30, py + 38, py - 48, py + 56, 32, 50, 68, 86, 104, 122, 140, 158, 176, 192]
        .map(c => Math.max(28, Math.min(yBot - 6, r1(c))));
      let best = null;
      for (const ty of candidates) {
        const box = boxOf(tx, ty, anchor, txt.length);
        const cost = placedBoxes.reduce((s, b) => s + overlapArea(box, b), 0);
        if (!best || cost < best.cost) best = { ty, box, cost };
        if (cost === 0) break;
      }
      placedBoxes.push(best.box);
      const g = svg('g', { class: `wf-svg-item wf-svg-pin${picked ? ' is-selected' : ''}${isNull ? ' is-unknown' : ''}` },
        svg('circle', { cx: px, cy: py, r: picked ? '8' : '6', class: 'wf-svg-pin-dot' }),
        svg('text', { x: tx, y: best.ty, 'text-anchor': anchor, class: 'wf-svg-val' }, txt),
      );
      bindHit(g, pin.entityId, pin.label);
      root.append(g);
    });
    return root;
  }

  if (chart.archetype === 'gantt') {
    const lanes = chart.lanes ?? [];
    const maxSpan = Math.max(1, chart.maxSpan ?? 100);
    const x0 = 168;
    const x1 = 616;
    const yTop = 28;
    const rowH = Math.min(38, Math.floor(204 / Math.max(1, lanes.length)));
    const xAt = v => r1(x0 + (Math.max(0, Math.min(maxSpan, v)) / maxSpan) * (x1 - x0));

    root.append(
      svg('line', { x1: x0, y1: yTop - 6, x2: x1, y2: yTop - 6, class: 'wf-svg-axis' }),
      svg('text', { x: x0, y: 16, class: 'wf-svg-tick' }, '0'),
      svg('text', { x: r1((x0 + x1) * 0.5), y: 16, 'text-anchor': 'middle', class: 'wf-svg-tick' }, `${Math.round(maxSpan * 0.5)} ${chart.unit ?? ''}`),
      svg('text', { x: x1, y: 16, 'text-anchor': 'end', class: 'wf-svg-tick' }, `${maxSpan} ${chart.unit ?? ''}`),
    );

    lanes.forEach((lane, idx) => {
      const ry = yTop + idx * rowH;
      const sx = xAt(lane.start ?? 0);
      const px = xAt(lane.plannedEnd ?? lane.start ?? 0);
      const picked = state.entityId === lane.entityId;
      const isUnknown = lane.actualEnd === null || lane.status === 'unknown';
      const g = svg('g', {
        class: `wf-svg-item is-${lane.status ?? 'ok'}${picked ? ' is-selected' : ''}`,
      },
        svg('text', { x: x0 - 10, y: ry + 18, 'text-anchor': 'end', class: 'wf-svg-label' }, truncateLabel(lane.label, 20)),
        svg('rect', {
          x: sx,
          y: ry + 5,
          width: r1(Math.max(8, px - sx)),
          height: '16',
          rx: rectRx,
          class: 'wf-svg-baseline',
        }),
      );

      if (isUnknown) {
        const ux = xAt(Math.min(maxSpan, (lane.plannedEnd ?? 40) + maxSpan * 0.12));
        g.append(svg('rect', {
          x: sx,
          y: ry + 5,
          width: r1(Math.max(18, ux - sx)),
          height: '16',
          rx: rectRx,
          fill: `url(#${hatchId})`,
          class: 'wf-svg-unknown-bar',
        }));
      } else {
        const ax = xAt(lane.actualEnd);
        g.append(svg('rect', {
          x: sx,
          y: ry + 5,
          width: r1(Math.max(8, ax - sx)),
          height: '16',
          rx: rectRx,
          class: `wf-svg-bar is-${lane.status ?? 'ok'}`,
        }));
      }

      if (lane.note) {
        g.append(svg('text', { x: x1 - 4, y: ry + 18, 'text-anchor': 'end', class: 'wf-svg-val' }, truncateLabel(lane.note, 22)));
      }
      bindHit(g, lane.entityId, `${lane.label}: ${lane.note ?? ''}`);
      root.append(g);
    });
    return root;
  }

  // Archetype 5: 'matrix' (Cohort mobility / Bitemporal reconciliation grid)
  const cols = chart.colLabels ?? [];
  const rows = chart.rows ?? [];
  const x0 = 172;
  const x1 = 624;
  const colW = (x1 - x0) / Math.max(1, cols.length);
  const yTop = 34;
  const rowH = Math.min(35, Math.floor(206 / Math.max(1, rows.length)));

  cols.forEach((col, cIdx) => {
    root.append(svg('text', {
      x: r1(x0 + cIdx * colW + colW * 0.5),
      y: 20,
      'text-anchor': 'middle',
      class: 'wf-svg-tick',
    }, truncateLabel(col, 16)));
  });

  rows.forEach((row, rIdx) => {
    const ry = yTop + rIdx * rowH;
    const picked = state.entityId === row.entityId;
    const g = svg('g', { class: `wf-svg-item${picked ? ' is-selected' : ''}` },
      svg('text', { x: x0 - 10, y: ry + 19, 'text-anchor': 'end', class: 'wf-svg-label' }, truncateLabel(row.label, 21)),
    );
    (row.cells ?? []).forEach((cell, cIdx) => {
      const cx = r1(x0 + cIdx * colW + 4);
      const cw = r1(colW - 8);
      const isSpecial = cell.value === null || cell.tone === 'suppressed' || cell.tone === 'unknown';
      g.append(
        svg('rect', {
          x: cx,
          y: ry + 3,
          width: cw,
          height: String(Math.max(22, rowH - 6)),
          rx: rectRx,
          fill: isSpecial ? `url(#${hatchId})` : undefined,
          class: isSpecial ? 'wf-svg-unknown-bar' : `wf-svg-cell is-${cell.tone ?? 'ok'}`,
        }),
        svg('text', {
          x: r1(cx + cw * 0.5),
          y: ry + 19,
          'text-anchor': 'middle',
          class: 'wf-svg-val',
        }, truncateLabel(cell.text, 15)),
      );
    });
    bindHit(g, row.entityId, row.label);
    root.append(g);
  });

  return root;
}

// ============================================================================
// Main Workbench Mount
// ============================================================================
export function mountWorkflowWorkbench(host, {
  entry,
  twinSlot,
  replayHost = null,
  content,
  pgHost = null,
  ogSection = null,
  connectedStreamingTwin = false,
  initialStage = 'observe',
} = {}) {
  const dossier = getWorkflowDossier(entry?.id);
  if (!dossier) {
    host.append(twinSlot, content);
    if (pgHost) host.append(pgHost);
    return { dispose() {} };
  }

  const validInitialStage = STAGE_IDS.includes(initialStage) ? initialStage : 'observe';
  const state = {
    stage: validInitialStage,
    mode: 'guided', // 'guided' | 'all'
    entityId: dossier.defaultEntity || dossier.entities[0]?.id || '',
    tab: 'ledger', // 'ledger' | 'supporting' | 'history'
    filterFocused: false,
    streamOptionId: dossier.streamRehearsal?.options?.[0]?.id ?? '',
    rehearseStatus: '',
    queue: readQueue(dossier.id),
    refusalMessage: '',
    exportedMarkdown: '',
  };

  const isBusinessFolio = FOLIO_DASHBOARD_IDS.includes(String(entry?.id ?? dossier.id ?? ''));
  const shell = el('div', {
    class: 'wf-shell',
    'data-wf-id': dossier.id,
    'data-wf-mode': state.mode,
    'data-wf-stage': state.stage,
    ...(isBusinessFolio ? { 'data-folio-mode': 'business' } : {}),
  });

  // 1. Compact Guided Operator Rail (.wf-rail)
  const focusChipLabel = el('span', { class: 'wf-focus-name' });
  const focusChipBadge = el('span', { class: 'wf-focus-badge' });
  const modeBtn = el('button', {
    type: 'button',
    class: 'wf-mode-btn',
    'data-wf-mode-toggle': 'true',
    'aria-pressed': 'false',
  }, 'All stages');

  const stageTabList = el('div', {
    class: 'wf-stage-tabs',
    role: 'tablist',
    'aria-label': `${entry.title} guided operator workflow`,
  });

  const stageBtns = STAGE_IDS.map((stageId, idx) => {
    const baseLabel = dossier.stageLabels?.[idx] ?? `Stage ${idx + 1}`;
    const btn = el('button', {
      type: 'button',
      role: 'tab',
      class: 'wf-stage-tab',
      'data-wf-stage-btn': stageId,
      'aria-selected': String(stageId === state.stage),
    }, baseLabel);
    btn.addEventListener('click', () => setStage(stageId, { syncRca: true }));
    btn.addEventListener('keydown', ev => {
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
        ev.preventDefault?.();
        const delta = ev.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = (idx + delta + STAGE_IDS.length) % STAGE_IDS.length;
        stageBtns[nextIdx].focus?.();
        setStage(STAGE_IDS[nextIdx], { syncRca: true });
      }
    });
    stageTabList.append(btn);
    return btn;
  });

  const rail = el('section', { class: 'wf-rail', 'aria-label': 'Operator workflow bar' },
    el('div', { class: 'wf-rail-meta' },
      el('span', { class: 'wf-persona-pill' }, dossier.persona),
      el('p', { class: 'wf-mission' }, dossier.mission),
      el('div', { class: 'wf-focus-chip', 'data-wf-focus-chip': 'true' },
        el('span', { class: 'wf-focus-kicker' }, 'Focus'),
        focusChipLabel,
        focusChipBadge,
      ),
      modeBtn,
    ),
    stageTabList,
  );

  // 2. Stage 1: Observe & Triage (3D Twin + Focus Entity Strip)
  const stageObserve = el('section', {
    class: 'wf-stage-pane wf-stage-observe',
    'data-wf-pane': 'observe',
  });
  if (connectedStreamingTwin) {
    stageObserve.append(
      el('div', { class: 'wf-live-twin-callout' },
        el('strong', {}, 'Live 3D stream twin active above'),
        el('span', {}, 'Select any bay or zone below to inspect its analytical chart, supporting records, and session queue.'),
      ),
    );
  } else {
    stageObserve.append(twinSlot);
    if (replayHost) stageObserve.append(replayHost);
  }

  const entityStripButtons = new Map();
  const entitySummaryBar = el('p', { class: 'wf-entity-readout', 'aria-live': 'polite' });
  const entityPillsWrap = el('div', { class: 'wf-entity-pills', role: 'group', 'aria-label': 'Focus entities' });
  for (const ent of dossier.entities) {
    const pill = el('button', {
      type: 'button',
      class: `wf-entity-pill is-${ent.status ?? 'ok'}`,
      'data-wf-entity': ent.id,
      'aria-pressed': String(ent.id === state.entityId),
    },
      el('span', { class: 'wf-pill-title' }, ent.label),
      el('span', { class: 'wf-pill-badge' }, ent.badge),
    );
    pill.addEventListener('click', () => pickEntity(ent.id));
    entityStripButtons.set(ent.id, pill);
    entityPillsWrap.append(pill);
  }

  const toAnalyzeBtn = el('button', {
    type: 'button',
    class: 'wf-next-btn',
    'data-wf-goto': 'analyze',
  }, 'Inspect chart & dossier →');
  toAnalyzeBtn.addEventListener('click', () => setStage('analyze', { syncRca: true }));

  const liveBannerObserve = el('div', {
    class: 'wf-live-state',
    'data-wf-live-state': 'true',
    role: 'status',
    'aria-live': 'polite',
  });
  stageObserve.append(liveBannerObserve);

  const entityStrip = el('div', { class: 'wf-entity-strip' },
    el('div', { class: 'wf-entity-strip-head' },
      el('span', { class: 'wf-section-kicker' }, 'Focus triage selector'),
      toAnalyzeBtn,
    ),
    entityPillsWrap,
    entitySummaryBar,
  );
  stageObserve.append(entityStrip);

  const resolvedOg = ogSection || content?.querySelector?.('section.og-section') || host?.querySelector?.('section.og-section') || null;

  const liveBannerAnalyze = el('div', {
    class: 'wf-live-state',
    'data-wf-live-state': 'true',
    role: 'status',
    'aria-live': 'polite',
  });
  const liveBannerDecide = el('div', {
    class: 'wf-live-state',
    'data-wf-live-state': 'true',
    role: 'status',
    'aria-live': 'polite',
  });

  function syncLiveBanners() {
    const curEnt = dossier.entities.find(item => item.id === state.entityId) ?? dossier.entities[0];
    // Baseline until the operator rehearses something; the status string is the single source.
    const scenarioLabel = state.rehearseStatus || 'Baseline snapshot';
    const text = `Active focus: ${curEnt?.label ?? state.entityId} · Rehearsed state: ${scenarioLabel}`;
    liveBannerObserve.textContent = text;
    liveBannerAnalyze.textContent = text;
    liveBannerDecide.textContent = text;
  }

  // Listen to 3D twin / table clicks inside twinSlot so focus entity stays in lockstep.
  const onTwinClick = ev => {
    let cur = ev?.target ?? null;
    while (cur && cur !== twinSlot) {
      const cand = cur.getAttribute?.('data-node-id')
        || cur.getAttribute?.('data-bay')
        || cur.getAttribute?.('data-room')
        || cur.getAttribute?.('data-node-row')
        || cur.getAttribute?.('data-rca-eq-map')
        || cur.getAttribute?.('data-line');
      if (cand) {
        const hit = matchEntity(dossier, cand);
        if (hit && hit.id !== state.entityId) {
          pickEntity(hit.id, { fromTwin: true });
        }
        break;
      }
      cur = cur.parentNode;
    }
  };
  twinSlot.addEventListener?.('click', onTwinClick);

  // 3. Stage 2: Analyze & Evidence (Interactive Analytical SVG + 3-Tab Dossier)
  const chartMount = el('div', { class: 'wf-chart-scroll' });
  const chartSelectedMeta = el('p', { class: 'wf-chart-selection', 'aria-live': 'polite' });
  const chartCard = el('article', { class: 'wf-card wf-chart-card' },
    el('header', { class: 'wf-card-head' },
      el('div', {},
        ...(isBusinessFolio ? [el('span', { class: 'wf-exhibit-kicker' }, 'EXHIBIT 2 · ANALYTICAL BREAKDOWN')] : []),
        el('span', { class: 'wf-section-kicker' }, `Analytical view · ${{ waterfall: 'Variance bridge', bars: 'Comparison', line: 'Trajectory', curve: 'Trajectory', scatter: 'Risk vs impact', gantt: 'Timeline', matrix: 'Reconciliation matrix' }[dossier.chart.archetype] ?? 'Comparison'}`),
        el('h3', { class: 'wf-card-title' }, dossier.chart.title),
        el('p', { class: 'wf-card-sub' }, dossier.chart.subtitle),
      ),
    ),
    chartMount,
    chartSelectedMeta,
  );

  const tabDefs = [
    { id: 'ledger', label: 'Snapshot Ledger' },
    { id: 'supporting', label: 'Supporting Records' },
    { id: 'history', label: 'Historical Comparables' },
  ];
  const dossierTabsWrap = el('div', { class: 'wf-dossier-tabs', role: 'tablist', 'aria-label': 'Supporting evidence tabs' });
  const dossierTabBtns = tabDefs.map(td => {
    const b = el('button', {
      type: 'button',
      role: 'tab',
      class: 'wf-dossier-tab',
      'data-wf-tab': td.id,
      'aria-selected': String(td.id === state.tab),
    }, td.label);
    b.addEventListener('click', () => {
      state.tab = td.id;
      renderDossierTable();
    });
    dossierTabsWrap.append(b);
    return b;
  });

  const filterToggleBtn = el('button', {
    type: 'button',
    class: 'wf-filter-btn',
    'data-wf-filter-toggle': 'true',
    'aria-pressed': String(state.filterFocused),
  }, 'Filter to focus entity');
  filterToggleBtn.addEventListener('click', () => {
    state.filterFocused = !state.filterFocused;
    renderDossierTable();
  });

  const dossierCaption = el('p', { class: 'wf-dossier-caption' });
  const dossierTableScroll = el('div', { class: 'wf-table-scroll' });
  const toRehearseBtn = el('button', {
    type: 'button',
    class: 'wf-next-btn',
    'data-wf-goto': 'rehearse',
  }, 'Stress-test counterfactuals →');
  toRehearseBtn.addEventListener('click', () => setStage('rehearse', { syncRca: true }));

  const dossierCard = el('article', { class: 'wf-card wf-dossier-card' },
    el('header', { class: 'wf-dossier-head' },
      dossierTabsWrap,
      filterToggleBtn,
    ),
    dossierCaption,
    dossierTableScroll,
    el('footer', { class: 'wf-stage-foot' },
      el('span', { class: 'wf-foot-hint' }, 'Click any chart element or table row to synchronize focus across stages.'),
      toRehearseBtn,
    ),
  );

  const stageAnalyze = el('section', {
    class: 'wf-stage-pane wf-stage-analyze',
    'data-wf-pane': 'analyze',
  }, liveBannerAnalyze, chartCard, dossierCard);

  // 4. Stage 3: Rehearse & Stress-Test (Stream counterfactual + Rehearsal / Studio)
  const stageRehearse = el('section', {
    class: 'wf-stage-pane wf-stage-rehearse',
    'data-wf-pane': 'rehearse',
  });

  const streamOutcomeText = el('p', { class: 'wf-stream-outcome', 'aria-live': 'polite' });
  let resetStreamUi = () => {};
  if (dossier.streamRehearsal) {
    const sr = dossier.streamRehearsal;
    const optGroup = el('div', { class: 'wf-stream-options', role: 'group', 'aria-label': sr.leverLabel });
    const renderStreamOpts = () => {
      optGroup.replaceChildren(...sr.options.map(opt => {
        const active = opt.id === state.streamOptionId;
        const b = el('button', {
          type: 'button',
          class: `wf-stream-opt${active ? ' is-selected' : ''}`,
          'data-wf-stream-opt': opt.id,
          'aria-pressed': String(active),
        },
          el('strong', {}, opt.label),
          el('span', {}, opt.deltaText),
        );
        b.addEventListener('click', () => {
          state.streamOptionId = opt.id;
          state.rehearseStatus = `Rehearsed scenario · ${opt.label} (${opt.deltaText})`;
          renderStreamOpts();
          streamOutcomeText.textContent = `Counterfactual outcome (${opt.label}): ${opt.deltaText}`;
          syncLiveBanners();
        });
        return b;
      }));
      const cur = sr.options.find(o => o.id === state.streamOptionId) ?? sr.options[0];
      if (cur) streamOutcomeText.textContent = `Counterfactual outcome (${cur.label}): ${cur.deltaText}`;
    };
    renderStreamOpts();
    resetStreamUi = renderStreamOpts;
    stageRehearse.append(
      el('article', { class: 'wf-card wf-stream-rehearsal', 'data-wf-stream-rehearsal': 'true' },
        el('span', { class: 'wf-section-kicker' }, 'Stream counterfactual rehearsal'),
        el('h3', { class: 'wf-card-title' }, sr.title),
        el('p', { class: 'wf-card-sub' }, sr.leverLabel),
        optGroup,
        streamOutcomeText,
      ),
    );
  }

  const companionProxyNote = el('div', { class: 'wf-rehearse-lead' },
    el('div', {},
      el('span', { class: 'wf-section-kicker' }, 'Interactive scenario & boundary rehearsal'),
      el('p', { class: 'wf-card-sub' }, 'Adjust domain levers and compare baseline vs scenario measures before staging an operational decision.'),
    ),
    (() => {
      const btn = el('button', {
        type: 'button',
        class: 'wf-next-btn',
        'data-wf-goto': 'decide',
      }, 'Proceed to Decision Queue →');
      btn.addEventListener('click', () => setStage('decide', { syncRca: true }));
      return btn;
    })(),
  );
  // Domain rehearsal desk: one stress lever kept in two-way sync with the Stage 1 twin's own range.
  const getTwinRange = () => twinSlot?.querySelector?.('.tw-stress-bar input[type="range"]') ?? null;
  const twinRange0 = getTwinRange();
  const stressLabel = twinSlot?.querySelector?.('.tw-stress-bar span')?.textContent?.trim() || 'Counterfactual stress lever';
  const leverBaseline = String(twinRange0?.value ?? '0');
  const getStage1SummaryText = () => {
    const summary = twinSlot?.querySelector?.('[data-tw-exec-summary="true"]')?.textContent?.trim();
    if (summary) return summary;
    const cards = [...(twinSlot?.querySelectorAll?.('.tw-kpi, .cf-kpi, .pl-stat') ?? [])].slice(0, 2)
      .map(card => card.textContent.trim()).filter(Boolean);
    if (cards.length) return cards.join(' · ');
    const first = dossier.entities.find(item => item.id === state.entityId) ?? dossier.entities[0];
    return `${first?.label ?? ''}: ${first?.metric || dossier.mission}`;
  };
  const baselineSummary = getStage1SummaryText();

  const lever = el('input', {
    type: 'range',
    class: 'wf-rehearse-lever',
    'data-wf-rehearse-lever': 'stress',
    min: twinRange0?.getAttribute?.('min') ?? '0',
    max: twinRange0?.getAttribute?.('max') ?? '100',
    step: twinRange0?.getAttribute?.('step') ?? '5',
    value: leverBaseline,
    'aria-label': stressLabel,
  });
  lever.value = leverBaseline;
  const leverReadout = el('span', { class: 'wf-rehearse-val' }, leverBaseline);
  const resetBtn = el('button', {
    type: 'button',
    class: 'chip wf-reset-btn',
    'data-wf-rehearse-reset': 'true',
  }, 'Reset to baseline');
  const deltaStrip = el('div', {
    class: 'wf-rehearse-delta',
    'data-wf-rehearse-delta': 'true',
    role: 'status',
    'aria-live': 'polite',
  });
  const refreshDelta = () => {
    const rehearsed = state.rehearseStatus !== '';
    deltaStrip.textContent = `Baseline: ${baselineSummary} | ${rehearsed ? 'Rehearsed' : 'Current'}: ${rehearsed ? `${stressLabel} ${lever.value} · ` : ''}${getStage1SummaryText()}`;
  };
  const rehearseDesk = el('section', {
    class: 'wf-card wf-rehearse-desk',
    'data-wf-rehearse-desk': 'true',
  },
    ...(isBusinessFolio ? [el('span', { class: 'wf-exhibit-kicker' }, 'EXHIBIT 3 · SCENARIO REHEARSAL')] : []),
    el('span', { class: 'wf-section-kicker' }, 'Rehearse'),
    el('h3', { class: 'wf-card-title' }, 'Domain counterfactual rehearsal'),
    el('p', { class: 'wf-card-sub' }, 'Move the lever to stress the Stage 1 twin, then compare against the baseline snapshot.'),
    el('div', { class: 'wf-rehearse-controls' },
      el('span', { class: 'wf-field-label' }, stressLabel), lever, leverReadout, resetBtn),
    deltaStrip,
  );
  refreshDelta();

  let syncingStress = false;
  const mkInputEvent = () => {
    try { return new Event('input', { bubbles: true }); } catch { return { type: 'input', bubbles: true }; }
  };
  const onLeverInput = () => {
    if (syncingStress) return;
    syncingStress = true;
    try {
      leverReadout.textContent = String(lever.value);
      const twinRange = getTwinRange();
      if (twinRange) {
        twinRange.value = lever.value;
        twinRange.dispatchEvent?.(mkInputEvent());
      }
      state.rehearseStatus = `Rehearsed scenario · ${stressLabel}: ${lever.value}`;
      refreshDelta();
      syncLiveBanners();
    } finally {
      syncingStress = false;
    }
  };
  lever.addEventListener('input', onLeverInput);
  lever.addEventListener('change', onLeverInput);

  // The operator may also move the Stage 1 slider directly.
  const onTwinStressInput = ev => {
    if (syncingStress) return;
    const target = ev?.target;
    const twinRange = getTwinRange();
    if (!twinRange || target !== twinRange) return;
    syncingStress = true;
    try {
      lever.value = twinRange.value;
      leverReadout.textContent = String(twinRange.value);
      state.rehearseStatus = String(twinRange.value) === leverBaseline
        ? '' : `Rehearsed scenario · ${stressLabel}: ${twinRange.value}`;
      refreshDelta();
      syncLiveBanners();
    } finally {
      syncingStress = false;
    }
  };
  twinSlot.addEventListener?.('input', onTwinStressInput);

  resetBtn.addEventListener('click', () => {
    syncingStress = true;
    try {
      lever.value = leverBaseline;
      leverReadout.textContent = leverBaseline;
      const twinRange = getTwinRange();
      if (twinRange) {
        twinRange.value = leverBaseline;
        twinRange.dispatchEvent?.(mkInputEvent());
      }
      state.streamOptionId = dossier.streamRehearsal?.options?.[0]?.id ?? '';
      resetStreamUi();
      state.rehearseStatus = '';
      refreshDelta();
      syncLiveBanners();
    } finally {
      syncingStress = false;
    }
  });

  stageRehearse.append(rehearseDesk, companionProxyNote, content);

  function onRehearseControlEvent(ev) {
    const target = ev?.target;
    if (!target) return;
    if (target.getAttribute?.('data-wf-goto')) return;
    if (target.hasAttribute?.('data-wf-rehearse-reset') || target.hasAttribute?.('data-wf-rehearse-lever')) return;
    const tag = String(target.tagName ?? '').toUpperCase();
    if (tag === 'INPUT' || tag === 'SELECT') {
      const label = target.getAttribute?.('aria-label') || target.getAttribute?.('name') || 'Scenario lever';
      state.rehearseStatus = `Rehearsed scenario · ${label}: ${target.value}`;
      syncLiveBanners();
    } else if (tag === 'BUTTON' && !target.hasAttribute?.('data-wf-stream-opt')) {
      const txt = String(target.textContent ?? '').trim().slice(0, 72);
      if (txt) {
        state.rehearseStatus = `Rehearsed scenario · ${txt}`;
        syncLiveBanners();
      }
    }
  }
  stageRehearse.addEventListener('input', onRehearseControlEvent);
  stageRehearse.addEventListener('change', onRehearseControlEvent);
  stageRehearse.addEventListener('click', onRehearseControlEvent);
  for (const ctl of stageRehearse.querySelectorAll?.('input, select, button') ?? []) {
    if (ctl.hasAttribute?.('data-wf-stream-opt') || ctl.hasAttribute?.('data-wf-goto')) continue;
    const tag = String(ctl.tagName ?? '').toUpperCase();
    if (tag === 'INPUT') ctl.addEventListener?.('input', onRehearseControlEvent);
    if (tag === 'INPUT' || tag === 'SELECT') ctl.addEventListener?.('change', onRehearseControlEvent);
    if (tag === 'BUTTON') ctl.addEventListener?.('click', onRehearseControlEvent);
  }

  // Technical Architecture & Agent Drawer (Ontology Graph + MCP / Data Agent Playground, closed by default)
  let techDrawer = null;
  if (resolvedOg || pgHost) {
    const drawerBody = el('div', { class: 'wf-tech-drawer-body' });
    if (resolvedOg) drawerBody.append(resolvedOg);
    if (pgHost) drawerBody.append(pgHost);
    techDrawer = el('details', {
      class: 'wf-tech-drawer',
      'data-wf-tech-drawer': 'true',
    },
      el('summary', { class: 'wf-tech-drawer-summary' },
        el('span', { class: 'wf-tech-drawer-title' }, 'For IT & Data Architects (Lineage, SQL/DAX & AI Agent)'),
        el('span', { class: 'wf-tech-drawer-hint' }, 'Expand for schema lineage, DAX / SQL contracts & MCP playground'),
      ),
      drawerBody,
    );
  }

  // 5. Stage 4: Decide & Queue (Session-only Decision Staging + Governance Refusal Guards + .md Brief Export)
  const entitySelect = el('select', { class: 'wf-input', 'data-wf-decide-entity': 'true', 'aria-label': 'Target entity' },
    ...dossier.entities.map(ent => el('option', { value: ent.id }, `${ent.label} (${statusLabel(ent)})`)),
  );
  const presetSelect = el('select', { class: 'wf-input', 'data-wf-decide-preset': 'true', 'aria-label': 'Recommended action' },
    ...dossier.decisions.presets.map(p => el('option', { value: p.id }, p.label)),
  );
  const ownerSelect = el('select', { class: 'wf-input', 'data-wf-decide-owner': 'true', 'aria-label': 'Responsible owner' },
    ...dossier.decisions.owners.map(o => el('option', { value: o }, o)),
  );
  const noteInput = el('textarea', {
    class: 'wf-textarea',
    rows: '2',
    'data-wf-decide-note': 'true',
    'aria-label': 'Decision rationale and evidence reference',
  });
  noteInput.value = dossier.decisions.presets[0]?.defaultNote ?? '';

  function syncPresetsForEntity(entityId) {
    const matching = dossier.decisions.presets.filter(
      p => Array.isArray(p.entities) && p.entities.includes(entityId),
    );
    const scoped = matching.length ? matching : dossier.decisions.presets;
    const prevVal = presetSelect.value;
    presetSelect.replaceChildren(...scoped.map(p => el('option', { value: p.id }, p.label)));
    const activePreset = scoped.find(p => p.id === prevVal) ?? scoped[0];
    if (activePreset) {
      presetSelect.value = activePreset.id;
      noteInput.value = activePreset.defaultNote ?? '';
    }
  }

  entitySelect.addEventListener('change', () => {
    state.refusalMessage = '';
    pickEntity(entitySelect.value);
  });
  presetSelect.addEventListener('change', () => {
    state.refusalMessage = '';
    const p = dossier.decisions.presets.find(item => item.id === presetSelect.value);
    if (p) noteInput.value = p.defaultNote ?? '';
    renderQueueSection();
  });

  const refusalBox = el('div', {
    class: 'wf-refusal-banner',
    role: 'alert',
    'data-wf-refusal': 'true',
    hidden: true,
  });

  const submitBtn = el('button', {
    type: 'button',
    class: 'wf-submit-btn',
    'data-wf-decide-submit': 'true',
  }, 'Stage in session queue');

  submitBtn.addEventListener('click', () => {
    const ent = dossier.entities.find(item => item.id === entitySelect.value) ?? dossier.entities[0];
    const preset = dossier.decisions.presets.find(item => item.id === presetSelect.value) ?? dossier.decisions.presets[0];
    if (!ent || !preset) return;

    if (preset.blockedReason) {
      state.refusalMessage = preset.blockedReason;
      renderQueueSection();
      return;
    }
    if ((ent.unknown || ent.status === 'unknown') && !preset.allowUnknown) {
      state.refusalMessage = `Refused on ${ent.label}: live telemetry or provenance is Unknown. Operational writes/switches never coerce Unknown to 0; select the verification action first to restore signal certainty.`;
      renderQueueSection();
      return;
    }
    if ((ent.suppressed || ent.status === 'suppressed') && !preset.allowUnknown) {
      state.refusalMessage = `Refused on ${ent.label}: cohort falls below the 5-employee k-anonymity floor. Stage an aggregate division-level action instead.`;
      renderQueueSection();
      return;
    }

    state.refusalMessage = '';
    const rationale = String(noteInput.value ?? '').trim().slice(0, 400) || preset.defaultNote;
    const item = {
      uid: `DEC-${dossier.id}-${state.queue.length + 1}`,
      timestamp: cetTimestamp(),
      entityId: ent.id,
      entityLabel: ent.label,
      actionLabel: preset.label,
      kind: preset.kind,
      owner: ownerSelect.value || dossier.decisions.owners[0] || 'Operations Lead',
      note: rationale,
      status: 'Staged',
    };
    state.queue = [item, ...state.queue].slice(0, 24);
    writeQueue(dossier.id, state.queue);
    renderQueueSection();
    syncRail();
  });

  const exportBtn = el('button', {
    type: 'button',
    class: 'wf-secondary-btn',
    'data-wf-export-md': 'true',
  }, 'Export brief (.md)');

  const clearBtn = el('button', {
    type: 'button',
    class: 'wf-secondary-btn',
    'data-wf-clear-queue': 'true',
  }, 'Clear session queue');

  const exportPreview = el('pre', {
    class: 'wf-export-preview',
    'data-wf-export-preview': 'true',
    hidden: true,
  });

  exportBtn.addEventListener('click', () => {
    const lines = [
      `# ${entry.id} ${entry.title} · Session Decision Brief`,
      `- Persona: ${dossier.persona}`,
      `- Generated: ${cetTimestamp()} (session-only · zero operational Fabric writes)`,
      `- Guardrail: ${dossier.decisions.guardrailNote}`,
      '',
      '## Staged Actions',
      ...(state.queue.length
        ? state.queue.map((q, idx) => `${idx + 1}. **[${q.status}] ${q.entityLabel}** · ${q.actionLabel} (Owner: ${q.owner} · ${q.timestamp})\n   - Evidence note: ${q.note}`)
        : ['- No session actions staged yet.']),
    ];
    state.exportedMarkdown = lines.join('\n');
    exportPreview.textContent = state.exportedMarkdown;
    exportPreview.hidden = false;
    try {
      if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
        const blob = new Blob([state.exportedMarkdown], { type: 'text/markdown;charset=utf-8' });
        const href = URL.createObjectURL(blob);
        const a = el('a', { href, download: `${entry.slug || entry.id}-decision-brief.md` });
        a.click?.();
        setTimeout(() => URL.revokeObjectURL?.(href), 250);
      }
    } catch {
      // Preview block remains visible in strict/headless environments.
    }
  });

  clearBtn.addEventListener('click', () => {
    state.queue = [];
    state.exportedMarkdown = '';
    exportPreview.hidden = true;
    writeQueue(dossier.id, state.queue);
    renderQueueSection();
    syncRail();
  });

  const queueListWrap = el('div', { class: 'wf-queue-list', 'data-wf-queue-list': 'true' });

  const stageDecide = el('section', {
    class: 'wf-stage-pane wf-stage-decide',
    'data-wf-pane': 'decide',
  },
    liveBannerDecide,
    el('article', { class: 'wf-card wf-decide-card' },
      el('header', { class: 'wf-card-head' },
        ...(isBusinessFolio ? [el('span', { class: 'wf-exhibit-kicker' }, 'EXHIBIT 4 · DECISION RECORD')] : []),
        el('span', { class: 'wf-section-kicker' }, 'Session-only decision & action queue (zero Fabric operational writes)'),
        el('h3', { class: 'wf-card-title' }, `${entry.title} · Operator Decision Staging`),
        el('p', { class: 'wf-card-sub' }, dossier.decisions.guardrailNote),
      ),
      el('div', { class: 'wf-decide-form' },
        el('label', { class: 'wf-field' }, el('span', { class: 'wf-field-label' }, 'Focus entity'), entitySelect),
        el('label', { class: 'wf-field' }, el('span', { class: 'wf-field-label' }, 'Action preset'), presetSelect),
        el('label', { class: 'wf-field' }, el('span', { class: 'wf-field-label' }, 'Assigned owner'), ownerSelect),
        el('label', { class: 'wf-field wf-field-wide' }, el('span', { class: 'wf-field-label' }, 'Evidence & handoff note'), noteInput),
      ),
      refusalBox,
      el('div', { class: 'wf-decide-actions' },
        submitBtn,
        exportBtn,
        clearBtn,
      ),
      queueListWrap,
      exportPreview,
    ),
  );

  // Synchronize RCA workbench stage on experience 03 when user clicks top workflow rail
  function syncRcaIfPresent(stageId) {
    if (dossier.id !== '03') return;
    const map = { observe: 'oee', analyze: 'dossier', rehearse: 'stream', decide: 'capa' };
    const rcaTarget = map[stageId];
    if (!rcaTarget) return;
    const btn = twinSlot.querySelector?.(`[data-rca-stage-btn="${rcaTarget}"]`);
    if (btn && btn.getAttribute('aria-selected') !== 'true') {
      btn.click?.();
    }
  }

  function renderChartSection() {
    chartMount.replaceChildren(renderAnalyticalSvg(dossier, state, id => pickEntity(id)));
    const cur = dossier.entities.find(item => item.id === state.entityId) ?? dossier.entities[0];
    if (cur) {
      chartSelectedMeta.textContent = `Selected focus · ${cur.label} (${cur.badge}): ${cur.summary}`;
    }
  }

  function renderDossierTable() {
    dossierTabBtns.forEach((b, idx) => {
      const active = tabDefs[idx].id === state.tab;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
    filterToggleBtn.classList.toggle('is-active', state.filterFocused);
    filterToggleBtn.setAttribute('aria-pressed', String(state.filterFocused));
    filterToggleBtn.textContent = state.filterFocused ? `Showing ${state.entityId} (show all)` : 'Filter to focus entity';

    const section = dossier.dossier[state.tab] ?? dossier.dossier.ledger;
    dossierCaption.textContent = section.caption;

    const allRows = (section.rows ?? []).map(raw => normalizeDossierRow(dossier, raw));
    const visibleRows = state.filterFocused
      ? allRows.filter(r => r.entityId === state.entityId)
      : allRows;
    const rowsToRender = visibleRows.length ? visibleRows : allRows;

    const thead = el('thead', {},
      el('tr', {}, ...section.columns.map(col => el('th', { scope: 'col' }, col))),
    );
    const tbody = el('tbody', {},
      ...rowsToRender.map(row => {
        const isSelected = row.entityId === state.entityId;
        const tr = el('tr', {
          class: `wf-dossier-row is-${row.status ?? 'ok'}${isSelected ? ' is-selected' : ''}`,
          'data-wf-row-entity': row.entityId,
          tabindex: '0',
        },
          ...(row.cells ?? []).map(cell => {
            if (cell === null || cell === undefined) {
              return el('td', {}, el('span', { class: 'wf-unknown-chip' }, 'Unknown'));
            }
            const text = String(cell);
            if (text.startsWith('Suppressed')) {
              return el('td', {}, el('span', { class: 'wf-suppressed-chip' }, text));
            }
            return el('td', {}, text);
          }),
        );
        tr.addEventListener('click', () => pickEntity(row.entityId));
        tr.addEventListener('keydown', ev => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault?.();
            pickEntity(row.entityId);
          }
        });
        return tr;
      }),
    );

    dossierTableScroll.replaceChildren(el('table', { class: 'wf-table' }, thead, tbody));
  }

  function renderQueueSection() {
    if (state.refusalMessage) {
      refusalBox.hidden = false;
      refusalBox.textContent = state.refusalMessage;
    } else {
      refusalBox.hidden = true;
      refusalBox.textContent = '';
    }

    if (!state.queue.length) {
      queueListWrap.replaceChildren(
        el('p', { class: 'wf-queue-empty' }, 'No decisions staged in this session yet. Select an entity and action preset above to record a handoff item.'),
      );
      return;
    }

    const rows = state.queue.map((item, idx) => {
      const toggleStatusBtn = el('button', {
        type: 'button',
        class: 'wf-inline-btn',
        'data-wf-queue-toggle': item.uid,
      }, item.status === 'Staged' ? 'Mark verified' : 'Reopen staged');
      toggleStatusBtn.addEventListener('click', () => {
        state.queue = state.queue.map((q, i) => (i === idx ? { ...q, status: q.status === 'Staged' ? 'Verified' : 'Staged' } : q));
        writeQueue(dossier.id, state.queue);
        renderQueueSection();
      });

      const removeBtn = el('button', {
        type: 'button',
        class: 'wf-inline-btn',
        'data-wf-queue-remove': item.uid,
      }, 'Remove');
      removeBtn.addEventListener('click', () => {
        state.queue = state.queue.filter((_, i) => i !== idx);
        writeQueue(dossier.id, state.queue);
        renderQueueSection();
        syncRail();
      });

      return el('div', { class: 'wf-queue-item', 'data-wf-queue-uid': item.uid },
        el('div', { class: 'wf-queue-item-head' },
          el('span', { class: `wf-queue-status is-${item.status.toLowerCase()}` }, item.status),
          el('strong', { class: 'wf-queue-entity' }, item.entityLabel),
          el('span', { class: 'wf-queue-meta' }, `${item.owner} · ${item.timestamp}`),
        ),
        el('p', { class: 'wf-queue-action' }, item.actionLabel),
        el('p', { class: 'wf-queue-note' }, item.note),
        el('div', { class: 'wf-queue-row-btns' }, toggleStatusBtn, removeBtn),
      );
    });
    queueListWrap.replaceChildren(...rows);
  }

  function syncRail() {
    const cur = dossier.entities.find(item => item.id === state.entityId) ?? dossier.entities[0];
    if (cur) {
      focusChipLabel.textContent = cur.label;
      focusChipBadge.textContent = cur.badge;
      entitySummaryBar.textContent = `${cur.label} · ${statusLabel(cur)}: ${cur.summary}`;
    }
    for (const [id, pill] of entityStripButtons.entries()) {
      const selected = id === state.entityId;
      pill.classList.toggle('is-selected', selected);
      pill.setAttribute('aria-pressed', String(selected));
    }
    entitySelect.value = state.entityId;

    shell.setAttribute('data-wf-mode', state.mode);
    shell.setAttribute('data-wf-stage', state.stage);
    modeBtn.classList.toggle('is-active', state.mode === 'all');
    modeBtn.setAttribute('aria-pressed', String(state.mode === 'all'));
    modeBtn.textContent = state.mode === 'all' ? 'Guided stages' : 'All stages';

    STAGE_IDS.forEach((stageId, idx) => {
      const btn = stageBtns[idx];
      const base = dossier.stageLabels?.[idx] ?? `Stage ${idx + 1}`;
      btn.textContent = stageId === 'decide' && state.queue.length
        ? `${base} (${state.queue.length})`
        : base;
      const active = state.mode === 'all' || stageId === state.stage;
      btn.classList.toggle('is-active', stageId === state.stage);
      btn.setAttribute('aria-selected', String(active));
    });

    syncLiveBanners();

    const showAll = state.mode === 'all';
    stageObserve.hidden = !showAll && state.stage !== 'observe';
    stageAnalyze.hidden = !showAll && state.stage !== 'analyze';
    stageRehearse.hidden = !showAll && state.stage !== 'rehearse';
    stageDecide.hidden = !showAll && state.stage !== 'decide';
  }

  function pickEntity(entityId, { fromTwin = false } = {}) {
    const target = dossier.entities.find(item => item.id === entityId);
    if (!target) return;
    state.entityId = target.id;
    if (!fromTwin) {
      // Highlight matching 3D node in twinSlot if present and not already selected
      const candidates = [target.id, ...(target.aliases ?? [])];
      for (const c of candidates) {
        const nodeEl = twinSlot.querySelector?.(`[data-node-id="${c}"], [data-bay="${c}"], [data-room="${c}"]`);
        if (nodeEl && nodeEl.getAttribute?.('aria-pressed') !== 'true' && !nodeEl.classList?.contains('is-selected')) {
          nodeEl.click?.();
          break;
        }
      }
    }
    syncPresetsForEntity(state.entityId);
    syncRail();
    renderChartSection();
    renderDossierTable();
  }

  function setStage(stageId, { syncRca = false } = {}) {
    if (!STAGE_IDS.includes(stageId)) return;
    state.stage = stageId;
    if (state.mode === 'all') state.mode = 'guided';
    if (stageId === 'decide') {
      state.queue = readQueue(dossier.id);
      renderQueueSection();
    }
    syncRail();
    if (syncRca) syncRcaIfPresent(stageId);
  }

  modeBtn.addEventListener('click', () => {
    state.mode = state.mode === 'all' ? 'guided' : 'all';
    syncRail();
  });

  syncPresetsForEntity(state.entityId);
  renderChartSection();
  renderDossierTable();
  renderQueueSection();
  syncRail();

  shell.append(rail, stageObserve, stageAnalyze, stageRehearse, stageDecide);
  if (techDrawer) shell.append(techDrawer);
  host.append(shell);

  return {
    setStage,
    pickEntity,
    getState: () => ({ ...state, queue: [...state.queue] }),
    dispose() {
      twinSlot.removeEventListener?.('click', onTwinClick);
      twinSlot.removeEventListener?.('input', onTwinStressInput);
    },
  };
}
