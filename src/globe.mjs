// Orthographic 3D corridor globe and antimeridian-safe equirectangular flat corridor map.
// Pure repository geometry (Node built-ins + SVG DOM / markup helpers, zero external dependencies).

import { placeLabelsGreedy } from './label-layout.mjs';

const RAD = Math.PI / 180;
const r1 = n => Math.round(n * 10) / 10;

// Hand-authored low-poly continent silhouettes [lng, lat] owned by this repository.
export const LAND_POLYS = [
  // North America
  [[-166, 64], [-140, 70], [-110, 72], [-82, 68], [-62, 52], [-74, 40], [-81, 25], [-96, 19], [-84, 9], [-105, 19], [-118, 33], [-125, 48], [-148, 60]],
  // Greenland
  [[-54, 60], [-42, 60], [-20, 70], [-24, 81], [-52, 81], [-62, 74]],
  // South America
  [[-80, 10], [-62, 11], [-35, -6], [-39, -18], [-53, -34], [-67, -54], [-74, -48], [-71, -30], [-77, -12], [-81, -4]],
  // Europe
  [[-9, 37], [4, 37], [15, 38], [28, 41], [42, 46], [56, 60], [42, 68], [26, 71], [10, 63], [5, 52], [-5, 48], [-9, 43]],
  // Great Britain & Ireland
  [[-6, 50], [2, 51], [-2, 58], [-7, 57]],
  // Africa
  [[-17, 15], [-6, 35], [11, 37], [32, 31], [43, 12], [51, 11], [41, -3], [35, -24], [20, -35], [14, -22], [9, 4], [-8, 5]],
  // Madagascar
  [[44, -25], [47, -25], [50, -13], [47, -15]],
  // Asia
  [[28, 41], [44, 36], [36, 26], [55, 22], [68, 24], [77, 8], [88, 22], [102, 13], [106, 2], [118, 22], [128, 38], [142, 52], [170, 64], [178, 68], [135, 72], [95, 74], [62, 68], [56, 60], [42, 46]],
  // Japan
  [[130, 31], [136, 34], [141, 41], [144, 44], [139, 39], [131, 34]],
  // Maritime SE Asia
  [[98, 5], [105, -6], [118, -8], [126, -6], [120, 4], [108, 2]],
  // Australia
  [[114, -22], [129, -12], [142, -11], [153, -27], [147, -39], [132, -33], [115, -34]],
  // New Zealand
  [[167, -46], [175, -41], [178, -37], [172, -43]],
];

export const PORT_COORDS = {
  Rotterdam: [4, 52],
  Singapore: [104, 1],
  Dubai: [55, 25],
  Durban: [31, -30],
  Santos: [-46, -24],
  Lagos: [3, 6],
};

function toVec([lng, lat]) {
  const phi = lat * RAD;
  const lam = lng * RAD;
  return [Math.cos(phi) * Math.cos(lam), Math.cos(phi) * Math.sin(lam), Math.sin(phi)];
}

function vecToLngLat([vx, vy, vz]) {
  const hyp = Math.hypot(vx, vy) || 1e-9;
  return [Math.atan2(vy, vx) / RAD, Math.atan2(vz, hyp) / RAD];
}

export function greatCirclePoints(fromLngLat, toLngLat, steps = 40) {
  const vA = toVec(fromLngLat);
  const vB = toVec(toLngLat);
  const dot = Math.max(-1, Math.min(1, vA[0] * vB[0] + vA[1] * vB[1] + vA[2] * vB[2]));
  const omega = Math.acos(dot);
  const sinO = Math.sin(omega);
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const kA = omega < 1e-4 ? 1 - t : Math.sin((1 - t) * omega) / sinO;
    const kB = omega < 1e-4 ? t : Math.sin(t * omega) / sinO;
    pts.push(vecToLngLat([
      vA[0] * kA + vB[0] * kB,
      vA[1] * kA + vB[1] * kB,
      vA[2] * kA + vB[2] * kB,
    ]));
  }
  return pts;
}

