// Pure SVG renderers for the studio scenarios. Every mark is data-bound: `data-point` is the row index
// and the same row drives the register, so a mark, its list button and its evidence never disagree.
// Names and details can come from Fabric rows, so every string is escaped before it reaches markup.
import { estimateTextBox, boxToTextPoint, placeLabelsGreedy } from './label-layout.mjs';
import { LAND_POLYS } from './globe.mjs';

const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => escapes[c]);

const clampLabelX = (x, value, minX = 8, maxX = 592) => {
  const half = String(value ?? '').length * 3.6 + 4;
  return r1(Math.max(minX + half, Math.min(maxX - half, x)));
};

const svg = (content, height = 300, kind = '', label = '') =>
  `<svg class="k-${kind}" viewBox="0 0 600 ${height}" aria-hidden="true" data-label="${esc(label)}">${content}</svg>`;
const group = (i, selected, content, extra = '') =>
  `<g data-point="${i}" class="${i === selected ? 'picked' : ''} ${extra}">${content}</g>`;
const text = (x, y, value, anchor = 'middle') =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}">${esc(value)}</text>`;
const line = (x, y, x2, y2, cls = '') => `<line class="${cls}" x1="${x}" y1="${y}" x2="${x2}" y2="${y2}"/>`;
const finite = Number.isFinite;

// D55/D59 chart furniture. Decorative marks never carry `data-point`, so mark counts still equal row counts.
// All styling lives in studio.css so strict `style-src 'self'` CSP produces zero inline-style violations.
const r1 = n => Math.round(n * 10) / 10;
const gridLine = (x, y, x2, y2) => `<line class="chart-grid" x1="${r1(x)}" y1="${r1(y)}" x2="${r1(x2)}" y2="${r1(y2)}"/>`;
const tick = (x, y, value, anchor = 'middle') =>
  `<text class="chart-tick" x="${r1(x)}" y="${r1(y)}" text-anchor="${anchor}">${esc(value)}</text>`;
const compact = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 });
const num = v => compact.format(r1(v) || 0);
// Index of the selected row, clamped; -1 when nothing is selected (for example an unpicked drill panel).
const pickIndex = (rows, selected) => rows.length && selected >= 0 ? Math.min(selected, rows.length - 1) : -1;

// Badge with a leader to the selected mark. `up` and `down` offset it; `on` centres it on the anchor.
function callout(x, y, label, dir = 'up') {
  const w = Math.max(52, Math.round(String(label).length * 7.2 + 18));
  const h = 24;
  const bx = Math.round(Math.max(4, Math.min(596 - w, x - w / 2)));
  let by = dir === 'down' ? y + 16 : dir === 'on' ? y - h / 2 : y - 16 - h;
  if (dir === 'up' && by < 4) by = y + 16;
  by = r1(Math.max(2, by));
  const edge = by > y ? by : by + h;
  const lead = dir === 'on' ? '' : `<line class="callout-lead" x1="${r1(x)}" y1="${r1(y)}" x2="${r1(Math.max(bx + 6, Math.min(bx + w - 6, x)))}" y2="${edge}"/>
    <circle class="callout-dot" cx="${r1(x)}" cy="${r1(y)}" r="3"/>`;
  return `<g class="chart-callout">${lead}
    <rect class="callout-box" x="${bx}" y="${by}" width="${w}" height="${h}" rx="6"/>
    <text class="callout-text" x="${r1(bx + w / 2)}" y="${r1(by + 16)}" text-anchor="middle">${esc(label)}</text></g>`;
}
const markLabel = r => `${r.name} · ${r.value === null ? 'Unknown' : r.display}`;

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
  const y = value => 258 - 180 * (Math.max(value, base) - base) / (top - base || 1);
  const w = 560 / rows.length;
  const levels = [0, 1, 2, 3, 4].map(k => base + (top - base) * k / 4);
  const scale = levels.map(v => gridLine(12, y(v), 588, y(v)) + tick(14, y(v) - 4, num(v), 'start')).join('');
  // Cumulative connectors carry each running balance into the next step (the closing step restarts at zero).
  const connectors = steps.slice(0, -1).map(([, b], i) =>
    `<line class="waterfall-connector" x1="${r1(20 + i * w + w - 6)}" y1="${r1(y(b))}" x2="${r1(20 + (i + 1) * w + 6)}" y2="${r1(y(b))}"/>`).join('');
  const sel = pickIndex(rows, selected);
  const badge = sel < 0 ? '' : callout(20 + sel * w + w / 2, Math.min(y(steps[sel][0]), y(steps[sel][1])) - 22, markLabel(rows[sel]));
  return svg(scale + line(12, y(0), 588, y(0)) + steps.map(([a, b], i) => {
    const x = 20 + i * w;
    return group(i, selected, `<rect class="${b < a ? 'contrast' : ''}" x="${x + 6}" y="${Math.min(y(a), y(b))}" width="${w - 12}" height="${Math.max(2, Math.abs(y(b) - y(a)))}" rx="5"/>
      ${text(x + w / 2, Math.min(y(a), y(b)) - 10, rows[i].display)}${text(x + w / 2, 280, rows.length > 6 ? i + 1 : rows[i].name)}`);
  }).join('') + connectors + badge, 300, 'bridge');
}

