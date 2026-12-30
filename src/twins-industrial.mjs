// Industrial & engineering 3D CAD system twins (03, 14) and Lean Kanban UI dashboard (15):
// 03 Root Cause Investigator · 14 Spare Parts Assistant · 15 Manufacturing Kanban

import { formatMoney } from './shell.mjs';
import {
  mountTwinWorkbench, deskFrame, deskSegment, deskStepper, deskSvg, deskLedger, deskFoot, eurText,
  createDashSvg, renderDashBarsSvg, renderDashColumnsSvg, renderDashTable,
} from './twin-stage.mjs';
import { createRcaWorkbenchState, renderRcaWorkbench } from './rca-workbench.mjs';

const moneyEur = cents => formatMoney(cents, { currency: 'EUR' });
const minus = '\u2212';

// Merge overlapping [start, end] stop intervals so concurrent holds never double-count downtime.
export function unionStopMinutes(rows, upToMinute = Infinity) {
  const spans = rows
    .filter(r => r.Kind === 'Stop' && r.StartMinute <= upToMinute)
    .map(r => [r.StartMinute, Math.min(r.EndMinute, upToMinute)])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);
  if (!spans.length) return { minutes: 0, merged: [] };
  const merged = [spans[0].slice()];
  for (let i = 1; i < spans.length; i += 1) {
    const prev = merged[merged.length - 1];
    if (spans[i][0] <= prev[1]) prev[1] = Math.max(prev[1], spans[i][1]);
    else merged.push(spans[i].slice());
  }
  return {
    minutes: merged.reduce((sum, [s, e]) => sum + (e - s), 0),
    merged,
  };
}