// Splits a [lng, lat][] polyline whenever consecutive points cross the +-180 antimeridian,
// so Pacific routes never draw horizontal lines across Europe and Africa on a flat map.
export function splitAntimeridianArc(points) {
  if (!Array.isArray(points) || points.length === 0) return [];
  const segments = [];
  let cur = [[r1(points[0][0]), r1(points[0][1])]];
  for (let i = 1; i < points.length; i += 1) {
    const [lng1, lat1] = points[i - 1];
    const [lng2, lat2] = points[i];
    const diff = lng2 - lng1;
    if (Math.abs(diff) > 180) {
      if (lng1 >= 0 && lng2 < 0) {
        const span = (180 - lng1) + (lng2 + 180) || 1e-6;
        const t = (180 - lng1) / span;
        const latCross = r1(lat1 + t * (lat2 - lat1));
        cur.push([180, latCross]);
        segments.push(cur);
        cur = [[-180, latCross], [r1(lng2), r1(lat2)]];
      } else {
        const span = (lng1 + 180) + (180 - lng2) || 1e-6;
        const t = (lng1 + 180) / span;
        const latCross = r1(lat1 + t * (lat2 - lat1));
        cur.push([-180, latCross]);
        segments.push(cur);
        cur = [[180, latCross], [r1(lng2), r1(lat2)]];
      }
    } else {
      cur.push([r1(lng2), r1(lat2)]);
    }
  }
  if (cur.length > 0) segments.push(cur);
  return segments.filter(seg => seg.length >= 2);
}

export function computeHubVolumes(corridors) {
  const map = new Map();
  const bump = (name, coords) => {
    if (!name || !coords) return;
    const prev = map.get(name);
    if (prev) prev.count += 1;
    else map.set(name, { name, coords, count: 1 });
  };
  for (const c of corridors) {
    bump(c.origin, c.from);
    bump(c.destination, c.to);
  }
  for (const entry of map.values()) {
    entry.radius = r1(4.2 + entry.count * 1.4);
  }
  return map;
}

export function createOrthographicProjector(camera = {}, cx = 440, cy = 236, baseR = 172) {
  const yaw = Number(camera?.yaw) || 0;
  const pitch = Math.max(-80, Math.min(80, Number(camera?.pitch ?? 16) || 0));
  const zoom = Math.max(0.75, Math.min(2.2, Number(camera?.zoom) || 1));
  const R = r1(baseR * zoom);
  const lon0 = (26 - yaw) * RAD;
  const phi0 = pitch * RAD;
  const sinP0 = Math.sin(phi0);
  const cosP0 = Math.cos(phi0);
  return {
    cx,
    cy,
    R,
    yaw,
    pitch,
    zoom,
    project(lng, lat, alt = 1) {
      const phi = lat * RAD;
      const dlon = lng * RAD - lon0;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const sinL = Math.sin(dlon);
      const cosL = Math.cos(dlon);
      const x3 = cosP * sinL * alt;
      const y3 = (cosP0 * sinP - sinP0 * cosP * cosL) * alt;
      const z3 = sinP0 * sinP + cosP0 * cosP * cosL;
      return [r1(cx + R * x3), r1(cy - R * y3), z3];
    },
  };
}