function trend(rows, selected) {
  const known = rows.map(r => r.value).filter(finite);
  const low = Math.min(...known, 0);
  const high = Math.max(...known, 1);
  const y = v => 250 - (v - low) * 170 / (high - low);
  const x = i => 42 + 516 * i / Math.max(1, rows.length - 1);
  const scale = [0, 1, 2, 3, 4].map(k => low + (high - low) * k / 4)
    .map(v => gridLine(36, y(v), 584, y(v)) + tick(4, y(v) - 4, num(v), 'start')).join('');
  // Translucent area under each run of known values; unknown months break the run rather than bridging it.
  const runs = [];
  rows.forEach((r, i) => {
    if (r.value === null) runs.push(null);
    else if (runs.at(-1)) runs.at(-1).push(i);
    else runs.push([i]);
  });
  const area = runs.filter(run => run?.length > 1).map(run =>
    `<path class="trend-area" d="M${run.map(i => `${r1(x(i))},${r1(y(rows[i].value))}`).join('L')}L${r1(x(run.at(-1)))},${r1(y(low))}L${r1(x(run[0]))},${r1(y(low))}Z"/>`).join('');
  const sel = pickIndex(rows, selected);
  const chosen = rows[sel];
  const cross = !chosen ? '' : `<line class="chart-crosshair" x1="${r1(x(sel))}" y1="62" x2="${r1(x(sel))}" y2="250"/>`
    + callout(x(sel), chosen.value === null ? 250 : y(chosen.value) - 32, markLabel(chosen));
  return svg(scale + area + line(16, y(0), 584, y(0)) + rows.map((r, i) => {
    if (r.value === null) return `<g class="gap">${text(x(i), 255, '?')}${text(x(i), 280, r.name.slice(-2))}</g>`;
    const previous = rows[i - 1]?.value;
    return group(i, selected, `${finite(previous) ? `<path d="M${x(i - 1)} ${y(previous)} L${x(i)} ${y(r.value)}" class="trace"/>` : ''}
      <circle cx="${x(i)}" cy="${y(r.value)}" r="10"/>
      ${text(x(i), 280, r.name.slice(-2))}${i === selected ? text(x(i), y(r.value) - 22, r.display, i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle') : ''}`,
    r.value < 0 ? 'short' : '');
  }).join('') + cross, 300, 'trend');
}