// ---------------------------------------------------------------------------
// 03 ROOT CAUSE INVESTIGATOR — 3D Filler & Packing Cells + Unioned Stop Rig
// ---------------------------------------------------------------------------
export function mountRcaTwin(root, facts, options = {}) {
  const timelineTicks = [-15, -12, -9, -6, -2, 0, 10, 16, 20, 26, 30];
  const steps = timelineTicks.map(m => ({
    minute: m,
    label: `${m >= 0 ? `+${m}` : m} min ${m < 0 ? '(Pre-stop window)' : m === 0 ? '(Stop onset)' : '(Recovery window)'}`,
  }));

  const INCIDENTS = [
    {
      id: 'INC-301',
      line: 'Filler',
      asset: 'AST-FIL-02 Rotary Turret',
      window: '10:00..10:30 UTC (30m unioned)',
      raw: '40m raw overlapping tickets',
    },
    {
      id: 'INC-302',
      line: 'Packing',
      asset: 'AST-PAK-01 Case Packer',
      window: '10:00..10:26 UTC (22m unioned)',
      raw: '22m across two discrete stops',
    },
  ];

  const deskState = createRcaWorkbenchState(INCIDENTS);

  return mountTwinWorkbench(root, {
    id: '03',
    cadTitle: 'NORTH WORKS · HALL B ASEPTIC FILLING, SEALING & QA HOLD CELLS',
    cadSubtitle: 'True 3D Packaging Plant · Plant OEE 73.7% · Unioned Downtime & Batch B-04 Hold',
    taxonomyLabel: 'ISA-88 Equipment & Event Tree',
    sliderLabel: 'Incident replay minute',
    initialStep: timelineTicks.length - 1,
    modes: [
      { id: 'full', label: 'Full window (+30m)' },
      { id: 'onset', label: 'Freeze at stop onset (0m)' },
    ],
    legend: [
      ['warn', 'Active stop / QA hold batch'],
      ['action', 'Running cell / released pallets'],
      ['neutral', 'Upstream CIP & inline QC'],
    ],
    rigConfig: { originX: 176, datumY: 334, sy: 0.18, dx: -56, dy: -30, pivot: [265, 58, 56] },
    steps,
    signal: options.signal,
    evaluate({ step, mode }) {
      const capMinute = mode === 'onset' ? Math.min(step.minute, 0) : step.minute;
      const lines = ['Filler', 'Packing'].map(lineName => {
        const lineRows = facts.filter(r => r.Line === lineName);
        const visible = lineRows.filter(r => r.StartMinute <= capMinute);
        const rawStop = visible
          .filter(r => r.Kind === 'Stop')
          .reduce((acc, r) => acc + Math.max(0, Math.min(r.EndMinute, capMinute) - r.StartMinute), 0);
        const unioned = unionStopMinutes(lineRows, capMinute);
        const activeStops = lineRows.filter(r => r.Kind === 'Stop' && r.StartMinute <= capMinute && r.EndMinute > capMinute);
        const precursors = visible.filter(r => r.Kind === 'Signal' && r.StartMinute < 0);
        const postSignals = visible.filter(r => r.Kind === 'Signal' && r.StartMinute >= 0);
        return {
          id: `line-${lineName}`,
          lineName,
          rawStop,
          unionedMinutes: unioned.minutes,
          mergedSpans: unioned.merged,
          activeStops,
          precursors,
          postSignals,
          halted: activeStops.length > 0 || (capMinute === 0 && lineRows.some(r => r.Kind === 'Stop' && r.StartMinute === 0)),
          label: `${lineName} workcell`,
          badge: `${unioned.minutes}m stop`,
          tone: unioned.minutes > 0 || capMinute === 0 ? 'warn' : 'action',
          summary: `${precursors.map(p => p.Event).join(', ') || 'No signals yet'} · Raw ${rawStop}m \u2192 Unioned ${unioned.minutes}m`,
          path: `Plant \u2192 PackagingArea \u2192 ${lineName}Cell \u2192 StopIntervalUnion`,
          facts: [
            ['Cell OEE', lineName === 'Filler' ? '68.4% (A 81.6% x P 86.2% x Q 92.1%)' : '76.2% (A 86.8% x P 91.2% x Q 96.2%)'],
            ['Unioned stop time', `${unioned.minutes} min (raw overlapping sum: ${rawStop} min)`],
            ['Pre-stop candidates', precursors.map(p => `${p.Event} (${p.StartMinute}..${p.EndMinute}m)`).join(' · ') || 'None in window'],
            ['Post-onset checks', mode === 'onset' ? 'Withheld at 0m cut' : (postSignals.map(p => `${p.Event} (+${p.StartMinute}m)`).join(' · ') || 'None')],
          ],
          rule: 'Overlapping stops (Filler Stop [0..20m] U Reset hold [10..30m] = 30m) are unioned before totalling. Precursor timing never asserts proven causation.',
        };
      });

      const totalUnioned = lines.reduce((s, l) => s + l.unionedMinutes, 0);
      const totalRaw = lines.reduce((s, l) => s + l.rawStop, 0);
      const allSignals = facts.filter(r => r.Kind === 'Signal' && r.StartMinute <= capMinute);

      return {
        stepLabel: mode === 'onset' && step.minute > 0 ? '0 min (Locked at stop onset)' : step.label,
        capMinute,
        lines,
        kpis: [
          { label: 'Filler unioned stop', value: `${lines[0].unionedMinutes} min`, sub: `Filler OEE 68.4% · Raw ${lines[0].rawStop}m`, alert: lines[0].unionedMinutes > 0 },
          { label: 'Packing unioned stop', value: `${lines[1].unionedMinutes} min`, sub: `Packing OEE 76.2% · Raw ${lines[1].rawStop}m`, alert: lines[1].unionedMinutes > 0 },
          { label: 'Overlap deduplicated', value: `${totalRaw - totalUnioned} min`, sub: 'Plant OEE 73.7% (Target 85%)' },
          { label: 'Candidate signals', value: `${allSignals.length}`, sub: mode === 'onset' ? 'Pre-stop [-15..0m] only' : 'Batch B-04 QA Hold (68.4)' },
        ],
        nodes: lines,
      };
    },
    drawScene(painter, state, { selectedId }) {
      const filler = state.lines[0];
      const packing = state.lines[1];
      const selFiller = selectedId === filler.id;
      const selPacking = selectedId === packing.id;

      // Industrial epoxy hall floor slab + back structural MCC electrical cabinets (depth-cued)
      painter.slab(-24, -0.28, 576, 2.52, 10, 68, 0.85);
      for (let i = 0; i < 4; i++) {
        painter.box(24 + i * 142, 1.92, 0, 58, 0.22, 86, { tone: 'neutral' });
      }

      // ZONE 1 (u = -6..82): Upstream CIP Tank, Plate Heat Exchanger & Air Manifold Skid (AST-UTL-01)
      painter.box(-6, 0.55, 0, 88, 0.98, 12, { tone: 'neutral', nodeId: filler.id });
      painter.cylinderV(34, 1.18, 12, 26, 0.44, 78, { tone: 'neutral', nodeId: filler.id });
      painter.box(10, 0.64, 12, 46, 0.34, 42, { tone: filler.precursors.length ? 'warn' : 'action', nodeId: filler.id });
      painter.badge([34, 1.18, 94], 'AST-UTL-01', 'CIP · 5.7b dip', { tone: 'neutral', lift: 10 });

      // Overhead sanitary supply header feeding Filler & Packing lanes
      painter.pipe([[34, 1.18, 76], [218, 1.34, 76], [336, 1.34, 62]], {
        tone: filler.halted ? 'warn' : 'action',
        pulse: !filler.halted,
        thick: true,
      });
      painter.pipe([[34, 0.80, 52], [116, 0.36, 52], [236, 0.36, 52]], {
        tone: packing.halted ? 'warn' : 'action',
        pulse: !packing.halted,
      });

      // ZONE 2 (Back Lane v = 1.16, u = 108..366): Bottle Starwheel (AST-FIL-01) -> 24-Head Rotary Turret (AST-FIL-02) -> Checkweigher (AST-CHK-01)
      painter.box(108, 1.14, 0, 64, 0.52, 48, { tone: 'action', nodeId: filler.id, selected: selFiller });
      painter.box(188, 1.04, 0, 92, 0.72, 18, { tone: filler.tone, nodeId: filler.id, selected: selFiller });
      painter.cylinderV(234, 1.40, 18, 36, 0.60, 70, { tone: filler.tone, nodeId: filler.id, selected: selFiller });
      painter.cylinderV(234, 1.40, 88, 16, 0.27, 16, { tone: 'neutral', nodeId: filler.id, noShadow: true });
      painter.box(298, 1.16, 0, 66, 0.48, 44, { tone: filler.halted ? 'warn' : 'neutral', nodeId: filler.id, selected: selFiller });
      painter.pipe([[104, 1.38, 24], [378, 1.38, 24]], {
        tone: filler.halted ? 'warn' : 'action',
        pulse: !filler.halted,
        thick: true,
      });
      painter.badge([234, 1.40, 108], 'FILLER · OEE 68.4%', `${filler.unionedMinutes}m unioned`, {
        tone: filler.tone,
        nodeId: filler.id,
        selected: selFiller,
        lift: 14,
      });

      // ZONE 3 (Front Lane v = 0.14, u = 108..366): Induction Foil Sealer Tunnel + Robotic Case Packer (AST-PAK-01)
      painter.box(108, 0.14, 0, 86, 0.50, 52, { tone: packing.tone, nodeId: packing.id, selected: selPacking });
      painter.box(126, 0.20, 52, 50, 0.38, 16, { tone: 'neutral', nodeId: packing.id, noShadow: true });
      painter.box(214, 0.10, 0, 96, 0.58, 66, { tone: packing.tone, nodeId: packing.id, selected: selPacking });
      painter.box(326, 0.18, 0, 44, 0.42, 38, { tone: packing.halted ? 'warn' : 'action', nodeId: packing.id, selected: selPacking });
      painter.pipe([[104, 0.38, 22], [382, 0.38, 22]], {
        tone: packing.halted ? 'warn' : 'action',
        pulse: !packing.halted,
        thick: true,
      });
      painter.badge([262, 0.38, 72], 'PACKING · OEE 76.2%', `${packing.unionedMinutes}m unioned`, {
        tone: packing.tone,
        nodeId: packing.id,
        selected: selPacking,
        lift: 14,
      });

      // ZONE 4 (u = 398..532): End-of-Line Stretch Palletiser (AST-PAL-01) & Batch B-04 QA Hold Cage
      painter.box(398, 0.62, 0, 62, 0.68, 76, { tone: 'neutral', nodeId: packing.id });
      // Released good pallets (front-right) vs Quarantined Low-Quality Batch B-04 pallets (back-right)
      painter.box(476, 0.14, 0, 46, 0.46, 36, { tone: 'action', nodeId: packing.id });
      painter.box(476, 1.14, 0, 48, 0.50, 42, { tone: 'warn', hatched: true, nodeId: filler.id });
      painter.badge([500, 1.38, 48], 'BATCH B-04 HOLD', 'Q 68.4 · 1,420 u', { tone: 'warn', lift: 12 });

      // fault-onset: 0 min datum marker on AST-FIL-02 rotary union + replay scrubber callout
      painter.pipe([[234, 0.92, 6], [234, 1.82, 6]], { tone: 'warn', dashed: true });
      painter.badge([154, 1.78, 56], 'FAULT ONSET', `T = ${state.capMinute >= 0 ? `+${state.capMinute}` : state.capMinute}m`, {
        tone: 'warn',
        lift: 10,
      });

      // downtime-bracket: unioned span across the Hall B cell cascade (never naive per-line sum)
      const plant = unionStopMinutes(facts, state.capMinute);
      if (plant.merged.length) {
        painter.dimension([108, 1.98, 92], [364, 1.98, 92], `Unioned downtime ${plant.minutes} min`);
      }
    },
    renderCompanion({ host, makeEl, makeSvg, state, pickNode, requestRender }) {
      renderRcaWorkbench({
        host,
        makeEl,
        makeSvg,
        state,
        deskState,
        incidents: INCIDENTS,
        pickNode,
        requestRender,
      });
    },
  });
}

