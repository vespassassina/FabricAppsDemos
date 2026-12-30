// Interactive SVG ontology graph (D75b). Pure, deterministic builder plus a DOM mount.
// Geometry is SVG attributes only and highlight is class-only, so strict style-src CSP stays clean.

import { makeEl, makeSvg } from './twin-stage.mjs';
import { stagePromptCard } from './cad3d.mjs';
import { estimateTextBox, boxToTextPoint, boxesOverlap, placeLabelsGreedy } from './label-layout.mjs';

export const MAX_ONTOLOGY_NODES = 40;
export const MAX_ONTOLOGY_EDGES = 80;
const VIEW_W = 640;
const VIEW_MIN_H = 400;
// 4 columns of 136 units, 22 units between them and 15 units of margin fill the 640 view exactly.
const NODE_W = 136;
const NODE_H = 44;
const SLOT = 52;
const TOP = 40;
const MARGIN_X = 15;
const MAX_LABEL = 10;
const GLYPH_PAD = 26;
const PRED_FONT = 22;

const ent = (type, key, label = String(key), unknown = false) => ({ type, key: String(key), label: String(label), unknown });
const tri = (a, predicate, b) => ({ a, predicate, b });
const silent = v => v === null || v === undefined;

// One entry per ontology experience: column order of entity types and how a snapshot row becomes typed triples.
// An entity is Unknown when its own evidence is missing, quarantined or not yet labelled; never a zero.
const SPECS = {
  '03': { types: ['Line', 'Event', 'Kind'], rows: r => [
    tri(ent('Line', r.Line), 'records', ent('Event', r.Event)),
    tri(ent('Event', r.Event), 'classified as', ent('Kind', r.Kind)),
  ] },
  '05': { types: ['Origin port', 'Shipment', 'Destination'], rows: r => {
    const unknown = silent(r.EstimateHours);
    return [
      tri(ent('Origin port', r.Origin), 'ships', ent('Shipment', r.Shipment, r.Shipment, unknown)),
      tri(ent('Shipment', r.Shipment, r.Shipment, unknown), 'bound for', ent('Destination', r.Destination)),
    ];
  } },
  '07': { types: ['Model version', 'Grade cohort'], rows: r => [
    tri(ent('Model version', r.Version, r.Version, r.Due > 0 && r.Labels / r.Due < 0.8), 'serves', ent('Grade cohort', r.Grade)),
  ] },
  '08': { types: ['Depot', 'Vehicle', 'State'], rows: r => {
    const stale = r.State === 'Stale';
    return [
      tri(ent('Depot', r.Depot), 'houses', ent('Vehicle', r.Vehicle, r.Vehicle, stale)),
      tri(ent('Vehicle', r.Vehicle, r.Vehicle, stale), 'reported as', ent('State', r.State, r.State, stale)),
    ];
  } },
  '09': { types: ['Floor', 'Room', 'Meter'], rows: r => {
    const unknown = r.Occupancy === 'Unknown';
    return [
      tri(ent('Floor', r.Floor, `Floor ${r.Floor}`), 'contains', ent('Room', r.Room, r.Room, unknown)),
      tri(ent('Room', r.Room, r.Room, unknown), 'metered by', ent('Meter', r.Meter)),
    ];
  } },
  '11': { types: ['Item', 'Day'], rows: r => [
    tri(ent('Item', r.Item), r.Scheduled > 0 ? 'receives on' : 'consumed on', ent('Day', r.Day, `Day ${r.Day}`)),
  ] },
  '13': { types: ['Cut', 'Service', 'Status'], rows: r => {
    const unknown = r.Status === 'Unknown';
    return [
      tri(ent('Cut', r.Cut, `${r.Cut} cut`), 'lists', ent('Service', r.Service, r.Service, unknown)),
      tri(ent('Service', r.Service, r.Service, unknown), 'asserts', ent('Status', r.Status, r.Status, unknown)),
    ];
  } },
  '16': { types: ['Bus', 'Feeder', 'Cut'], rows: r => {
    const unknown = silent(r.ActiveKW);
    return [
      tri(ent('Bus', r.Bus), 'energises', ent('Feeder', r.Feeder, r.Feeder, unknown)),
      tri(ent('Feeder', r.Feeder, r.Feeder, unknown), 'sampled at', ent('Cut', r.Cut, `${r.Cut} cut`)),
    ];
  } },
  '17': { types: ['Product', 'Lot', 'Leg'], rows: r => {
    const unknown = !r.CertValid;
    return [
      tri(ent('Product', r.Product), 'packed in', ent('Lot', r.Lot, r.Lot, unknown)),
      tri(ent('Lot', r.Lot, r.Lot, unknown), 'travels', ent('Leg', r.Leg, r.Leg, unknown)),
    ];
  } },
  '18': { types: ['Sector', 'Span', 'Window'], rows: r => {
    const unknown = silent(r.SinrDeciDB);
    return [
      tri(ent('Sector', r.Sector), 'uses', ent('Span', r.Span, r.Span, unknown)),
      tri(ent('Span', r.Span, r.Span, unknown), 'measured in', ent('Window', r.Window)),
    ];
  } },
  '19': { types: ['Clause', 'Occurrence', 'Layer'], rows: r => [
    tri(ent('Clause', r.Clause), 'covers', ent('Occurrence', r.Occurrence)),
    tri(ent('Occurrence', r.Occurrence), 'hits', ent('Layer', r.Layer, r.Layer, r.Status === 'Unknown')),
  ] },
  '20': { types: ['Stand', 'Turn', 'Task'], rows: r => {
    const unknown = silent(r.SlackMin);
    return [
      tri(ent('Stand', r.Stand), 'hosts', ent('Turn', r.Turn, r.Turn, unknown)),
      tri(ent('Turn', r.Turn, r.Turn, unknown), 'runs', ent('Task', r.Task, r.Task, unknown)),
    ];
  } },
  '21': { types: ['Style', 'Store', 'Move'], rows: r => {
    const unknown = silent(r.ExportableUnits) || r.AuditState === 'Unknown';
    return [
      tri(ent('Style', r.Style), 'stocked at', ent('Store', r.Store, r.Store, unknown)),
      tri(ent('Store', r.Store, r.Store, unknown), 'evaluated in', ent('Move', r.Move)),
    ];
  } },
  '22': { types: ['Region', 'Pod', 'Workload'], rows: r => {
    const unknown = silent(r.KvCachePct) || r.Status === 'Unknown';
    return [
      tri(ent('Region', r.Region), 'powers', ent('Pod', r.Pod, r.Pod, unknown)),
      tri(ent('Pod', r.Pod, r.Pod, unknown), 'serves', ent('Workload', r.Workload, r.Workload, unknown)),
    ];
  } },
};

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const natural = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true }) || byText(a, b);
const round1 = n => Math.round(n * 10) / 10;