// Cutaway: two back walls and an extruded slab per room give depth; each room's tile opacity follows its energy.
// Rooms with no telemetry (null energy or Unknown occupancy) are hatched, never shown as a quiet room.
function floorPlan(rows, selected) {
  const lift = 40;
  const thick = 24;
  const at = (a, b) => [300 + (a - b) * 132, 80 + lift + (a + b) * 63];
  const walls = `<path class="wall" d="M300 ${20 + lift}L42 ${143 + lift}V${103 + lift}L300 ${lift}z"/>
    <path class="wall" d="M300 ${20 + lift}L558 ${143 + lift}V${103 + lift}L300 ${lift}z"/>`;
  const cols = Math.min(2, rows.length);
  const lines = Math.ceil(rows.length / 2);
  // Corridor plan grid along the gaps between room slabs, plus zone coordinates (A, B / 1, 2).
  const plan = [-.5, .5, 1.5].slice(0, lines + 1).map(b => gridLine(...at(-.5, b), ...at(cols - .5, b))).join('')
    + [-.5, .5, 1.5].slice(0, cols + 1).map(a => gridLine(...at(a, -.5), ...at(a, lines - .5))).join('')
    + Array.from({ length: cols }, (_, a) => tick(...at(a, lines - .15), 'AB'[a])).join('')
    + Array.from({ length: lines }, (_, b) => tick(...at(cols - .15, b), String(b + 1))).join('');
  const hatch = `<defs><pattern id="floor-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="floor-hatch-line" x1="0" y1="0" x2="0" y2="8"/></pattern></defs>`;
  const legend = `<g class="legend"><rect class="floor-unknown floor-unknown-key" x="12" y="300" width="18" height="14" fill="url(#floor-hatch)"/>${tick(36, 312, 'Unknown telemetry', 'start')}</g>`;
  const sel = pickIndex(rows, selected);
  const badge = sel < 0 ? '' : callout(at(sel % 2, Math.floor(sel / 2))[0], at(sel % 2, Math.floor(sel / 2))[1] - 60, markLabel(rows[sel]));
  return svg(hatch + walls + plan + rows.map((r, i) => {
    const [x, y] = at(i % 2, Math.floor(i / 2));
    const unknown = r.value === null || r.state === 'Unknown';
    const face = `M${x} ${y - 60}l126 60 -126 60 -126 -60z`;
    return group(i, selected, `<path class="slab-left" d="M${x - 126} ${y}l126 60v${thick}l-126 -60z"/>
      <path class="slab-right" d="M${x} ${y + 60}l126 -60v${thick}l-126 60z"/>
      <path class="room-slab ${r.state === 'Vacant' ? 'contrast' : unknown ? 'unknown' : ''}" fill-opacity="${unknown ? .15 : .28 + r.value * .15}" d="${face}"/>
      ${unknown ? `<path class="floor-unknown" d="${face}" fill="url(#floor-hatch)"/>` : ''}
      ${text(x, y - 8, r.name)}${text(x, y + 12, r.value === null ? 'No telemetry' : `${r.value} kWh`)}${r.state ? tick(x, y + 30, r.state) : ''}`);
  }).join('') + legend + badge, 340, 'floor');
}

// Shared continent silhouettes imported from ./globe.mjs.

function globe(rows, selected, rotation) {
  const rad = Math.PI / 180;
  const cam = typeof rotation === 'object' && rotation !== null
    ? {
        yaw: Number(rotation.yaw) || 0,
        pitch: Math.max(-80, Math.min(80, Number(rotation.pitch ?? 18) || 0)),
        zoom: Math.max(0.75, Math.min(2.2, Number(rotation.zoom) || 1)),
      }
    : { yaw: Number(rotation) || 0, pitch: 18, zoom: 1 };
  const cx = 300;
  const cy = 180;
  const R = Math.round(154 * cam.zoom * 10) / 10;
  const lon0 = (30 - cam.yaw) * rad;
  const phi0 = cam.pitch * rad;
  const sinP0 = Math.sin(phi0);
  const cosP0 = Math.cos(phi0);

  function project3d(lng, lat, alt = 1) {
    const phi = lat * rad;
    const dlon = lng * rad - lon0;
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);
    const sinL = Math.sin(dlon);
    const cosL = Math.cos(dlon);
    const x3 = cosP * sinL * alt;
    const y3 = (cosP0 * sinP - sinP0 * cosP * cosL) * alt;
    const z3 = sinP0 * sinP + cosP0 * cosP * cosL;
    return [r1(cx + R * x3), r1(cy - R * y3), z3];
  }

  // Unit sphere Cartesian conversion for true great-circle slerp corridors.
  function toVec([lng, lat]) {
    const phi = lat * rad;
    const lam = lng * rad;
    return [Math.cos(phi) * Math.cos(lam), Math.cos(phi) * Math.sin(lam), Math.sin(phi)];
  }
  function vecToLngLat([vx, vy, vz]) {
    const hyp = Math.hypot(vx, vy) || 1e-9;
    return [Math.atan2(vy, vx) / rad, Math.atan2(vz, hyp) / rad];
  }

  // Project a closed continent polygon onto the visible front hemisphere, clamping horizon crossings to the sphere limb.
  const landPaths = LAND_POLYS.map(ring => {
    const pts3 = ring.map(([lng, lat]) => project3d(lng, lat, 1));
    if (!pts3.some(p => p[2] > 0.02)) return '';
    const clamped = pts3.map(([sx, sy, z]) => {
      if (z >= 0) return [sx, sy];
      const dx = sx - cx;
      const dy = sy - cy;
      const len = Math.hypot(dx, dy) || 1;
      return [r1(cx + (dx / len) * R), r1(cy + (dy / len) * R)];
    });
    return `<path class="globe-land" d="M${clamped.map(p => `${p[0]},${p[1]}`).join('L')}Z"/>`;
  }).join('');

  // Clipped 3D spherical graticule (15° minor, 30° major parallels and meridians).
  function polySegments(samples, cls = '') {
    const attrs = cls ? ` class="${cls}"` : '';
    let out = '';
    let run = [];
    for (const p of samples) {
      if (p[2] >= 0) run.push(`${p[0]},${p[1]}`);
      else if (run.length > 1) {
        out += `<polyline${attrs} points="${run.join(' ')}"/>`;
        run = [];
      } else run = [];
    }
    if (run.length > 1) out += `<polyline${attrs} points="${run.join(' ')}"/>`;
    return out;
  }
  const line15 = (lat, lng, samples) => lat === 0 ? polySegments(samples, 'globe-eq')
    : (lat ?? lng) % 30 === 0 ? polySegments(samples, 'chart-grid') : polySegments(samples, 'chart-grid-minor');

  let grid = '';
  for (let lat = -75; lat <= 75; lat += 15) {
    grid += line15(lat, undefined, Array.from({ length: 73 }, (_, k) => project3d(-180 + k * 5, lat, 1)));
  }
  for (let lng = -180; lng < 180; lng += 15) {
    grid += line15(undefined, lng, Array.from({ length: 37 }, (_, k) => project3d(lng, -90 + k * 5, 1)));
  }

