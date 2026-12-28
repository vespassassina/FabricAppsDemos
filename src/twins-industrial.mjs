// Industrial & engineering 3D CAD system twins:
// 03 Root Cause Investigator · 14 Spare Parts Assistant · 15 Manufacturing Kanban

import { formatMoney } from './shell.mjs';
import { mountTwinWorkbench, deskFrame, deskSegment, deskStepper, deskSvg, deskLedger, deskFoot, eurText } from './twin-stage.mjs';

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

  const deskState = {
    knowledgeCut: 'at-stop',
    incidentId: 'INC-301',
    hypothesis: 'HYP-THERM',
    stance: 'all',
    expandUpstream: false,
  };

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

  const EVIDENCE_ROWS = [
    {
      id: 'EV-101',
      line: 'Filler',
      asset: 'AST-FIL-01',
      title: 'Heat spike (+4.4 C on drive bearing)',
      observed: '09:46 UTC (-14m)',
      recorded: '09:46 UTC',
      clock: 'PTP synced',
      hypothesis: 'HYP-THERM',
      stance: 'supports',
      lateRecorded: false,
    },
    {
      id: 'EV-102',
      line: 'Filler',
      asset: 'AST-UTL-01',
      title: 'Supply pressure drop (-0.35 bar)',
      observed: '09:56 UTC (-4m)',
      recorded: '09:56 UTC',
      clock: 'PTP synced',
      hypothesis: 'HYP-PRESS',
      stance: 'supports',
      lateRecorded: false,
    },
    {
      id: 'EV-103',
      line: 'Filler',
      asset: 'AST-FIL-02',
      title: 'Turret safety interlock trip',
      observed: '09:59 UTC (-1m)',
      recorded: '09:59 UTC',
      clock: 'PLC seq 4412',
      hypothesis: 'HYP-THERM',
      stance: 'supports',
      lateRecorded: false,
    },
    {
      id: 'INSP-0950',
      line: 'Filler',
      asset: 'AST-FIL-01',
      title: 'Manual seal wear check (observed before stop, logged next shift)',
      observed: '09:50 UTC (-10m)',
      recorded: 'Next day 08:15 UTC',
      clock: 'Handheld log (late)',
      hypothesis: 'HYP-THERM',
      stance: 'supports',
      lateRecorded: true,
    },
    {
      id: 'RUN-CTRL-088',
      line: 'Filler',
      asset: 'AST-FIL-01',
      title: 'Matched normal run (same SKU & 30m duration): routine +4.1 C heat spike with 0m stop',
      observed: 'Prior shift 02:00..02:30 UTC',
      recorded: 'Prior shift 02:31 UTC',
      clock: 'PTP synced',
      hypothesis: 'ALL',
      stance: 'contradicts',
      lateRecorded: false,
    },
  ];

  return mountTwinWorkbench(root, {
    id: '03',
    cadTitle: 'FILLER & PACKING WORKCELLS · PRECURSOR VS UNIONED DOWNTIME',
    cadSubtitle: 'ISA-88 Stop Tree · Candidate Signals [-15m..0m] · Non-Additive Merged Stops',
    taxonomyLabel: 'ISA-88 Equipment & Event Tree',
    sliderLabel: 'Incident replay minute',
    initialStep: timelineTicks.length - 1,
    modes: [
      { id: 'full', label: 'Full window (+30m)' },
      { id: 'onset', label: 'Freeze at stop onset (0m)' },
    ],
    legend: [
      ['warn', 'Active stop / merged hold'],
      ['action', 'Running equipment / cleared check'],
      ['neutral', 'Candidate precursor signal (unproven)'],
    ],
    rigConfig: { originX: 168, datumY: 322, sy: 0.23, dx: -52, dy: -28, pivot: [275, 45, 76] },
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
          summary: `${precursors.map(p => p.Event).join(', ') || 'No signals yet'} · Raw ${rawStop}m → Unioned ${unioned.minutes}m`,
          path: `Plant → PackagingArea → ${lineName}Cell → StopIntervalUnion`,
          facts: [
            ['Unioned stop time', `${unioned.minutes} min (raw overlapping sum: ${rawStop} min)`],
            ['Pre-stop candidates', precursors.map(p => `${p.Event} (${p.StartMinute}..${p.EndMinute}m)`).join(' · ') || 'None in window'],
            ['Post-onset checks', mode === 'onset' ? 'Withheld at 0m cut' : (postSignals.map(p => `${p.Event} (+${p.StartMinute}m)`).join(' · ') || 'None')],
            ['Causation status', 'Candidate temporal correlation only — mechanical inspection required'],
          ],
          rule: 'Overlapping stops (e.g. Filler Stop [0..20m] ∪ Reset hold [10..30m] = 30m) are unioned before totalling. Precursor timing never asserts proven causation.',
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
          { label: 'Filler unioned stop', value: `${lines[0].unionedMinutes} min`, sub: `Raw sum ${lines[0].rawStop} min`, alert: lines[0].unionedMinutes > 0 },
          { label: 'Packing unioned stop', value: `${lines[1].unionedMinutes} min`, sub: `Raw sum ${lines[1].rawStop} min`, alert: lines[1].unionedMinutes > 0 },
          { label: 'Overlap deduplicated', value: `${totalRaw - totalUnioned} min`, sub: 'Prevented double-count' },
          { label: 'Candidate signals', value: `${allSignals.length}`, sub: mode === 'onset' ? 'Pre-stop [-15..0m] only' : 'Observed up to cursor' },
        ],
        nodes: lines,
      };
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);

      // Back lane: FILLER LINE (v = 1.28), Front lane: PACKING LINE (v = 0.18)
      state.lines.forEach((line, idx) => {
        const v = idx === 0 ? 1.28 : 0.18;
        const selected = selectedId === line.id;
        // Infeed Drive Motor
        painter.box(0, v, 0, 56, 0.56, 46, { tone: line.precursors.length ? 'neutral' : 'action', nodeId: line.id, selected });
        // Main Rotary Turret (Filler) or Case Packer (Packing)
        if (idx === 0) {
          painter.cylinderV(124, v + 0.28, 0, 38, 0.34, 82, { tone: line.tone, nodeId: line.id, selected });
          painter.box(184, v + 0.04, 0, 52, 0.48, 54, { tone: line.halted ? 'warn' : 'neutral', nodeId: line.id, selected });
        } else {
          painter.box(92, v, 0, 88, 0.56, 66, { tone: line.tone, nodeId: line.id, selected });
          painter.box(200, v + 0.06, 0, 44, 0.44, 42, { tone: line.halted ? 'warn' : 'neutral', nodeId: line.id, selected });
        }
        painter.pipe([[56, v + 0.28, 22], [248, v + 0.28, 22]], {
          tone: line.halted ? 'warn' : 'action',
          pulse: !line.halted,
          thick: true,
        });
        painter.badge([124, v + 0.28, idx === 0 ? 86 : 70], line.lineName.toUpperCase(), `${line.unionedMinutes}m unioned`, {
          tone: line.tone,
          nodeId: line.id,
          selected,
          lift: 15,
        });

        // Right half (u = 278..548): 3D Extruded Timeline (-15m .. +30m => 45m span = 270u, 6u/min)
        const uOf = min => 278 + (min + 15) * 6;
        // Baseline rail + 0m Stop Onset datum gate
        painter.pipe([[uOf(-15), v + 0.28, 8], [uOf(30), v + 0.28, 8]], { tone: 'neutral' });
        painter.box(uOf(0) - 2, v + 0.04, 0, 4, 0.48, 56, { tone: 'warn' });

        // Precursor signals as elevated CAD blocks
        for (const sig of line.precursors) {
          const su = uOf(sig.StartMinute);
          const sw = Math.max(10, (Math.min(sig.EndMinute, state.capMinute) - sig.StartMinute) * 6);
          painter.box(su, v + 0.14, 12, sw, 0.28, 22, { tone: 'neutral', nodeId: line.id });
        }
        // Unioned Stop Intervals as solid crimson/comparison CAD monoliths (no double-height stacking!)
        for (const [sMin, eMin] of line.mergedSpans) {
          const su = uOf(sMin);
          const sw = Math.max(8, (eMin - sMin) * 6);
          painter.box(su, v + 0.08, 0, sw, 0.42, 42, { tone: 'warn', nodeId: line.id, selected });
        }
      });

      // Scrubber cursor gate across both lines
      const cu = 278 + (state.capMinute + 15) * 6;
      // fault-onset: 0 min datum gate on the upstream propagation path
      painter.pipe([[278 + 15 * 6, 0.1, 58], [278 + 15 * 6, 1.85, 58]], { tone: 'warn' });
      painter.badge([278 + 15 * 6, 1.85, 60], 'FAULT ONSET', '0 min datum', { tone: 'warn', lift: 12 });
      // downtime-bracket: unioned span across the alarm cascade (never the naive per-line sum)
      const plant = unionStopMinutes(facts, state.capMinute);
      if (plant.merged.length) {
        const bs = 278 + (plant.merged[0][0] + 15) * 6;
        const be = 278 + (plant.merged[plant.merged.length - 1][1] + 15) * 6;
        painter.dimension([bs, 1.95, 74], [be, 1.95, 74], `Unioned downtime ${plant.minutes} min`);
      }
      painter.pipe([[cu, 0.1, 62], [cu, 1.85, 62]], { tone: 'action', dashed: true });
      painter.badge([cu, 0.98, 66], `T = ${state.capMinute >= 0 ? `+${state.capMinute}` : state.capMinute}m`, 'Replay cursor', {
        tone: 'action',
        lift: 12,
      });
    },
    renderCompanion({ host, makeEl, makeSvg, state, pickNode, requestRender }) {
      let wrap = host.childNodes?.[0];
      if (!wrap || wrap.getAttribute?.('data-rca-desk') !== 'investigation') {
        wrap = makeEl('section', {
          class: 'tw-companion-card tw-rca-desk',
          'data-rca-desk': 'investigation',
          'aria-label': 'Root cause investigation desk',
        });
        host.replaceChildren(wrap);
      } else {
        wrap.replaceChildren();
      }

      const head = makeEl('div', { class: 'tw-companion-head' });
      head.append(
        makeEl('strong', {}, 'Investigation Desk · Knowledge Cut & Two-Sided Evidence'),
        makeEl('span', { class: 'tw-companion-hint' }, 'Temporal proximity is a lead to review, never proof of causation'),
      );
      wrap.append(head);

      // Toolbar: Knowledge cut (At stop vs At review) + 1-hop upstream neighbour toggle
      const bar = makeEl('div', { class: 'tw-desk-toolbar' });
      const cutGroup = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Knowledge cut' });
      [
        ['at-stop', 'At stop (10:00 UTC)'],
        ['at-review', 'At review (Next-day snapshot)'],
      ].forEach(([id, label]) => {
        const active = deskState.knowledgeCut === id;
        const btn = makeEl('button', {
          type: 'button',
          class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
          'data-rca-cut': id,
          'aria-pressed': active ? 'true' : 'false',
        }, label);
        btn.addEventListener('click', () => {
          deskState.knowledgeCut = id;
          requestRender();
        });
        cutGroup.append(btn);
      });

      const hopBtn = makeEl('button', {
        type: 'button',
        class: `chip tw-desk-btn${deskState.expandUpstream ? ' is-active' : ''}`,
        'data-rca-expand-hop': 'upstream',
        'aria-pressed': deskState.expandUpstream ? 'true' : 'false',
      }, deskState.expandUpstream ? 'Upstream manifold expanded (1 hop)' : 'Expand 1-hop upstream');
      hopBtn.addEventListener('click', () => {
        deskState.expandUpstream = !deskState.expandUpstream;
        requestRender();
      });
      bar.append(cutGroup, hopBtn);
      wrap.append(bar);

      // 3-pane workbench: Incident queue | Directed causal graph + relative lanes | Hypothesis notebook
      const grid = makeEl('div', { class: 'tw-desk-grid' });

      // 1) Closed-incident queue
      const queueCol = makeEl('div', { class: 'tw-desk-pane' });
      queueCol.append(makeEl('h4', { class: 'tw-desk-title' }, 'Closed-incident queue'));
      for (const inc of INCIDENTS) {
        const active = deskState.incidentId === inc.id;
        const card = makeEl('button', {
          type: 'button',
          class: `tw-desk-item${active ? ' is-selected' : ''}`,
          'data-incident-id': inc.id,
          'aria-pressed': active ? 'true' : 'false',
        });
        card.append(
          makeEl('strong', {}, `${inc.id} · ${inc.line}`),
          makeEl('span', { class: 'tw-desk-meta' }, `${inc.asset} · ${inc.window}`),
          makeEl('span', { class: 'tw-desk-sub' }, inc.raw),
        );
        card.addEventListener('click', () => {
          deskState.incidentId = inc.id;
          pickNode(`line-${inc.line}`);
        });
        queueCol.append(card);
      }

      // 2) Centre causal graph + shared relative-minute lanes
      const graphCol = makeEl('div', { class: 'tw-desk-pane' });
      graphCol.append(makeEl('h4', { class: 'tw-desk-title' }, 'Directed asset topology (categorical nodes, cycle-capped)'));
      const gSvg = makeSvg('svg', {
        class: 'tw-desk-svg',
        viewBox: '0 0 460 168',
        role: 'img',
        'aria-label': 'Directed equipment topology and valid links at active knowledge cut',
        'data-rca-graph': 'causal',
      });
      // Directed edges (categorical nodes, equal 124x36 size)
      gSvg.append(
        makeSvg('line', { x1: 136, y1: 36, x2: 168, y2: 36, class: 'tw-desk-edge' }),
        makeSvg('line', { x1: 292, y1: 36, x2: 324, y2: 36, class: 'tw-desk-edge is-alert' }),
        makeSvg('line', { x1: 386, y1: 54, x2: 386, y2: 96, class: 'tw-desk-edge' }),
        makeSvg('path', {
          d: 'M 324 114 C 260 114 230 88 230 54',
          class: 'tw-desk-edge is-dashed',
          'data-edge-cycle': 'visited-cap',
        }),
      );
      const drawGraphNode = (x, y, code, sub, mod = '') => {
        const g = makeSvg('g', { class: `tw-desk-gnode ${mod}`.trim() });
        g.append(
          makeSvg('rect', { x, y, width: 124, height: 36, rx: 6, class: 'tw-desk-gbox' }),
          makeSvg('text', { x: x + 62, y: y + 23, 'text-anchor': 'middle', class: 'tw-desk-gtext' }, code),
        );
        if (sub) g.setAttribute('aria-label', `${code}: ${sub}`);
        gSvg.append(g);
      };
      drawGraphNode(12, 18, deskState.expandUpstream ? 'AST-UTL-01' : '+1 Upstream', 'Manifold', deskState.expandUpstream ? 'is-active' : 'is-muted');
      drawGraphNode(168, 18, 'AST-FIL-01', 'Infeed Drive', 'is-active');
      drawGraphNode(324, 18, 'AST-FIL-02', 'Rotary Turret', 'is-warn');
      drawGraphNode(324, 96, 'AST-PAK-01', 'Case Packer', 'is-warn');
      if (deskState.knowledgeCut === 'at-review') {
        gSvg.append(makeSvg('line', { x1: 136, y1: 114, x2: 196, y2: 54, class: 'tw-desk-edge is-dashed' }));
        drawGraphNode(12, 96, 'INSP-0950', 'Late seal log', 'is-muted');
      } else {
        gSvg.append(
          makeSvg('text', { x: 18, y: 120, class: 'tw-desk-gsub' }, 'Cut = 10:00 UTC (stop)'),
        );
      }
      gSvg.append(makeSvg('text', { x: 18, y: 156, class: 'tw-desk-gsub' }, 'Cycle return capped at 1 visit'));
      graphCol.append(gSvg);

      const tSvg = makeSvg('svg', {
        class: 'tw-desk-svg',
        viewBox: '0 0 460 148',
        role: 'img',
        'aria-label': 'Relative-minute precursor ticks and unioned stop intervals by line',
        'data-rca-timeline': 'lanes',
      });
      const xMin = m => Math.round(108 + ((m + 15) / 45) * 332);
      tSvg.append(
        makeSvg('line', { x1: xMin(0), y1: 28, x2: xMin(0), y2: 134, class: 'tw-desk-datum' }),
        makeSvg('text', { x: xMin(-15), y: 20, class: 'tw-desk-gsub' }, '-15m'),
        makeSvg('text', { x: xMin(0) - 10, y: 20, class: 'tw-desk-gtext' }, '0m'),
        makeSvg('text', { x: xMin(30) - 34, y: 20, class: 'tw-desk-gsub' }, '+30m'),
        makeSvg('text', { x: 12, y: 66, class: 'tw-desk-gtext' }, 'Filler'),
        makeSvg('text', { x: 12, y: 114, class: 'tw-desk-gtext' }, 'Packing'),
        makeSvg('line', { x1: xMin(-15), y1: 60, x2: xMin(30), y2: 60, class: 'tw-desk-rail' }),
        makeSvg('line', { x1: xMin(-15), y1: 108, x2: xMin(30), y2: 108, class: 'tw-desk-rail' }),
      );
      for (const m of [-14, -4, -1]) {
        tSvg.append(makeSvg('circle', { cx: xMin(m), cy: 60, r: 4.5, class: 'tw-desk-tick' }));
      }
      for (const m of [-9, -2]) {
        tSvg.append(makeSvg('circle', { cx: xMin(m), cy: 108, r: 4.5, class: 'tw-desk-tick' }));
      }
      const fillerMerged = state.lines[0]?.mergedSpans ?? [[0, 30]];
      for (const [s, e] of fillerMerged) {
        tSvg.append(makeSvg('rect', {
          x: xMin(s),
          y: 48,
          width: Math.max(6, xMin(e) - xMin(s)),
          height: 22,
          rx: 4,
          class: 'tw-desk-stopbar',
        }));
      }
      const packingMerged = state.lines[1]?.mergedSpans ?? [[0, 12], [16, 26]];
      for (const [s, e] of packingMerged) {
        tSvg.append(makeSvg('rect', {
          x: xMin(s),
          y: 96,
          width: Math.max(6, xMin(e) - xMin(s)),
          height: 22,
          rx: 4,
          class: 'tw-desk-stopbar',
        }));
      }
      graphCol.append(tSvg);

      // 3) Evidence notebook with hypothesis + Supports / Contradicts stance partition
      const noteCol = makeEl('div', { class: 'tw-desk-pane' });
      noteCol.append(makeEl('h4', { class: 'tw-desk-title' }, 'Read-only evidence notebook'));

      const hypRow = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Hypothesis' });
      [
        ['HYP-THERM', 'Thermal excursion'],
        ['HYP-PRESS', 'Manifold pressure'],
      ].forEach(([id, label]) => {
        const active = deskState.hypothesis === id;
        const btn = makeEl('button', {
          type: 'button',
          class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
          'data-rca-hypothesis': id,
          'aria-pressed': active ? 'true' : 'false',
        }, label);
        btn.addEventListener('click', () => {
          deskState.hypothesis = id;
          requestRender();
        });
        hypRow.append(btn);
      });

      const stanceRow = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Assessment stance' });
      [
        ['all', 'All'],
        ['supports', 'Supports'],
        ['contradicts', 'Contradicts'],
      ].forEach(([id, label]) => {
        const active = deskState.stance === id;
        const btn = makeEl('button', {
          type: 'button',
          class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
          'data-rca-stance': id,
          'aria-pressed': active ? 'true' : 'false',
        }, label);
        btn.addEventListener('click', () => {
          deskState.stance = id;
          requestRender();
        });
        stanceRow.append(btn);
      });
      noteCol.append(hypRow, stanceRow);

      const visibleEvidence = EVIDENCE_ROWS.filter(ev => {
        if (ev.lateRecorded && deskState.knowledgeCut === 'at-stop') return false;
        if (ev.hypothesis !== 'ALL' && ev.hypothesis !== deskState.hypothesis && deskState.stance !== 'all') return false;
        if (deskState.stance !== 'all' && ev.stance !== deskState.stance) return false;
        return true;
      });

      const evList = makeEl('div', { class: 'tw-desk-list' });
      for (const ev of visibleEvidence) {
        const item = makeEl('div', {
          class: `tw-desk-ev is-${ev.stance}`,
          'data-evidence-id': ev.id,
        });
        item.append(
          makeEl('strong', {}, `${ev.id} · ${ev.stance === 'contradicts' ? 'Contradicts' : 'Supports'}`),
          makeEl('span', { class: 'tw-desk-meta' }, ev.title),
          makeEl('span', { class: 'tw-desk-sub' }, `Observed ${ev.observed} · Recorded ${ev.recorded} · ${ev.clock}`),
        );
        evList.append(item);
      }
      noteCol.append(evList);

      grid.append(queueCol, graphCol, noteCol);
      wrap.append(grid);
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
    cadTitle: 'FINISHING LINE 04 · SHIFT PACE TOWERS & 4-LANE KANBAN STAND',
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
    rigConfig: { originX: 165, datumY: 320, sy: 0.23, dx: -50, dy: -27, pivot: [275, 45, 78] },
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
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);

      // Back: Finishing Line 04 Conveyor Stations + 8 Hourly Pace Towers
      painter.box(0, 1.38, 0, 356, 0.56, 22, { tone: 'neutral' });
      painter.pipe([[8, 1.66, 26], [348, 1.66, 26]], {
        tone: state.activeHour === 9 ? 'warn' : 'action',
        pulse: state.activeHour !== 9,
        thick: true,
      });

      // Andon Stack Tower on Line 04
      painter.cylinderV(26, 1.66, 22, 10, 0.12, 54, { tone: state.activeHour === 9 ? 'warn' : 'action' });
      painter.badge([26, 1.66, 78], 'LINE 04 ANDON', state.attainment, {
        tone: state.activeHour === 9 ? 'warn' : 'action',
        lift: 14,
      });

      // 8 Hourly Pace Towers along Finishing Line 04
      state.hourNodes.forEach((hn, i) => {
        const u = 62 + i * 36;
        const h = Math.max(18, Math.round((hn.row.Good / 110) * 86));
        const isCurrent = hn.row.Hour === state.activeHour;
        painter.box(u, 1.42, 22, 26, 0.46, h, {
          tone: hn.tone,
          hatched: hn.excluded,
          nodeId: hn.id,
          selected: selectedId === hn.id || isCurrent,
        });
        if (hn.row.Hour === 9 || hn.excluded || isCurrent) {
          painter.badge([u + 13, 1.65, 22 + h], `${String(hn.row.Hour).padStart(2, '0')}:00`, hn.excluded ? 'Excl.' : `${hn.row.Good}`, {
            tone: hn.tone,
            nodeId: hn.id,
            selected: selectedId === hn.id,
            lift: 13,
          });
        }
      });

      // hourly-target: horizontal 100 pcs/h datum plane across the 4-lane stand and pace towers
      painter.quad([[56, 1.36, 22 + 78], [356, 1.36, 22 + 78], [356, 1.9, 22 + 78], [56, 1.9, 22 + 78]], { tone: 'neutral', translucent: true });
      painter.badge([356, 1.9, 100], 'HOURLY TARGET', '100 pcs/h pace', { tone: 'neutral', lift: 10 });

      // Right & Foreground: 4-Stage Physical Kanban Board Stand (Blocked, Ready, In work, Done)
      const lanes = [
        ['BLOCKED', 'K-104 Tray', 'warn'],
        ['READY', 'Q-17 Seal', 'action'],
        ['IN WORK', 'P-12 Pack', 'action'],
        ['DONE', 'S-08 Lot', 'neutral'],
      ];
      lanes.forEach(([colName, cardTitle, tone], idx) => {
        const u = 384 + idx * 46;
        // Board column frame + 3 recessed horizontal card slot rails
        painter.box(u, 0.32, 0, 38, 0.96, 88, { tone: 'neutral' });
        for (const slotZ of [18, 44, 68]) {
          painter.pipe([[u + 3, 0.28, slotZ], [u + 35, 0.28, slotZ]], { tone: 'neutral' });
        }
        if (idx === 0) {
          // Physically tilted amber K-104 blocker card pitched forward out of its slot
          painter.quad([
            [u + 4, 0.34, 34],
            [u + 34, 0.34, 34],
            [u + 34, 0.14, 72],
            [u + 4, 0.14, 72],
          ], {
            tone: 'warn',
            nodeId: 'hr-9',
            attrs: { 'data-kanban-tilted': 'K-104' },
          });
        } else {
          painter.box(u + 4, 0.42, 38, 30, 0.76, 32, { tone });
        }
        painter.badge([u + 19, 0.80, 90], colName, cardTitle, { tone, lift: 14 });
      });

      // Foreground Tray Buffer Dock showing 09:00 Late Tray Feed
      painter.box(74, 0.12, 0, 168, 0.54, 34, { tone: state.activeHour === 9 ? 'warn' : 'neutral' });
      painter.badge([158, 0.39, 36], 'TRAY INFEED BUFFER', '09:00 −28 pcs dip · K-104', {
        tone: 'warn',
        nodeId: 'hr-9',
        lift: 13,
      });
    },
    renderCompanion(ctx) {
      renderKanbanDesk(ctx, facts, kanbanLevers);
    },
  });
}