function candidatesFromSpec(entry, facts, relGroups) {
  const spec = SPECS[entry.id];
  const nodes = new Map();
  const edges = new Map();
  const put = e => {
    const k = `${e.type}\u0001${e.key}`;
    const prev = nodes.get(k);
    if (prev) prev.unknown = prev.unknown || e.unknown;
    else nodes.set(k, { type: e.type, key: e.key, label: e.label, unknown: e.unknown, col: spec ? Math.max(0, spec.types.indexOf(e.type)) : e.col ?? 0 });
    return k;
  };
  const link = (a, predicate, b) => {
    const s = put(a);
    const t = put(b);
    edges.set(`${s}\u0001${predicate}\u0001${t}`, { s, t, predicate });
  };
  if (spec) {
    for (const row of facts) for (const x of spec.rows(row)) link(x.a, x.predicate, x.b);
  } else {
    // Generic fallback: each relationship group is one source entity relating to its target type.
    for (const g of relGroups) {
      const [type, ...rest] = String(g.source).split(' \u00b7 ');
      link({ ...ent(type, rest.join(' \u00b7 ') || g.source), col: 0 }, 'relates to', { ...ent(g.target, g.target), col: 1 });
    }
  }
  return { nodes: [...nodes.entries()], edges: [...edges.values()] };
}