// Degree ticks: latitudes along the central meridian, longitudes along the equator, only where they face the viewer.
  const centre = ((((30 - cam.yaw) % 360) + 540) % 360) - 180;
  const rawGlobeLabels = [];
  for (const lat of [-60, -30, 0, 30, 60]) {
    const [px, py, pz] = project3d(centre, lat, 1);
    if (pz > 0.2) {
      rawGlobeLabels.push({ kind: 'tick', text: `${lat}°`, x: px + 5, y: py - 3, anchor: 'start', cls: 'chart-tick' });
    }
  }
  for (let lng = -180; lng < 180; lng += 30) {
    const dLng = Math.abs(((((lng - centre) % 360) + 540) % 360) - 180);
    if (dLng < 18) continue;
    const [px, py, pz] = project3d(lng, 0, 1);
    if (pz > 0.35) {
      rawGlobeLabels.push({ kind: 'tick', text: `${lng}°`, x: px, y: py + 13, anchor: 'middle', cls: 'chart-tick' });
    }
  }

  // Hubs by name, so each port is labelled once however many corridors meet there.
  const hubs = new Map();
  rows.forEach(r => {
    const [a, b] = r.name.split(' → ');
    if (a) hubs.set(a, r.from);
    if (b) hubs.set(b, r.to);
  });
  const active = new Set((rows[selected]?.name ?? '').split(' → '));
  const sel = pickIndex(rows, selected);
  let anchor = null;

  // 3D great-circle geodesic corridors vaulted slightly above the sphere surface.
  const routes = rows.map((r, i) => {
    const vA = toVec(r.from);
    const vB = toVec(r.to);
    const dot = Math.max(-1, Math.min(1, vA[0] * vB[0] + vA[1] * vB[1] + vA[2] * vB[2]));
    const omega = Math.acos(dot);
    const sinO = Math.sin(omega) || 1e-6;
    const steps = 28;
    let dArc = '';
    let pen = false;
    for (let sIdx = 0; sIdx <= steps; sIdx++) {
      const t = sIdx / steps;
      const kA = omega < 1e-4 ? 1 - t : Math.sin((1 - t) * omega) / sinO;
      const kB = omega < 1e-4 ? t : Math.sin(t * omega) / sinO;
      const [lng, lat] = vecToLngLat([vA[0] * kA + vB[0] * kB, vA[1] * kA + vB[1] * kB, vA[2] * kA + vB[2] * kB]);
      const [, , zSurf] = project3d(lng, lat, 1);
      const lift = 1 + 0.06 * Math.max(0, zSurf) * Math.sin(Math.PI * t);
      const [sx, sy, z] = project3d(lng, lat, lift);
      if (z >= -0.02) {
        dArc += `${pen ? 'L' : 'M'}${sx},${sy}`;
        pen = true;
        if (i === sel && sIdx === steps / 2 && z >= 0) anchor = [sx, sy];
      } else {
        pen = false;
      }
    }
    // A null ETA is drawn dashed with an open destination ring: never solid and never zero hours.
    const unknown = r.value === null;
    const arc = dArc.includes('L')
      ? `<path class="trace globe-arc${unknown ? ` globe-arc-unknown${i === selected ? ' selected' : ''}` : r.value > 0 ? ' late' : ''}" d="${dArc}"/>`
      : '';
    const pFrom = project3d(r.from[0], r.from[1], 1);
    const pTo = project3d(r.to[0], r.to[1], 1);
    const terminals = [[pFrom, false], [pTo, unknown]].map(([[ax, ay, az], open]) => az >= 0
      ? `<circle class="globe-port${open ? ' globe-port-open' : ''}" cx="${ax}" cy="${ay}" r="${i === selected ? 6.5 : 5}"/>${i === selected ? `<circle class="globe-halo" cx="${ax}" cy="${ay}" r="11"/>` : ''}`
      : '').join('');
    if (i === sel && !anchor) anchor = pTo[2] >= 0 ? [pTo[0], pTo[1]] : pFrom[2] >= 0 ? [pFrom[0], pFrom[1]] : null;
    return group(i, selected, arc + terminals);
  });

  for (const [name, [lng, lat]] of hubs) {
    const [px, py, pz] = project3d(lng, lat, 1);
    if (pz >= 0.05) {
      rawGlobeLabels.push({
        kind: 'hub',
        text: name,
        x: px + 9,
        y: py - 9,
        anchor: 'start',
        cls: `globe-label${active.has(name) ? ' active' : ''}`,
      });
    }
  }
  rows.forEach(r => {
    if (r.value !== null) return;
    const [px, py, pz] = project3d(r.to[0], r.to[1], 1);
    if (pz >= 0.05) {
      rawGlobeLabels.push({
        kind: 'unknown',
        text: 'ETA unknown',
        x: px + 9,
        y: py + 9,
        anchor: 'start',
        cls: 'globe-label globe-label-unknown',
      });
    }
  });

  let badge = '';
  const layoutInputs = [];
  if (sel >= 0) {
    const badgeLabel = `${rows[sel].name} · ${rows[sel].value === null ? 'ETA unknown' : rows[sel].display}`;
    const [ax, ay] = anchor ?? [cx, cy - R + 30];
    const bw = Math.max(56, Math.round(badgeLabel.length * 7.2 + 20));
    const bh = 24;
    const bx = Math.round(Math.max(6, Math.min(594 - bw, ax - bw / 2)));
    const by = 6;
    const leadX = r1(Math.max(bx + 8, Math.min(bx + bw - 8, ax)));
    badge = `<g class="chart-callout"><line class="callout-lead" x1="${r1(ax)}" y1="${r1(ay)}" x2="${leadX}" y2="${by + bh}"/>` +
      `<circle class="callout-dot" cx="${r1(ax)}" cy="${r1(ay)}" r="3"/>` +
      `<rect class="callout-box" x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6"/>` +
      `<text class="callout-text" x="${r1(bx + bw / 2)}" y="${by + 16}" text-anchor="middle">${esc(badgeLabel)}</text></g>`;
    layoutInputs.push({
      id: 'globe-badge',
      x: bx - 2,
      y: by - 2,
      width: bw + 4,
      height: bh + 6,
      fixed: true,
    });
  }

  rawGlobeLabels.forEach((lbl, idx) => {
    const est = estimateTextBox(lbl.x, lbl.y, lbl.text, { fontSize: 12, anchor: lbl.anchor, padX: 2, padY: 1.5 });
    layoutInputs.push({
      id: `gl-${idx}`,
      meta: lbl,
      anchorX: lbl.x,
      anchorY: lbl.y,
      ...est,
    });
  });

  const placedGlobe = placeLabelsGreedy(layoutInputs, { x: 6, y: 6, width: 588, height: 348 }, { gap: 3, pad: 4 });
  let ticks = '';
  let labels = '';
  for (const item of placedGlobe) {
    if (!item.meta) continue;
    const [tx, ty] = boxToTextPoint(item, { fontSize: 12, anchor: item.meta.anchor, padX: 2, padY: 1.5 });
    const markup = `<text class="${item.meta.cls}" x="${tx}" y="${ty}" text-anchor="${item.meta.anchor}">${esc(item.meta.text)}</text>`;
    if (item.meta.kind === 'tick') ticks += markup;
    else labels += markup;
  }

  const clipId = 'globe-clip-3d';
  return svg(
    `<defs><clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>` +
    `<radialGradient id="globe-limb-grad" cx=".5" cy=".5" r=".5"><stop class="globe-limb-stop0" offset=".62"/><stop class="globe-limb-stop1" offset="1"/></radialGradient></defs>` +
    `<circle class="ocean" cx="${cx}" cy="${cy}" r="${R}"/>` +
    `<g clip-path="url(#${clipId})">${landPaths}${grid}</g>` +
    `<circle class="globe-limb" cx="${cx}" cy="${cy}" r="${R}" fill="url(#globe-limb-grad)"/>` +
    `<circle class="globe-rim" cx="${cx}" cy="${cy}" r="${R}"/>` +
    ticks + routes.join('') + labels + badge,
    360,
    'globe',
  );
}