// Fitment is judged only from snapshot facts; anything unconfirmed stays Unknown, never Pass.
export function partsFitment(row, sealConfirmed) {
  // Load rating is not a column of the quote snapshot, so it is never Pass or Fail.
  if (!row) return { bore: 'Unknown', load: 'Unknown', seal: 'Unknown', approval: 'Unknown' };
  return {
    bore: row.ShaftMM === 35 ? 'Pass' : 'Fail',
    load: 'Unknown',
    seal: !sealConfirmed ? 'Unknown' : row.Seal === '2RS' ? 'Pass' : 'Fail',
    approval: row.Approved === 1 ? 'Pass' : 'Fail',
  };
}

function renderPartsDesk({ host, makeEl, makeSvg, requestRender, mode }, facts, lv) {
  const reqQty = mode === 'qty2' ? 2 : 4;
  const approved = facts.find(r => r.Approved === 1) ?? facts[0];
  const rejected = facts.find(r => r.Approved === 0) ?? facts[1];
  const rows = { [approved.Part]: approved, [rejected.Part]: rejected };
  const sealOk = lv.seal === 'confirmed';
  const free = Math.max(0, approved.OnHand - approved.Reserved);
  const toBuy = Math.max(0, reqQty - free);
  const cand = rows[lv.candidate] ?? approved;
  const fit = partsFitment(cand, sealOk);
  const eligible = fit.bore === 'Pass' && fit.seal === 'Pass' && fit.approval === 'Pass';
  const candFree = Math.max(0, cand.OnHand - cand.Reserved);
  const candBuy = Math.max(0, reqQty - candFree);
  const proposalCents = candBuy * cand.PriceCents;
  const buyer = lv.role === 'Buyer';

  const wrap = deskFrame(makeEl, {
    attr: 'data-parts-desk', value: 'fitment', label: 'Fitment equivalence and buy proposal desk',
    title: 'Fitment & Buy Proposal Desk', hint: 'Bore, seal and approval checks before any buy proposal',
    badges: [makeEl('span', { class: 'tw-desk-badge', 'data-parts-approval': 'dry-run' }, 'Fictional approval \u00b7 Dry run')],
  });
  const bar = makeEl('div', { class: 'tw-desk-toolbar' });
  bar.append(
    deskSegment(makeEl, { label: 'Seal confirmation', attr: 'parts-seal', options: [['confirmed', '2RS confirmed'], ['unconfirmed', 'Seal unconfirmed']], current: lv.seal, onPick: v => { lv.seal = v; requestRender(); } }),
    deskSegment(makeEl, { label: 'Bearing candidate', attr: 'parts-candidate', options: [[approved.Part, `${approved.Part} \u00b7 ${approved.Seal}`], [rejected.Part, `${rejected.Part} \u00b7 ${rejected.Seal}`]], current: cand.Part, onPick: v => { lv.candidate = v; requestRender(); } }),
    deskSegment(makeEl, { label: 'Role', attr: 'parts-role', options: [['Requester', 'Requester'], ['Buyer', 'Buyer']], current: lv.role, onPick: v => { lv.role = v; requestRender(); } }),
  );
  wrap.append(bar);

  const { svg, hatch } = deskSvg(makeSvg, { key: 'parts', label: 'Stock cover and fitment matrix', attrs: { viewBox: '0 0 520 232' } });
  const tx = (x, y, t, anchor = 'middle', cls = 'tw-desk-svg-meta') => makeSvg('text', { x, y, class: cls, 'text-anchor': anchor }, t);
  const u = 22;
  svg.append(
    tx(20, 28, `Stock ${approved.OnHand} \u00b7 free ${free}`, 'start'),
    makeSvg('rect', { x: 20, y: 36, width: approved.Reserved * u, height: 22, class: 'tw-d-block', fill: hatch, 'data-parts-bar': 'reserved' }),
    makeSvg('rect', { x: 20 + approved.Reserved * u, y: 36, width: free * u, height: 22, class: 'tw-desk-bar', 'data-parts-bar': 'free' }),
    tx(20, 86, `Need ${reqQty} \u00b7 buy ${toBuy}`, 'start'),
    makeSvg('rect', { x: 20, y: 94, width: Math.min(reqQty, free) * u, height: 22, class: 'tw-desk-bar', 'data-parts-bar': 'cover' }),
    makeSvg('rect', { x: 20 + Math.min(reqQty, free) * u, y: 94, width: toBuy * u, height: 22, class: 'tw-desk-bar is-critical', 'data-parts-bar': 'buy' }),
  );
  const checks = ['Dim', 'Load', 'Seal', 'Appr'];
  const colX = i => 236 + i * 70;
  checks.forEach((c, i) => svg.append(tx(colX(i), 36, c)));
  const matrix = [[approved.Part, partsFitment(approved, sealOk)], [rejected.Part, partsFitment(rejected, sealOk)]];
  matrix.forEach(([part, f], r) => {
    const y = 48 + r * 48;
    svg.append(tx(170, y + 28, part.replace('BR-', ''), 'start'));
    [f.bore, f.load, f.seal, f.approval].forEach((v, i) => {
      const unknown = v === 'Unknown';
      svg.append(
        makeSvg('rect', unknown
          ? { x: colX(i) - 32, y, width: 64, height: 40, rx: 4, class: 'tw-d-block is-cmp', fill: hatch, 'stroke-dasharray': '4 3', 'data-parts-cell': `${part}:${checks[i]}:${v}` }
          : { x: colX(i) - 32, y, width: 64, height: 40, rx: 4, class: `tw-desk-bar${v === 'Fail' ? ' is-critical' : ''}`, 'data-parts-cell': `${part}:${checks[i]}:${v}` }),
        tx(colX(i), y + 26, v),
      );
    });
  });
  // Price tier ladder across the two snapshot candidates (cents to EUR * 1.3 viewBox units).
  const eur = c => `EUR ${c / 100}`;
  const tiers = [[approved.Part, approved.PriceCents], [rejected.Part, rejected.PriceCents]];
  tiers.forEach(([part, cents], i) => {
    const y = 156 + i * 28;
    const w = Math.round((cents / 100) * 1.3);
    svg.append(
      tx(20, y, part, 'start'),
      makeSvg('rect', { x: 102, y: y - 10, width: w, height: 10, class: 'tw-desk-bar', 'data-parts-price': part }),
      tx(102 + w + 6, y, eur(cents), 'start'),
    );
  });
  wrap.append(svg);

  const cell = v => (v === 'Unknown' ? { t: 'Unknown', cls: 'tw-desk-unknown' } : v === 'Fail' ? { t: 'Fail', cls: 'tw-desk-short' } : v);
  const sealCell = (row, f) => (f.seal === 'Fail' ? { t: `Incompatible (${row.Seal} shield)`, cls: 'tw-desk-short' } : f.seal === 'Pass' ? `Pass (${row.Seal})` : cell('Unknown'));
  const aF = partsFitment(approved, sealOk);
  const rF = partsFitment(rejected, sealOk);
  const cols = [['Candidate'], ['35 mm bore'], ['Load'], ['Seal'], ['Approval'], ['Free', true], ['Amount EUR', true]];
  const line = (row, f) => [`${row.Part} \u00b7 ${row.Seal}`, cell(f.bore), cell(f.load), sealCell(row, f), cell(f.approval), String(Math.max(0, row.OnHand - row.Reserved)), `${eurText(row.PriceCents)} / unit`];
  const proposalState = !eligible ? 'Blocked' : buyer ? 'Fictional approval' : 'Awaiting buyer';
  const ledgerRows = [
    line(approved, aF), line(rejected, rF),
    [`Net buy ${candBuy} of ${reqQty} \u00b7 ${cand.Part}`, cell(fit.bore), cell(fit.load), sealCell(cand, fit), proposalState, String(candFree), eligible ? eurText(proposalCents) : 'n/a'],
  ];
  wrap.append(deskLedger(makeEl, `Fitment ledger for ${cand.Part}`, cols, ledgerRows));

  const verdict = eligible
    ? `${cand.Part} fits: bore, ${cand.Seal} seal and plant approval qualify it while dynamic load rating is Unknown in the quote snapshot; ${candFree} free of ${reqQty} needed, buy proposal ${candBuy} units = ${eurText(proposalCents)} (${buyer ? 'fictional buyer approval staged, dry run' : 'switch to Buyer for fictional approval'}).`
    : fit.seal === 'Unknown' ? `${cand.Part} held: seal unconfirmed, fitment Unknown, no buy proposal.`
      : `${cand.Part} blocked: ${fit.seal === 'Fail' ? `${cand.Seal} shield fails the 2RS washdown seal` : 'not approved'}, no buy proposal.`;
  wrap.append(deskFoot(makeEl, verdict));
  host.replaceChildren(wrap);
}