function candidatesFromCustom(custom) {
  const nodes = custom.nodes.map(n => [n.id, { type: n.type ?? 'Entity', key: String(n.id), label: String(n.label ?? n.id), unknown: Boolean(n.unknown), col: n.col ?? 0 }]);
  const known = new Set(nodes.map(([k]) => k));
  const edges = custom.edges.filter(e => known.has(e.source) && known.has(e.target)).map(e => ({ s: e.source, t: e.target, predicate: String(e.predicate ?? 'relates to') }));
  return { nodes, edges };
}

// Builds a layered, capped graph. `custom` ({ nodes, edges }) bypasses the per-experience mapping for tests and callers.
export function buildOntologyGraph(entry, facts = [], relGroups = [], custom = null) {
  const cand = custom ? candidatesFromCustom(custom) : candidatesFromSpec(entry, facts, relGroups);
  // Node ids stay readable; only a key shared by two types gets its type prefix.
  const keyCount = new Map();
  for (const [, n] of cand.nodes) keyCount.set(n.key, (keyCount.get(n.key) ?? 0) + 1);
  const idOf = new Map(cand.nodes.map(([k, n]) => [k, keyCount.get(n.key) > 1 ? `${n.type}:${n.key}` : n.key]));

  let nodes = cand.nodes.map(([k, n]) => ({ id: idOf.get(k), type: n.type, label: n.label, col: n.col, unknown: n.unknown, degree: 0 }));
  let edges = cand.edges.map(e => ({ source: idOf.get(e.s), target: idOf.get(e.t), predicate: e.predicate }))
    .sort((a, b) => byText(a.source, b.source) || byText(a.predicate, b.predicate) || byText(a.target, b.target));
  const totalNodes = nodes.length;
  const totalEdges = edges.length;
  // Complete sorted list for the tabular edge view, kept before the visual cap.
  const labelOfId = new Map(nodes.map(n => [n.id, n.label]));
  const allEdges = edges.map(e => ({ source: e.source, target: e.target, predicate: e.predicate, sourceLabel: labelOfId.get(e.source), targetLabel: labelOfId.get(e.target) }));

  const degreeOf = (ns, es) => {
    const d = new Map(ns.map(n => [n.id, 0]));
    for (const e of es) { d.set(e.source, (d.get(e.source) ?? 0) + 1); d.set(e.target, (d.get(e.target) ?? 0) + 1); }
    return d;
  };
  let truncatedNodes = 0;
  if (nodes.length > MAX_ONTOLOGY_NODES) {
    const d = degreeOf(nodes, edges);
    nodes = nodes.slice().sort((a, b) => d.get(b.id) - d.get(a.id) || a.col - b.col || byText(a.id, b.id)).slice(0, MAX_ONTOLOGY_NODES);
    truncatedNodes = totalNodes - nodes.length;
  }
  const kept = new Set(nodes.map(n => n.id));
  edges = edges.filter(e => kept.has(e.source) && kept.has(e.target));
  let truncatedEdges = 0;
  if (edges.length > MAX_ONTOLOGY_EDGES) {
    truncatedEdges = edges.length - MAX_ONTOLOGY_EDGES;
    edges = edges.slice(0, MAX_ONTOLOGY_EDGES);
  }
  const degree = degreeOf(nodes, edges);
  nodes.forEach(n => { n.degree = degree.get(n.id); });

  // Compact used columns to 0..k-1, then lay out column centres and node boxes inside the 640-wide view.
  const usedCols = [...new Set(nodes.map(n => n.col))].sort((a, b) => a - b);
  const k = usedCols.length;
  const maxCol = Math.max(1, ...usedCols.map(c => nodes.filter(n => n.col === c).length));
  // Every row slot is 52 units so a node box stays at least 44 units tall in the tallest column.
  const viewH = Math.max(VIEW_MIN_H, 56 + maxCol * SLOT);
  const half = NODE_W / 2;
  const centres = k <= 1 ? [VIEW_W / 2] : Array.from({ length: k }, (_, i) => round1(MARGIN_X + half + (i * (VIEW_W - 2 * MARGIN_X - NODE_W)) / (k - 1)));
  const w = NODE_W;
  const headers = usedCols.map((c, i) => ({ col: i, x: centres[i], label: nodes.find(n => n.col === c)?.type ?? '' }));
  nodes.forEach(n => { n.col = usedCols.indexOf(n.col); });
  nodes.sort((a, b) => a.col - b.col || natural(a.label, b.label) || byText(a.id, b.id));
  for (let c = 0; c < k; c += 1) {
    const colNodes = nodes.filter(n => n.col === c);
    const start = TOP + ((viewH - 56) - SLOT * colNodes.length) / 2 + SLOT / 2;
    colNodes.forEach((n, i) => {
      n.x = centres[c];
      n.y = round1(start + i * SLOT);
      n.w = w;
      n.h = NODE_H;
      n.hitH = SLOT;
    });
  }
  const at = new Map(nodes.map(n => [n.id, n]));
  edges.forEach((e, i) => {
    const s = at.get(e.source);
    const t = at.get(e.target);
    e.id = `e${i}`;
    if (s.col === t.col) {
      const x = s.x + s.w / 2;
      e.d = `M${x} ${s.y} C${x + 44} ${s.y} ${x + 44} ${t.y} ${x} ${t.y}`;
    } else {
      const fwd = t.col > s.col;
      const sx = s.x + (fwd ? s.w / 2 : -s.w / 2);
      const tx = t.x + (fwd ? -t.w / 2 : t.w / 2);
      const dx = (tx - sx) / 2;
      e.d = `M${sx} ${s.y} C${round1(sx + dx)} ${s.y} ${round1(tx - dx)} ${t.y} ${tx} ${t.y}`;
    }
  });
  return { nodes, edges, allEdges, headers, labels: placePredicateLabels(nodes, edges, headers, at, viewH), totalNodes, totalEdges, truncatedNodes, truncatedEdges, viewBox: `0 0 ${VIEW_W} ${viewH}` };
}