function bars({ rows, chart, marker }, selected) {
  const percent = ['compare', 'charge'].includes(chart);
  const timeline = chart === 'timeline';
  const max = percent ? 100 : Math.max(1, ...rows.map(r => r.end ?? r.value ?? 0));
  const min = Math.min(0, ...rows.map(r => r.value ?? 0));
  const x = value => 150 + 408 * (value - min) / (max - min);
  const top = 44;
  const step = Math.min(92, 300 / rows.length);
  const bottom = top + step * rows.length;
  const rowY = i => top + step * (i + .5);
  const ticks = timeline ? [...new Set([min, 0, max])] : percent ? [0, 25, 50, 75, 100] : [0, 1, 2, 3, 4].map(k => min + (max - min) * k / 4);
  const scale = ticks.map(t => gridLine(x(t), top - 6, x(t), bottom)
    + tick(x(t), bottom + 16, timeline ? `${t > 0 ? '+' : ''}${t}` : percent ? `${t}%` : num(t))).join('')
    + Array.from({ length: rows.length + 1 }, (_, k) => gridLine(12, top + step * k, 558, top + step * k)).join('');
  const mark = marker ? `${line(x(marker.value), top - 6, x(marker.value), bottom, 'marker')}${text(clampLabelX(x(marker.value), marker.label), bottom + 34, marker.label)}` : '';
  // Timeline: the first stop is minute 0, and overlapping stop intervals count once in one downtime bracket.
  const onset = timeline
    ? `<line class="fault-onset" x1="${r1(x(0))}" y1="${top - 6}" x2="${r1(x(0))}" y2="${bottom}"/>${tick(x(0), top - 12, '0 min · fault onset')}`
    : line(x(0), top - 6, x(0), bottom);
  const spans = timeline ? rows.filter(r => /^Stop\b/.test(r.name) && finite(r.value) && finite(r.end)).map(r => [r.value, r.end]).sort((a, b) => a[0] - b[0]) : [];
  const union = [];
  for (const [a, b] of spans) {
    const last = union.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else union.push([a, b]);
  }
  const total = union.reduce((n, [a, b]) => n + b - a, 0);
  const yb = bottom + 34;
  const bracket = !union.length ? '' : `<g class="downtime-bracket">${union.map(([a, b]) => `<path d="M${r1(x(a))},${yb - 6}V${yb}H${r1(x(b))}V${yb - 6}"/>`).join('')}
    <text x="${r1((x(union[0][0]) + x(union.at(-1)[1])) / 2)}" y="${yb + 18}" text-anchor="middle">${total} min unioned downtime</text></g>`;
  // Compare: a connector links each prior mark to the current value. Charge: each bar shows the dispatch-readiness line.
  const links = chart === 'compare' ? rows.map((r, i) => r.prior === undefined || r.value === null ? ''
    : `<line class="benchmark-connector" x1="${r1(x(r.prior))}" y1="${r1(rowY(i))}" x2="${r1(x(r.value))}" y2="${r1(rowY(i))}"/>`).join('') : '';
  const readiness = chart === 'charge' ? rows.map((r, i) => `<line class="soc-threshold" x1="${r1(x(marker?.value ?? 80))}" y1="${r1(rowY(i) - 18)}" x2="${r1(x(marker?.value ?? 80))}" y2="${r1(rowY(i) + 18)}"/>`).join('') : '';
  const sel = pickIndex(rows, selected);
  const badge = sel < 0 ? '' : callout(rows[sel].value === null ? 350 : x(rows[sel].end ?? rows[sel].value), rowY(sel) - 14, markLabel(rows[sel]));
  return svg(scale + onset + rows.map((r, i) => {
    const y = rowY(i);
    const start = timeline ? x(r.value) : x(0);
    const end = x(r.end ?? r.value);
    return group(i, selected, `${text(12, y + 5, r.name, 'start')}
      <rect class="track" x="150" y="${y - 12}" width="408" height="24" rx="6"/>
      ${r.value === null ? text(350, y + 5, 'Unavailable') : `<rect class="${r.ready === false ? 'low' : ''}" x="${start}" y="${y - 12}" width="${Math.max(2, end - start)}" height="24" rx="6"/>`}
      ${r.prior !== undefined ? `<rect class="contrast" x="${x(r.prior) - 2}" y="${y - 18}" width="4" height="36"/>` : ''}`);
  }).join('') + links + readiness + mark + bracket + badge, bottom + (timeline ? 64 : marker ? 42 : 28), chart);
}

