// SVG renderers for the industry pages. Marks are drawn from the same numbers as the evidence table.
// Labels can come from Fabric rows, so every string is escaped before it reaches markup.
// Colour is never the only cue: bars carry signed values and below-target marks are hatched.
import { esc } from './insights.mjs';
import { estimateTextBox, boxToTextPoint, placeLabelsGreedy } from './label-layout.mjs';

const W = 420;
const round = n => Math.round(n * 10) / 10;
const scale = (lo, hi, a, b) => v => a + (v - lo) / (hi - lo || 1) * (b - a);
const text = (x, y, value, cls = 'ip-l', anchor = 'start') =>
  `<text x="${round(x)}" y="${round(y)}" text-anchor="${anchor}" class="${cls}">${esc(value)}</text>`;
const rect = (x, y, w, h, cls) =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(Math.max(w, 1))}" height="${round(Math.max(h, 1))}" class="${cls}"/>`;
const hatch = (x, y, w, h) =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(Math.max(w, 1))}" height="${round(Math.max(h, 1))}" fill="url(#ip-hatch)"/>`;
const line = (x1, y1, x2, y2, cls) =>
  `<line x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}" class="${cls}"/>`;

export const num = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });
export const compact = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 });
export const fmt = (n, digits = 1) => n == null ? 'Unknown' :
  n.toLocaleString('en-GB', { maximumFractionDigits: digits });
export const sgn = (n, digits = 1) => n > 0 ? `+${fmt(n, digits)}` : n < 0 ? `−${fmt(-n, digits)}` : '0';

function frame(height, label, body) {
  return `<svg class="ip-svg" viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(label)}">` +
    '<defs><pattern id="ip-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
    '<rect width="6" height="6" class="ip-un"/><path d="M0 0V6" class="ip-hl"/></pattern></defs>' +
    `${body}</svg>`;
}

// Horizontal bars. Row: { label, value|null, text, cls, mark }. A null value is drawn hatched as unknown.
export function hbars(rows, label, { min = 0, max } = {}) {
  const high = max ?? Math.max(1, ...rows.flatMap(r => [r.value ?? 0, r.mark ?? 0]));
  const low = Math.min(min, ...rows.map(r => r.value ?? 0));
  const x = scale(low, high, 112, 276);
  const zero = x(0);
  const step = 32;
  const body = rows.map((row, i) => {
    const y = 6 + i * step;
    let out = text(4, y + 20, row.label);
    if (row.value == null) {
      out += hatch(112, y + 6, 164, step - 14) + text(416, y + 20, row.text ?? 'Unknown', 'ip-v', 'end');
    } else {
      out += rect(Math.min(zero, x(row.value)), y + 6, Math.abs(x(row.value) - zero), step - 14, row.cls ?? 'bar-a');
      if (row.mark != null) out += line(x(row.mark), y + 1, x(row.mark), y + step - 3, 'ip-mk');
      out += text(416, y + 20, row.text ?? fmt(row.value), 'ip-v', 'end');
    }
    return out;
  }).join('');
  return frame(rows.length * step + 12, label, body + line(zero, 4, zero, rows.length * step + 8, 'ip-ax'));
}