// One predicate pill per (source column, target column, predicate) group, on its median edge midpoint.
// Pills that cannot be placed without touching a node or header are dropped; the edge table stays complete.
function placePredicateLabels(nodes, edges, headers, at, viewH) {
  const fontSize = PRED_FONT;
  const groups = new Map();
  for (const e of edges) {
    const s = at.get(e.source);
    const t = at.get(e.target);
    const key = `${s.col}\u0001${t.col}\u0001${e.predicate}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ e, s, t });
  }
  const items = [];
  const metas = [];
  for (const g of groups.values()) {
    const { e, s, t } = g[Math.floor((g.length - 1) / 2)];
    const sameCol = s.col === t.col;
    const mx = sameCol ? s.x + s.w / 2 + 33 : round1((s.x + t.x) / 2);
    const my = round1((s.y + t.y) / 2);
    const box = estimateTextBox(mx, my + 4, e.predicate, { fontSize, anchor: 'middle' });
    items.push({ ...box, anchorX: mx, anchorY: my, lockX: true, fixed: false });
    metas.push({ predicate: e.predicate, edgeIds: g.map(x => x.e.id), mx, my });
  }
  const obstacles = [
    ...headers.map(h => ({ ...estimateTextBox(h.x, 22, short(h.label), { fontSize, anchor: 'middle' }), fixed: true })),
    ...nodes.map(n => ({ x: n.x - n.w / 2, y: n.y - n.h / 2, width: n.w, height: n.h, fixed: true })),
  ];
  const placed = placeLabelsGreedy([...obstacles, ...items], { x: 0, y: 0, width: VIEW_W, height: viewH }, { gap: 8, pad: 4 }).slice(obstacles.length);
  const out = [];
  placed.forEach((box, i) => {
    if (obstacles.some(o => boxesOverlap(box, o)) || Math.hypot(box.x - items[i].x, box.y - items[i].y) > 28) return;
    if (out.some(o => boxesOverlap(box, o.box, 6))) return;
    const [x, y] = boxToTextPoint(box, { fontSize, anchor: 'middle' });
    out.push({ ...metas[i], x, y, box: { x: box.x, y: box.y, width: box.width, height: box.height } });
  });
  return out;
}

const short = text => (text.length > MAX_LABEL ? `${text.slice(0, MAX_LABEL - 1)}\u2026` : text);

function setClasses(el, base, extra) {
  el.setAttribute('class', [base, ...extra].filter(Boolean).join(' '));
}

export function mountOntologyGraph(container, { entry, facts = [], relGroups, connected = false, custom = null } = {}) {
  const groups = relGroups ?? [];
  const graph = buildOntologyGraph(entry, facts, groups, custom);
  const title = entry.name ?? entry.title ?? entry.id;
  const uid = `og-${entry.id}`;
  const at = new Map(graph.nodes.map(n => [n.id, n]));
  let selectedId = null;
  let lastInvoker = null;

  const section = makeEl('section', { class: 'og-section', 'data-ontology-section': entry.id, 'aria-label': `${title} ontology graph` });
  const head = makeEl('div', { class: 'og-head' });
  head.append(
    makeEl('h3', { class: 'og-title' }, `Ontology graph \u00b7 ${title}`),
    makeEl('span', { class: 'og-pill' }, `${graph.nodes.length} entities \u00b7 ${graph.edges.length} relationships`),
    makeEl('span', { class: 'og-pill og-legend' }, 'Hatched dashed outline: Unknown'),
  );
  if (graph.truncatedNodes > 0 || graph.truncatedEdges > 0) {
    head.append(makeEl('span', { class: 'og-truncated', 'data-ontology-truncated': 'true', role: 'status' },
      `Showing ${graph.nodes.length} of ${graph.totalNodes} entities and ${graph.edges.length} of ${graph.totalEdges} relationships, highest degree kept`));
  }
  section.append(head);

  const layout = makeEl('div', { class: 'og-layout' });
  const stage = makeEl('div', { class: 'og-stage' });
  const svg = makeSvg('svg', {
    class: 'og-svg', 'data-ontology-graph': entry.id, viewBox: graph.viewBox, role: 'group',
    'aria-label': `${title} ontology, ${graph.nodes.length} entities, ${graph.edges.length} relationships`,
  });
  const defs = makeSvg('defs');
  const marker = makeSvg('marker', { id: `${uid}-arrow`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
  marker.append(makeSvg('path', { d: 'M0 0 L10 5 L0 10 z', class: 'og-arrow' }));
  const markerAct = makeSvg('marker', { id: `${uid}-arrow-act`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
  markerAct.append(makeSvg('path', { d: 'M0 0 L10 5 L0 10 z', class: 'og-arrow-act' }));
  const hatch = makeSvg('pattern', { id: `og-hatch-${entry.id}`, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  hatch.append(makeSvg('line', { x1: 0, y1: 0, x2: 0, y2: 6, class: 'og-hatch-line' }));
  defs.append(marker, markerAct, hatch);
  svg.append(defs);
  graph.headers.forEach(h => svg.append(makeSvg('text', { x: h.x, y: 22, class: 'og-col-hdr', 'text-anchor': 'middle' }, short(h.label))));

  const edgeEls = new Map();
  for (const e of graph.edges) {
    const g = makeSvg('g', { class: 'og-edge', 'data-edge-id': e.id, 'data-edge-source': e.source, 'data-edge-target': e.target });
    g.append(makeSvg('path', { class: 'og-edge-path', d: e.d, fill: 'none', 'marker-end': `url(#${uid}-arrow)` }));
    edgeEls.set(e.id, g);
    svg.append(g);
  }
  const pillEls = graph.labels.map(l => {
    const t = makeSvg('text', { class: 'og-edge-label og-pred-pill', x: l.x, y: l.y, 'text-anchor': 'middle', 'data-pred-edges': l.edgeIds.join(' ') }, l.predicate);
    svg.append(t);
    return { el: t, edgeIds: l.edgeIds };
  });

  const nodeEls = new Map();
  const focusables = [];
  graph.nodes.forEach((n, idx) => {
    const g = makeSvg('g', {
      class: `og-node${n.unknown ? ' is-unknown' : ''}`, role: 'button', tabindex: idx === 0 ? '0' : '-1',
      'data-node-id': n.id, 'data-node-type': n.type, 'aria-pressed': 'false',
      'aria-label': `${n.type} ${n.label}${n.unknown ? ' (Unknown)' : ''}, degree ${n.degree}`,
    });
    const x = n.x - n.w / 2;
    g.append(
      makeSvg('rect', { class: 'og-node-hit', x, y: round1(n.y - n.hitH / 2), width: n.w, height: n.hitH }),
      makeSvg('rect', { class: 'og-node-box', x, y: round1(n.y - n.h / 2), width: n.w, height: n.h, rx: 6 }),
    );
    if (n.unknown) g.append(makeSvg('rect', { class: 'og-node-hatch', x, y: round1(n.y - n.h / 2), width: n.w, height: n.h, rx: 6, fill: `url(#og-hatch-${entry.id})` }));
    const gx = round1(x + 14);
    const glyph = n.col % 3 === 0 ? makeSvg('circle', { class: 'og-type-glyph', 'aria-hidden': 'true', cx: gx, cy: n.y, r: 5 })
      : n.col % 3 === 1 ? makeSvg('rect', { class: 'og-type-glyph', 'aria-hidden': 'true', x: gx - 5, y: n.y - 5, width: 10, height: 10, rx: 2 })
        : makeSvg('polygon', { class: 'og-type-glyph', 'aria-hidden': 'true', points: `${gx},${n.y - 6} ${gx + 6},${n.y} ${gx},${n.y + 6} ${gx - 6},${n.y}` });
    const tx = round1(x + GLYPH_PAD);
    // Every box is at least 44 units tall, so an Unknown node always gets two lines 21 units apart; IDs are never cut.
    const twoLine = n.unknown && !/\bunknown\b/i.test(n.label);
    g.append(
      glyph,
      makeSvg('text', { class: 'og-node-title', x: tx, y: round1(twoLine ? n.y - 10 : n.y + 7), 'text-anchor': 'start' }, short(n.label)),
    );
    if (twoLine) g.append(makeSvg('text', { class: 'og-node-meta', x: tx, y: round1(n.y + 17), 'text-anchor': 'start' }, 'Unknown'));
    nodeEls.set(n.id, g);
    focusables.push(g);
    svg.append(g);
  });
  stage.append(svg);

  // Touch alternative: 44 px entity buttons stand in for the scaled-down SVG nodes below 640 px.
  const pillBox = makeEl('div', { class: 'og-entity-pills', role: 'group', 'aria-label': `${title} entities` });
  const pillBtns = new Map();
  for (const n of graph.nodes) {
    const btn = makeEl('button', { type: 'button', class: `og-entity-pill${n.unknown ? ' is-unknown' : ''}`, 'data-entity-pill': n.id, 'aria-pressed': 'false' }, `${n.label}`);
    if (n.unknown) btn.append(makeEl('span', { class: 'og-unknown-chip' }, 'Unknown'));
    btn.addEventListener('click', () => selectNode(n.id));
    pillBtns.set(n.id, btn);
    pillBox.append(btn);
  }
  stage.append(pillBox);

  const inspector = makeEl('aside', { class: 'og-inspector', 'data-ontology-inspector': entry.id });
  const status = makeEl('p', { class: 'og-insp-status', role: 'status', 'aria-live': 'polite' }, 'No entity selected');
  const body = makeEl('div', { class: 'og-insp-body' });
  const promptSlot = makeEl('div', { class: 'og-prompt-slot' });
  inspector.append(status, body, promptSlot);
  layout.append(stage, inspector);
  section.append(layout);

  const incident = id => graph.edges.filter(e => e.source === id || e.target === id);

  function setRoving(id) {
    for (const [nid, el] of nodeEls) el.setAttribute('tabindex', nid === id ? '0' : '-1');
  }

  function stagePrompt(node) {
    const hops = incident(node.id).map(e => (e.source === node.id
      ? `${node.label} ${e.predicate} ${at.get(e.target).label}` : `${at.get(e.source).label} ${e.predicate} ${node.label}`));
    const prompt = `Using the ${title} ontology, explain the ${node.type} ${node.label} (${node.id})${node.unknown ? ', which is Unknown in the snapshot' : ''}. `
      + `Its one-hop relationships: ${hops.join('; ') || 'none'}. Cite the supporting rows and keep Unknown as Unknown.`;
    if (connected) {
      const iq = globalThis.document?.querySelector?.('#iq-question');
      if (iq) iq.value = prompt;
    }
    return prompt;
  }

  function renderInspector() {
    body.replaceChildren();
    const node = selectedId === null ? null : at.get(selectedId);
    if (!node) {
      status.textContent = 'No entity selected';
      body.append(
        makeEl('p', { class: 'og-empty' }, 'Select an entity to inspect its relationships.'),
        makeEl('p', { class: 'og-meta' }, `Ontology: ${title}`),
      );
      return;
    }
    const edges = incident(node.id);
    status.textContent = `Selected ${node.type} ${node.id} \u00b7 ${edges.length} relationships`;
    const top = makeEl('div', { class: 'og-insp-head' });
    top.append(makeEl('span', { class: 'og-type-chip' }, node.type), makeEl('code', { class: 'og-insp-id' }, node.id));
    if (node.unknown) top.append(makeEl('span', { class: 'og-unknown-chip' }, 'Unknown'));
    top.append(makeEl('span', { class: 'og-degree' }, `Degree: ${edges.length}`));
    const clearBtn = makeEl('button', { type: 'button', class: 'chip og-clear-btn', 'data-clear-ontology': '', 'aria-label': 'Clear selected entity' }, 'Clear');
    clearBtn.addEventListener('click', clearSelection);
    top.append(clearBtn);
    const list = makeEl('ul', { class: 'og-pred-list' });
    for (const e of edges) {
      const out = e.source === node.id;
      const other = at.get(out ? e.target : e.source);
      const li = makeEl('li');
      const btn = makeEl('button', { type: 'button', class: 'og-hop-btn', 'data-hop-target': other.id },
        out ? `${e.predicate} \u2192 ${other.label}` : `${other.label} \u2192 ${e.predicate}`);
      btn.addEventListener('click', () => { selectNode(other.id); nodeEls.get(other.id)?.focus?.(); });
      li.append(btn);
      list.append(li);
    }
    const stageBtn = makeEl('button', { type: 'button', class: 'btn-ghost og-stage-btn', 'data-stage-ontology-prompt': node.id }, 'Stage Ontology MCP prompt');
    stageBtn.addEventListener('click', () => stagePromptCard(promptSlot, stagePrompt(node), { slug: entry.slug, opener: stageBtn }));
    body.append(top, makeEl('h4', { class: 'og-insp-label' }, node.label), list, stageBtn);
  }

  function selectNode(id) {
    selectedId = id !== null && at.has(id) ? id : null;
    if (selectedId !== null) lastInvoker = nodeEls.get(selectedId);
    const inc = selectedId === null ? [] : incident(selectedId);
    const near = new Set(inc.flatMap(e => [e.source, e.target]));
    for (const n of graph.nodes) {
      const el = nodeEls.get(n.id);
      const state = selectedId === null ? [] : n.id === selectedId ? ['is-active'] : near.has(n.id) ? ['is-incident'] : ['is-dim'];
      setClasses(el, `og-node${n.unknown ? ' is-unknown' : ''}`, state);
      el.setAttribute('aria-pressed', String(n.id === selectedId));
      const pill = pillBtns.get(n.id);
      pill.setAttribute('aria-pressed', String(n.id === selectedId));
      setClasses(pill, `og-entity-pill${n.unknown ? ' is-unknown' : ''}`, n.id === selectedId ? ['is-picked'] : []);
    }
    for (const e of graph.edges) {
      const touches = selectedId !== null && (e.source === selectedId || e.target === selectedId);
      setClasses(edgeEls.get(e.id), 'og-edge', selectedId === null ? [] : [touches ? 'is-incident' : 'is-dim']);
      edgeEls.get(e.id).firstChild?.setAttribute('marker-end', `url(#${uid}-arrow${touches ? '-act' : ''})`);
    }
    for (const p of pillEls) {
      const touches = selectedId !== null && p.edgeIds.some(eid => { const e = graph.edges.find(x => x.id === eid); return e.source === selectedId || e.target === selectedId; });
      setClasses(p.el, 'og-edge-label og-pred-pill', selectedId === null ? [] : [touches ? 'is-incident' : 'is-dim']);
    }
    if (selectedId !== null) setRoving(selectedId);
    renderInspector();
  }

  function clearSelection() {
    const prev = selectedId;
    selectNode(null);
    (nodeEls.get(prev) ?? lastInvoker)?.focus?.();
  }

  inspector.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape' || selectedId === null || ev.target?.closest?.('[data-staged-prompt]')) return;
    ev.preventDefault?.();
    clearSelection();
  });

  const move = (from, key) => {
    const i = graph.nodes.findIndex(n => n.id === from.id);
    const next = j => graph.nodes[Math.max(0, Math.min(graph.nodes.length - 1, j))];
    if (key === 'Home') return graph.nodes[0];
    if (key === 'End') return graph.nodes.at(-1);
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      const col = graph.nodes.filter(n => n.col === from.col);
      const j = col.findIndex(n => n.id === from.id) + (key === 'ArrowDown' ? 1 : -1);
      return col[j] ?? next(i + (key === 'ArrowDown' ? 1 : -1));
    }
    const side = graph.nodes.filter(n => n.col === from.col + (key === 'ArrowRight' ? 1 : -1));
    if (!side.length) return next(i + (key === 'ArrowRight' ? 1 : -1));
    return side.reduce((best, n) => (Math.abs(n.y - from.y) < Math.abs(best.y - from.y) ? n : best));
  };

  graph.nodes.forEach(n => {
    const el = nodeEls.get(n.id);
    el.addEventListener('click', () => selectNode(n.id));
    el.addEventListener('keydown', ev => {
      const { key } = ev;
      if (key === 'Enter' || key === ' ') { ev.preventDefault?.(); selectNode(n.id); return; }
      if (key === 'Escape') { if (selectedId === null) return; ev.preventDefault?.(); selectNode(null); el.focus?.(); return; }
      if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) {
        ev.preventDefault?.();
        const target = move(n, key);
        setRoving(target.id);
        nodeEls.get(target.id).focus?.();
      }
    });
  });

  const details = makeEl('details', { class: 'og-edge-details' });
  details.append(makeEl('summary', {}, `Edge list (${graph.totalEdges} relationships)`));
  const table = makeEl('table', { class: 'og-edge-table' });
  const headRow = makeEl('tr');
  for (const h of ['Source', 'Predicate', 'Target']) headRow.append(makeEl('th', { scope: 'col' }, h));
  const thead = makeEl('thead');
  thead.append(headRow);
  const tbody = makeEl('tbody');
  for (const e of graph.allEdges) {
    const row = makeEl('tr');
    row.append(makeEl('td', {}, e.sourceLabel), makeEl('td', {}, e.predicate), makeEl('td', {}, e.targetLabel));
    tbody.append(row);
  }
  table.append(thead, tbody);
  details.append(table);
  section.append(details);

  renderInspector();
  container.append(section);
  return { graph, select: selectNode, section };
}
