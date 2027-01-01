// SVG renderers for the industry pages. Marks are drawn from the same numbers as the evidence table.
// Labels can come from Fabric rows, so every string is escaped before it reaches markup.
// Colour is never the only cue: bars carry signed values and below-target marks are hatched.
import { esc } from './insights.mjs';
import { estimateTextBox, boxToTextPoint, placeLabelsGreedy } from './label-layout.mjs';

const W = 640;
const round = n => Math.round(n * 10) / 10;
const scale = (lo, hi, a, b) => v => a + (v - lo) / (hi - lo || 1) * (b - a);
const text = (x, y, value, cls = 'ip-l', anchor = 'start') =>
  `<text x="${round(x)}" y="${round(y)}" text-anchor="${anchor}" class="${cls}">${esc(value)}</text>`;
const rect = (x, y, w, h, cls) =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(Math.max(w, 1))}" height="${round(Math.max(h, 1))}" class="${cls}"/>`;
const hatch = (x, y, w, h) =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(Math.max(w, 1))}" height="${round(Math.max(h, 1))}" fill="url(#ip-hatch)"/>`;
const line = (x1, y1, x2, y2, cls, extra = '') =>
  `<line x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}" class="${cls}"${extra}/>`;

export const num = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });
export const compact = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 });
export const fmt = (n, digits = 1) => n == null ? 'Unknown' :
  n.toLocaleString('en-GB', { maximumFractionDigits: digits });
export const sgn = (n, digits = 1) => n > 0 ? `+${fmt(n, digits)}` : n < 0 ? `−${fmt(-n, digits)}` : '0';

function frame(height, label, body) {
  return `<svg class="ip-svg" viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(label)}">` +
    '<defs><pattern id="ip-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
    '<rect width="5" height="5" class="ip-un"/><path d="M0 0V5" class="ip-hl"/></pattern></defs>' +
    `${body}</svg>`;
}

function breakPair(x1, x2, yTopBreak, yBotBreak, tilt = 3) {
  const poly = `<polygon points="${round(x1)},${round(yTopBreak + tilt)} ${round(x2)},${round(yTopBreak - tilt)} ${round(x2)},${round(yBotBreak - tilt)} ${round(x1)},${round(yBotBreak + tilt)}" class="ip-axis-gap"/>`;
  return poly +
    line(x1, yTopBreak + tilt, x2, yTopBreak - tilt, 'ip-axis-break') +
    line(x1, yBotBreak + tilt, x2, yBotBreak - tilt, 'ip-axis-break');
}

// D101.5: when at least three numeric rows all carry the same focal class (all bar-c or all bar-a), only the
// row furthest from its mark (or from zero) keeps it; ties go to the first row. Mixed and hatched rows are untouched.
export function demoteUniformFocalRows(rows) {
  const numeric = rows.filter(r => r.value != null);
  if (numeric.length < 3) return rows;
  const focal = numeric[0].cls;
  if ((focal !== 'bar-c' && focal !== 'bar-a') || !numeric.every(r => r.cls === focal)) return rows;
  const distance = r => (r.mark != null ? Math.abs(r.value - r.mark) : Math.abs(r.value));
  const keeper = numeric.reduce((best, r) => (distance(r) > distance(best) ? r : best), numeric[0]);
  return rows.map(r => (r.value == null || r === keeper ? r : { ...r, cls: 'bar-n' }));
}

// Horizontal bars. Row: { label, value|null, text, cls, mark }. A null value is drawn hatched as unknown.
export function hbars(inputRows, label, { min = 0, max } = {}) {
  const rows = demoteUniformFocalRows(inputRows);
  const high = max ?? Math.max(1, ...rows.flatMap(r => [r.value ?? 0, r.mark ?? 0]));
  const low = Math.min(min, ...rows.map(r => r.value ?? 0));
  const x = scale(low, high, 184, 464);
  const zero = x(0);
  const step = 34;
  const body = rows.map((row, i) => {
    const y = 6 + i * step;
    let out = text(8, y + 21, row.label);
    if (row.value == null) {
      out += hatch(184, y + 8, 224, step - 16) + text(632, y + 21, row.text ?? 'Unknown', 'ip-v', 'end');
    } else {
      out += rect(Math.min(zero, x(row.value)), y + 8, Math.abs(x(row.value) - zero), step - 16, row.cls ?? 'bar-a');
      if (row.mark != null) out += line(x(row.mark), y + 3, x(row.mark), y + step - 5, 'ip-mk');
      out += text(632, y + 21, row.text ?? fmt(row.value), 'ip-v', 'end');
    }
    return out;
  }).join('');
  return frame(rows.length * step + 14, label, body + line(zero, 4, zero, rows.length * step + 8, 'ip-ax'));
}

