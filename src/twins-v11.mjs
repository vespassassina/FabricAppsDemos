// D68 3D trimetric CAD spatial twins for 16 Grid, 17 Pharma, and 18 Telecom.
// Built on mountTwinWorkbench: token-pure, zero raw colours, zero operational writeback.

import { mountTwinWorkbench } from './twin-stage.mjs';
import {
  GRID_TWIN_STEPS,
  PHARMA_TWIN_LOTS,
  TELECOM_TWIN_STEPS,
  evaluateGridWindow,
  evaluateLotEligibility,
  evaluateSliceWindow,
} from './v11-data.mjs';

// ---------------------------------------------------------------------------
// 16 GRID & BESS DISPATCH · 110/20 kV Switchyard, Transformers & BESS Bank
// ---------------------------------------------------------------------------
export function mountGridTwin(root, _facts, options = {}) {
  return mountTwinWorkbench(root, {
    id: '16',
    cadTitle: 'NORTHPORT 110/20 KV SUBSTATION SWITCHYARD & CONTAINERIZED BESS',
    cadSubtitle: 'Apparent Vector MVA Thermal Envelope · FCR Reserve Floor · Silent RTU Veil',
    taxonomyLabel: 'Substation & Storage Ontology',
    sliderLabel: '5-minute SCADA replay window',
    initialStep: 2,
    modes: [
      { id: 'fcr20', label: 'Reserve floor: 20% FCR baseline' },
      { id: 'fcr40', label: 'Reserve floor: 40% FCR winter rule' },
    ],
    legend: [
      ['action', 'Feeder within apparent MVA limit / usable BESS'],
      ['warn', 'Thermal overload (MVA >= 100%) or FCR-constrained'],
      ['muted', 'Silent RTU telemetry (Unknown, never 0 MVA)'],
    ],
    rigConfig: { originX: 168, datumY: 320, sy: 0.23, dx: -52, dy: -28, pivot: [270, 48, 80] },
    steps: GRID_TWIN_STEPS,
    streamDomain: 'grid',
    silentAssets: ['FDR-06', 'F-14'],
    signal: options.signal,
    evaluate({ step, mode, stress = 0 }) {
      const fcrFloorPct = mode === 'fcr40' ? 40 : 20;
      const qFactor = Math.max(0.4, 1 - stress * 0.015);
      const adjustedFeeders = step.feeders.map(f => ({
        ...f,
        reactiveMvar: f.reactiveMvar === null ? null : Math.round(f.reactiveMvar * qFactor * 100) / 100,
      }));
      const evaluated = evaluateGridWindow({
        feeders: adjustedFeeders,
        bess: [
          {
            id: 'BESS-A',
            capacityMwh: 20.0,
            soePct: step.bessSoePct,
            fcrFloorPct,
            minHardwareSocPct: 12,
            dischargeEfficiency: 0.92,
            maxMw: 10.0,
          },
        ],
      });

      const bess = evaluated.bess[0];
      const feederNodes = evaluated.feeders.map((f, idx) => {
        const silent = f.state === 'Unknown';
        const overloaded = (f.loadingPct ?? 0) >= 100;
        return {
          id: f.id,
          kind: 'feeder',
          idx,
          data: f,
          label: `${f.id} · ${f.name}`,
          badge: silent ? 'RTU silent' : `${f.apparentMva.toFixed(1)} MVA (${f.loadingPct.toFixed(0)}%)`,
          tone: silent ? 'muted' : overloaded || f.loadingPct >= 88 ? 'warn' : 'action',
          summary: silent
            ? `Rated ${f.ratedMva} MVA · RTU silent > 5m (withheld from headroom)`
            : `Active ${f.activeMw.toFixed(1)} MW · Reactive ${f.reactiveMvar.toFixed(1)} MVAr → ${f.apparentMva.toFixed(1)} / ${f.ratedMva} MVA`,
          path: `Substation.Northport → ${f.zone} → Feeder.${f.id}`,
          facts: [
            ['Apparent vs Active', silent ? 'Unknown (RTU silent)' : `${f.apparentMva.toFixed(2)} MVA apparent vs ${f.activeMw.toFixed(2)} MW active (PF ${f.powerFactor.toFixed(2)})`],
            ['Thermal ceiling', `${f.ratedMva.toFixed(1)} MVA continuous conductor limit`],
            ['Dispatch attribution', f.attribution],
            ['Safety boundary', 'Read-only SCADA twin; zero breaker or market actuation'],
          ],
          rule: 'Thermal overload follows apparent power sqrt(MW^2 + MVAr^2), never active MW alone. Silent RTUs remain Unknown.',
        };
      });

      const bessNode = {
        id: bess.id,
        kind: 'bess',
        idx: 4,
        data: bess,
        label: `${bess.id} · LFP Storage Array`,
        badge: `${bess.usableMwh.toFixed(2)} MWh usable`,
        tone: bess.usableMwh < 3.0 ? 'warn' : 'action',
        summary: `SoE ${bess.soePct}% of ${bess.capacityMwh} MWh · ${fcrFloorPct}% FCR + 12% SoC floor · 92% inv.`,
        path: 'Substation.Northport → Bus-B → BESSUnit.BESS-A',
        facts: [
          ['Gross State of Energy', `${bess.soePct}% (${((bess.soePct / 100) * bess.capacityMwh).toFixed(2)} MWh)`],
          ['Locked floors', `${fcrFloorPct}% FCR reserve + 12% hardware minimum`],
          ['Usable peak-shaving', `${bess.usableMwh.toFixed(2)} MWh (${bess.sustainedHoursAtMax} h at ${bess.maxMw} MW)`],
          ['Safety boundary', 'Synthetic dispatch rehearsal only; zero inverter setpoint writes'],
        ],
        rule: 'Contracted FCR megawatt-hours and minimum cell SoC are subtracted before inverter efficiency is applied.',
      };

      const peakFeeder = evaluated.feeders
        .filter(f => f.loadingPct !== null)
        .sort((a, b) => b.loadingPct - a.loadingPct)[0];

      return {
        stepLabel: `${step.label} · ${evaluated.summary.overloadCount} thermal overload`,
        fcrFloorPct,
        bess,
        nodes: [...feederNodes, bessNode],
        kpis: [
          {
            label: 'Peak feeder thermal load',
            value: peakFeeder ? `${peakFeeder.apparentMva.toFixed(1)} MVA` : 'Unknown',
            sub: peakFeeder ? `${peakFeeder.id} at ${peakFeeder.loadingPct.toFixed(0)}% (active ${peakFeeder.activeMw.toFixed(1)} MW)` : 'No live feeders',
            alert: (peakFeeder?.loadingPct ?? 0) >= 100,
          },
          {
            label: `Usable BESS (${fcrFloorPct}% FCR)`,
            value: `${bess.usableMwh.toFixed(2)} MWh`,
            sub: `SoE ${bess.soePct}% · ${bess.sustainedHoursAtMax} h @ 10 MW`,
            alert: bess.usableMwh < 3.0,
          },
          {
            label: 'Curtailed export (ORD-19)',
            value: '3.0 MW',
            sub: 'Attributed to market order, not fault',
          },
          {
            label: 'Reporting RTUs',
            value: `${evaluated.summary.reportingFeeders} / ${evaluated.summary.totalFeeders}`,
            sub: evaluated.summary.reportingFeeders < evaluated.summary.totalFeeders ? 'FDR-06 silent (withheld)' : 'All feeders live',
            alert: evaluated.summary.reportingFeeders < evaluated.summary.totalFeeders,
          },
        ],
      };
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);

      // Overhead 110 kV / 20 kV busbar backbone & step-down transformers
      painter.box(30, 1.55, 0, 140, 0.52, 68, { tone: 'neutral' });
      painter.cylinderV(72, 1.80, 68, 10, 0.09, 28, { tone: 'neutral', noShadow: true });
      painter.cylinderV(126, 1.80, 68, 10, 0.09, 28, { tone: 'neutral', noShadow: true });
      painter.box(210, 1.55, 0, 140, 0.52, 68, { tone: 'neutral' });
      painter.cylinderV(252, 1.80, 68, 10, 0.09, 28, { tone: 'neutral', noShadow: true });
      painter.cylinderV(306, 1.80, 68, 10, 0.09, 28, { tone: 'neutral', noShadow: true });
      painter.pipe([[40, 1.32, 84], [520, 1.32, 84]], { tone: 'action', thick: true });

      // 4 Distribution feeder bays along front switchyard apron
      const feederNodes = state.nodes.filter(n => n.kind === 'feeder');
      feederNodes.forEach((n, idx) => {
        const u = 16 + idx * 140;
        const f = n.data;
        const selected = selectedId === n.id;
        const silent = f.state === 'Unknown';
        const totalH = silent ? 54 : Math.max(26, Math.round((f.apparentMva / f.ratedMva) * 82));
        const activeH = silent ? 0 : Math.max(16, Math.round((f.activeMw / f.ratedMva) * 82));

        painter.box(u, 0.22, 0, 108, 0.64, totalH, {
          tone: silent ? 'muted' : n.tone,
          hatched: silent,
          nodeId: n.id,
          selected,
        });
        if (!silent) {
          painter.box(u + 10, 0.30, 0, 56, 0.48, activeH, {
            tone: 'action',
            nodeId: n.id,
            selected,
            noShadow: true,
          });
          painter.pipe([[u + 54, 1.32, 84], [u + 54, 0.54, totalH]], {
            tone: n.tone === 'warn' ? 'warn' : 'neutral',
            pulse: (f.loadingPct ?? 0) >= 100,
          });
        }
        painter.badge([u + 54, 0.45, totalH + 12], f.id, n.badge, {
          tone: n.tone,
          nodeId: n.id,
          selected,
          lift: 14 + (idx % 2) * 10,
        });
      });

      // Containerized BESS-A enclosure on right rear pad
      const bessNode = state.nodes.find(n => n.kind === 'bess');
      if (bessNode) {
        const selected = selectedId === bessNode.id;
        const soeH = Math.max(18, Math.round((bessNode.data.soePct / 100) * 76));
        const floorH = Math.max(10, Math.round(((state.fcrFloorPct + 12) / 100) * 76));
        painter.box(402, 1.48, 0, 152, 0.62, 78, {
          tone: 'neutral',
          nodeId: bessNode.id,
          selected,
        });
        painter.box(414, 1.56, 0, 128, 0.46, floorH, {
          tone: 'warn',
          hatched: true,
          nodeId: bessNode.id,
          noShadow: true,
        });
        if (soeH > floorH) {
          painter.box(414, 1.56, floorH, 128, 0.46, soeH - floorH, {
            tone: 'action',
            nodeId: bessNode.id,
            noShadow: true,
          });
        }
        painter.badge([478, 1.78, 92], bessNode.id, bessNode.badge, {
          tone: bessNode.tone,
          nodeId: bessNode.id,
          selected,
          lift: 16,
        });
      }
    },
    renderCompanion({ host, makeEl, makeSvg, state, selectedId, pickNode }) {
      const wrap = makeEl('section', {
        class: 'tw-companion-card',
        'data-grid-desk': 'dispatch',
        'aria-label': 'Substation vector MVA and FCR dispatch desk',
      });
      const head = makeEl('div', { class: 'tw-companion-head' });
      head.append(
        makeEl('strong', {}, 'Dispatch Desk · Apparent MVA Phasor & BESS FCR Envelope'),
        makeEl('span', { class: 'tw-companion-hint' }, 'Thermal ceiling follows apparent MVA; contracted FCR stays locked'),
      );
      wrap.append(head);

      const bar = makeEl('div', { class: 'tw-desk-toolbar' });
      const fcrGroup = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'FCR reserve rule' });
      [
        ['20', 'fcr20', '20% FCR baseline'],
        ['40', 'fcr40', '40% FCR winter rule'],
      ].forEach(([fcrVal, modeId, label]) => {
        const active = String(state.fcrFloorPct) === fcrVal;
        const btn = makeEl('button', {
          type: 'button',
          class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
          'data-grid-fcr': fcrVal,
          'aria-pressed': String(active),
        }, label);
        btn.addEventListener('click', () => {
          const twinBtn = host.closest?.('.tw-root')?.querySelector?.(`.tw-mode-btn[data-mode-id="${modeId}"]`);
          if (twinBtn) twinBtn.click();
        });
        fcrGroup.append(btn);
      });
      bar.append(fcrGroup);
      wrap.append(bar);

      const grid = makeEl('div', { class: 'tw-desk-grid' });

      // Pane 1: Feeder thermal queue
      const feederPane = makeEl('div', { class: 'tw-desk-pane' });
      feederPane.append(makeEl('h4', { class: 'tw-desk-title' }, 'Feeder & storage bays'));
      for (const n of state.nodes) {
        const active = n.id === selectedId;
        const item = makeEl('button', {
          type: 'button',
          class: `tw-desk-item${active ? ' is-selected' : ''}`,
          'aria-pressed': String(active),
        });
        item.append(
          makeEl('strong', {}, `${n.id} · ${n.badge}`),
          makeEl('span', { class: 'tw-desk-sub' }, n.summary),
        );
        item.addEventListener('click', () => pickNode(n.id));
        feederPane.append(item);
      }

      // Pane 2: Apparent MVA Phasor Vector SVG
      const phasorPane = makeEl('div', { class: 'tw-desk-pane' });
      const activeFeeder = state.nodes.find(n => n.id === selectedId && n.kind === 'feeder')?.data
        ?? state.nodes.find(n => n.kind === 'feeder')?.data;
      phasorPane.append(
        makeEl('h4', { class: 'tw-desk-title' }, `Vector power triangle (${activeFeeder?.id ?? 'FDR-04'})`),
      );
      const pSvg = makeSvg('svg', {
        class: 'tw-desk-svg',
        viewBox: '0 0 420 156',
        role: 'img',
        'aria-label': 'Active MW, reactive MVAr and apparent MVA vector triangle',
        'data-grid-phasor': 'true',
      });
      const ox = 44;
      const oy = 128;
      const silent = !activeFeeder || activeFeeder.state === 'Unknown';
      const rated = activeFeeder?.ratedMva ?? 35;
      const scaleX = 250 / Math.max(1, rated * 1.15);
      const scaleY = 92 / Math.max(1, rated * 0.75);
      const limitX = Math.round(ox + rated * scaleX);
      pSvg.append(
        makeSvg('line', { x1: ox, y1: oy, x2: 376, y2: oy, class: 'tw-desk-rail' }),
        makeSvg('line', { x1: limitX, y1: 20, x2: limitX, y2: oy + 6, class: 'tw-desk-datum' }),
        makeSvg('text', { x: limitX - 6, y: 32, 'text-anchor': 'end', class: 'tw-desk-svg-title' }, `Limit ${rated} MVA`),
      );
      if (silent) {
        pSvg.append(
          makeSvg('rect', { x: 86, y: 48, width: 236, height: 48, rx: 6, class: 'tw-desk-gbox' }),
          makeSvg('text', { x: 204, y: 77, 'text-anchor': 'middle', class: 'tw-desk-gtext' }, 'RTU SILENT · UNKNOWN'),
        );
      } else {
        const px = Math.round(ox + activeFeeder.activeMw * scaleX);
        const qy = Math.max(26, Math.round(oy - Math.abs(activeFeeder.reactiveMvar) * scaleY));
        const overloaded = (activeFeeder.loadingPct ?? 0) >= 100;
        pSvg.append(
          makeSvg('line', { x1: ox, y1: oy, x2: px, y2: oy, class: 'tw-desk-edge' }),
          makeSvg('line', { x1: px, y1: oy, x2: px, y2: qy, class: 'tw-desk-edge is-dashed' }),
          makeSvg('line', { x1: ox, y1: oy, x2: px, y2: qy, class: `tw-desk-edge${overloaded ? ' is-alert' : ''}` }),
          makeSvg('circle', { cx: px, cy: qy, r: 5, class: 'tw-desk-tick' }),
          makeSvg('text', { x: Math.round((ox + px) / 2), y: oy + 20, 'text-anchor': 'middle', class: 'tw-desk-svg-meta' }, `P ${activeFeeder.activeMw.toFixed(1)} MW`),
          makeSvg('text', { x: Math.min(406, px + 8), y: Math.round((oy + qy) / 2), class: 'tw-desk-svg-meta' }, `Q ${activeFeeder.reactiveMvar.toFixed(1)} MVAr`),
          makeSvg('text', { x: ox + 8, y: 34, class: 'tw-desk-svg-label' }, `S ${activeFeeder.apparentMva.toFixed(1)} MVA (${activeFeeder.loadingPct.toFixed(0)}%)`),
        );
      }
      phasorPane.append(pSvg);

      // Pane 3: BESS-A reserve & market guardrail ledger
      const bessPane = makeEl('div', { class: 'tw-desk-pane' });
      bessPane.append(makeEl('h4', { class: 'tw-desk-title' }, 'BESS-A reserve & market ledger'));
      const b = state.bess;
      [
        ['Gross energy (SoE)', `${b.soePct}% · ${((b.soePct / 100) * b.capacityMwh).toFixed(2)} MWh`, ''],
        ['Locked FCR + SoC floor', `${state.fcrFloorPct}% FCR + 12% cell min`, 'tw-val-warn'],
        ['Net peak-shaving MWh', `${b.usableMwh.toFixed(2)} MWh (92% inv.)`, b.usableMwh < 3 ? 'tw-val-warn' : 'tw-val-ok'],
        ['Export cap ORD-19', '3.0 MW market order (not fault)', ''],
      ].forEach(([k, v, cls]) => {
        const row = makeEl('div', { class: 'tw-desk-row' });
        row.append(makeEl('span', {}, k), makeEl('strong', cls ? { class: cls } : {}, v));
        bessPane.append(row);
      });
      const guard = makeEl('div', { class: 'tw-desk-guard-box' });
      guard.append(
        makeEl('p', { class: 'tw-desk-note' }, 'Advisory SCADA twin only · zero breaker, tap-changer, or inverter writes.'),
      );
      bessPane.append(guard);

      grid.append(feederPane, phasorPane, bessPane);
      wrap.append(grid);
      host.replaceChildren(wrap);
    },
  });
}