// ---------------------------------------------------------------------------
// 14 SPARE PARTS ASSISTANT — 3D Exploded Ø35mm Pump Bearing Assembly & NW01 Rack
// ---------------------------------------------------------------------------
export function mountPartsTwin(root, facts, options = {}) {
  const partsLevers = { seal: 'confirmed', candidate: facts.find(r => r.Approved === 1)?.Part ?? facts[0]?.Part, role: 'Requester' };
  const explodeSteps = [
    { pct: 0, label: '0% Explode · Assembled P-04 Bearing Housing' },
    { pct: 25, label: '25% Explode · Unseat Retainer & Elastomer Lip Seals' },
    { pct: 50, label: '50% Explode · Separate 2RS Seals & Bearing Race' },
    { pct: 75, label: '75% Explode · Extract Ø35 mm BR-351 Deep-Groove Bearing' },
    { pct: 100, label: '100% Explode · Full Axial CAD Inspection View' },
  ];

  return mountTwinWorkbench(root, {
    id: '14',
    cadTitle: 'CENTRIFUGAL PUMP P-04 · Ø35 MM BEARING & 2RS SEAL EXPLODED RIG',
    cadSubtitle: 'ISO 15 Rolling Bearing Fit · Wet-Washdown 2RS Seal Requirement · Warehouse NW01',
    taxonomyLabel: 'BOM Fit, Seal & Stock Rules',
    sliderLabel: 'Axial CAD explode factor',
    initialStep: 4, // Start in crisp 100% exploded CAD view so every component shines!
    modes: [
      { id: 'qty4', label: 'Overhaul kit: 4 units' },
      { id: 'qty2', label: 'Single pump: 2 units' },
    ],
    legend: [
      ['action', 'Approved BR-351 (2RS) / Free stock'],
      ['warn', 'Rejected BR-352 (ZZ) / Net to buy'],
      ['neutral', 'Ø35 mm pump shaft / reserved bins'],
    ],
    rigConfig: { originX: 165, datumY: 320, sy: 0.24, dx: -52, dy: -28, pivot: [275, 48, 72] },
    steps: explodeSteps,
    signal: options.signal,
    evaluate({ step, mode }) {
      const reqQty = mode === 'qty2' ? 2 : 4;
      const approved = facts.find(r => r.Approved === 1) ?? facts[0];
      const rejected = facts.find(r => r.Approved === 0) ?? facts[1];
      const free = Math.max(0, approved.OnHand - approved.Reserved);
      const fromStock = Math.min(reqQty, free);
      const toBuy = Math.max(0, reqQty - free);
      const netCost = toBuy * approved.PriceCents;

      const nodes = [
        {
          id: approved.Part,
          row: approved,
          label: `${approved.Part} · Ø${approved.ShaftMM} mm · ${approved.Seal} contact seal`,
          badge: `Approved · ${free} free`,
          tone: 'action',
          summary: `On hand ${approved.OnHand} − Reserved ${approved.Reserved} = ${free} free · Buy ${toBuy} @ ${moneyEur(approved.PriceCents)}`,
          path: `PlantAsset.P-04 → BearingAssembly → Shaft(${approved.ShaftMM}mm) → Seal(${approved.Seal}) → SKU.${approved.Part}`,
          facts: [
            ['Engineering status', 'Approved wet-washdown contact elastomer seal (2RS)'],
            ['NW01 warehouse stock', `${approved.OnHand} physical − ${approved.Reserved} reserved = ${free} free`],
            [`Order split (qty ${reqQty})`, `${fromStock} from NW01 stock · ${toBuy} net purchase`],
            ['Net purchase cost', `${moneyEur(netCost)} (${moneyEur(approved.PriceCents)} / unit)`],
          ],
          rule: 'Reserved maintenance allocations are deducted before net purchase calculation; draft requisitions remain unsubmitted until human release.',
        },
        {
          id: rejected.Part,
          row: rejected,
          label: `${rejected.Part} · Ø${rejected.ShaftMM} mm · ${rejected.Seal} metal shield`,
          badge: 'Disqualified (ZZ)',
          tone: 'warn',
          summary: `Same Ø${rejected.ShaftMM} mm bore & cheaper (${moneyEur(rejected.PriceCents)}), but fails 2RS washdown seal spec`,
          path: `Catalogue → UnapprovedCandidate → SKU.${rejected.Part} (Seal ${rejected.Seal} ≠ 2RS)`,
          facts: [
            ['Engineering status', 'Disqualified — non-contact ZZ shield admits washdown ingress'],
            ['Bore match trap', `Matches Ø${rejected.ShaftMM} mm shaft, tempting €17/unit false saving`],
            ['Warehouse stock', `${rejected.OnHand} on hand (${rejected.Reserved} reserved) — blocked for P-04`],
          ],
          rule: 'Never substitute unapproved ZZ shielded bearings into wet-washdown P-04 assemblies despite matching shaft diameter.',
        },
      ];

      return {
        stepLabel: step.label,
        explode: step.pct / 100,
        reqQty,
        approved,
        rejected,
        free,
        fromStock,
        toBuy,
        netCost,
        kpis: [
          { label: 'Qualified part', value: `${approved.Part} (${approved.Seal})`, sub: `Ø${approved.ShaftMM} mm bore fit` },
          { label: 'NW01 free stock', value: `${free} units`, sub: `${approved.OnHand} on hand − ${approved.Reserved} reserved` },
          { label: `Net to buy (qty ${reqQty})`, value: `${toBuy} units`, sub: `${moneyEur(netCost)} purchase`, alert: toBuy > 0 },
          { label: 'Rejected lookalike', value: `${rejected.Part} (${rejected.Seal})`, sub: 'Unapproved shield blocked' },
        ],
        nodes,
      };
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);
      const ex = state.explode;
      const cv = 1.28;
      const cz = 62;

      // Left pedestal + Pump Volute Casing
      painter.box(8, cv - 0.34, 0, 74, 0.68, 34, { tone: 'neutral' });
      painter.cylinderU(12, 68, cv, cz, 42, 0.44, { tone: 'neutral', innerRatio: 0.32 });
      painter.badge([40, cv, 108], 'PUMP P-04 VOLUTE', 'Wet-washdown duty', { tone: 'neutral', lift: 12 });

      // Continuous Ø35 mm Stainless Shaft spanning assembly
      const shaftEnd = 260 + ex * 118;
      painter.cylinderU(68, shaftEnd, cv, cz, 12, 0.13, { tone: 'neutral' });
      painter.dimension([86, cv - 0.54, 10], [shaftEnd, cv - 0.54, 10], `Ø${state.approved.ShaftMM}.00 mm shaft · ${Math.round(ex * 100)}% explode`, { offsetY: 18 });

      // Inboard 2RS Elastomer Contact Lip Seal (hollow bore!)
      const s1 = 108 + ex * 34;
      painter.cylinderU(s1, s1 + 14, cv, cz, 28, 0.30, {
        tone: 'action',
        innerRatio: 0.46,
        nodeId: state.approved.Part,
        selected: selectedId === state.approved.Part,
      });

      // BR-351 Deep-Groove Ball Bearing Outer & Inner Race (hollow bore!)
      const bU = 132 + ex * 74;
      painter.cylinderU(bU, bU + 36, cv, cz, 36, 0.38, {
        tone: 'action',
        innerRatio: 0.38,
        nodeId: state.approved.Part,
        selected: selectedId === state.approved.Part,
      });
      painter.badge([bU + 18, cv, cz + 38], `${state.approved.Part} · 2RS`, `Ø${state.approved.ShaftMM}mm · Approved`, {
        tone: 'action',
        nodeId: state.approved.Part,
        selected: selectedId === state.approved.Part,
        lift: 16,
      });

      // tol-callout: engineering dimension callouts on the bearing assembly
      painter.dimension([bU, cv + 0.36, cz + 40], [bU + 36, cv + 0.36, cz + 40], `Ø${state.approved.ShaftMM} mm bore · ${state.approved.Seal} double-lip seal · ISO P6`, { offsetY: -16 });

      // Outboard 2RS Seal + End-Cap Retainer Ring
      const s2 = 178 + ex * 114;
      painter.cylinderU(s2, s2 + 14, cv, cz, 28, 0.30, {
        tone: 'action',
        innerRatio: 0.46,
        nodeId: state.approved.Part,
      });
      const capU = 204 + ex * 146;
      painter.cylinderU(capU, capU + 22, cv, cz, 39, 0.40, { tone: 'neutral', innerRatio: 0.36 });

      // Foreground right: NW01 Warehouse Bin Rack (3 Reserved + 2 Free) & Quarantined BR-352 ZZ
      const rackU = 408;
      painter.box(rackU, 0.92, 0, 146, 0.62, 12, { tone: 'neutral' });
      for (let i = 0; i < state.approved.OnHand; i += 1) {
        const isFree = i >= state.approved.Reserved;
        painter.box(rackU + 8 + i * 27, 1.0, 12, 22, 0.44, 34, {
          tone: isFree ? 'action' : 'muted',
          hatched: !isFree,
          nodeId: state.approved.Part,
        });
      }
      painter.badge([rackU + 73, 1.22, 50], 'STOREROOM NW01', `${state.approved.Reserved} rsv · ${state.free} free · +${state.toBuy} buy`, {
        tone: 'action',
        nodeId: state.approved.Part,
        lift: 14,
      });

      // Quarantined BR-352 (ZZ non-contact shield) crate in front right
      painter.box(426, 0.10, 0, 112, 0.52, 40, {
        tone: 'warn',
        hatched: true,
        nodeId: state.rejected.Part,
        selected: selectedId === state.rejected.Part,
      });
      painter.badge([482, 0.36, 42], `${state.rejected.Part} · ZZ`, 'Rejected shield', {
        tone: 'warn',
        nodeId: state.rejected.Part,
        selected: selectedId === state.rejected.Part,
        lift: 14,
      });
    },
    renderCompanion(ctx) {
      renderPartsDesk(ctx, facts, partsLevers);
    },
  });
}

