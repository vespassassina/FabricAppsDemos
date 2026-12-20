// Pure SVG renderers for the studio scenarios. Every mark is data-bound: `data-point` is the row index
// and the same row drives the register, so a mark, its list button and its evidence never disagree.
// Names and details can come from Fabric rows, so every string is escaped before it reaches markup.
const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => escapes[c]);

const svg = (content, height = 300, kind = '', label = '') =>
  `<svg class="k-${kind}" viewBox="0 0 600 ${height}" aria-hidden="true" data-label="${esc(label)}">${content}</svg>`;
const group = (i, selected, content, extra = '') =>
  `<g data-point="${i}" class="${i === selected ? 'picked' : ''} ${extra}">${content}</g>`;
const text = (x, y, value, anchor = 'middle') =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}">${esc(value)}</text>`;
const line = (x, y, x2, y2, cls = '') => `<line class="${cls}" x1="${x}" y1="${y}" x2="${x2}" y2="${y2}"/>`;
const finite = Number.isFinite;

// `floor` starts the axis above zero when small changes ride on a large balance; the title says so.
function bridge(rows, selected, _rotation, floor) {
  let balance = 0;
  const steps = rows.map(({ value }, i) => {
    const start = i === rows.length - 1 ? 0 : balance;
    balance = start + value;
    return [start, balance];
  });
  const base = floor ?? Math.min(0, ...steps.flat());
  const top = Math.max(floor ?? 0, ...steps.flat());
  const y = value => 245 - 190 * (Math.max(value, base) - base) / (top - base || 1);
  const w = 560 / rows.length;
  return svg(line(12, y(0), 588, y(0)) + steps.map(([a, b], i) => {
    const x = 20 + i * w;
    return group(i, selected, `<rect class="${b < a ? 'contrast' : ''}" x="${x + 6}" y="${Math.min(y(a), y(b))}" width="${w - 12}" height="${Math.max(2, Math.abs(y(b) - y(a)))}" rx="5"/>
      ${i < rows.length - 1 ? line(x + w - 6, y(b), x + w + 6, y(b), 'link') : ''}
      ${text(x + w / 2, Math.min(y(a), y(b)) - 10, rows[i].display)}${text(x + w / 2, 280, rows.length > 6 ? i + 1 : rows[i].name)}`);
  }).join(''), 300, 'bridge');
}

function trend(rows, selected) {
  const known = rows.map(r => r.value).filter(finite);
  const low = Math.min(...known, 0);
  const high = Math.max(...known, 1);
  const y = v => 245 - (v - low) * 185 / (high - low);
  const x = i => 42 + 516 * i / Math.max(1, rows.length - 1);
  return svg(line(16, y(0), 584, y(0)) + rows.map((r, i) => {
    if (r.value === null) return `<g class="gap">${text(x(i), 255, '?')}${text(x(i), 280, r.name.slice(-2))}</g>`;
    const previous = rows[i - 1]?.value;
    return group(i, selected, `${finite(previous) ? `<path d="M${x(i - 1)} ${y(previous)} L${x(i)} ${y(r.value)}" class="trace"/>` : ''}
      <circle cx="${x(i)}" cy="${y(r.value)}" r="10"/>
      ${text(x(i), 280, r.name.slice(-2))}${i === selected ? text(x(i), y(r.value) - 22, r.display, i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle') : ''}`,
    r.value < 0 ? 'short' : '');
  }).join(''), 300, 'trend');
}

// Cutaway: two back walls and a slab give depth; each room is a lit tile whose opacity follows its energy.
function floorPlan(rows, selected) {
  const lift = 40;
  const walls = `<path class="wall" d="M300 ${20 + lift}L42 ${143 + lift}V${103 + lift}L300 ${lift}z"/>
    <path class="wall" d="M300 ${20 + lift}L558 ${143 + lift}V${103 + lift}L300 ${lift}z"/>`;
  return svg(walls + rows.map((r, i) => {
    const x = 300 + (i % 2 - Math.floor(i / 2)) * 132;
    const y = 80 + lift + (i % 2 + Math.floor(i / 2)) * 63;
    return group(i, selected, `<path class="side" d="M${x - 126} ${y}l126 60 126 -60v20l-126 60 -126 -60z"/>
      <path class="${r.state === 'Vacant' ? 'contrast' : r.state === 'Unknown' ? 'unknown' : ''}" fill-opacity="${r.state === 'Unknown' ? .15 : .28 + r.value * .15}" d="M${x} ${y - 60}l126 60 -126 60 -126 -60z"/>
      ${text(x, y - 4, r.name)}${text(x, y + 18, `${r.value} kWh`)}`);
  }).join(''), 340, 'floor');
}