// Waterfall. Step: { label, value, total }. A total bar rises from the baseline; others float.
export function waterfall(steps, label, money = fmt) {
  let running = 0;
  const levels = steps.map(step => {
    const from = step.total ? 0 : running;
    running = step.total ? step.value : running + step.value;
    return [from, running];
  });
  const flat = levels.flat();
  let low = Math.min(...flat);
  const high = Math.max(...flat);
  const truncated = low > 0;
  if (truncated) low -= (high - low) * 0.25 || 1;
  const y = scale(low, high, 152, 44);
  const slot = 384 / steps.length;
  const placed = [];
  const body = steps.map((step, i) => {
    const [from, to] = levels[i];
    const left = 28 + i * slot + slot * 0.19;
    const cx = left + slot * 0.31;
    const top = y(Math.max(from, to));
    const cls = step.total ? 'bar-t' : step.value < 0 ? 'bar-c' : 'bar-a';
    const mark = step.total ? '' : step.value < 0 ? '▼ ' : '▲ ';
    const value = step.total ? money(step.value) : `${mark}${money(step.value)}`;
    const halfW = Math.max(18, value.length * 3.4);
    const candidates = [top - 5, top - 18, top - 31, Math.max(12, top - 43)];
    const near = placed.filter(prev => Math.abs(cx - prev.cx) < Math.max(72, halfW + prev.halfW + 4));
    let cy = candidates.find(cand => cand >= 12 && near.every(prev => Math.abs(cand - prev.cy) >= 12));
    if (cy === undefined) {
      cy = candidates.reduce((best, cand) => {
        const clamped = Math.max(12, cand);
        const minGap = near.reduce((m, prev) => Math.min(m, Math.abs(clamped - prev.cy)), Infinity);
        const bestGap = near.reduce((m, prev) => Math.min(m, Math.abs(best - prev.cy)), Infinity);
        return minGap > bestGap ? clamped : best;
      }, Math.max(12, top - 5));
    }
    placed.push({ cx, cy, halfW });
    let out = rect(left, top, slot * 0.62, Math.abs(y(from) - y(to)), cls);
    if (top - cy > 10) out += line(cx, cy + 2, cx, top - 1, 'ip-ax');
    out += text(cx, cy, value, 'ip-s hv', 'middle');
    out += text(cx, 168, step.label, 'ip-s', 'middle');
    if (i) out += line(left - slot * 0.19, y(from), left, y(from), 'ip-ax');
    return out;
  }).join('');
  const note = truncated ? text(4, 12, `Axis starts at ${money(low)}`, 'ip-s') : '';
  return frame(180, label, body + note + (low < 0 ? line(24, y(0), 412, y(0), 'ip-ax') : ''));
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
  const x = scale(0, Math.max(labels.length - 1, 1), 52, 328);
  const y = scale(low, high, height - 28, 16);
  const dash = ['', '7 4', '2 4', '9 3 2 3'];
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => low + (high - low) * t);
  let body = ticks.map((v, idx) =>
    line(48, y(v), 332, y(v), 'ip-gd') +
    (height >= 150 || idx % 2 === 0 ? text(44, y(v) + 4, `${fmt(v, digits)}${unitSuffix}`, 'ip-s', 'end') : '')).join('');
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
    body += `<path d="${d}" class="${s.sel ? 'ln-sel' : 'ln-oth'}" stroke-dasharray="${s.sel ? '' : dash[k % 4]}"/>`;
    const last = s.values.findLastIndex(v => v != null);
    if (last >= 0) {
      const lx = x(last);
      const ly = y(s.values[last]);
      body += `<circle cx="${round(lx)}" cy="${round(ly)}" r="${s.sel ? 4 : 3}" class="${s.sel ? 'bar-a' : 'bar-n'}"/>`;
      const est = estimateTextBox(344, ly + 4, s.name, { fontSize: 11.5, anchor: 'start', padX: 1, padY: 1 });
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
  const placedEnds = placeLabelsGreedy(endInputs, { x: 341, y: 4, width: 77, height: height - 26 }, { gap: 3, pad: 2 });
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
  const slot = 308 / values.length;
  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map(t => low + (high - low) * t)
    .map(v => line(26, y(v), 342, y(v), 'ip-gd'))
    .join('');
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const minIdx = values.indexOf(minVal);
  const maxIdx = values.indexOf(maxVal);
  const maxLabelLen = labels ? Math.max(1, ...labels.map(l => String(l ?? '').length)) : 1;
  const tickStride = Math.max(1, Math.ceil((maxLabelLen * 7.2 + 8) / slot));

  const valInputs = [];
  let out = grid + values.map((v, i) => {
    const left = 30 + i * slot + slot * 0.15;
    const cx = left + slot * 0.35;
    const below = target != null && v < target;
    const shape = rect(left, Math.min(y(0), y(v)), slot * 0.7, Math.abs(y(v) - y(0)), 'bar-a') +
      (below ? hatch(left, Math.min(y(0), y(v)), slot * 0.7, Math.abs(y(v) - y(0))) : '');
    const showVal = slot >= 26 || i === minIdx || i === maxIdx || i === values.length - 1;
    if (showVal) {
      const valStr = fmt(v, digits);
      const est = estimateTextBox(cx, Math.min(y(0), y(v)) - 4, valStr, { fontSize: 11.5, anchor: 'middle', padX: 1, padY: 0.5 });
      valInputs.push({ id: `cv-${i}`, text: valStr, ...est });
    }
    const showTick = labels && (
      i === values.length - 1 ||
      (i % tickStride === 0 && (values.length - 1 - i) * slot >= maxLabelLen * 6.8 + 6)
    );
    const name = showTick ? text(cx, bottom + 14, labels[i], 'ip-s', 'middle') : '';
    return shape + name;
  }).join('');

  const placedVals = placeLabelsGreedy(valInputs, { x: 24, y: top - 16, width: 320, height: bottom - top + 16 }, { gap: 2, pad: 1 });
  for (const pv of placedVals) {
    const [vx, vy] = boxToTextPoint(pv, { fontSize: 11.5, anchor: 'middle', padX: 1, padY: 0.5 });
    out += text(vx, vy, pv.text, 'ip-s', 'middle');
  }

  if (target != null) {
    const ty = Math.max(top + 8, Math.min(bottom - 2, y(target) + 4));
    out += line(26, y(target), 342, y(target), 'ip-tg') + text(416, ty, `Target ${fmt(target, digits)}`, 'ip-s', 'end');
  }
  if (split != null) out += line(30 + split * slot, top - 8, 30 + split * slot, bottom + 4, 'ip-mk');
  return out;
}