// Signed bars around a zero axis: sensitivities, channel margins and drift scores share it.
function diverge({ rows, marker }, selected) {
  const values = rows.map(r => r.value ?? 0);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values, marker?.value ?? 0);
  const x = value => 210 + 286 * (value - min) / (max - min || 1);
  const step = Math.min(64, 280 / rows.length);
  const bottom = step * rows.length + 12;
  const mark = marker ? `${line(x(marker.value), 6, x(marker.value), bottom, 'marker')}${text(clampLabelX(x(marker.value), marker.label), bottom + 16, marker.label)}` : '';
  return svg(line(x(0), 6, x(0), bottom) + rows.map((r, i) => {
    const y = step * (i + .5) + 12;
    const [a, b] = [x(0), x(r.value ?? 0)].sort((p, q) => p - q);
    return group(i, selected, `${text(12, y + 5, r.name, 'start')}
      <rect class="track" x="210" y="${y - 11}" width="286" height="22" rx="6"/>
      <rect class="${r.value < 0 ? 'contrast' : ''}" x="${a}" y="${y - 11}" width="${Math.max(2, b - a)}" height="22" rx="6"/>
      ${text(r.value < 0 ? a - 6 : b + 6, y + 5, r.display, r.value < 0 ? 'end' : 'start')}`);
  }).join('') + mark, bottom + 28, 'diverge');
}