function globe(rows, selected, rotation) {
  const rad = Math.PI / 180;
  function project([lng, lat]) {
    const a = (lng - 30 + rotation) * rad;
    return [300 + 161 * Math.cos(lat * rad) * Math.sin(a), 179 - 161 * Math.sin(lat * rad), Math.cos(a) >= 0];
  }
  let grid = '';
  for (let lat = -60; lat <= 60; lat += 20) {
    const width = 161 * Math.cos(lat * rad);
    const y = project([0, lat])[1];
    grid += line(300 - width, y, 300 + width, y);
  }
  for (let lng = -90; lng < 90; lng += 20) {
    const points = Array.from({ length: 37 }, (_, i) => project([lng + 30, i * 5 - 90])).filter(p => p[2]);
    if (points.length) grid += `<polyline points="${points.map(p => p.slice(0, 2).join(',')).join(' ')}"/>`;
  }
  const routes = rows.map((r, i) => {
    const [x, y, visible] = project(r.from);
    const [u, v, shown] = project(r.to);
    const arc = visible && shown ? `<path class="trace ${r.value > 0 ? 'late' : ''}" d="M${x} ${y} Q${(x + u) / 2} ${Math.min(y, v) - 55} ${u} ${v}"/>` : '';
    const terminals = [[x, y, visible], [u, v, shown]].map(([a, b, on], j) => on ?
      `<circle cx="${a}" cy="${b}" r="6"/>${i === selected ? text(a, b + 25, r.name.split(' → ')[j]) : ''}` : '').join('');
    return group(i, selected, arc + terminals);
  });
  return svg(`<circle class="ocean" cx="300" cy="179" r="161"/>${grid}${routes.join('')}`, 360, 'globe');
}

function bars({ rows, chart, marker }, selected) {
  const percent = ['compare', 'charge'].includes(chart);
  const max = percent ? 100 : Math.max(1, ...rows.map(r => r.end ?? r.value ?? 0));
  const min = Math.min(0, ...rows.map(r => r.value ?? 0));
  const x = value => 150 + 408 * (value - min) / (max - min);
  const step = Math.min(92, 300 / rows.length);
  const bottom = step * rows.length + 12;
  const axis = chart === 'timeline' ? [min, 0, max].map(t => text(x(t), bottom + 16, `${t > 0 ? '+' : ''}${t}`)).join('') : '';
  const mark = marker ? `${line(x(marker.value), 6, x(marker.value), bottom, 'marker')}${text(x(marker.value), bottom + 16, marker.label)}` : '';
  return svg(line(x(0), 12, x(0), bottom) + rows.map((r, i) => {
    const y = step * (i + .5) + 12;
    const start = chart === 'timeline' ? x(r.value) : x(0);
    const end = x(r.end ?? r.value);
    return group(i, selected, `${text(12, y + 5, r.name, 'start')}
      <rect class="track" x="150" y="${y - 12}" width="408" height="24" rx="6"/>
      ${r.value === null ? text(350, y + 5, 'Unavailable') : `<rect class="${r.ready === false ? 'low' : ''}" x="${start}" y="${y - 12}" width="${Math.max(2, end - start)}" height="24" rx="6"/>`}
      ${r.prior !== undefined ? `<rect class="contrast" x="${x(r.prior) - 2}" y="${y - 18}" width="4" height="36"/>` : ''}`);
  }).join('') + axis + mark, bottom + 28, chart);
}

// Signed bars around a zero axis: sensitivities, channel margins and drift scores share it.
function diverge({ rows, marker }, selected) {
  const values = rows.map(r => r.value ?? 0);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values, marker?.value ?? 0);
  const x = value => 170 + 388 * (value - min) / (max - min || 1);
  const step = Math.min(64, 280 / rows.length);
  const bottom = step * rows.length + 12;
  const mark = marker ? `${line(x(marker.value), 6, x(marker.value), bottom, 'marker')}${text(x(marker.value), bottom + 16, marker.label)}` : '';
  return svg(line(x(0), 6, x(0), bottom) + rows.map((r, i) => {
    const y = step * (i + .5) + 12;
    const [a, b] = [x(0), x(r.value ?? 0)].sort((p, q) => p - q);
    return group(i, selected, `${text(12, y + 5, r.name, 'start')}
      <rect class="track" x="170" y="${y - 11}" width="388" height="22" rx="6"/>
      <rect class="${r.value < 0 ? 'contrast' : ''}" x="${a}" y="${y - 11}" width="${Math.max(2, b - a)}" height="22" rx="6"/>
      ${text(r.value < 0 ? b - 6 : b + 6, y + 5, r.display, r.value < 0 ? 'end' : 'start')}`);
  }).join('') + mark, bottom + 28, 'diverge');
}