// Spec cards from docs/experiences/15-kanban.md: [id, title, team, lane, due]. Closed cards never count against open WIP.
const KANBAN_BASE = [
  ['P-12', 'Label stock', 'Logistics', 'Assigned', 'Due 13:45+01:00'],
  ['Q-17', 'Edge marks', 'Quality', 'New', 'Due 14:30+01:00'],
  ['S-08', 'Safety brief', 'Safety', 'Closed', 'Closed'],
];
const KANBAN_OPEN = KANBAN_BASE.filter(c => c[3] !== 'Closed').length;

// Central European wall clock with its UTC offset, so a handover note is never an ambiguous bare time.
function cetStamp(now) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset' }).formatToParts(now);
  const get = type => parts.find(p => p.type === type)?.value ?? '';
  return `${get('hour')}:${get('minute')}${get('timeZoneName').replace('GMT', '')}`;
}

function renderKanbanDesk({ host, makeEl, makeSvg, requestRender }, facts, lv) {
  const cards = [...KANBAN_BASE, ...lv.staged.map((id, i) => [id, i === 0 ? 'Late trays' : 'Dry-run card', 'Production', 'New', 'Dry run'])];
  const open = cards.filter(c => c[3] !== 'Closed').length;
  const full = open >= lv.cap;
  const planned = facts[0]?.Planned ?? 100;
  const gapRow = facts.find(r => r.Hour === 9);
  const gap = gapRow ? gapRow.Good - gapRow.Planned : 0;
  const sum = rows => rows.reduce((s, r) => s + r.Good, 0);
  const plan = rows => rows.reduce((s, r) => s + r.Planned, 0);
  const feed = facts.filter(r => r.Hour <= 12);

  const wrap = deskFrame(makeEl, {
    attr: 'data-kanban-desk', value: 'wip', label: 'WIP loop and shift handover desk',
    title: 'WIP Loop & Shift Handover Desk', hint: 'Dry-run cards and handover notes never change counted output',
  });
  const bar = makeEl('div', { class: 'tw-desk-toolbar' });
  const create = makeEl('button', { type: 'button', class: 'chip tw-desk-btn', 'data-kanban-create': '', disabled: full }, 'Create card (dry run)');
  create.addEventListener('click', () => {
    if (open >= lv.cap) return;
    lv.staged.push(`K-${104 + lv.staged.length}`);
    requestRender();
    document.querySelector?.('[data-kanban-create]')?.focus?.();
  });
  const hand = makeEl('button', { type: 'button', class: 'chip tw-desk-btn', 'data-kanban-handover': '' }, 'Hand over');
  hand.addEventListener('click', () => {
    lv.handovers.push(`Handover ${lv.handovers.length + 1} \u00b7 ${cetStamp(new Date())} \u00b7 sealed ${sum(facts)} / ${plan(facts)} \u00b7 open ${cards.filter(c => c[3] !== 'Closed').map(c => c[0]).join(', ')}`);
    requestRender();
    document.querySelector?.('[data-kanban-handover]')?.focus?.();
  });
  const actions = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Card actions' });
  actions.append(create, hand);
  bar.append(
    deskStepper(makeEl, {
      label: 'Card loop cap', attr: 'kanban-cap', value: lv.cap, min: 2, max: 5, text: `${lv.cap} cards`,
      onChange: v => { lv.cap = v; lv.staged.length = Math.min(lv.staged.length, Math.max(0, v - KANBAN_OPEN)); requestRender(); },
    }),
    actions,
  );
  wrap.append(bar);

  const { svg } = deskSvg(makeSvg, { key: 'kanban', label: 'Hourly good pieces against plan and the card loop', attrs: { viewBox: '0 0 520 210' } });
  const tx = (x, y, t, anchor = 'start', cls = 'tw-desk-svg-meta') => makeSvg('text', { x, y, class: cls, 'text-anchor': anchor }, t);
  const base = 170;
  svg.append(
    tx(20, 22, `09:00 gap ${minus}${Math.abs(gap)}`),
    makeSvg('line', { x1: 20, y1: base - planned, x2: 290, y2: base - planned, class: 'tw-desk-datum' }),
  );
  facts.forEach((r, i) => {
    const x = 20 + i * 34;
    svg.append(
      makeSvg('rect', { x, y: base - r.Good, width: 26, height: r.Good, class: `tw-desk-bar${r.Hour === 9 ? ' is-critical' : ''}`, 'data-kanban-hour': r.Hour }),
      tx(x + 13, 192, String(r.Hour).padStart(2, '0'), 'middle'),
    );
  });
  const lock = makeSvg('g', { 'data-kanban-sealed': 'true', transform: 'translate(190 8)' });
  svg.append(lock);
  lock.append(
    makeSvg('rect', { x: 0, y: 8, width: 14, height: 11, rx: 2, class: 'tw-d-lock' }),
    makeSvg('path', { d: 'M3 8 V5 A4 4 0 0 1 11 5 V8', class: 'tw-d-lock-arc', fill: 'none' }),
    tx(22, 19, 'Sealed'),
  );
  cards.forEach(([id, , , status], i) => {
    const y = 28 + i * 28;
    const dry = status === 'New' && lv.staged.includes(id);
    svg.append(
      makeSvg('rect', { x: 296, y, width: 214, height: 24, rx: 4, class: `tw-desk-bar${dry ? ' is-muted' : ''}`, 'stroke-dasharray': dry ? '4 3' : undefined, 'data-kanban-card': id }),
      tx(304, y + 18, `${id} \u00b7 ${dry ? 'Dry run' : status}`),
    );
  });
  wrap.append(svg);

  const ledgerRows = [
    ['09:00 hour', `${gapRow?.Good ?? 'Unknown'} / ${planned}`, `${gap < 0 ? minus : '+'}${Math.abs(gap)}`],
    ['13:05 feed (7 h)', `${sum(feed)} / ${plan(feed)}`, `${sum(feed) - plan(feed) < 0 ? minus : '+'}${Math.abs(sum(feed) - plan(feed))}`],
    ['14:00 close (8 h)', `${sum(facts)} / ${plan(facts)}`, `${sum(facts) - plan(facts) < 0 ? minus : '+'}${Math.abs(sum(facts) - plan(facts))}`],
    ['Card loop', `${open} of ${lv.cap} cards`, full ? 'Cap reached' : `${lv.cap - open} free`],
    ...lv.handovers.map(h => [h, 'Rehearsal note', 'No count change']),
  ];
  wrap.append(deskLedger(makeEl, 'Sealed counts and session handover', [['Entry'], ['Good / planned', true], ['Variance', true]], ledgerRows));
  wrap.append(deskLedger(makeEl, 'Kanban cards and open WIP', [['Card'], ['Team'], ['Status'], ['Due']],
    cards.map(([id, title, team, status, due]) => [`${id} \u00b7 ${title}`, team, status === 'New' && lv.staged.includes(id) ? 'New \u00b7 Dry run' : status, due])));
  wrap.append(deskFoot(makeEl,
    `09:00 ${gapRow?.Good ?? 'Unknown'} vs ${planned} planned = ${minus}${Math.abs(gap)} pcs \u00b7 loop ${open} of ${lv.cap}${full ? ', cap reached' : ''} \u00b7 counted output stays sealed at ${sum(facts)} / ${plan(facts)}.`));
  host.replaceChildren(wrap);
}