// Plant status grid: one tile per line, level bar inside, dashed hatching when the heartbeat is missing.
// In the OEE view each bar carries the 85% target tick; the rejects view has no such target.
function statusGrid(rows, selected, _rotation, _floor, data = {}) {
  const rowCount = Math.ceil(rows.length / 3);
  const oee = !/reject/i.test(data.title ?? '');
  const peak = Math.max(1, ...rows.map(r => r.value ?? 0));
  const sel = pickIndex(rows, selected);
  const at = i => [12 + (i % 3) * 196, 36 + Math.floor(i / 3) * 136];
  const height = rowCount * 136 + 34;
  const badge = sel < 0 ? '' : callout(at(sel)[0] + 92, at(sel)[1] - 18, markLabel(rows[sel]), 'on');
  return svg(`<rect class="chart-grid" x="6" y="30" width="588" height="${height - 36}" rx="14"/>` + rows.map((r, i) => {
    const [x, y] = at(i);
    const missing = r.value === null;
    const targetX = x + 14 + 156 * .85;
    return group(i, selected, `<rect class="tile ${missing ? 'missing' : ''}" x="${x}" y="${y}" width="184" height="120" rx="12"/>
      ${text(x + 14, y + 26, r.name, 'start')}${text(x + 14, y + 54, r.display, 'start')}
      <rect class="track" x="${x + 14}" y="${y + 86}" width="156" height="10" rx="5"/>
      ${missing ? '' : `<rect class="${r.worst ? 'contrast' : ''}" x="${x + 14}" y="${y + 86}" width="${Math.max(3, 156 * r.level)}" height="10" rx="5"/>`}
      ${oee ? `<line class="grid-target" x1="${targetX}" y1="${y + 81}" x2="${targetX}" y2="${y + 101}"/>` : ''}
      ${oee ? tick(targetX, y + 76, 'Target 85%', 'end') : ''}
      ${tick(x + 14, y + 114, '0', 'start')}${tick(x + 170, y + 114, oee ? '100%' : String(peak), 'end')}
      ${r.worst ? text(x + 170, y + 26, 'Review', 'end') : ''}`, r.worst ? 'worst' : '');
  }).join('') + badge, height, 'grid');
}