// Builds an interactive orthographic 3D globe group via DOM helpers (zero innerHTML, zero inline styles).
export function buildOrthographicGlobeDom({
  makeSvg,
  corridors,
  selectedId,
  camera,
  uid = 'tw-globe',
  onSelectCorridor,
  reduced = false,
}) {
  const proj = createOrthographicProjector(camera, 440, 236, 168);
  const { cx, cy, R, project } = proj;
  const root = makeSvg('g', {
    class: 'tw-globe-group',
    'data-globe-stage': 'orthographic',
  });

  const defs = makeSvg('defs');
  const clipId = `${uid}-clip`;
  const gradId = `${uid}-limb`;
  const clip = makeSvg('clipPath', { id: clipId });
  clip.append(makeSvg('circle', { cx: String(cx), cy: String(cy), r: String(R) }));
  const grad = makeSvg('radialGradient', { id: gradId, cx: '0.46', cy: '0.42', r: '0.56' });
  grad.append(
    makeSvg('stop', { class: 'tw-globe-stop-inner', offset: '0%' }),
    makeSvg('stop', { class: 'tw-globe-stop-mid', offset: '72%' }),
    makeSvg('stop', { class: 'tw-globe-stop-outer', offset: '100%' }),
  );
  defs.append(clip, grad);
  root.append(defs);

  // Sphere shadow & ocean disk
  root.append(
    makeSvg('ellipse', { class: 'tw-globe-shadow', cx: String(cx), cy: String(r1(cy + R + 16)), rx: String(r1(R * 0.72)), ry: '12' }),
    makeSvg('circle', { class: 'tw-globe-ocean', cx: String(cx), cy: String(cy), r: String(R), fill: `url(#${gradId})` }),
  );

  const clipped = makeSvg('g', { 'clip-path': `url(#${clipId})` });

  // Continents
  for (const ring of LAND_POLYS) {
    const pts3 = ring.map(([lng, lat]) => project(lng, lat, 1));
    if (!pts3.some(p => p[2] > 0.02)) continue;
    const clamped = pts3.map(([sx, sy, z]) => {
      if (z >= 0) return [sx, sy];
      const dx = sx - cx;
      const dy = sy - cy;
      const len = Math.hypot(dx, dy) || 1;
      return [r1(cx + (dx / len) * R), r1(cy + (dy / len) * R)];
    });
    clipped.append(makeSvg('path', {
      class: 'globe-land tw-globe-land',
      d: `M${clamped.map(p => `${p[0]},${p[1]}`).join('L')}Z`,
    }));
  }

  // Spherical graticule (30 deg parallels and meridians + equator)
  const addGraticule = (samples, cls) => {
    let run = [];
    const flush = () => {
      if (run.length > 1) clipped.append(makeSvg('polyline', { class: cls, points: run.join(' ') }));
      run = [];
    };
    for (const p of samples) {
      if (p[2] >= 0) run.push(`${p[0]},${p[1]}`);
      else flush();
    }
    flush();
  };
  for (let lat = -60; lat <= 60; lat += 30) {
    const samples = [];
    for (let lng = -180; lng <= 180; lng += 8) samples.push(project(lng, lat, 1));
    addGraticule(samples, lat === 0 ? 'tw-globe-eq' : 'tw-globe-grid');
  }
  for (let lng = -180; lng < 180; lng += 30) {
    const samples = [];
    for (let lat = -80; lat <= 80; lat += 6) samples.push(project(lng, lat, 1));
    addGraticule(samples, 'tw-globe-grid');
  }
  root.append(clipped);
  root.append(makeSvg('circle', { class: 'tw-globe-rim', cx: String(cx), cy: String(cy), r: String(R) }));

  // Geodesic shipping corridors
  const arcsLayer = makeSvg('g', { class: 'tw-globe-arcs' });
  let selectedMid = null;
  for (const c of corridors) {
    const pts = greatCirclePoints(c.from, c.to, 44);
    let dArc = '';
    let pen = false;
    let shipPt = null;
    const shipStep = Math.max(0, Math.min(pts.length - 1, Math.round((c.progress ?? 0.5) * (pts.length - 1))));
    pts.forEach(([lng, lat], idx) => {
      const t = idx / (pts.length - 1);
      const [, , zSurf] = project(lng, lat, 1);
      const lift = 1 + 0.055 * Math.max(0, zSurf) * Math.sin(Math.PI * t);
      const [sx, sy, z] = project(lng, lat, lift);
      if (z >= -0.02) {
        dArc += `${pen ? 'L' : 'M'}${sx},${sy}`;
        pen = true;
        if (idx === shipStep && z >= 0) shipPt = [sx, sy];
        if (c.id === selectedId && idx === Math.floor(pts.length / 2) && z >= 0) selectedMid = [sx, sy];
      } else {
        pen = false;
      }
    });

    if (!dArc.includes('L')) continue;
    const isSel = c.id === selectedId;
    const g = makeSvg('g', {
      class: `tw-corridor-group${isSel ? ' is-selected' : ''}`,
      'data-node-id': c.id,
      'data-corridor-select': c.id,
      role: 'button',
      tabindex: '0',
      'aria-label': c.label,
    });
    g.append(makeSvg('path', { class: 'tw-corridor-hit', d: dArc }));
    const arcCls = [
      'tw-globe-arc',
      c.missing ? 'globe-arc-unknown' : c.late ? 'is-late' : 'is-ok',
      !c.missing && !reduced ? 'is-flowing' : '',
      isSel ? 'is-selected' : '',
    ].filter(Boolean).join(' ');
    g.append(makeSvg('path', {
      class: arcCls,
      'data-shipment-arc': c.id,
      d: dArc,
    }));
    if (shipPt && !c.missing) {
      g.append(makeSvg('circle', {
        class: `tw-globe-vessel${c.late ? ' is-late' : ''}${isSel ? ' is-selected' : ''}`,
        cx: String(shipPt[0]),
        cy: String(shipPt[1]),
        r: isSel ? '5.2' : '3.8',
      }));
    }
    if (typeof onSelectCorridor === 'function') {
      g.addEventListener('click', ev => {
        ev.stopPropagation?.();
        onSelectCorridor(c.id);
      });
    }
    arcsLayer.append(g);
  }
  root.append(arcsLayer);

  // Volume-sized hub markers + collision-avoidant labels
  const hubs = computeHubVolumes(corridors);
  const hubsLayer = makeSvg('g', { class: 'tw-globe-hubs' });
  const labelRequests = [];
  const activeCorridor = corridors.find(c => c.id === selectedId) ?? corridors[0];

  for (const hub of hubs.values()) {
    const [px, py, pz] = project(hub.coords[0], hub.coords[1], 1);
    if (pz < 0.04) continue;
    const isEndpoint = activeCorridor && (activeCorridor.origin === hub.name || activeCorridor.destination === hub.name);
    const destUnknown = corridors.some(c => c.destination === hub.name && c.missing);
    hubsLayer.append(
      makeSvg('circle', {
        class: `tw-globe-hub-halo${isEndpoint ? ' is-active' : ''}`,
        cx: String(px),
        cy: String(py),
        r: String(r1(hub.radius + 4.5)),
      }),
      makeSvg('circle', {
        class: `tw-globe-hub${destUnknown ? ' globe-port-open' : ''}${isEndpoint ? ' is-active' : ''}`,
        'data-hub-name': hub.name,
        'data-hub-volume': String(hub.count),
        cx: String(px),
        cy: String(py),
        r: String(hub.radius),
      }),
    );
    const labelText = `${hub.name} (${hub.count})`;
    const estW = Math.round(labelText.length * 6.8 + 10);
    labelRequests.push({
      id: `hub-${hub.name}`,
      text: labelText,
      cls: `tw-globe-label${isEndpoint ? ' is-active' : ''}`,
      x: px >= cx ? px + hub.radius + 6 : px - hub.radius - 6 - estW,
      y: py - 8,
      width: estW,
      height: 16,
      anchorX: px,
      anchorY: py,
    });
  }

  if (activeCorridor && selectedMid) {
    const calloutText = `${activeCorridor.id} · ${activeCorridor.badge}`;
    const estW = Math.round(calloutText.length * 7 + 16);
    labelRequests.push({
      id: 'active-corridor',
      text: calloutText,
      cls: 'tw-globe-label is-callout',
      x: selectedMid[0] - estW / 2,
      y: selectedMid[1] - 24,
      width: estW,
      height: 18,
      anchorX: selectedMid[0],
      anchorY: selectedMid[1],
    });
  }

  const placed = placeLabelsGreedy(
    labelRequests,
    { x: 24, y: 58, width: 832, height: 366 },
    { gap: 6, pad: 4, maxPasses: 40 },
  );
  placed.forEach((box, idx) => {
    const req = labelRequests[idx];
    hubsLayer.append(makeSvg('text', {
      class: req.cls,
      x: String(r1(box.x + 4)),
      y: String(r1(box.y + 12)),
    }, req.text));
  });
  root.append(hubsLayer);
  return root;
}