// Vertical bars. Row: { label, value|null, text, cls, mark }; same focal-only demotion as hbars.
export function vbars(inputRows, label, { min = 0, max, digits = 1 } = {}) {
  const rows = demoteUniformFocalRows(inputRows);
  const high = max ?? Math.max(1, ...rows.flatMap(r => [r.value ?? 0, r.mark ?? 0]));
  const low = Math.min(min, ...rows.map(r => r.value ?? 0));
  const top = 32;
  const bottom = 150;
  const y = scale(low, high, bottom, top);
  const slot = 560 / Math.max(1, rows.length);
  const bw = Math.min(48, slot * 0.64);
  const body = rows.map((row, i) => {
    const left = 40 + i * slot + (slot - bw) / 2;
    const cx = left + bw / 2;
    let out = text(cx, bottom + 16, row.label, 'ip-s', 'middle');
    if (row.value == null) {
      out += hatch(left, bottom - 36, bw, 36) + text(cx, bottom - 42, row.text ?? 'Unknown', 'ip-v', 'middle');
    } else {
      out += rect(left, Math.min(y(0), y(row.value)), bw, Math.abs(y(row.value) - y(0)), row.cls ?? 'bar-a');
      if (row.mark != null) out += line(left - 4, y(row.mark), left + bw + 4, y(row.mark), 'ip-mk');
      out += text(cx, Math.min(y(0), y(row.value)) - 5, row.text ?? fmt(row.value, digits), 'ip-v', 'middle');
    }
    return out;
  }).join('');
  return frame(196, label, body + line(36, y(0), 40 + slot * rows.length + 4, y(0), 'ip-ax'));
}