// ---------------------------------------------------------------------------
// 17 PHARMA COLD-CHAIN RELEASE · GMP 2-8 °C Vault, LN2 Dewar & Quarantine Cage
// ---------------------------------------------------------------------------
export function mountPharmaTwin(root, _facts, options = {}) {
  const steps = [
    { cut: 1, label: 'Cut 1 · Origin Fill-Finish Dispatch' },
    { cut: 2, label: 'Cut 2 · Frankfurt Tarmac Handover' },
    { cut: 3, label: 'Cut 3 · Basel Receiving Airlock (Full Chain)' },
  ];

  return mountTwinWorkbench(root, {
    id: '17',
    cadTitle: 'GMP BIOLOGICS COLD-VAULT, CRYO DEWAR & RECEIVING AIRLOCK',
    cadSubtitle: 'Kelvin Arrhenius MKT · Lifetime Cumulative TOR · +0.5 °C Freeze Floor & NIST Gate',
    taxonomyLabel: 'GxP Cold-Chain Genealogy',
    sliderLabel: 'Custody handover stage',
    initialStep: 2,
    modes: [
      { id: 'standard', label: 'Protocol: Standard 2-8 °C (24h TOR cap)' },
      { id: 'accelerated', label: 'Protocol: Tightened 16h TOR cap' },
    ],
    legend: [
      ['action', 'QP Release Eligible (MKT, TOR, freeze & NIST valid)'],
      ['warn', 'Stability Breach (cumulative TOR or sub-zero freeze)'],
      ['muted', 'Quarantined Unknown (expired NIST cert / gap)'],
    ],
    rigConfig: { originX: 168, datumY: 320, sy: 0.23, dx: -52, dy: -28, pivot: [270, 48, 80] },
    steps,
    signal: options.signal,
    evaluate({ step, mode, stress = 0 }) {
      const maxCumulativeTorHours = mode === 'accelerated' ? 16.0 : 24.0;
      const tempShift = stress * 0.06;
      const protocol = {
        minAllowedC: 2.0,
        maxAllowedC: 8.0,
        mktLimitC: 8.0,
        maxCumulativeTorHours,
        freezeFloorC: 0.5,
      };

      const nodes = PHARMA_TWIN_LOTS.map((lot, idx) => {
        const activeLegs = lot.legs.slice(0, Math.min(lot.legs.length, step.cut)).map(leg => ({
          ...leg,
          tempsC: leg.tempsC.map(t => Math.round((t + tempShift) * 100) / 100),
        }));
        const res = evaluateLotEligibility({ lotId: lot.lotId, protocol, legs: activeLegs });
        const unknown = res.state.startsWith('Unknown');
        const breach = res.state === 'Breach';
        return {
          id: lot.lotId,
          idx,
          lot,
          activeLegs,
          res,
          label: `${lot.lotId} · ${lot.product}`,
          badge: unknown
            ? 'NIST cert expired'
            : `${res.mktC.toFixed(1)} °C MKT · ${res.torHours.toFixed(1)}h TOR`,
          tone: unknown ? 'muted' : breach ? 'warn' : 'action',
          summary: `${lot.lane} · ${res.state} · ${res.reason}`,
          path: `SubstanceBatch → VialLot.${lot.lotId} → CustodyStage.${step.cut}`,
          facts: [
            ['Arrhenius MKT (Kelvin)', unknown ? 'Withheld (unverified logger)' : `${res.mktC.toFixed(2)} °C (limit <= ${protocol.mktLimitC.toFixed(1)} °C)`],
            ['Cumulative TOR (> 8 °C)', unknown ? 'Withheld (custody gap)' : `${res.torHours.toFixed(2)} h across ${activeLegs.length} leg(s) (cap ${maxCumulativeTorHours} h)`],
            ['Minimum pallet temp', unknown ? 'Withheld' : `${res.minTempC.toFixed(1)} °C (freeze floor > +0.5 °C)`],
            ['GxP boundary', 'Read-only QP review rehearsal; zero batch disposition or e-signature write'],
          ],
          rule: 'MKT is computed via Haynes Kelvin activation energy; TOR sums across all custody legs; expired logger calibration forces Unknown quarantine.',
        };
      });

      const eligibleCount = nodes.filter(n => n.res.state === 'Eligible').length;
      const breachCount = nodes.filter(n => n.res.state === 'Breach').length;
      const quarantineCount = nodes.filter(n => n.res.state.startsWith('Unknown')).length;

      return {
        stepLabel: `${step.label} · ${eligibleCount} eligible · ${breachCount} breach · ${quarantineCount} unknown`,
        maxCumulativeTorHours,
        nodes,
        kpis: [
          { label: 'QP Release eligible', value: `${eligibleCount} / ${nodes.length} lots`, sub: `Protocol TOR cap ${maxCumulativeTorHours} h` },
          { label: 'Kinetic / Freeze breaches', value: `${breachCount} lots`, sub: 'Cumulative TOR or <= +0.5 °C', alert: breachCount > 0 },
          { label: 'Quarantined (Unknown)', value: `${quarantineCount} lot`, sub: 'Expired NIST calibration cert', alert: quarantineCount > 0 },
          { label: 'Activation energy (Ea)', value: '83.14 kJ/mol', sub: 'USP <1079.2> Kelvin MKT' },
        ],
      };
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);

      // Rear GMP 2-8 °C Cold-Vault Chamber + LN2 Cryo Dewar + Chilled Glycol Manifold
      painter.box(24, 1.42, 0, 310, 0.66, 86, { tone: 'neutral' });
      painter.cylinderV(395, 1.72, 0, 34, 0.28, 92, { tone: 'action' });
      painter.box(458, 1.42, 0, 108, 0.66, 78, { tone: 'muted', hatched: true });
      painter.pipe([[50, 1.38, 82], [395, 1.38, 82]], { tone: 'action', thick: true });

      // 4 Biologics Lot Cryo-Pallets across Receiving & Quarantine Apron
      state.nodes.forEach((n, idx) => {
        const [u, v] = n.lot.vaultPos;
        const selected = selectedId === n.id;
        const unknown = n.res.state.startsWith('Unknown');
        const palletH = unknown ? 48 : Math.max(34, Math.min(78, Math.round(32 + (n.res.torHours ?? 0) * 1.6)));

        painter.box(u, v, 0, 104, 0.62, palletH, {
          tone: n.tone,
          hatched: unknown,
          nodeId: n.id,
          selected,
        });
        painter.cylinderV(u + 52, v + 0.31, palletH, 16, 0.12, 12, {
          tone: unknown ? 'muted' : 'neutral',
          nodeId: n.id,
          noShadow: true,
        });
        painter.badge([u + 52, v + 0.31, palletH + 16], n.id, n.badge, {
          tone: n.tone,
          nodeId: n.id,
          selected,
          lift: 14 + (idx % 2) * 10,
        });
      });
    },
    renderCompanion({ host, makeEl, makeSvg, state, selectedId, pickNode }) {
      const wrap = makeEl('section', {
        class: 'tw-companion-card',
        'data-pharma-desk': 'release',
        'aria-label': 'GxP biologics stability and custody release desk',
      });
      const head = makeEl('div', { class: 'tw-companion-head' });
      head.append(
        makeEl('strong', {}, 'QP Release Desk · Custody-Leg Arrhenius Ledger & Freeze Gate'),
        makeEl('span', { class: 'tw-companion-hint' }, 'Cumulative TOR sums across all legs; sub-zero denaturation and expired NIST block release'),
      );
      wrap.append(head);

      const bar = makeEl('div', { class: 'tw-desk-toolbar' });
      const lotGroup = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Biologics vial lot' });
      state.nodes.forEach((n, idx) => {
        const active = n.id === selectedId;
        const btn = makeEl('button', {
          type: 'button',
          class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
          'data-pharma-lot': String(idx),
          'aria-pressed': String(active),
        }, `${n.id} (${n.res.state.split(' ')[0]})`);
        btn.addEventListener('click', () => pickNode(n.id));
        lotGroup.append(btn);
      });
      bar.append(lotGroup);
      wrap.append(bar);

      const activeNode = state.nodes.find(n => n.id === selectedId) ?? state.nodes[0];
      const legs = activeNode?.activeLegs ?? [];
      const grid = makeEl('div', { class: 'tw-desk-grid' });

      // Pane 1: Custody handover ledger
      const legPane = makeEl('div', { class: 'tw-desk-pane', 'data-pharma-ledger': 'legs' });
      legPane.append(makeEl('h4', { class: 'tw-desk-title' }, `Custody handover chain (${activeNode?.id ?? ''})`));
      legs.forEach(leg => {
        const minC = Math.min(...leg.tempsC);
        const maxC = Math.max(...leg.tempsC);
        const valid = leg.calibrationValid && !leg.custodyGap;
        const ev = makeEl('div', { class: `tw-desk-ev${!valid || maxC > 8 || minC <= 0.5 ? ' is-contradicts' : ''}` });
        ev.append(
          makeEl('strong', {}, `${leg.legId} · ${leg.carrier}`),
          makeEl('span', { class: 'tw-desk-meta' }, `${minC.toFixed(1)} to ${maxC.toFixed(1)} °C · ${leg.sampleMinutes}m cadence`),
          makeEl('span', { class: 'tw-desk-sub' }, valid ? 'NIST calibration valid' : 'Expired NIST cert / custody gap'),
        );
        legPane.append(ev);
      });

      // Pane 2: Continuous thermal trace SVG
      const tracePane = makeEl('div', { class: 'tw-desk-pane' });
      tracePane.append(makeEl('h4', { class: 'tw-desk-title' }, 'Thermal trace vs 2-8 °C band & +0.5 °C floor'));
      const tSvg = makeSvg('svg', {
        class: 'tw-desk-svg',
        viewBox: '0 0 420 156',
        role: 'img',
        'aria-label': 'Lot thermal profile across custody legs against 8 celsius ceiling and 0.5 celsius freeze floor',
      });
      const yForC = c => Math.max(18, Math.min(138, Math.round(126 - ((c + 2) / 14) * 102)));
      const y8 = yForC(8.0);
      const y05 = yForC(0.5);
      tSvg.append(
        makeSvg('line', { x1: 36, y1: y8, x2: 396, y2: y8, class: 'tw-desk-datum' }),
        makeSvg('text', { x: 392, y: y8 - 5, 'text-anchor': 'end', class: 'tw-desk-svg-title' }, '8.0 °C TOR cap'),
        makeSvg('line', { x1: 36, y1: y05, x2: 396, y2: y05, class: 'tw-desk-datum' }),
        makeSvg('text', { x: 392, y: y05 + 15, 'text-anchor': 'end', class: 'tw-desk-svg-title' }, '+0.5 °C freeze floor'),
      );
      const allTemps = legs.flatMap(l => l.tempsC);
      if (allTemps.length > 1) {
        const pts = allTemps.map((c, i) => {
          const x = Math.round(44 + (i / (allTemps.length - 1)) * 340);
          return `${i === 0 ? 'M' : 'L'} ${x} ${yForC(c)}`;
        }).join(' ');
        const breach = activeNode?.res.state !== 'Eligible';
        tSvg.append(makeSvg('path', { d: pts, class: `tw-desk-edge${breach ? ' is-alert' : ''}` }));
      }
      tracePane.append(tSvg);

      // Pane 3: QP Release Eligibility Matrix
      const qpPane = makeEl('div', { class: 'tw-desk-pane' });
      qpPane.append(makeEl('h4', { class: 'tw-desk-title' }, 'QP stability disposition rehearsal'));
      const res = activeNode?.res;
      const unknown = res?.state.startsWith('Unknown');
      [
        ['Disposition status', res?.state ?? 'Unknown', res?.state === 'Eligible' ? 'tw-val-ok' : 'tw-val-warn'],
        ['Kelvin MKT (Ea 83.14)', unknown ? 'Withheld' : `${res.mktC.toFixed(2)} °C (limit 8.0 °C)`, ''],
        ['Cumulative TOR (> 8 °C)', unknown ? 'Withheld' : `${res.torHours.toFixed(2)} / ${state.maxCumulativeTorHours} h`, (res?.torHours ?? 0) > state.maxCumulativeTorHours ? 'tw-val-warn' : ''],
        ['Minimum sensor temp', unknown ? 'Withheld' : `${res.minTempC.toFixed(1)} °C`, (res?.minTempC ?? 4) <= 0.5 ? 'tw-val-warn' : ''],
      ].forEach(([k, v, cls]) => {
        const row = makeEl('div', { class: 'tw-desk-row' });
        row.append(makeEl('span', {}, k), makeEl('strong', cls ? { class: cls } : {}, v));
        qpPane.append(row);
      });
      const guard = makeEl('div', { class: 'tw-desk-guard-box' });
      guard.append(makeEl('p', { class: 'tw-desk-note' }, '21 CFR Part 11 / Annex 11 read-only rehearsal · zero LIMS or ERP batch release write.'));
      qpPane.append(guard);

      grid.append(legPane, tracePane, qpPane);
      wrap.append(grid);
      host.replaceChildren(wrap);
    },
  });
}