// Plant status grid: one tile per line, level bar inside, dashed hatching when the heartbeat is missing.
function statusGrid(rows, selected) {
  const rowCount = Math.ceil(rows.length / 3);
  return svg(rows.map((r, i) => {
    const x = 12 + (i % 3) * 196;
    const y = 12 + Math.floor(i / 3) * 132;
    const missing = r.value === null;
    return group(i, selected, `<rect class="tile ${missing ? 'missing' : ''}" x="${x}" y="${y}" width="184" height="120" rx="12"/>
      ${text(x + 14, y + 28, r.name, 'start')}${text(x + 14, y + 62, r.display, 'start')}
      <rect class="track" x="${x + 14}" y="${y + 86}" width="156" height="10" rx="5"/>
      ${missing ? '' : `<rect class="${r.worst ? 'contrast' : ''}" x="${x + 14}" y="${y + 86}" width="${Math.max(3, 156 * r.level)}" height="10" rx="5"/>`}
      ${r.worst ? text(x + 170, y + 28, 'Review', 'end') : ''}`, r.worst ? 'worst' : '');
  }).join(''), rowCount * 132 + 12, 'grid');
}

// Capacity bars: occupied, usable spare and blocked beds against staffed beds, so the denominator is visible.
function bedStack(rows, selected) {
  const scale = Math.max(1, ...rows.map(r => r.staffed ?? 0));
  const step = Math.min(72, 300 / rows.length);
  const w = 408 / scale;
  return svg(rows.map((r, i) => {
    const y = step * (i + .5) + 12;
    if (r.value === null) {
      return group(i, selected, `${text(12, y + 5, r.name, 'start')}<rect class="tile missing" x="150" y="${y - 14}" width="408" height="28" rx="6"/>${text(354, y + 5, 'Missing')}`);
    }
    const usable = r.staffed - r.blocked;
    return group(i, selected, `${text(12, y + 5, r.name, 'start')}
      <rect class="track" x="150" y="${y - 14}" width="${r.staffed * w}" height="28" rx="6"/>
      <rect x="150" y="${y - 14}" width="${Math.max(2, r.used * w)}" height="28" rx="6"/>
      <rect class="contrast" x="${150 + usable * w}" y="${y - 14}" width="${Math.max(0, r.blocked * w)}" height="28" rx="6"/>
      ${text(150 + r.staffed * w + 6, y + 5, r.display, 'start')}`);
  }).join('') + `<g class="legend">${text(150, step * rows.length + 36, 'Occupied', 'start')}${text(300, step * rows.length + 36, 'Blocked', 'start')}${text(450, step * rows.length + 36, 'Spare = track', 'start')}</g>`,
  step * rows.length + 48, 'beds');
}

function chips(rows, selected) {
  return svg(rows.map((r, i) => {
    const x = 12 + (i % 2) * 292;
    const y = 12 + Math.floor(i / 2) * 112;
    return group(i, selected, `<rect class="tile ${r.state === 'Unknown' ? 'missing' : r.state === 'Conflicting' ? 'conflict' : ''}" x="${x}" y="${y}" width="280" height="100" rx="12"/>
      ${text(x + 16, y + 32, r.name, 'start')}${text(x + 16, y + 60, r.state, 'start')}${text(x + 16, y + 84, `${r.value} offers`, 'start')}`);
  }).join(''), Math.ceil(rows.length / 2) * 112 + 12, 'chips');
}

const charts = { bridge, trend, floor: floorPlan, globe, grid: statusGrid, beds: bedStack, chips };

export function renderChart(data, selected, rotation = 0) {
  const chart = charts[data.chart];
  if (chart) return chart(data.rows, selected, rotation, data.floor);
  return data.chart === 'diverge' ? diverge(data, selected) : bars(data, selected);
}

// Secondary panel beneath the main chart. Returns '' when a scenario has nothing to add.
export function renderInsight(extra, selected) {
  if (!extra) return '';
  if (!extra.rows?.length) return `<p class="note">${esc(extra.note ?? 'No breakdown available.')}</p>`;
  return `<h3>${esc(extra.title)}</h3>${renderChart(extra, selected)}`;
}