// ---------------------------------------------------------------------------
// 15 MANUFACTURING KANBAN — 3D Finishing Line 04, Hourly Pace & Kanban Stand
// ---------------------------------------------------------------------------
export function mountKanbanTwin(root, facts, options = {}) {
  const kanbanLevers = { cap: 3, staged: [], handovers: [] };
  const steps = facts.map((r, idx) => ({
    index: idx,
    hour: r.Hour,
    label: `${String(r.Hour).padStart(2, '0')}:00–${String(r.Hour + 1).padStart(2, '0')}:00 · ${r.Good}/${r.Planned} pcs`,
  }));

  return mountTwinWorkbench(root, {
    id: '15',
    surfaceMode: 'dashboard',
    dashKicker: 'LEAN MANUFACTURING · SHIFT ATTAINMENT & 4-LANE KANBAN BOARD',
    dashProvenance: ({ state }) => `Finishing Line 04 · ${state.mode === 'feed1305' ? '13:05 Live Cut (7h)' : '14:00 Shift Close (8h)'}`,
    cadTitle: 'FINISHING LINE 04 · SHIFT ATTAINMENT & 4-LANE KANBAN BOARD',
    cadSubtitle: 'Morning Shift 06:00–14:00 · 100 pcs/h Target · Partial-Hour Feed Exclusion',
    taxonomyLabel: 'Lean Cell & Kanban Card Loop',
    sliderLabel: 'Shift hour inspection',
    initialStep: 3, // Highlight 09:00–10:00 (72/100 dip from late tray feed!)
    modes: [
      { id: 'feed1305', label: '13:05 Feed (7 completed h)' },
      { id: 'close1400', label: '14:00 Shift end (8 completed h)' },
    ],
    legend: [
      ['action', 'On-target hour (>= 98 pcs) / Ready'],
      ['warn', '09:00 tray shortfall (72 pcs) / Blocked'],
      ['muted', '13:00 partial hour excluded at 13:05'],
    ],
    steps,
    signal: options.signal,
    evaluate({ step, mode }) {
      const completedRows = mode === 'feed1305' ? facts.filter(r => r.Hour <= 12) : facts;
      const goodSum = completedRows.reduce((s, r) => s + r.Good, 0);
      const planSum = completedRows.reduce((s, r) => s + r.Planned, 0);
      const delta = goodSum - planSum;
      const attainment = `${((goodSum / planSum) * 100).toFixed(1)}%`;

      const hourNodes = facts.map(r => {
        const excluded = mode === 'feed1305' && r.Hour === 13;
        const gap = r.Good - r.Planned;
        const hLabel = `${String(r.Hour).padStart(2, '0')}:00`;
        return {
          id: `hr-${r.Hour}`,
          row: r,
          excluded,
          gap,
          label: `${hLabel}–${String(r.Hour + 1).padStart(2, '0')}:00 (${r.Good}/${r.Planned} pcs)`,
          badge: excluded ? 'Partial (excluded)' : `${gap >= 0 ? '+' : '−'}${Math.abs(gap)} pcs`,
          tone: excluded ? 'muted' : r.Good < 90 ? 'warn' : 'action',
          summary: excluded
            ? '13:05 feed cut excludes in-progress 13:00–14:00 hour from shift attainment'
            : r.Hour === 9
              ? '72 / 100 pcs (−28) · Tray replenishment arrived late; card K-104 blocked'
              : `Completed hour · ${r.Good} good vs ${r.Planned} planned`,
          path: `Plant → FinishingLine04 → MorningShift → HourSlot.${hLabel}`,
          facts: [
            ['Completed good pieces', `${r.Good} pcs`],
            ['Planned pace', `${r.Planned} pcs/h`],
            ['Hourly variance', `${gap >= 0 ? '+' : '−'}${Math.abs(gap)} pcs`],
            ['Feed inclusion', excluded ? 'Excluded at 13:05 (only 5 min elapsed)' : 'Counted in shift attainment'],
          ],
          rule: 'Attainment counts completed hours only: 672/700 (96.0%) at 13:05 across 7 hours; 776/800 (97.0%) at 14:00 shift close.',
        };
      });

      const activeNode = hourNodes[step.index] ?? hourNodes[0];
      return {
        stepLabel: step.label,
        mode,
        activeHour: step.hour,
        goodSum,
        planSum,
        delta,
        attainment,
        hourNodes,
        activeNode,
        kpis: [
          { label: 'Counted output', value: `${goodSum} / ${planSum}`, sub: `${completedRows.length} completed hours` },
          { label: 'Shift variance', value: `${delta >= 0 ? '+' : '−'}${Math.abs(delta)} pcs`, sub: '09:00 dip = −28 pcs', alert: delta < 0 },
          { label: 'Shift attainment', value: attainment, sub: mode === 'feed1305' ? '13:05 live cut' : '14:00 closed shift' },
          { label: 'Kanban blocker', value: 'K-104 (Blocked)', sub: '09:00 late tray feed', alert: true },
        ],
        nodes: hourNodes,
      };
    },
    buildSections({ state, selectedId, makeEl, makeSvg, uid }) {
      // Bespoke 2D Lean Shift Pace + 4-Lane Kanban Board with hourly-target datum and [data-kanban-tilted="K-104"]
      const buildKanbanSvg = () => {
        const { svg, hatchId } = createDashSvg(makeSvg, {
          uid: `${uid}-kb`,
          label: 'Finishing Line 04 hourly output against 100 pcs/h target and 4-lane Kanban stand',
          height: 248,
        });
        svg.append(
          makeSvg('text', { class: 'tw-dash-svg-title', x: '20', y: '22' }, `HOURLY OUTPUT VS 100 PCS/H TARGET & 4-LANE KANBAN STAND (${state.attainment})`),
          makeSvg('text', { class: 'tw-dash-svg-sub', x: '20', y: '40' }, 'Left: 8 shift hours (13:00 partial hour hatched at 13:05) · Right: physical Kanban WIP lanes'),
        );

        const baseY = 198;
        const maxH = 126;
        const targetY = Math.round(baseY - (100 / 110) * maxH);
        svg.append(
          makeSvg('line', { class: 'tw-dash-zero', x1: '20', y1: String(baseY), x2: '466', y2: String(baseY) }),
          makeSvg('line', { class: 'tw-dash-ref hourly-target', x1: '20', y1: String(targetY), x2: '466', y2: String(targetY) }),
          makeSvg('text', { class: 'tw-dash-axis', x: '464', y: String(targetY - 5), 'text-anchor': 'end' }, '100 pcs/h target'),
        );

        state.hourNodes.forEach((hn, i) => {
          const bx = 28 + i * 54;
          const bh = Math.max(8, Math.round((hn.row.Good / 110) * maxH));
          const sel = selectedId === hn.id || hn.row.Hour === state.activeHour;
          const g = makeSvg('g', {
            class: `tw-dash-mark${sel ? ' is-selected' : ''}`,
            'data-node-id': hn.id,
          });
          g.append(makeSvg('rect', {
            class: `tw-dash-bar is-${hn.tone}`,
            x: String(bx),
            y: String(baseY - bh),
            width: '38',
            height: String(bh),
            rx: '4',
          }));
          if (hn.excluded) {
            g.append(makeSvg('rect', {
              class: 'tw-hatch-veil',
              x: String(bx),
              y: String(baseY - bh),
              width: '38',
              height: String(bh),
              rx: '4',
              fill: `url(#${hatchId})`,
            }));
          }
          g.append(
            makeSvg('text', { class: 'tw-dash-val', x: String(bx + 19), y: String(baseY - bh - 6), 'text-anchor': 'middle' }, hn.excluded ? 'Excl' : String(hn.row.Good)),
            makeSvg('text', { class: 'tw-dash-cat', x: String(bx + 19), y: '218', 'text-anchor': 'middle' }, `${String(hn.row.Hour).padStart(2, '0')}h`),
          );
          svg.append(g);
        });

        const lanes = [
          { name: 'BLOCKED', card: 'K-104 Tray', sub: '09:00 −28 pcs', tone: 'warn', tilted: true, nodeId: 'hr-9' },
          { name: 'READY', card: 'Q-17 Seal', sub: 'Staged lot', tone: 'action', tilted: false, nodeId: 'hr-10' },
          { name: 'IN WORK', card: 'P-12 Pack', sub: 'Active cell', tone: 'action', tilted: false, nodeId: 'hr-11' },
          { name: 'DONE', card: 'S-08 Lot', sub: 'Verified', tone: 'neutral', tilted: false, nodeId: 'hr-12' },
        ];
        lanes.forEach((ln, idx) => {
          const lx = 492 + idx * 78;
          const laneG = makeSvg('g', {
            class: `tw-dash-mark${selectedId === ln.nodeId ? ' is-selected' : ''}`,
            'data-node-id': ln.nodeId,
            ...(ln.tilted ? { 'data-kanban-tilted': 'K-104' } : {}),
          });
          laneG.append(
            makeSvg('rect', { class: 'tw-dash-lane', x: String(lx), y: '56', width: '70', height: '144', rx: '6' }),
            makeSvg('text', { class: 'tw-dash-axis', x: String(lx + 35), y: '74', 'text-anchor': 'middle' }, ln.name),
            makeSvg('rect', {
              class: `tw-dash-bar is-${ln.tone}`,
              x: String(lx + 6),
              y: '92',
              width: '58',
              height: '58',
              rx: '5',
              ...(ln.tilted ? { transform: `rotate(-4 ${lx + 35} 121)` } : {}),
            }),
            makeSvg('text', { class: 'tw-dash-val', x: String(lx + 35), y: '118', 'text-anchor': 'middle' }, ln.card.split(' ')[0]),
            makeSvg('text', { class: 'tw-dash-axis', x: String(lx + 35), y: '136', 'text-anchor': 'middle' }, ln.card.split(' ')[1] || ''),
            makeSvg('text', { class: 'tw-dash-axis', x: String(lx + 35), y: '184', 'text-anchor': 'middle' }, ln.sub),
          );
          svg.append(laneG);
        });
        return svg;
      };

      const hourRows = state.hourNodes.map(hn => ({
        id: hn.id,
        tone: hn.tone,
        cells: [
          `${String(hn.row.Hour).padStart(2, '0')}:00–${String(hn.row.Hour + 1).padStart(2, '0')}:00`,
          String(hn.row.Planned),
          String(hn.row.Good),
          hn.excluded ? 'Excluded' : `${hn.gap >= 0 ? '+' : '−'}${Math.abs(hn.gap)}`,
          { pill: hn.excluded ? 'Partial hour' : hn.row.Hour === 9 ? 'K-104 tray delay' : 'Counted', tone: hn.tone },
        ],
      }));

      const varBars = state.hourNodes.map(hn => ({
        id: hn.id,
        label: `${String(hn.row.Hour).padStart(2, '0')}:00 slot`,
        value: hn.excluded ? 0 : hn.gap,
        text: hn.excluded ? 'Excluded at 13:05 cut' : `${hn.gap >= 0 ? '+' : '−'}${Math.abs(hn.gap)} pcs`,
        tone: hn.tone,
        suppressed: hn.excluded,
      }));

      const cutCols = [
        { label: '13:05 Cut (7h)', value: 672, text: '672 / 700 (96.0%)', tone: 'action' },
        { label: '14:00 Close (8h)', value: 776, text: '776 / 800 (97.0%)', tone: 'action' },
        { label: '09:00 Loss (K-104)', value: 28, text: '−28 pcs tray wait', tone: 'warn' },
      ];

      const cutRows = [
        { cells: ['13:05 Live feed cut', '7 completed hours (06:00–13:00)', '672 / 700 pcs', '96.0%', { pill: '13:00 excluded', tone: 'action' }] },
        { cells: ['14:00 Shift close', '8 completed hours (06:00–14:00)', '776 / 800 pcs', '97.0%', { pill: 'Final handover', tone: 'action' }] },
        { id: 'hr-9', tone: 'warn', cells: ['Card K-104 blocker', '09:00–10:00 late tray feed', '72 / 100 pcs', '−28 pcs', { pill: 'Root cause', tone: 'warn' }] },
      ];

      return [
        {
          label: 'Shift Pace & WIP',
          summary: `Finishing Line 04 stands at ${state.goodSum}/${state.planSum} good pieces (${state.attainment} attainment), with 09:00–10:00 (−28 pcs) isolated to blocked Kanban card K-104.`,
          visual: buildKanbanSvg(),
          table: renderDashTable(makeEl, {
            caption: 'Morning shift hourly pace and Kanban inclusion status',
            columns: [
              { label: 'Hour window' },
              { label: 'Target', numeric: true },
              { label: 'Good pcs', numeric: true },
              { label: 'Variance', numeric: true },
              { label: 'Kanban status' },
            ],
            rows: hourRows,
            selectedId,
          }),
          footnote: 'Partial in-progress hours (only 5 minutes elapsed at 13:05) are excluded from shift attainment rather than distorting the live pace denominator.',
        },
        {
          label: 'Hourly Variance',
          summary: 'Signed hourly output variance against the 100 pcs/h standard across all morning shift slots.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: 'SIGNED HOURLY OUTPUT VARIANCE VS 100 PCS/H PACE',
            subtitle: 'Click 09:00 slot to inspect late tray replenishment impact on Finishing Line 04',
            items: varBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Hourly variance ledger',
            columns: [
              { label: 'Slot' },
              { label: 'Planned', numeric: true },
              { label: 'Good', numeric: true },
              { label: 'Delta', numeric: true },
              { label: 'Note' },
            ],
            rows: hourRows,
            selectedId,
          }),
        },
        {
          label: 'Feed Cut Rules',
          summary: 'Comparison of 13:05 live telemetry cut versus 14:00 completed shift handover.',
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: 'COUNTED SHIFT OUTPUT BY FEED CUTOFF (PCS)',
            subtitle: 'Completed-hour gating prevents a false 84% alarm at 13:05',
            items: cutCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Shift cutoff governance and handover summary',
            columns: [
              { label: 'Cutoff' },
              { label: 'Included scope' },
              { label: 'Good / Plan', numeric: true },
              { label: 'Attainment', numeric: true },
              { label: 'Posture' },
            ],
            rows: cutRows,
            selectedId,
          }),
        },
      ];
    },
    renderCompanion(ctx) {
      renderKanbanDesk(ctx, facts, kanbanLevers);
    },
  });
}