// ---------------------------------------------------------------------------
// 18 5G RAN & FIBER SLICE TWIN · Massive-MIMO Sectors & DWDM Metro Ring
// ---------------------------------------------------------------------------
export function mountTelecomTwin(root, _facts, options = {}) {
  return mountTwinWorkbench(root, {
    id: '18',
    cadTitle: '5G MASSIVE-MIMO ROOFTOP SECTORS & DWDM METRO FIBER RING',
    cadSubtitle: 'Pooled Histogram Nearest-Rank p99 · Shared Span-N2 vs Radio SINR Isolation',
    taxonomyLabel: '3GPP Slice & Transport Ontology',
    sliderLabel: '15-minute TWAMP telemetry window',
    initialStep: 1,
    modes: [
      { id: 'primary', label: 'Ring path: Primary Span-N2 active' },
      { id: 'reroute', label: 'Protection rehearsal: Reroute → Span-S1' },
    ],
    legend: [
      ['action', 'URLLC slice within 10.0 ms p99 SLA'],
      ['warn', 'SLA breach (transport contention or RF fade)'],
      ['muted', 'Silent TWAMP probe or excluded MW-409 window'],
    ],
    rigConfig: { originX: 168, datumY: 320, sy: 0.23, dx: -52, dy: -28, pivot: [270, 48, 80] },
    steps: TELECOM_TWIN_STEPS,
    streamDomain: 'telecom',
    silentAssets: ['GNB-09', 'MW-409'],
    signal: options.signal,
    evaluate({ step, mode, stress = 0 }) {
      const rerouted = mode === 'reroute';
      const spans = step.spans.map(sp => {
        if (rerouted && sp.id === 'Span-N2') return { ...sp, utilPct: 54, queueDelayMs: 1.2 };
        if (rerouted && sp.id === 'Span-S1') return { ...sp, utilPct: Math.min(92, sp.utilPct + 28), queueDelayMs: 1.9 };
        return { ...sp, utilPct: Math.max(10, Math.min(100, sp.utilPct + Math.round(stress * 0.4))) };
      });

      const sectors = step.sectors.map(sec => {
        if (sec.telemetryState === 'silent') return sec;
        if (rerouted && sec.spanId === 'Span-N2') {
          return {
            ...sec,
            spanId: 'Span-S1',
            bins: [{ upperMs: 4, count: 390 }, { upperMs: 8, count: 106 }, { upperMs: 12, count: 4 }],
          };
        }
        if (stress > 10 && sec.bins.length >= 3) {
          const tailShift = Math.round(stress * 1.2);
          return {
            ...sec,
            bins: [
              { upperMs: sec.bins[0].upperMs, count: Math.max(50, sec.bins[0].count - tailShift) },
              sec.bins[1],
              { upperMs: sec.bins[2].upperMs, count: sec.bins[2].count + tailShift },
            ],
          };
        }
        return sec;
      });

      const evaluated = evaluateSliceWindow({ slaP99Ms: 10.0, sectors, spans });
      const nodes = evaluated.sectors.map((s, idx) => {
        const silent = s.state === 'Unknown';
        const maint = s.state === 'Maintenance window';
        const breach = s.state === 'SLA breach';
        return {
          id: s.id,
          idx,
          data: s,
          label: `${s.id} · ${s.name}`,
          badge: silent
            ? 'TWAMP silent'
            : `${s.p99Ms.toFixed(1)} ms p99 · ${maint ? s.maintenanceId : s.spanId}`,
          tone: silent || maint ? 'muted' : breach ? 'warn' : 'action',
          summary: silent
            ? `Transport ${s.spanId} · Collector silent (withheld from pooled SLA)`
            : `p99 ${s.p99Ms.toFixed(1)} ms · SINR ${s.sinrDb.toFixed(1)} dB · ${s.faultDomain}`,
          path: `NetworkSlice.URLLC-Auto → ${s.spanId} → gNodeBSector.${s.id}`,
          facts: [
            ['Tail latency (p99)', silent ? 'Unknown (< 100 packets / silent)' : `${s.p99Ms.toFixed(1)} ms vs 10.0 ms URLLC budget`],
            ['Radio air-interface', silent ? 'Unknown' : `SINR ${s.sinrDb.toFixed(1)} dB · PRB load ${s.prbPct}%`],
            ['Fault-domain isolation', s.faultDomain],
            ['Billable SLA breach', silent ? 'Withheld' : `${s.billableBreachMinutes} min (${s.maintenanceId ? `excluded under ${s.maintenanceId}` : 'active SLA clock'})`],
          ],
          rule: 'True slice p99 is computed from pooled latency histograms; shared DWDM span saturation isolates backhaul contention from radio SINR fade.',
        };
      });

      const n2 = spans.find(sp => sp.id === 'Span-N2');
      const breachWord = evaluated.summary.slaBreachCount === 1 ? 'breach' : 'breaches';
      const sectorWord = evaluated.summary.slaBreachCount === 1 ? 'sector' : 'sectors';
      return {
        stepLabel: `${step.label} · ${evaluated.summary.slaBreachCount} active SLA ${breachWord}`,
        rerouted,
        spans,
        nodes,
        kpis: [
          {
            label: 'Pooled URLLC slice p99',
            value: evaluated.summary.networkPooledP99Ms !== null ? `${evaluated.summary.networkPooledP99Ms.toFixed(1)} ms` : 'Unknown',
            sub: 'Nearest-rank over pooled histograms',
            alert: (evaluated.summary.networkPooledP99Ms ?? 0) > 10,
          },
          {
            label: 'Active SLA breaches',
            value: `${evaluated.summary.slaBreachCount} ${sectorWord}`,
            sub: 'MW-409 window excluded from billing',
            alert: evaluated.summary.slaBreachCount > 0,
          },
          {
            label: 'Metro Span-N2 load',
            value: `${n2?.utilPct ?? 0}%`,
            sub: rerouted ? 'Traffic shifted to Span-S1' : `Queue delay ${n2?.queueDelayMs ?? 0} ms`,
            alert: (n2?.utilPct ?? 0) >= 85,
          },
          {
            label: 'Reporting gNodeBs',
            value: `${evaluated.summary.reportingSectors} / ${evaluated.summary.totalSectors}`,
            sub: 'Zero IMSI / SUPI subscriber PII',
            alert: evaluated.summary.reportingSectors < evaluated.summary.totalSectors,
          },
        ],
      };
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);

      // Central Rooftop Massive-MIMO Mast + UPF Core MEC Rack + DWDM Metro Fiber Ring
      painter.cylinderV(276, 1.55, 0, 22, 0.20, 108, { tone: 'neutral' });
      painter.box(468, 1.48, 0, 92, 0.56, 82, { tone: 'action' });
      const n2Hot = (state.spans.find(s => s.id === 'Span-N2')?.utilPct ?? 0) >= 85;
      painter.pipe([[48, 1.42, 18], [276, 1.55, 18], [514, 1.62, 18]], {
        tone: n2Hot ? 'warn' : 'action',
        pulse: n2Hot,
        thick: true,
      });

      // 5 Sector Radio / Edge Units spaced cleanly across front apron
      const coords = [
        [16, 0.26],
        [130, 0.26],
        [244, 0.26],
        [358, 0.26],
        [472, 0.26],
      ];
      state.nodes.forEach((n, idx) => {
        const [u, v] = coords[idx] ?? [16 + idx * 114, 0.26];
        const selected = selectedId === n.id;
        const s = n.data;
        const silent = s.state === 'Unknown';
        const h = silent ? 46 : Math.max(34, Math.min(88, Math.round((s.p99Ms ?? 6) * 4.4)));

        painter.box(u, v, 0, 92, 0.58, h, {
          tone: n.tone,
          hatched: silent || Boolean(s.maintenanceId),
          nodeId: n.id,
          selected,
        });
        if (!silent) {
          painter.pipe([[u + 46, v + 0.52, h], [276, 1.55, 92]], {
            tone: n.tone === 'warn' ? 'warn' : 'neutral',
          });
        }
        painter.badge([u + 46, v + 0.29, h + 14], s.name, n.badge, {
          tone: n.tone,
          nodeId: n.id,
          selected,
          lift: 12 + (idx % 2) * 12,
        });
      });
    },
    renderCompanion({ host, makeEl, makeSvg, state, selectedId }) {
      const wrap = makeEl('section', {
        class: 'tw-companion-card',
        'data-telecom-desk': 'slice',
        'aria-label': 'URLLC slice pooled tail latency and DWDM ring desk',
      });
      const head = makeEl('div', { class: 'tw-companion-head' });
      head.append(
        makeEl('strong', {}, 'Slice Assurance Desk · Pooled TWAMP Histogram & DWDM Ring Matrix'),
        makeEl('span', { class: 'tw-companion-hint' }, 'True p99 uses pooled histograms; shared backhaul vs RF SINR isolated automatically'),
      );
      wrap.append(head);

      const bar = makeEl('div', { class: 'tw-desk-toolbar' });
      const routeGroup = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Optical protection route' });
      [
        ['primary', 'primary', 'Primary Span-N2 active'],
        ['rerouted', 'reroute', 'Protection rehearsal: Span-S1'],
      ].forEach(([attrVal, modeId, label]) => {
        const active = (attrVal === 'rerouted') === Boolean(state.rerouted);
        const btn = makeEl('button', {
          type: 'button',
          class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
          'data-telecom-mode': attrVal,
          'aria-pressed': String(active),
        }, label);
        btn.addEventListener('click', () => {
          const twinBtn = host.closest?.('.tw-root')?.querySelector?.(`.tw-mode-btn[data-mode-id="${modeId}"]`);
          if (twinBtn) twinBtn.click();
        });
        routeGroup.append(btn);
      });
      bar.append(routeGroup);
      wrap.append(bar);

      const grid = makeEl('div', { class: 'tw-desk-grid' });

      // Pane 1: Metro DWDM Ring Spans
      const spanPane = makeEl('div', { class: 'tw-desk-pane' });
      spanPane.append(makeEl('h4', { class: 'tw-desk-title' }, 'Metro DWDM transport spans'));
      for (const sp of state.spans) {
        const hot = sp.utilPct >= 85;
        const row = makeEl('div', { class: 'tw-desk-row' });
        row.append(
          makeEl('span', {}, `${sp.id} · ${sp.queueDelayMs.toFixed(1)} ms queue`),
          makeEl('strong', hot ? { class: 'tw-val-warn' } : { class: 'tw-val-ok' }, `${sp.utilPct}% util`),
        );
        spanPane.append(row);
      }

      // Pane 2: Pooled TWAMP Latency Histogram SVG
      const histPane = makeEl('div', { class: 'tw-desk-pane' });
      const activeSector = state.nodes.find(n => n.id === selectedId)?.data ?? state.nodes[0]?.data;
      histPane.append(makeEl('h4', { class: 'tw-desk-title' }, `TWAMP histogram (${activeSector?.name ?? 'Harbor-A'})`));
      const hSvg = makeSvg('svg', {
        class: 'tw-desk-svg',
        viewBox: '0 0 420 156',
        role: 'img',
        'aria-label': 'TWAMP packet latency histogram bins against 10 millisecond URLLC SLA ceiling',
        'data-telecom-histogram': 'pooled',
      });
      hSvg.append(
        makeSvg('line', { x1: 32, y1: 124, x2: 392, y2: 124, class: 'tw-desk-rail' }),
        makeSvg('line', { x1: 214, y1: 18, x2: 214, y2: 128, class: 'tw-desk-datum' }),
        makeSvg('text', { x: 220, y: 30, class: 'tw-desk-svg-title' }, '10 ms URLLC cap'),
      );
      const bins = activeSector?.bins ?? [];
      if (!bins.length || activeSector?.state === 'Unknown') {
        hSvg.append(
          makeSvg('rect', { x: 86, y: 48, width: 236, height: 48, rx: 6, class: 'tw-desk-gbox' }),
          makeSvg('text', { x: 204, y: 77, 'text-anchor': 'middle', class: 'tw-desk-gtext' }, 'TWAMP COLLECTOR SILENT'),
        );
      } else {
        const maxCount = Math.max(1, ...bins.map(b => b.count));
        bins.forEach((b, idx) => {
          const bx = 46 + idx * 78;
          const bh = Math.max(10, Math.round((b.count / maxCount) * 84));
          const by = 124 - bh;
          const overSla = b.upperMs > 10 && b.count > 5;
          hSvg.append(
            makeSvg('rect', { x: bx, y: by, width: 54, height: bh, rx: 4, class: overSla ? 'tw-desk-stopbar' : 'tw-desk-gbox' }),
            makeSvg('text', { x: bx + 27, y: 142, 'text-anchor': 'middle', class: 'tw-desk-svg-meta' }, `${b.upperMs}ms`),
          );
        });
      }
      histPane.append(hSvg);

      // Pane 3: Fault-domain isolation & privacy ledger
      const isoPane = makeEl('div', { class: 'tw-desk-pane' });
      isoPane.append(makeEl('h4', { class: 'tw-desk-title' }, 'Fault domain & SLA governance'));
      [
        ['Selected fault domain', activeSector?.faultDomain ?? 'Nominal', activeSector?.state === 'SLA breach' ? 'tw-val-warn' : 'tw-val-ok'],
        ['Maintenance exclusion', activeSector?.maintenanceId ?? 'Active SLA clock', ''],
        ['Subscriber privacy', 'Cell / slice aggregates only (zero IMSI)', 'tw-val-ok'],
      ].forEach(([k, v, cls]) => {
        const row = makeEl('div', { class: 'tw-desk-row' });
        row.append(makeEl('span', {}, k), makeEl('strong', cls ? { class: cls } : {}, v));
        isoPane.append(row);
      });
      const guard = makeEl('div', { class: 'tw-desk-guard-box' });
      guard.append(makeEl('p', { class: 'tw-desk-note' }, 'Read-only NOC rehearsal · zero SMO, O-RAN RIC, or DWDM wavelength actuation.'));
      isoPane.append(guard);

      grid.append(spanPane, histPane, isoPane);
      wrap.append(grid);
      host.replaceChildren(wrap);
    },
  });
}