// Builds the linked flat equirectangular corridor map strip (antimeridian-safe, clickable, collision-free).
export function buildEquirectangularMapDom({
  makeSvg,
  corridors,
  selectedId,
  onSelectCorridor,
  reduced = false,
}) {
  const W = 540;
  const H = 196;
  const padL = 16;
  const padR = 16;
  const padT = 26;
  const padB = 14;
  const mapW = W - padL - padR;
  const mapH = H - padT - padB;
  const latMin = -62;
  const latMax = 76;

  const projFlat = (lng, lat) => [
    r1(padL + ((lng + 180) / 360) * mapW),
    r1(padT + ((latMax - Math.max(latMin, Math.min(latMax, lat))) / (latMax - latMin)) * mapH),
  ];

  const svg = makeSvg('svg', {
    class: 'tw-flatmap-svg',
    viewBox: `0 0 ${W} ${H}`,
    'data-corridor-map': 'equirectangular',
    role: 'img',
    'aria-label': 'Linked flat equirectangular sea corridor map with antimeridian split',
  });

  svg.append(
    makeSvg('rect', { class: 'tw-flatmap-bg', x: String(padL), y: String(padT), width: String(mapW), height: String(mapH), rx: '6' }),
    makeSvg('text', { class: 'tw-sheet-meta', x: String(padL), y: '18' }, 'LINKED FLAT CORRIDOR STRIP · ANTIMERIDIAN SAFE'),
  );

  // 30-degree graticule
  const grid = makeSvg('g', { class: 'tw-flatmap-grid' });
  for (let lng = -150; lng <= 150; lng += 30) {
    const [x] = projFlat(lng, 0);
    grid.append(makeSvg('line', { class: 'tw-globe-grid', x1: String(x), y1: String(padT), x2: String(x), y2: String(padT + mapH) }));
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = projFlat(0, lat);
    grid.append(makeSvg('line', {
      class: lat === 0 ? 'tw-globe-eq' : 'tw-globe-grid',
      x1: String(padL),
      y1: String(y),
      x2: String(padL + mapW),
      y2: String(y),
    }));
  }
  svg.append(grid);

  // Land silhouettes
  const land = makeSvg('g', { class: 'tw-flatmap-land' });
  for (const ring of LAND_POLYS) {
    const pts = ring.map(([lng, lat]) => projFlat(lng, lat));
    land.append(makeSvg('path', {
      class: 'globe-land tw-globe-land',
      d: `M${pts.map(p => `${p[0]},${p[1]}`).join('L')}Z`,
    }));
  }
  svg.append(land);

  // Antimeridian-split geodesic corridors
  const arcs = makeSvg('g', { class: 'tw-flatmap-arcs' });
  for (const c of corridors) {
    const segments = splitAntimeridianArc(greatCirclePoints(c.from, c.to, 44));
    const isSel = c.id === selectedId;
    const g = makeSvg('g', {
      class: `tw-flat-corridor${isSel ? ' is-selected' : ''}`,
      'data-corridor-select': c.id,
      role: 'button',
      tabindex: '0',
      'aria-label': `${c.id} ${c.origin} to ${c.destination}`,
    });
    const dPath = segments.map(seg => {
      const pts = seg.map(([lng, lat]) => projFlat(lng, lat));
      return `M${pts.map(p => `${p[0]},${p[1]}`).join('L')}`;
    }).join(' ');
    g.append(makeSvg('path', { class: 'tw-corridor-hit', d: dPath }));
    const arcCls = [
      'tw-globe-arc',
      c.missing ? 'globe-arc-unknown' : c.late ? 'is-late' : 'is-ok',
      !c.missing && !reduced ? 'is-flowing' : '',
      isSel ? 'is-selected' : '',
    ].filter(Boolean).join(' ');
    g.append(makeSvg('path', {
      class: arcCls,
      'data-shipment-arc': c.id,
      d: dPath,
    }));
    if (typeof onSelectCorridor === 'function') {
      g.addEventListener('click', () => onSelectCorridor(c.id));
      g.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault?.();
          onSelectCorridor(c.id);
        }
      });
    }
    arcs.append(g);
  }
  svg.append(arcs);

  // Volume-sized hubs + collision-free labels
  const hubs = computeHubVolumes(corridors);
  const hubsG = makeSvg('g', { class: 'tw-flatmap-hubs' });
  const activeCorridor = corridors.find(c => c.id === selectedId) ?? corridors[0];
  const labelReqs = [];
  for (const hub of hubs.values()) {
    const [px, py] = projFlat(hub.coords[0], hub.coords[1]);
    const isEndpoint = activeCorridor && (activeCorridor.origin === hub.name || activeCorridor.destination === hub.name);
    const destUnknown = corridors.some(c => c.destination === hub.name && c.missing);
    const flatR = r1(Math.max(4, hub.radius * 0.85));
    hubsG.append(makeSvg('circle', {
      class: `tw-globe-hub${destUnknown ? ' globe-port-open' : ''}${isEndpoint ? ' is-active' : ''}`,
      'data-flat-hub': hub.name,
      cx: String(px),
      cy: String(py),
      r: String(flatR),
    }));
    const text = hub.name;
    const estW = Math.round(text.length * 6.8 + 8);
    labelReqs.push({
      id: `flat-${hub.name}`,
      text,
      cls: `tw-globe-label${isEndpoint ? ' is-active' : ''}`,
      x: px + flatR + 5,
      y: py - 7,
      width: estW,
      height: 15,
      anchorX: px,
      anchorY: py,
    });
  }
  const placed = placeLabelsGreedy(
    labelReqs,
    { x: padL + 6, y: padT + 4, width: mapW - 12, height: mapH - 8 },
    { gap: 6, pad: 3, maxPasses: 40 },
  );
  placed.forEach((box, idx) => {
    const req = labelReqs[idx];
    hubsG.append(makeSvg('text', {
      class: req.cls,
      x: String(r1(box.x + 2)),
      y: String(r1(box.y + 11)),
    }, req.text));
  });
  svg.append(hubsG);
  return svg;
}
