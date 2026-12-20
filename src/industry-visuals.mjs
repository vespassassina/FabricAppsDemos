// SVG renderers for the industry pages. Marks are drawn from the same numbers as the evidence table.
// Labels can come from Fabric rows, so every string is escaped before it reaches markup.
// Colour is never the only cue: bars carry signed values and below-target marks are hatched.
import { esc } from './insights.mjs';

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
  const x = scale(low, high, 112, 330);
  const zero = x(0);
  const step = 32;
  const body = rows.map((row, i) => {
    const y = 6 + i * step;
    let out = text(4, y + 20, row.label);
    if (row.value == null) {
      out += hatch(112, y + 6, 218, step - 14) + text(416, y + 20, row.text ?? 'Unknown', 'ip-v', 'end');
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
  const y = scale(low, high, 150, 30);
  const slot = 384 / steps.length;
  const body = steps.map((step, i) => {
    const [from, to] = levels[i];
    const left = 28 + i * slot + slot * 0.19;
    const top = y(Math.max(from, to));
    const cls = step.total ? 'bar-t' : step.value < 0 ? 'bar-c' : 'bar-a';
    const mark = step.total ? '' : step.value < 0 ? '▼ ' : '▲ ';
    const value = step.total ? money(step.value) : `${mark}${money(step.value)}`;
    let out = rect(left, top, slot * 0.62, Math.abs(y(from) - y(to)), cls);
    out += text(left + slot * 0.31, top - 5, value, 'ip-s', 'middle');
    out += text(left + slot * 0.31, 168, step.label, 'ip-s', 'middle');
    if (i) out += line(left - slot * 0.19, y(from), left, y(from), 'ip-ax');
    return out;
  }).join('');
  const note = truncated ? text(4, 12, `Axis starts at ${money(low)}`, 'ip-s') : '';
  return frame(180, label, body + note + (low < 0 ? line(24, y(0), 412, y(0), 'ip-ax') : ''));
}

// Lines. Series: { name, values (null = unknown), sel }. Targets: a number or an array per point.
export function lines(series, labels, label, { target, height = 180, digits = 1 } = {}) {
  const all = series.flatMap(s => s.values).filter(v => v != null);
  const goal = [].concat(target ?? []);
  let low = Math.min(...all, ...goal);
  let high = Math.max(...all, ...goal);
  const pad = (high - low) * 0.1 || 1;
  low -= pad;
  high += pad;
  const x = scale(0, Math.max(labels.length - 1, 1), 44, 340);
  const y = scale(low, high, height - 26, 14);
  const dash = ['', '7 4', '2 4', '9 3 2 3'];
  let body = [low, (low + high) / 2, high].map(v =>
    line(40, y(v), 346, y(v), 'ip-gd') + text(36, y(v) + 4, fmt(v, digits), 'ip-s', 'end')).join('');
  if (goal.length) {
    const path = goal.length === 1 ? [[0, goal[0]], [labels.length - 1, goal[0]]] : goal.map((v, i) => [i, v]);
    body += `<polyline points="${path.map(([i, v]) => `${round(x(i))},${round(y(v))}`).join(' ')}" class="ip-tg"/>`;
  }
  const ends = [];
  series.forEach((s, k) => {
    let d = '';
    s.values.forEach((v, i) => {
      if (v == null) return;
      d += `${d && s.values[i - 1] != null ? 'L' : 'M'}${round(x(i))},${round(y(v))}`;
    });
    body += `<path d="${d}" class="${s.sel ? 'ln-sel' : 'ln-oth'}" stroke-dasharray="${s.sel ? '' : dash[k % 4]}"/>`;
    const last = s.values.findLastIndex(v => v != null);
    if (last >= 0) {
      body += `<circle cx="${round(x(last))}" cy="${round(y(s.values[last]))}" r="${s.sel ? 4 : 3}" class="${s.sel ? 'bar-a' : 'bar-n'}"/>`;
      ends.push({ name: s.name, at: y(s.values[last]), sel: s.sel });
    }
  });
  let floor = 0;
  for (const end of ends.sort((a, b) => a.at - b.at)) {
    floor = Math.max(end.at, floor + 12);
    body += text(352, floor + 4, end.name, end.sel ? 'ip-v' : 'ip-s');
  }
  [0, Math.floor((labels.length - 1) / 2), labels.length - 1].forEach(i =>
    body += text(x(i), height - 8, labels[i], 'ip-s', i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'));
  return frame(height, label, body);
}

// Columns with a target. Columns below the target are hatched. `split` draws a divider before that index.
function columnGroup(values, labels, top, bottom, { target, split, digits = 0 }) {
  const high = Math.max(...values, target ?? 0, 1);
  const y = scale(Math.min(0, ...values), high, bottom, top);
  const slot = 372 / values.length;
  let out = values.map((v, i) => {
    const left = 36 + i * slot + slot * 0.15;
    const below = target != null && v < target;
    const shape = rect(left, Math.min(y(0), y(v)), slot * 0.7, Math.abs(y(v) - y(0)), 'bar-a') +
      (below ? hatch(left, Math.min(y(0), y(v)), slot * 0.7, Math.abs(y(v) - y(0))) : '');
    const value = slot > 22 ? text(left + slot * 0.35, Math.min(y(0), y(v)) - 4, fmt(v, digits), 'ip-s', 'middle') : '';
    const name = labels && (values.length <= 12 || i % Math.ceil(values.length / 8) === 0) ?
      text(left + slot * 0.35, bottom + 14, labels[i], 'ip-s', 'middle') : '';
    return shape + value + name;
  }).join('');
  if (target != null) out += line(32, y(target), 412, y(target), 'ip-tg') + text(412, y(target) - 3, `Target ${fmt(target, digits)}`, 'ip-s', 'end');
  if (split != null) out += line(36 + split * slot, top - 8, 36 + split * slot, bottom + 4, 'ip-mk');
  return out;
}

export function columns(values, labels, label, options = {}) {
  return frame(180, label, columnGroup(values, labels, 30, 150, options));
}

// Small multiples: one column strip per named group, sharing the label and target.
export function strips(groups, labels, label, digits = 0) {
  const body = groups.map((g, i) => {
    const top = 34 + i * 120;
    return text(4, top - 14, g.name, 'ip-v') + columnGroup(g.values, labels, top, top + 62, { target: g.target, digits });
  }).join('');
  return frame(groups.length * 120 + 20, label, body);
}

// Pareto: descending columns with a cumulative line. Item: { label, value }.
export function pareto(items, label) {
  const total = items.reduce((a, b) => a + b.value, 0) || 1;
  const y = scale(0, Math.max(...items.map(i => i.value), 1), 150, 36);
  const share = scale(0, 100, 150, 36);
  const slot = 360 / items.length;
  let cum = 0;
  let path = '';
  const body = items.map((item, i) => {
    const left = 30 + i * slot + slot * 0.2;
    cum += item.value;
    const cx = left + slot * 0.3;
    path += `${path ? 'L' : 'M'}${round(cx)},${round(share(100 * cum / total))}`;
    return rect(left, y(item.value), slot * 0.6, 150 - y(item.value), 'bar-a') +
      text(cx, y(item.value) - 5, fmt(item.value, 0), 'ip-s', 'middle') +
      `<circle cx="${round(cx)}" cy="${round(share(100 * cum / total))}" r="4" class="bar-c"/>` +
      text(cx, share(100 * cum / total) - 8, `${fmt(100 * cum / total, 0)}%`, 'ip-s', 'middle') +
      text(cx, 168, item.label, 'ip-s', 'middle');
  }).join('');
  return frame(180, label, `${body}<path d="${path}" class="ln-sel"/>${line(26, 150, 400, 150, 'ip-ax')}`);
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
  const x = scale(0, high, 0, 218);
  const body = rows.map((row, i) => {
    const y = 6 + i * step;
    let at = 112;
    let out = text(4, y + 20, row.label);
    for (const seg of row.segs) {
      const w = x(seg.v);
      out += rect(at, y + 6, w, step - 14, seg.cls) + (seg.hatch ? hatch(at, y + 6, w, step - 14) : '') +
        (w > 22 && seg.text ? text(at + w / 2, y + 20, seg.text, 'ip-s hv', 'middle') : '');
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
  const cell = (tag, v) => `<${tag}${tag === 'th' ? ' scope="row"' : ''}>${esc(v)}</${tag}>`;
  return `<table><caption>${esc(caption)}</caption><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>` +
    `<tbody>${rows.map(r => `<tr>${r.map((v, i) => cell(i ? 'td' : 'th', v)).join('')}</tr>`).join('')}</tbody></table>`;
}