// Capacity bars: occupied, usable spare and blocked beds against staffed beds, so the denominator is visible.
function bedStack(rows, selected) {
  const scale = Math.max(1, ...rows.map(r => r.staffed ?? 0));
  const top = 36;
  const step = Math.min(72, 300 / rows.length);
  const w = 314 / scale;
  const bottom = top + step * rows.length;
  const rowY = i => top + step * (i + .5);
  const grid = [0, 1, 2, 3, 4].map(k => {
    const beds = Math.round(scale * k / 4);
    return gridLine(150 + w * beds, top - 6, 150 + w * beds, bottom) + tick(150 + w * beds, bottom + 16, beds);
  }).join('');
  const key = [['Occupied', 'beds-swatch-used'], ['Blocked', 'beds-swatch-blocked'], ['Spare = track', 'beds-swatch-spare']]
    .map(([label, cls], k) => `<rect class="beds-swatch ${cls}" x="${150 + k * 144}" y="${bottom + 30}" width="14" height="14" rx="3"/>${tick(150 + k * 144 + 20, bottom + 42, label, 'start')}`).join('');
  const sel = pickIndex(rows, selected);
  const badge = sel < 0 ? '' : callout(rows[sel].value === null ? 306 : 150 + rows[sel].used * w, rowY(sel) - 16, markLabel(rows[sel]));
  return svg(grid + rows.map((r, i) => {
    const y = rowY(i);
    if (r.value === null) {
      return group(i, selected, `${text(12, y + 5, r.name, 'start')}<rect class="tile missing" x="150" y="${y - 14}" width="314" height="28" rx="6"/>${text(307, y + 5, 'Missing')}`);
    }
    const usable = r.staffed - r.blocked;
    return group(i, selected, `${text(12, y + 5, r.name, 'start')}
      <rect class="track" x="150" y="${y - 14}" width="${r.staffed * w}" height="28" rx="6"/>
      <rect x="150" y="${y - 14}" width="${Math.max(2, r.used * w)}" height="28" rx="6"/>
      <rect class="contrast" x="${150 + usable * w}" y="${y - 14}" width="${Math.max(0, r.blocked * w)}" height="28" rx="6"/>
      <text class="occupancy-readout" x="${r1(150 + r.staffed * w + 6)}" y="${y + 5}" text-anchor="start">${esc(r.display)}</text>`);
  }).join('') + `<g class="legend">${key}</g>` + badge, bottom + 56, 'beds');
}

// Bitemporal notice cards: state, offer capacity meter and window ticks. Conflicts get a second inner border.
function chips(rows, selected) {
  const peak = Math.max(1, ...rows.map(r => r.value ?? 0));
  const at = i => [12 + (i % 2) * 292, 12 + Math.floor(i / 2) * 124];
  const height = Math.ceil(rows.length / 2) * 124 + 12;
  const sel = pickIndex(rows, selected);
  const badge = sel < 0 ? '' : callout(at(sel)[0] + 196, at(sel)[1], `${rows[sel].state} · ${rows[sel].value} offers`, 'on');
  return svg(`<rect class="chart-grid" x="6" y="6" width="588" height="${height - 12}" rx="14"/>` + rows.map((r, i) => {
    const [x, y] = at(i);
    const conflict = r.state === 'Conflicting';
    return group(i, selected, `<rect class="tile ${r.state === 'Unknown' ? 'missing' : conflict ? 'conflict' : ''}" x="${x}" y="${y}" width="280" height="112" rx="12"/>
      ${conflict ? `<rect class="conflict-border" x="${x + 5}" y="${y + 5}" width="270" height="102" rx="8"/>` : ''}
      ${text(x + 16, y + 28, r.name, 'start')}${text(x + 16, y + 50, r.state, 'start')}${text(x + 16, y + 70, `${r.value} offers`, 'start')}
      <rect class="track chip-meter-track" x="${x + 16}" y="${y + 80}" width="248" height="6" rx="3"/>
      <rect class="chip-meter" x="${x + 16}" y="${y + 80}" width="${Math.max(0, 248 * (r.value ?? 0) / peak)}" height="6" rx="3"/>
      ${tick(x + 16, y + 102, '0', 'start')}${tick(x + 264, y + 102, `${peak} offers`, 'end')}`);
  }).join('') + badge, height, 'chips');
}

const charts = { bridge, trend, floor: floorPlan, globe, grid: statusGrid, beds: bedStack, chips };

export function renderChart(data, selected, rotation = 0) {
  const chart = charts[data.chart];
  if (chart) return chart(data.rows, selected, rotation, data.floor, data);
  return data.chart === 'diverge' ? diverge(data, selected) : bars(data, selected);
}

// Secondary panel beneath the main chart. Returns '' when a scenario has nothing to add.
export function renderInsight(extra, selected) {
  if (!extra) return '';
  if (!extra.rows?.length) return `<p class="note">${esc(extra.note ?? 'No breakdown available.')}</p>`;
  return `<h3>${esc(extra.title)}</h3>${renderChart(extra, selected)}`;
}
