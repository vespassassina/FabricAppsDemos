// D75 Track B: seven signature companion desks and the interactive ontology graph.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { catalogue } from '../src/catalogue.mjs';
import samples from '../src/sample-data.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import { mountStudio, relationships } from '../src/studio.mjs';
import { buildOntologyGraph, mountOntologyGraph, MAX_ONTOLOGY_NODES, MAX_ONTOLOGY_EDGES } from '../src/ontology-graph.mjs';
import { withDom, FakeEvent, styleLog } from './dom-shim.mjs';

const recordsFor = id => {
  const { fields, rows } = samples[id] ?? { fields: [], rows: [] };
  return rows.map(row => Object.fromEntries(fields.map((f, i) => [f.name, row[i]])));
};
const DASH = '\u2014';
const ONTOLOGY_IDS = catalogue.filter(e => e.ontology).map(e => e.id);
const entryOf = id => catalogue.find(e => e.id === id);
const TW_IDS = ['01', '02', '03', '05', '06', '07', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20'];

function mountTwin(doc, id) {
  const root = doc.createElement('section');
  doc.body.appendChild(root);
  const dispose = mountSystemTwin(root, id, recordsFor(id));
  return { root, dispose };
}
const key = (el, k) => el.dispatchEvent(new FakeEvent('keydown', { key: k, bubbles: true }));
const press = (root, selector) => {
  const el = root.querySelector(selector);
  assert.ok(el, `${selector} exists`);
  el.click();
};

const DESKS = [
  ['02', '[data-hr-desk="mobility"]'],
  ['06', '[data-mtm-desk="hedge"]'],
  ['07', '[data-ml-desk="drift"]'],
  ['10', '[data-hosp-desk="census"]'],
  ['11', '[data-sust-desk="convoy"]'],
  ['14', '[data-parts-desk="fitment"]'],
  ['15', '[data-kanban-desk="wip"]'],
];

for (const [id, selector] of DESKS) {
  test(`D75a ${id} desk has the contract structure and no inline style or em dash`, async () => {
    await withDom({}, async doc => {
      const { root, dispose } = mountTwin(doc, id);
      try {
        const desk = root.querySelector(selector);
        assert.ok(desk, `${selector} is rendered`);
        assert.ok(desk.getAttribute('aria-label'), 'desk is labelled');
        const kids = desk.querySelectorAll('*');
        const order = ['.tw-companion-head', '.tw-desk-toolbar, .tw-desk-controls', 'svg.tw-desk-svg', 'table.tw-desk-ledger', '.tw-desk-verdict', '.tw-desk-rehearsal-badge'];
        const idx = order.map(sel => kids.indexOf(desk.querySelector(sel)));
        idx.forEach((v, i) => assert.ok(v >= 0, `${order[i]} present`));
        assert.deepEqual(idx, [...idx].sort((a, b) => a - b), 'desk order matches DESIGN section 4');
        assert.match(desk.querySelector('.tw-desk-rehearsal-badge').textContent, /Rehearsal \u00b7 session only/);
        const verdict = desk.querySelector('.tw-desk-verdict');
        assert.equal(verdict.getAttribute('aria-live'), 'polite');
        assert.match(desk.querySelector('svg.tw-desk-svg').getAttribute('viewBox'), /^0 0 520 2[0-3]\d$/);
        assert.equal(kids.filter(el => el.hasAttribute('style')).length, 0, 'no style attributes');
        assert.ok(!desk.textContent.includes(DASH), 'no em dash');
        assert.ok(!/===|\s->\s/.test(desk.textContent), 'no raw ascii operators');
        for (const b of desk.querySelectorAll('[aria-pressed]')) assert.match(b.getAttribute('aria-pressed'), /^(true|false)$/);
      } finally { dispose(); }
    });
  });
}

test('D75a all 17 tw-root companions render', async () => {
  for (const id of TW_IDS) {
    await withDom({}, async doc => {
      const { root, dispose } = mountTwin(doc, id);
      try {
        const host = root.querySelector('.tw-companion');
        assert.ok(host, `${id} companion host`);
        assert.ok(host.querySelectorAll('*').length > 3, `${id} companion is not empty`);
      } finally { dispose(); }
    });
  }
});

test('D75a 02 HR default is 110.75 to 108.25 FTE at 116 people and never renders a count below 5', async () => {
  await withDom({}, async doc => {
    const { root, dispose } = mountTwin(doc, '02');
    try {
      const desk = () => root.querySelector('[data-hr-desk="mobility"]');
      assert.match(desk().textContent, /110\.75/);
      assert.match(desk().textContent, /108\.25/);
      assert.match(desk().textContent, /116/);
      assert.match(desk().textContent, /\u22122\.50/);
      for (const audit of [false, true]) {
        if (audit) press(root, '[data-hr-audit]');
        for (const scope of ['LD01', 'LD02', 'V1', 'ENT', 'SUB']) {
          press(root, `[data-hr-scope="${scope}"]`);
          const cells = desk().querySelectorAll('td, svg text, .tw-desk-verdict').map(el => el.textContent.trim());
          for (const c of cells) assert.ok(!/^[1-4]$/.test(c), `${scope} audit=${audit} shows bare ${c}`);
        }
      }
      press(root, '[data-hr-scope="SUB"]');
      assert.match(desk().textContent, /Suppressed/);
      assert.equal(desk().querySelector('[data-hr-audit]').getAttribute('aria-pressed'), 'true');
    } finally { dispose(); }
  });
});

test('D75a 06 MTM baseline Cocoa closing is EUR 114,000.00 and the shock changes the bridge', async () => {
  await withDom({}, async doc => {
    const { root, dispose } = mountTwin(doc, '06');
    try {
      const desk = () => root.querySelector('[data-mtm-desk="hedge"]');
      assert.match(desk().textContent, /EUR 114,000\.00/);
      press(root, '[data-mtm-spot="10"]');
      assert.doesNotMatch(desk().querySelector('.tw-desk-verdict').textContent, /EUR 114,000/);
      press(root, '[data-mtm-spot="0"]');
      assert.match(desk().textContent, /EUR 114,000\.00/);
      const fx = () => desk().querySelector('[data-mtm-fx-val]').getAttribute('aria-valuenow');
      assert.equal(fx(), '95');
      press(root, '[data-mtm-fx-inc]');
      assert.equal(fx(), '100');
      press(root, '[data-mtm-fx-inc]');
      assert.equal(fx(), '100', 'stepper clamps at the top');
    } finally { dispose(); }
  });
});

test('D75a 07 ML gate: Sorter All Hold, grade Promote, Vision Insufficient coverage, awaiting label is not error', async () => {
  await withDom({}, async doc => {
    const { root, dispose } = mountTwin(doc, '07');
    try {
      const desk = () => root.querySelector('[data-ml-desk="drift"]');
      const verdict = () => desk().querySelector('.tw-desk-verdict').textContent;
      assert.match(verdict(), /Hold/);
      press(root, '[data-ml-grade="A"]');
      assert.match(verdict(), /Promote/);
      press(root, '[data-ml-grade="B"]');
      assert.match(verdict(), /Promote/);
      press(root, '[data-ml-grade="All grades"]');
      press(root, '[data-ml-variant="Vision v2"]');
      assert.match(verdict(), /Insufficient coverage/);
      assert.match(desk().textContent, /Awaiting label/);
      assert.match(desk().textContent, /not counted as error/i);
    } finally { dispose(); }
  });
});

test('D75a 10 Hospital hour 9 blocks the hospital-wide total and shows North as Missing census', async () => {
  await withDom({}, async doc => {
    const { root, dispose } = mountTwin(doc, '10');
    try {
      const desk = () => root.querySelector('[data-hosp-desk="census"]');
      assert.ok(desk().querySelector('[data-hosp-total-bar]'), 'complete at 08:00');
      assert.equal(desk().querySelector('[data-hosp-blocked-gate]'), null);
      const axis = desk().querySelector('svg.tw-desk-svg').textContent;
      for (const label of ['Physical', 'Unstaffed', 'Staffed', 'Blocked', 'Usable']) assert.ok(axis.includes(label), `waterfall ${label}`);
      assert.ok(axis.includes('Unknown') && axis.includes('83') && axis.includes('\u22126') && axis.includes('77'), 'snapshot steps with Unknown physical');
      assert.ok(!axis.includes('100'), 'no invented physical count');
      assert.match(desk().textContent, /64 occupied of 77 usable \(83\.1%\)/);
      press(root, '[data-hosp-denom="Staffed"]');
      assert.match(desk().textContent, /64 occupied of 83 staffed \(77\.1%\)/);
      press(root, '[data-hosp-denom="Physical"]');
      assert.match(desk().textContent, /Unknown \(not in census snapshot\)/);
      assert.doesNotMatch(desk().textContent, /\b100\b|64\.0%/);
      assert.equal(desk().querySelector('[data-hosp-total-bar]'), null, 'no ratio bar for Physical');
      press(root, '[data-hosp-denom="Usable"]');
      press(root, '[data-hosp-census="9"]');
      assert.equal(desk().querySelector('[data-hosp-total-bar]'), null, 'total suppressed at 09:00');
      assert.ok(desk().querySelector('[data-hosp-blocked-gate]'));
      assert.match(desk().textContent, /Hospital-wide availability blocked \u00b7 3 of 4 wards reporting/);
      assert.match(desk().textContent, /Missing census/);
      press(root, '[data-hosp-denom="Staffed"]');
      assert.equal(desk().querySelector('[data-hosp-denom="Staffed"]').getAttribute('aria-pressed'), 'true');
    } finally { dispose(); }
  });
});

test('D75a 11 Sustainment Linen closes +200 with the shipment, -500 Shortfall without or at 3 d delay', async () => {
  await withDom({}, async doc => {
    const { root, dispose } = mountTwin(doc, '11');
    try {
      const desk = () => root.querySelector('[data-sust-desk="convoy"]');
      assert.ok(desk().querySelector('[data-sust-badge="no-writeback"]'));
      assert.doesNotMatch(desk().querySelector('.tw-desk-verdict').textContent, /Shortfall/);
      press(root, '[data-sust-sched="exclude"]');
      assert.match(desk().textContent, /\u2212500 units \u00b7 Shortfall/);
      press(root, '[data-sust-sched="include"]');
      assert.doesNotMatch(desk().querySelector('.tw-desk-verdict').textContent, /Shortfall/);
      for (let i = 0; i < 3; i += 1) press(root, '[data-sust-delay-inc]');
      assert.equal(desk().querySelector('[data-sust-delay-val]').getAttribute('aria-valuenow'), '3');
      assert.match(desk().textContent, /\u2212500 units \u00b7 Shortfall/);
    } finally { dispose(); }
  });
});

test('D75a 14 Parts fitment keeps Unknown cells, EUR 96 proposal and no purchase-order language', async () => {
  await withDom({}, async doc => {
    const { root, dispose } = mountTwin(doc, '14');
    try {
      const desk = () => root.querySelector('[data-parts-desk="fitment"]');
      assert.ok(desk().querySelector('[data-parts-approval="dry-run"]'));
      assert.match(desk().textContent, /Fictional approval \u00b7 Dry run/);
      assert.match(desk().textContent, /EUR 96/);
      for (const bar of desk().querySelectorAll('[data-parts-price]')) {
        assert.ok(Number(bar.getAttribute('width')) <= 120, 'price bar fits left column');
      }
      assert.match(desk().textContent, /Unknown/);
      assert.doesNotMatch(desk().textContent, /BR-350/);
      const svgOf = () => desk().querySelector('svg.tw-desk-svg');
      for (const part of ['BR-351', 'BR-352']) {
        assert.ok(svgOf().querySelector(`[data-parts-cell="${part}:Dim:Pass"]`), `${part} Dim`);
        assert.ok(svgOf().querySelector(`[data-parts-cell="${part}:Load:Unknown"]`), `${part} Load Unknown`);
      }
      assert.ok(svgOf().querySelector('[data-parts-cell="BR-351:Seal:Pass"]'));
      assert.ok(svgOf().querySelector('[data-parts-cell="BR-352:Seal:Fail"]'));
      assert.ok(svgOf().querySelector('[data-parts-cell="BR-352:Appr:Fail"]'));
      assert.match(desk().querySelector('.tw-desk-verdict').textContent, /load rating is Unknown/);
      const heads = desk().querySelectorAll('thead th').map(th => th.textContent);
      assert.deepEqual(heads, ['Candidate', '35 mm bore', 'Load', 'Seal', 'Approval', 'Free', 'Amount EUR']);
      for (const tr of desk().querySelectorAll('tbody tr')) assert.equal(tr.querySelectorAll('th, td').length, heads.length, 'row aligns with headers');
      assert.doesNotMatch(desk().querySelector('tbody tr:last-child td:nth-child(4)')?.textContent ?? '', /Free/);
      assert.doesNotMatch(svgOf().textContent, /Unk\./);
      assert.ok(svgOf().textContent.includes('Unknown'), 'full word in the matrix');
      press(root, '[data-parts-seal="unconfirmed"]');
      assert.ok(svgOf().querySelector('[data-parts-cell="BR-351:Seal:Unknown"]'));
      assert.match(desk().textContent, /Unknown/);
      press(root, '[data-parts-candidate="BR-352"]');
      press(root, '[data-parts-role="Buyer"]');
      const svgText = desk().querySelector('svg.tw-desk-svg').textContent;
      assert.match(svgText, /EUR 48/);
      assert.match(svgText, /EUR 31/);
      assert.doesNotMatch(desk().textContent, /purchase order|\bPO\b|issue order|place order|submit order/i);
    } finally { dispose(); }
  });
});

test('D75a 15 Kanban cap, create, handover and sealed counts', async () => {
  await withDom({}, async doc => {
    const { root, dispose } = mountTwin(doc, '15');
    try {
      const desk = () => root.querySelector('[data-kanban-desk="wip"]');
      const sealed = () => desk().querySelector('[data-kanban-sealed="true"]').textContent;
      const before = sealed();
      assert.match(before, /Sealed/);
      assert.match(desk().textContent, /P-12/);
      assert.match(desk().textContent, /Q-17/);
      assert.match(desk().textContent, /S-08 \u00b7 Safety brief/);
      assert.match(desk().textContent, /Due 13:45\+01:00/);
      assert.match(desk().textContent, /Due 14:30\+01:00/);
      assert.doesNotMatch(desk().textContent, /K-10[123]/);
      assert.equal(desk().querySelector('[data-kanban-card="K-104"]'), null, 'K-104 only after create');
      assert.match(desk().textContent, /2 of 3 cards/, 'Closed S-08 does not count as open WIP');
      assert.match(desk().textContent, /28/);
      press(root, '[data-kanban-create]');
      const card = desk().querySelector('[data-kanban-card="K-104"]');
      assert.ok(card, 'dry-run K-104 created');
      assert.equal(card.getAttribute('stroke-dasharray'), '4 3');
      assert.match(desk().textContent, /K-104 \u00b7 Dry run/);
      assert.match(desk().textContent, /K-104 \u00b7 Late trays/);
      assert.match(desk().textContent, /3 of 3 cards/);
      assert.equal(desk().querySelector('[data-kanban-create]').hasAttribute('disabled'), true, 'create blocked at cap');
      assert.match(desk().textContent, /776 \/ 800/);
      press(root, '[data-kanban-handover]');
      assert.match(desk().textContent, /Handover 1 \u00b7 \d\d:\d\d\+0[12]:00 \u00b7 sealed 776 \/ 800 \u00b7 open P-12, Q-17, K-104/);
      press(root, '[data-kanban-cap-inc]');
      assert.equal(desk().querySelector('[data-kanban-cap-val]').getAttribute('aria-valuenow'), '4');
      press(root, '[data-kanban-cap-dec]');
      press(root, '[data-kanban-cap-dec]');
      assert.equal(desk().querySelector('[data-kanban-cap-val]').getAttribute('aria-valuenow'), '2');
      assert.equal(desk().querySelector('[data-kanban-create]').hasAttribute('disabled'), true, 'cap 2 blocks create with two open');
      assert.equal(sealed(), before, 'sealed counts never change');
    } finally { dispose(); }
  });
});

// ---------------------------------------------------------------------------
// D75b ontology graph
// ---------------------------------------------------------------------------

test('D75b catalogue has 14 ontology experiences', () => {
  assert.deepEqual(ONTOLOGY_IDS, ['03', '05', '07', '08', '09', '11', '13', '16', '17', '18', '19', '20', '21', '22']);
});

test('D75b relationships() keeps its shape', () => {
  const groups = relationships('05', recordsFor('05'));
  assert.ok(groups.length > 0);
  for (const g of groups) assert.deepEqual(Object.keys(g), ['source', 'target', 'evidence']);
});

for (const id of ONTOLOGY_IDS) {
  test(`D75b ${id} builds a bounded deterministic graph inside the viewBox`, () => {
    const facts = recordsFor(id);
    const a = buildOntologyGraph(entryOf(id), facts, relationships(id, facts));
    const b = buildOntologyGraph(entryOf(id), facts, relationships(id, facts));
    assert.deepEqual(a, b);
    assert.match(a.viewBox, /^0 0 640 \d+$/);
    const viewH = Number(a.viewBox.split(' ')[3]);
    const maxCol = Math.max(...[...new Set(a.nodes.map(n => n.col))].map(c => a.nodes.filter(n => n.col === c).length));
    assert.equal(viewH, Math.max(400, 56 + maxCol * 52), 'dynamic view height');
    assert.ok(a.nodes.length > 1 && a.nodes.length <= MAX_ONTOLOGY_NODES);
    assert.ok(a.edges.length > 0 && a.edges.length <= MAX_ONTOLOGY_EDGES);
    const ids = new Set(a.nodes.map(n => n.id));
    assert.equal(ids.size, a.nodes.length, 'unique node ids');
    for (const e of a.edges) assert.ok(ids.has(e.source) && ids.has(e.target));
    for (const n of a.nodes) {
      assert.ok(n.x - n.w / 2 >= 0 && n.x + n.w / 2 <= 640, `${n.id} x inside`);
      assert.ok(n.y - n.hitH / 2 >= 0 && n.y + n.hitH / 2 <= viewH, `${n.id} y inside`);
      assert.ok(n.h >= 44 && n.hitH >= 44, `${n.id} is at least 44 units tall`);
      assert.equal(n.w, 136);
    }
    const col0 = a.nodes.filter(n => n.col === 0);
    for (let i = 1; i < col0.length; i += 1) assert.ok(col0[i].y - col0[i - 1].y >= col0[i].h, 'no vertical overlap');
  });
}

test('D75b Unknown entities are flagged from silent, stale and quarantined evidence', () => {
  const unknownIds = id => buildOntologyGraph(entryOf(id), recordsFor(id), []).nodes.filter(n => n.unknown).map(n => n.id);
  assert.ok(unknownIds('05').includes('S-403'));
  assert.ok(unknownIds('13').length > 0);
  assert.ok(unknownIds('16').length > 0);
  assert.ok(unknownIds('18').length > 0);
  assert.ok(unknownIds('20').length > 0);
});

test('D75b caps nodes at 40 and edges at 80 deterministically and reports truncation', () => {
  const nodes = Array.from({ length: 130 }, (_, i) => ({ id: `n${String(i).padStart(3, '0')}`, type: 'Entity', col: i % 2 }));
  const edges = [];
  for (let i = 0; i < 130; i += 1) for (const step of [1, 3]) edges.push({ source: `n${String(i).padStart(3, '0')}`, target: `n${String((i + step) % 130).padStart(3, '0')}`, predicate: `p${step}` });
  const run = () => buildOntologyGraph({ id: 'x' }, [], [], { nodes, edges });
  const g = run();
  assert.deepEqual(g, run());
  assert.equal(g.nodes.length, MAX_ONTOLOGY_NODES);
  assert.ok(g.edges.length <= MAX_ONTOLOGY_EDGES);
  assert.equal(g.totalNodes, 130);
  assert.equal(g.truncatedNodes, 90);
  const ids = new Set(g.nodes.map(n => n.id));
  for (const e of g.edges) assert.ok(ids.has(e.source) && ids.has(e.target));
});

test('D75b mounts only for the 12 ontology entries, in local and connected modes', async () => {
  for (const connected of [false, true]) {
    for (const entry of catalogue) {
      if (!entry.ontology && !['01', '02', '06', '10', '12', '14', '15', '04'].includes(entry.id)) continue;
      await withDom({}, async doc => {
        const root = doc.createElement('section');
        doc.body.appendChild(root);
        try { mountStudio(root, entry, recordsFor(entry.id), connected); } catch (error) {
          if (entry.ontology || !/Unknown scenario/.test(error.message)) assert.fail(`${entry.id} ${connected}: ${error.stack}`);
        }
        const graphs = root.querySelectorAll('[data-ontology-graph]');
        assert.equal(graphs.length, entry.ontology ? 1 : 0, `${entry.id} connected=${connected}`);
        if (entry.ontology) {
          assert.equal(root.querySelectorAll('[data-ontology-inspector]').length, 1);
          assert.equal(root.querySelector('.og-edge-details').hasAttribute('open'), false);
          assert.match(root.querySelector('.og-edge-details summary').textContent, /^Edge list \(\d+ relationships\)$/);
          assert.ok(!root.textContent.includes('Explore relationships'), 'legacy details removed');
          for (const unk of root.querySelectorAll('.og-node.is-unknown')) {
            assert.ok(unk.textContent.includes('Unknown'), `${entry.id} unknown node prints Unknown`);
          }
        }
      });
    }
  }
});

test('D75b edge table stays complete beyond the 40 node and 80 edge visual cap', async () => {
  await withDom({}, async doc => {
    const nodes = Array.from({ length: 130 }, (_, i) => ({ id: `n${String(i).padStart(3, '0')}`, type: 'Entity', col: i % 2 }));
    const edges = [];
    for (let i = 0; i < 130; i += 1) for (const step of [1, 3]) edges.push({ source: `n${String(i).padStart(3, '0')}`, target: `n${String((i + step) % 130).padStart(3, '0')}`, predicate: `p${step}` });
    const root = doc.createElement('section');
    doc.body.appendChild(root);
    const { graph } = mountOntologyGraph(root, { entry: { id: 'x', name: 'X' }, custom: { nodes, edges } });
    assert.ok(graph.truncatedNodes > 0 && graph.edges.length < graph.totalEdges);
    assert.equal(graph.allEdges.length, 260);
    assert.equal(root.querySelectorAll('.og-edge-table tbody tr').length, graph.totalEdges);
    assert.equal(root.querySelectorAll('.og-edge-table th[scope="col"]').length, 3);
    assert.match(root.querySelector('.og-edge-details summary').textContent, /Edge list \(260 relationships\)/);
    assert.ok(root.querySelector('[data-ontology-truncated]').textContent.includes('Showing 40 of 130'));
  });
});

test('D75b midpoint predicate labels exist, never overlap nodes and light up with incident edges', async () => {
  await withDom({}, async doc => {
    const { root, api } = await mountGraph(doc, '05');
    assert.ok(api.graph.labels.length > 0);
    assert.equal(root.querySelectorAll('.og-edge-label').length, api.graph.labels.length);
    const { boxesOverlap } = await import('../src/label-layout.mjs');
    for (const l of api.graph.labels) {
      for (const n of api.graph.nodes) assert.ok(!boxesOverlap(l.box, { x: n.x - n.w / 2, y: n.y - n.h / 2, width: n.w, height: n.h }), `${l.predicate} clear of ${n.id}`);
    }
    root.querySelector('.og-node').click();
    assert.ok(root.querySelectorAll('.og-pred-pill.is-incident').length > 0);
    assert.ok(root.querySelectorAll('.og-edge.is-incident path[marker-end$="-arrow-act)"]').length > 0);
  });
});

test('D75b Clear button and Escape in the inspector clear selection and restore node focus', async () => {
  await withDom({}, async doc => {
    const { root } = await mountGraph(doc, '05');
    const node = root.querySelector('.og-node');
    let focused = null;
    node.focus = () => { focused = node; };
    node.click();
    assert.equal(root.querySelector('[data-clear-ontology]').getAttribute('aria-label'), 'Clear selected entity');
    press(root, '[data-clear-ontology]');
    assert.equal(root.querySelectorAll('.is-active').length, 0);
    assert.equal(focused, node, 'focus returns to the invoking node');
    focused = null;
    node.click();
    key(root.querySelector('.og-insp-label'), 'Escape');
    assert.equal(root.querySelectorAll('.is-active').length, 0);
    assert.equal(root.querySelector('[data-clear-ontology]'), null);
    assert.equal(focused, node);
  });
});

async function mountGraph(doc, id, connected = false) {
  const root = doc.createElement('section');
  doc.body.appendChild(root);
  const facts = recordsFor(id);
  const api = mountOntologyGraph(root, { entry: entryOf(id), facts, relGroups: relationships(id, facts), connected });
  return { root, api };
}

test('D75b selection highlights one hop with classes only, Escape clears, no style writes', async () => {
  await withDom({}, async doc => {
    const { root, api } = await mountGraph(doc, '05');
    const nodes = root.querySelectorAll('.og-node');
    assert.equal(nodes.filter(n => n.getAttribute('tabindex') === '0').length, 1);
    nodes[1].click();
    assert.equal(nodes[1].getAttribute('aria-pressed'), 'true');
    assert.ok(nodes[1].className.includes('is-active'));
    assert.ok(root.querySelectorAll('.is-incident').length > 0);
    assert.ok(root.querySelectorAll('.is-dim').length > 0);
    assert.match(root.querySelector('[data-ontology-inspector]').textContent, /Degree: \d+/);
    key(nodes[1], 'Escape');
    assert.equal(root.querySelectorAll('.is-active, .is-incident, .is-dim').length, 0);
    assert.equal(nodes[1].getAttribute('aria-pressed'), 'false');
    assert.match(root.querySelector('.og-empty').textContent, /Select an entity/);
    assert.equal(root.querySelectorAll('[style]').length, 0);
    assert.equal(styleLog.length, 0);
    assert.ok(api.graph.nodes.length > 0);
  });
});

test('D75b keyboard roving moves tabindex and Enter selects, hop buttons follow edges', async () => {
  await withDom({}, async doc => {
    const { root } = await mountGraph(doc, '05');
    const nodes = () => root.querySelectorAll('.og-node');
    key(nodes()[0], 'End');
    assert.equal(nodes().at(-1).getAttribute('tabindex'), '0');
    assert.equal(nodes().filter(n => n.getAttribute('tabindex') === '0').length, 1);
    key(nodes().at(-1), 'Home');
    assert.equal(nodes()[0].getAttribute('tabindex'), '0');
    key(nodes()[0], 'ArrowRight');
    assert.notEqual(nodes()[0].getAttribute('tabindex'), '0');
    key(nodes()[0], 'Enter');
    assert.equal(nodes()[0].getAttribute('aria-pressed'), 'true');
    const hop = root.querySelector('.og-hop-btn');
    assert.ok(hop);
    assert.match(hop.textContent, /\u2192/);
    hop.click();
    const target = hop.getAttribute('data-hop-target');
    assert.equal(root.querySelector(`[data-node-id="${target}"]`).getAttribute('aria-pressed'), 'true');
  });
});

for (const connected of [false, true]) {
  test(`D75b Stage Ontology MCP prompt stages a prompt (connected=${connected})`, async () => {
    await withDom({}, async doc => {
      if (connected) {
        const q = doc.createElement('textarea');
        q.setAttribute('id', 'iq-question');
        doc.body.appendChild(q);
      }
      const { root } = await mountGraph(doc, '16', connected);
      root.querySelector('.og-node').click();
      press(root, '[data-stage-ontology-prompt]');
      const staged = root.querySelector('[data-staged-prompt]');
      assert.ok(staged, 'staged prompt rendered in the inspector');
      assert.match(staged.textContent, /ontology/i);
      if (connected) assert.match(doc.querySelector('#iq-question').value, /ontology/i);
    });
  });
}

test('D75b Unknown nodes print two lines, IDs stay whole, pills and a single status region serve touch and AT', async () => {
  await withDom({}, async doc => {
    const { root, api } = await mountGraph(doc, '08');
    const inspector = root.querySelector('[data-ontology-inspector]');
    assert.equal(inspector.getAttribute('aria-live'), null, 'inspector container is not a live region');
    const status = inspector.querySelector('.og-insp-status');
    assert.equal(status.getAttribute('role'), 'status');
    assert.equal(status.getAttribute('aria-live'), 'polite');
    assert.equal(status.textContent, 'No entity selected');
    assert.ok(api.graph.nodes.every(n => n.h >= 44), 'all 8 vehicles keep a 44 unit box');
    const unknownNode = api.graph.nodes.find(n => n.unknown && n.type === 'Vehicle');
    assert.ok(unknownNode, 'stale vehicle is Unknown');
    const g = root.querySelector(`[data-node-id="${unknownNode.id}"]`);
    const [title, meta] = g.querySelectorAll('text');
    assert.equal(title.textContent, unknownNode.id, 'full ID, never cut to 4 chars');
    assert.equal(meta.textContent, 'Unknown');
    assert.equal(Number(meta.getAttribute('y')) - Number(title.getAttribute('y')), 27);
    const pill = root.querySelector(`[data-entity-pill="${unknownNode.id}"]`);
    assert.ok(pill.textContent.includes('Unknown'), 'pill carries the Unknown badge');
    assert.equal(root.querySelectorAll('.og-entity-pill').length, api.graph.nodes.length);
    pill.click();
    assert.equal(pill.getAttribute('aria-pressed'), 'true');
    assert.match(status.textContent, new RegExp(`^Selected Vehicle ${unknownNode.id} \\u00b7 \\d+ relationships$`));
    assert.equal(root.querySelectorAll('[style]').length, 0);
  });
});

test('D75b source is CSP clean, em dash free and registered for packaging', async () => {
  const src = await readFile(new URL('../src/ontology-graph.mjs', import.meta.url), 'utf8');
  assert.ok(!/\.style\b|setAttribute\(\s*'style'|style=/.test(src), 'no style writes');
  assert.ok(!src.includes(DASH));
  const assets = await readFile(new URL('../scripts/assets.mjs', import.meta.url), 'utf8');
  assert.ok(assets.includes('ontology-graph.mjs'));
});