export function columns(values, labels, label, options = {}) {
  return frame(180, label, columnGroup(values, labels, 30, 150, options));
}

// Small multiples: one column strip per named group, sharing the label and target.
export function strips(groups, labels, label, digits = 0) {
  const body = groups.map((g, i) => {
    const top = 36 + i * 124;
    return text(4, top - 18, g.name, 'ip-v') + columnGroup(g.values, labels, top, top + 62, { target: g.target, digits });
  }).join('');
  return frame(groups.length * 124 + 20, label, body);
}

// Pareto: descending columns with a cumulative line and right-hand 0..100% axis. Item: { label, value }.
export function pareto(items, label) {
  const total = items.reduce((a, b) => a + b.value, 0) || 1;
  const y = scale(0, Math.max(...items.map(i => i.value), 1), 150, 38);
  const share = scale(0, 100, 150, 38);
  const slot = 330 / items.length;
  let cum = 0;
  let path = '';
  const calloutInputs = [];
  let shapes = '';
  items.forEach((item, i) => {
    const left = 28 + i * slot + slot * 0.18;
    const barW = slot * 0.64;
    cum += item.value;
    const cx = left + barW * 0.5;
    const pctVal = 100 * cum / total;
    const barTop = y(item.value);
    const barH = 150 - barTop;
    const dotY = share(pctVal);
    path += `${path ? 'L' : 'M'}${round(cx)},${round(dotY)}`;
    shapes += rect(left, barTop, barW, barH, 'bar-a') +
      `<circle cx="${round(cx)}" cy="${round(dotY)}" r="4" class="bar-c"/>` +
      text(cx, 168, item.label, 'ip-s', 'middle');

    const countStr = fmt(item.value, 0);
    const pctStr = `${fmt(pctVal, 0)}%`;
    const insideBar = barH >= 26 && Math.abs((barTop + 16) - dotY) > 12;
    const countY = insideBar ? barTop + 16 : barTop - 5;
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

  const placed = placeLabelsGreedy(calloutInputs, { x: 18, y: 6, width: 348, height: 142 }, { gap: 3, pad: 2 });
  const labelMarkup = placed.map(p => {
    const [tx, ty] = boxToTextPoint(p, { fontSize: 11.5, anchor: 'middle', padX: 1.5, padY: 1 });
    return text(tx, ty, p.text, p.cls, 'middle');
  }).join('');

  const rightAxis = line(372, 38, 372, 150, 'ip-ax') +
    text(378, share(100) + 4, '100%', 'ip-s', 'start') +
    text(378, share(50) + 4, '50%', 'ip-s', 'start') +
    text(378, share(0), '0%', 'ip-s', 'start');

  return frame(180, label, `${shapes}<path d="${path}" class="ln-sel"/>${labelMarkup}${line(24, 150, 372, 150, 'ip-ax')}${rightAxis}`);
}

// Heat grid. cell(r, c) returns { text, level 1-4 } or null for unknown. `base` outlines one cell.
export function heat(rowNames, colNames, cell, label, base) {
  const width = (W - 82) / colNames.length;
  const height = 30;
  const every = colNames.length > 14 ? Math.ceil(colNames.length / 9) : 1;
  let body = colNames.map((name, c) => c % every === 0 ?
    text(78 + c * width + width / 2, 14, name, 'ip-s', 'middle') : '').join('');
  rowNames.forEach((name, r) => {
    const y = 22 + r * (height + 2);
    body += text(4, y + 20, name, 'ip-l');
    colNames.forEach((_, c) => {
      const x = 78 + c * width;
      const value = cell(r, c);
      body += value ? rect(x, y, width - 2, height, `hl${value.level}`) + text(x + width / 2 - 1, y + 20, value.text, 'ip-s hv', 'middle') :
        hatch(x, y, width - 2, height) + text(x + width / 2 - 1, y + 20, '?', 'ip-s hv', 'middle');
      if (base && base[0] === r && base[1] === c) body += `<rect x="${round(x)}" y="${y}" width="${round(width - 2)}" height="${height}" class="ip-box"/>`;
    });
  });
  return frame(rowNames.length * (height + 2) + 30, label, body);
}

// Timeline of one lane per row. Item: { at, to, label, stop }. Stops are bars, signals are diamonds.
export function timeline(lanes, label, unit = 'min') {
  const items = lanes.flatMap(l => l.items);
  const low = Math.min(...items.map(i => i.at), 0);
  const high = Math.max(...items.map(i => i.to ?? i.at), 1);
  const x = scale(low, high, 70, 400);
  const body = lanes.map((lane, i) => {
    const top = 10 + i * 78;
    let out = text(4, top + 44, lane.label) + line(70, top + 40, 410, top + 40, 'ip-ax');
    lane.items.forEach((item, k) => {
      if (item.stop) {
        out += rect(x(item.at), top + 32 + (k % 2) * 4, x(item.to) - x(item.at), 14, 'bar-c') +
          text(x(item.at), top + 64, `${item.label}`, 'ip-s');
      } else {
        const cx = x(item.at);
        out += `<polygon points="${round(cx)},${top + 32} ${round(cx + 7)},${top + 40} ${round(cx)},${top + 48} ${round(cx - 7)},${top + 40}" class="bar-a"/>` +
          text(cx, top + 24 - (k % 2) * 12, item.label, 'ip-s', 'middle');
      }
    });
    return out;
  }).join('');
  const height = lanes.length * 78 + 24;
  return frame(height, label, `${body}${line(x(0), 6, x(0), height - 22, 'ip-mk')}` +
    text(x(0), height - 6, `0 ${unit}`, 'ip-s', 'middle') + text(70, height - 6, `${low}`, 'ip-s') + text(410, height - 6, `${high}`, 'ip-s', 'end'));
}

// Dumbbells. Row: { label, promise, earlier, latest|null }.
export function dumbbell(rows, label) {
  // Row: { label, promise, estimate }. A null estimate is unknown and draws no dot, never zero.
  const values = rows.flatMap(r => [r.promise, r.estimate]).filter(v => v != null);
  const x = scale(Math.min(...values) - 2, Math.max(...values) + 2, 90, 400);
  const body = rows.map((row, i) => {
    const y = 20 + i * 34;
    const out = text(4, y + 4, row.label) + line(90, y, 410, y, 'ip-gd') + line(x(row.promise), y - 12, x(row.promise), y + 12, 'ip-mk');
    if (row.estimate == null) return out + text(x(row.promise) + 10, y + 4, 'Unknown', 'ip-s');
    return out + line(x(row.promise), y, x(row.estimate), y, 'ip-ax') +
      `<circle cx="${round(x(row.estimate))}" cy="${y}" r="5" class="${row.estimate > row.promise ? 'bar-c' : 'bar-a'}"/>`;
  }).join('');
  return frame(rows.length * 34 + 40, label, body + text(90, rows.length * 34 + 30, '| promise   ● estimate (unknown has no dot)', 'ip-s'));
}

// Stacked horizontal bars. Row: { label, total text, segs: [{ v, cls, hatch, text }] }.
export function hstack(rows, label, max, step = 32) {
  const high = max ?? Math.max(...rows.map(r => r.segs.reduce((a, s) => a + s.v, 0)), 1);
  const x = scale(0, high, 0, 204);
  const body = rows.map((row, i) => {
    const y = 6 + i * step;
    let at = 112;
    let out = text(4, y + 20, row.label);
    for (const seg of row.segs) {
      const w = x(seg.v);
      const minW = seg.text ? Math.max(24, String(seg.text).length * 7.5 + 8) : 0;
      out += rect(at, y + 6, w, step - 14, seg.cls) + (seg.hatch ? hatch(at, y + 6, w, step - 14) : '') +
        (seg.text && w >= minW ? text(at + w / 2, y + 20, seg.text, 'ip-s hv', 'middle') : '');
      at += w;
    }
    return out + text(416, y + 20, row.total ?? '', 'ip-v', 'end');
  }).join('');
  return frame(rows.length * step + 12, label, body);
}

// Tiles. Tile: { title, lines, bar 0-1|null, mark 0-1, cls }.
export function tiles(items, label, cols = 2) {
  const w = (W - 8 - (cols - 1) * 8) / cols;
  const h = 96;
  const body = items.map((item, i) => {
    const x = 4 + (i % cols) * (w + 8);
    const y = 4 + Math.floor(i / cols) * (h + 8);
    let out = rect(x, y, w, h, `tile ${item.cls ?? ''}`) + text(x + 8, y + 18, item.title, 'ip-v');
    item.lines.forEach((l, k) => out += text(x + 8, y + 36 + k * 16, l, 'ip-s'));
    if (item.bar != null) {
      out += rect(x + 8, y + h - 18, w - 16, 8, 'ip-track') + rect(x + 8, y + h - 18, (w - 16) * item.bar, 8, 'bar-a');
      if (item.mark != null) out += line(x + 8 + (w - 16) * item.mark, y + h - 22, x + 8 + (w - 16) * item.mark, y + h - 6, 'ip-mk');
    }
    if (item.unknown) out += hatch(x + 8, y + h - 18, w - 16, 8);
    return out;
  }).join('');
  return frame(Math.ceil(items.length / cols) * (h + 8) + 4, label, body);
}

export function table(caption, head, rows) {
  // A cell may be { text, drill: [controlIndex, option] }: a button that moves the page to that selection.
  const body = v => v?.drill ? `<button type="button" class="chip ip-drill" data-drill-control="${v.drill[0]}" data-drill-option="${esc(v.drill[1])}">${esc(v.text)}</button>` : esc(v);
  const cell = (tag, v) => `<${tag}${tag === 'th' ? ' scope="row"' : ''}>${body(v)}</${tag}>`;
  return `<table><caption>${esc(caption)}</caption><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>` +
    `<tbody>${rows.map(r => `<tr>${r.map((v, i) => cell(i ? 'td' : 'th', v)).join('')}</tr>`).join('')}</tbody></table>`;
}