// Waterfall. Step: { label, value, total }. Totals rise from baseline; when totals dwarf variance steps,
// a classic McKinsey/BCG // scale break zooms the upper focus band so every variance bar has legible body height.
export function waterfall(steps, label, money = fmt) {
  if (!steps.length) return frame(228, label, '');
  let running = 0;
  const levels = steps.map(step => {
    const from = step.total ? 0 : running;
    running = step.total ? step.value : running + step.value;
    return [from, running];
  });
  const totals = steps.filter(s => s.total).map(s => s.value);
  const floats = levels.filter((_, i) => !steps[i].total).flat();
  const minTotal = totals.length ? Math.min(...totals) : 0;
  const maxTotal = totals.length ? Math.max(...totals) : Math.max(1, ...levels.flat());
  const floatMin = floats.length ? Math.min(...floats) : minTotal;
  const floatMax = floats.length ? Math.max(...floats) : maxTotal;
  const floatSpan = Math.max(0, floatMax - floatMin);
  const broken = totals.length > 0 && minTotal > 0 && floats.length > 0 && floatMin > 0 && floatSpan < 0.45 * maxTotal;

  const yTop = 44;
  const yBot = 198;
  const xLeft = 40;
  const slot = 576 / steps.length;
  const bw = Math.min(54, slot * 0.58);
  const yBreakTop = round(yTop + (yBot - yTop) * 0.72);
  const yBreakBot = yBreakTop + 8;

  let y;
  let chrome = '';
  if (broken) {
    const activeMin = Math.min(floatMin, minTotal);
    const activeMax = Math.max(floatMax, maxTotal);
    const pad = Math.max((activeMax - activeMin) * 0.16, maxTotal * 0.004, 1e-6);
    const focusFloor = Math.max(0, activeMin - pad);
    const focusCeil = activeMax + pad;
    y = scale(focusFloor, focusCeil, yBreakTop - 6, yTop);
    chrome += [0, 0.5, 1]
      .map(t => focusFloor + (focusCeil - focusFloor) * t)
      .map(v => line(32, y(v), 620, y(v), 'ip-gd'))
      .join('');
    chrome += line(32, yTop - 4, 32, yBot, 'ip-ax') +
      breakPair(26, 38, yBreakTop, yBreakBot, 2.5) +
      line(32, yBot, 620, yBot, 'ip-ax');
  } else {
    const flat = [0, ...levels.flat()];
    let low = Math.min(...flat);
    const high = Math.max(1e-6, ...flat);
    if (low < 0) low -= (high - low) * 0.08;
    y = scale(low, high, yBot, yTop);
    chrome += [0.25, 0.5, 0.75, 1]
      .map(t => low + (high - low) * t)
      .map(v => line(32, y(v), 620, y(v), 'ip-gd'))
      .join('') + line(32, y(0), 620, y(0), 'ip-ax');
  }

  const fmtStep = step => {
    if (step.total) return String(money(step.value));
    const raw = String(money(Math.abs(step.value))).replace(/^[+−-]\s*/, '');
    return step.value < 0 ? `−${raw}` : step.value > 0 ? `+${raw}` : raw;
  };

  const placed = [];
  let prevRight = null;
  const body = steps.map((step, i) => {
    const [from, to] = levels[i];
    const left = xLeft + i * slot + (slot - bw) * 0.5;
    const cx = left + bw * 0.5;
    const cls = step.total ? 'bar-t' : step.value < 0 ? 'bar-c' : 'bar-a';
    const value = fmtStep(step);
    let barTop;
    let out = '';

    if (broken && step.total) {
      barTop = y(step.value);
      out += rect(left, barTop, bw, Math.max(4, yBreakTop - barTop), cls) +
        rect(left, yBreakBot, bw, Math.max(4, yBot - yBreakBot), cls) +
        breakPair(left - 3, left + bw + 3, yBreakTop, yBreakBot, 2.5);
    } else {
      const y0 = y(from);
      const y1 = y(to);
      barTop = Math.min(y0, y1);
      out += rect(left, barTop, bw, Math.max(broken ? 4 : 3, Math.abs(y1 - y0)), cls);
    }

    if (prevRight !== null) {
      const connY = step.total ? y(step.value) : y(from);
      out += line(prevRight, connY, left, connY, 'ip-conn', ' stroke-dasharray="3 2"');
    }
    prevRight = left + bw;

    const halfW = Math.max(38, value.length * 5.2);
    const candidates = [barTop - 7, barTop - 20, barTop - 33, Math.max(14, barTop - 45)];
    const near = placed.filter(prev => Math.abs(cx - prev.cx) < Math.max(88, halfW + prev.halfW + 10));
    let cy = candidates.find(cand => cand >= 14 && near.every(prev => Math.abs(cand - prev.cy) >= 13));
    if (cy === undefined) {
      cy = candidates.reduce((best, cand) => {
        const clamped = Math.max(14, cand);
        const minGap = near.reduce((m, prev) => Math.min(m, Math.abs(clamped - prev.cy)), Infinity);
        const bestGap = near.reduce((m, prev) => Math.min(m, Math.abs(best - prev.cy)), Infinity);
        return minGap > bestGap ? clamped : best;
      }, Math.max(14, barTop - 7));
    }
    placed.push({ cx, cy, halfW });
    if (barTop - cy > 11) out += line(cx, cy + 3, cx, barTop - 1, 'ip-ax');
    out += text(cx, cy, value, 'ip-s hv', 'middle');
    out += text(cx, 218, step.label, 'ip-s', 'middle');
    return out;
  }).join('');
  return frame(228, label, chrome + body);
}

// Lines. Series: { name, values (null = unknown), sel }. Targets: a number or an array per point.
export function lines(series, labels, label, { target, height = 188, digits = 1, unitSuffix = '' } = {}) {
  const all = series.flatMap(s => s.values).filter(v => v != null);
  const goal = [].concat(target ?? []);
  let low = Math.min(...all, ...goal);
  let high = Math.max(...all, ...goal);
  const pad = (high - low) * 0.1 || 1;
  low -= pad;
  high += pad;
  const x = scale(0, Math.max(labels.length - 1, 1), 64, 496);
  const y = scale(low, high, height - 28, 18);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => low + (high - low) * t);
  let body = ticks.map((v, idx) =>
    line(58, y(v), 502, y(v), 'ip-gd') +
    (height >= 150 || idx % 2 === 0 ? text(52, y(v) + 4, `${fmt(v, digits)}${unitSuffix}`, 'ip-s', 'end') : '')).join('');
  if (goal.length) {
    const path = goal.length === 1 ? [[0, goal[0]], [labels.length - 1, goal[0]]] : goal.map((v, i) => [i, v]);
    body += `<polyline points="${path.map(([i, v]) => `${round(x(i))},${round(y(v))}`).join(' ')}" class="ip-tg"/>`;
  }
  const endInputs = [];
  series.forEach((s, k) => {
    let d = '';
    s.values.forEach((v, i) => {
      if (v == null) return;
      d += `${d && s.values[i - 1] != null ? 'L' : 'M'}${round(x(i))},${round(y(v))}`;
    });
    body += `<path d="${d}" class="${s.sel ? 'ln-sel' : 'ln-oth'}"/>`;
    const last = s.values.findLastIndex(v => v != null);
    if (last >= 0) {
      const lx = x(last);
      const ly = y(s.values[last]);
      body += `<circle cx="${round(lx)}" cy="${round(ly)}" r="${s.sel ? 4 : 2.8}" class="${s.sel ? 'bar-a' : 'bar-n'}"/>`;
      const est = estimateTextBox(512, ly + 4, s.name, { fontSize: 11.5, anchor: 'start', padX: 1, padY: 1 });
      endInputs.push({
        id: `end-${k}`,
        name: s.name,
        sel: s.sel,
        dotX: lx,
        dotY: ly,
        lockX: true,
        ...est,
      });
    }
  });
  const placedEnds = placeLabelsGreedy(endInputs, { x: 508, y: 6, width: 126, height: height - 26 }, { gap: 3, pad: 2 });
  for (const end of placedEnds) {
    const [tx, ty] = boxToTextPoint(end, { fontSize: 11.5, anchor: 'start', padX: 1, padY: 1 });
    if (Math.abs((ty - 4) - end.dotY) > 4 || tx - end.dotX > 18) {
      body += line(end.dotX + 4, end.dotY, tx - 3, ty - 3.5, 'ip-ax');
    }
    body += text(tx, ty, end.name, end.sel ? 'ip-v' : 'ip-s');
  }
  [0, Math.floor((labels.length - 1) / 2), labels.length - 1].forEach(i =>
    body += text(x(i), height - 6, labels[i], 'ip-s', i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'));
  return frame(height, label, body);
}

// Columns with a target. Columns below the target are hatched. `split` draws a divider before that index.
function columnGroup(values, labels, top, bottom, { target, split, digits = 0 }) {
  const low = Math.min(0, ...values);
  const high = Math.max(...values, target ?? 0, 1);
  const y = scale(low, high, bottom, top);
  const slot = 492 / values.length;
  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map(t => low + (high - low) * t)
    .map(v => line(40, y(v), 542, y(v), 'ip-gd'))
    .join('');
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const minIdx = values.indexOf(minVal);
  const maxIdx = values.indexOf(maxVal);
  const maxLabelLen = labels ? Math.max(1, ...labels.map(l => String(l ?? '').length)) : 1;
  const tickStride = Math.max(1, Math.ceil((maxLabelLen * 7.2 + 8) / slot));

  const valInputs = [];
  let out = grid + values.map((v, i) => {
    const left = 44 + i * slot + slot * 0.18;
    const bw = Math.min(48, slot * 0.64);
    const cx = left + bw * 0.5;
    const below = target != null && v < target;
    const shape = rect(left, Math.min(y(0), y(v)), bw, Math.abs(y(v) - y(0)), 'bar-a') +
      (below ? hatch(left, Math.min(y(0), y(v)), bw, Math.abs(y(v) - y(0))) : '');
    const showVal = slot >= 26 || i === minIdx || i === maxIdx || i === values.length - 1;
    if (showVal) {
      const valStr = fmt(v, digits);
      const est = estimateTextBox(cx, Math.min(y(0), y(v)) - 5, valStr, { fontSize: 11.5, anchor: 'middle', padX: 1, padY: 0.5 });
      valInputs.push({ id: `cv-${i}`, text: valStr, ...est });
    }
    const showTick = labels && (
      i === values.length - 1 ||
      (i % tickStride === 0 && (values.length - 1 - i) * slot >= maxLabelLen * 6.8 + 6)
    );
    const name = showTick ? text(cx, bottom + 15, labels[i], 'ip-s', 'middle') : '';
    return shape + name;
  }).join('') + line(40, y(0), 542, y(0), 'ip-ax');

  const placedVals = placeLabelsGreedy(valInputs, { x: 38, y: top - 16, width: 506, height: bottom - top + 16 }, { gap: 2, pad: 1 });
  for (const pv of placedVals) {
    const [vx, vy] = boxToTextPoint(pv, { fontSize: 11.5, anchor: 'middle', padX: 1, padY: 0.5 });
    out += text(vx, vy, pv.text, 'ip-s', 'middle');
  }

  if (target != null) {
    const ty = Math.max(top + 8, Math.min(bottom - 2, y(target) + 4));
    out += line(40, y(target), 542, y(target), 'ip-tg') + text(632, ty, `Target ${fmt(target, digits)}`, 'ip-s', 'end');
  }
  if (split != null) out += line(44 + split * slot, top - 8, 44 + split * slot, bottom + 4, 'ip-mk');
  return out;
}

export function columns(values, labels, label, options = {}) {
  return frame(196, label, columnGroup(values, labels, 32, 162, options));
}

// Small multiples: one column strip per named group, sharing the label and target.
export function strips(groups, labels, label, digits = 0) {
  const body = groups.map((g, i) => {
    const top = 36 + i * 126;
    return text(8, top - 16, g.name, 'ip-v') + columnGroup(g.values, labels, top, top + 64, { target: g.target, digits });
  }).join('');
  return frame(groups.length * 126 + 22, label, body);
}

// Pareto: descending columns with a cumulative line and right-hand 0..100% axis. Item: { label, value }.
export function pareto(items, label) {
  const total = items.reduce((a, b) => a + b.value, 0) || 1;
  const y = scale(0, Math.max(...items.map(i => i.value), 1), 164, 38);
  const share = scale(0, 100, 164, 38);
  const slot = 516 / items.length;
  let cum = 0;
  let path = '';
  const calloutInputs = [];
  let shapes = '';
  items.forEach((item, i) => {
    const barW = Math.min(52, slot * 0.6);
    const left = 40 + i * slot + (slot - barW) * 0.5;
    cum += item.value;
    const cx = left + barW * 0.5;
    const pctVal = 100 * cum / total;
    const barTop = y(item.value);
    const barH = 164 - barTop;
    const dotY = share(pctVal);
    path += `${path ? 'L' : 'M'}${round(cx)},${round(dotY)}`;
    shapes += rect(left, barTop, barW, barH, 'bar-a') +
      `<circle cx="${round(cx)}" cy="${round(dotY)}" r="3.8" class="bar-c"/>` +
      text(cx, 184, item.label, 'ip-s', 'middle');

    const countStr = fmt(item.value, 0);
    const pctStr = `${fmt(pctVal, 0)}%`;
    const insideBar = barH >= 28 && Math.abs((barTop + 16) - dotY) > 12;
    const countY = insideBar ? barTop + 16 : barTop - 6;
    const countCls = insideBar ? 'ip-s hv' : 'ip-s';
    const pctY = dotY - 9;

    calloutInputs.push({
      id: `pct-${i}`,
      text: pctStr,
      cls: 'ip-s',
      ...estimateTextBox(cx, pctY, pctStr, { fontSize: 11.5, anchor: 'middle', padX: 1.5, padY: 1 }),
    });
    calloutInputs.push({
      id: `cnt-${i}`,
      text: countStr,
      cls: countCls,
      ...estimateTextBox(cx, countY, countStr, { fontSize: 11.5, anchor: 'middle', padX: 1.5, padY: 1 }),
    });
  });

  const placed = placeLabelsGreedy(calloutInputs, { x: 34, y: 6, width: 534, height: 156 }, { gap: 3, pad: 2 });
  const labelMarkup = placed.map(p => {
    const [tx, ty] = boxToTextPoint(p, { fontSize: 11.5, anchor: 'middle', padX: 1.5, padY: 1 });
    return text(tx, ty, p.text, p.cls, 'middle');
  }).join('');

  const rightAxis = line(576, 38, 576, 164, 'ip-ax') +
    text(584, share(100) + 4, '100%', 'ip-s', 'start') +
    text(584, share(50) + 4, '50%', 'ip-s', 'start') +
    text(584, share(0), '0%', 'ip-s', 'start');

  return frame(198, label, `${shapes}<path d="${path}" class="ln-sel"/>${labelMarkup}${line(34, 164, 576, 164, 'ip-ax')}${rightAxis}`);
}

// Heat grid. cell(r, c) returns { text, level 1-4 } or null for unknown. `base` outlines one cell.
export function heat(rowNames, colNames, cell, label, base) {
  const width = (W - 148) / colNames.length;
  const height = 32;
  const every = colNames.length > 14 ? Math.ceil(colNames.length / 10) : 1;
  let body = colNames.map((name, c) => c % every === 0 ?
    text(140 + c * width + width / 2, 16, name, 'ip-s', 'middle') : '').join('');
  rowNames.forEach((name, r) => {
    const y = 26 + r * (height + 2);
    body += text(8, y + 21, name, 'ip-l');
    colNames.forEach((_, c) => {
      const x = 140 + c * width;
      const value = cell(r, c);
      body += value ? rect(x, y, width - 2, height, `hl${value.level}`) + text(x + width / 2 - 1, y + 21, value.text, 'ip-s hv', 'middle') :
        hatch(x, y, width - 2, height) + text(x + width / 2 - 1, y + 21, '?', 'ip-s hv', 'middle');
      if (base && base[0] === r && base[1] === c) body += `<rect x="${round(x)}" y="${y}" width="${round(width - 2)}" height="${height}" class="ip-box"/>`;
    });
  });
  return frame(rowNames.length * (height + 2) + 34, label, body);
}

// Timeline of one lane per row. Item: { at, to, label, stop }. Stops are bars, signals are diamonds.
export function timeline(lanes, label, unit = 'min') {
  const items = lanes.flatMap(l => l.items);
  const low = Math.min(...items.map(i => i.at), 0);
  const high = Math.max(...items.map(i => i.to ?? i.at), 1);
  const x = scale(low, high, 128, 616);
  const body = lanes.map((lane, i) => {
    const top = 12 + i * 78;
    let out = text(8, top + 44, lane.label) + line(128, top + 40, 624, top + 40, 'ip-ax');
    lane.items.forEach((item, k) => {
      if (item.stop) {
        out += rect(x(item.at), top + 33 + (k % 2) * 4, x(item.to) - x(item.at), 14, 'bar-c') +
          text(x(item.at), top + 64, `${item.label}`, 'ip-s');
      } else {
        const cx = x(item.at);
        out += `<polygon points="${round(cx)},${top + 33} ${round(cx + 6.5)},${top + 40} ${round(cx)},${top + 47} ${round(cx - 6.5)},${top + 40}" class="bar-a"/>` +
          text(cx, top + 24 - (k % 2) * 12, item.label, 'ip-s', 'middle');
      }
    });
    return out;
  }).join('');
  const height = lanes.length * 78 + 26;
  return frame(height, label, `${body}${line(x(0), 8, x(0), height - 22, 'ip-mk')}` +
    text(x(0), height - 6, `0 ${unit}`, 'ip-s', 'middle') + text(128, height - 6, `${low}`, 'ip-s') + text(624, height - 6, `${high}`, 'ip-s', 'end'));
}

// Dumbbells. Row: { label, promise, earlier, latest|null }.
export function dumbbell(rows, label) {
  // Row: { label, promise, estimate }. A null estimate is unknown and draws no dot, never zero.
  const values = rows.flatMap(r => [r.promise, r.estimate]).filter(v => v != null);
  const x = scale(Math.min(...values) - 2, Math.max(...values) + 2, 148, 616);
  const body = rows.map((row, i) => {
    const y = 22 + i * 34;
    const out = text(8, y + 4, row.label) + line(148, y, 624, y, 'ip-gd') + line(x(row.promise), y - 10, x(row.promise), y + 10, 'ip-mk');
    if (row.estimate == null) return out + text(x(row.promise) + 10, y + 4, 'Unknown', 'ip-s');
    return out + line(x(row.promise), y, x(row.estimate), y, 'ip-ax') +
      `<circle cx="${round(x(row.estimate))}" cy="${y}" r="5" class="${row.estimate > row.promise ? 'bar-c' : 'bar-a'}"/>`;
  }).join('');
  return frame(rows.length * 34 + 42, label, body + text(148, rows.length * 34 + 32, '| promise   ● estimate (unknown has no dot)', 'ip-s'));
}

// Stacked horizontal bars. Row: { label, total text, segs: [{ v, cls, hatch, text }] }.
export function hstack(rows, label, max, step = 34) {
  const compact = step < 30;
  const barStart = compact ? 196 : 188;
  const barSpan = compact ? 316 : 324;
  const barH = Math.max(12, step - (compact ? 11 : 14));
  const high = max ?? Math.max(...rows.map(r => r.segs.reduce((a, s) => a + s.v, 0)), 1);
  const x = scale(0, high, 0, barSpan);
  const body = rows.map((row, i) => {
    const y = 6 + i * step;
    const barY = round(y + (step - barH) * 0.5);
    const textY = round(y + step * 0.5 + 4);
    let at = barStart;
    let out = text(8, textY, row.label);
    if (compact && row.segs[0]?.text) {
      out += text(barStart - 12, textY, row.segs[0].text, 'ip-v', 'end');
    }
    for (const seg of row.segs) {
      const w = x(seg.v);
      const minW = seg.text ? Math.max(24, String(seg.text).length * 7.5 + 8) : 0;
      out += rect(at, barY, w, barH, seg.cls) + (seg.hatch ? hatch(at, barY, w, barH) : '') +
        (!compact && seg.text && w >= minW ? text(at + w / 2, textY, seg.text, 'ip-s hv', 'middle') : '');
      at += w;
    }
    return out + text(632, textY, row.total ?? '', 'ip-v', 'end');
  }).join('');
  return frame(rows.length * step + 14, label, body);
}

// Tiles. Tile: { title, lines, bar 0-1|null, mark 0-1, cls }.
export function tiles(items, label, cols = 2) {
  const w = (W - 12 - (cols - 1) * 12) / cols;
  const h = 98;
  const body = items.map((item, i) => {
    const x = 6 + (i % cols) * (w + 12);
    const y = 6 + Math.floor(i / cols) * (h + 10);
    let out = rect(x, y, w, h, `tile ${item.cls ?? ''}`) + text(x + 12, y + 20, item.title, 'ip-v');
    item.lines.forEach((l, k) => out += text(x + 12, y + 38 + k * 16, l, 'ip-s'));
    if (item.bar != null) {
      out += rect(x + 12, y + h - 18, w - 24, 7, 'ip-track') + rect(x + 12, y + h - 18, (w - 24) * item.bar, 7, 'bar-a');
      if (item.mark != null) out += line(x + 12 + (w - 24) * item.mark, y + h - 22, x + 12 + (w - 24) * item.mark, y + h - 7, 'ip-mk');
    }
    if (item.unknown) out += hatch(x + 12, y + h - 18, w - 24, 7);
    return out;
  }).join('');
  return frame(Math.ceil(items.length / cols) * (h + 10) + 6, label, body);
}

export function table(caption, head, rows) {
  // A cell may be { text, drill: [controlIndex, option] }: a button that moves the page to that selection.
  const body = v => v?.drill ? `<button type="button" class="chip ip-drill" data-drill-control="${v.drill[0]}" data-drill-option="${esc(v.drill[1])}">${esc(v.text)}</button>` : esc(v);
  const cell = (tag, v) => `<${tag}${tag === 'th' ? ' scope="row"' : ''}>${body(v)}</${tag}>`;
  return `<table><caption>${esc(caption)}</caption><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>` +
    `<tbody>${rows.map(r => `<tr>${r.map((v, i) => cell(i ? 'td' : 'th', v)).join('')}</tr>`).join('')}</tbody></table>`;
}
