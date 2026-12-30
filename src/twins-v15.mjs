// D81/D92: 21 Retail Omni-Channel Markdown (Strada UI dashboard) and 22 AI FinOps, GPU Quota & Carbon (3D spatial twin).
// Built on mountTwinWorkbench: token-pure, zero raw colours, zero operational writeback.

import {
  deskFoot,
  deskFrame,
  deskLedger,
  deskSegment,
  deskSvg,
  mountTwinWorkbench,
  renderDashBarsSvg,
  renderDashBridgeSvg,
  renderDashColumnsSvg,
  renderDashTable,
  signedInt,
} from './twin-stage.mjs';
import {
  FINOPS_SLO_TTFT_MS,
  RETAIL_STYLES,
  evaluateFinopsPlan,
  evaluateMarkdownPlan,
} from './v15-data.mjs';

const fmtEur = n => `EUR ${Math.round(Math.abs(n)).toLocaleString('en-GB')}`;
const signedEur = n => `${n < 0 ? '\u2212' : n > 0 ? '+' : ''}${fmtEur(n)}`;

const RETAIL_STEPS = [
  { label: '2026-W45 · Pre-markdown cut', stressDelta: 0 },
  { label: '2026-W46 · Mid-season review', stressDelta: 0 },
  { label: '2026-W47 · Peak omni-channel week', stressDelta: 5 },
];

const FINOPS_STEPS = [
  { label: '14:00 CET · Baseline EU traffic', ctxDefault: '32k' },
  { label: '14:15 CET · Batch embedding wave', ctxDefault: '32k' },
  { label: '14:30 CET · Long-context burst', ctxDefault: '64k' },
];

// ---------------------------------------------------------------------------
// 21 RETAIL OMNI-CHANNEL MARKDOWN & INVENTORY TWIN
// ---------------------------------------------------------------------------
export function mountMarkdownTwin(root, _facts, options = {}) {
  let markdownPct = 0;
  let reallocate = true;
  let cannibalisationHalo = 'included';

  return mountTwinWorkbench(root, {
    id: '21',
    surfaceMode: 'dashboard',
    dashKicker: 'MERCHANDISING ECONOMICS · MARKDOWN LADDER & BOPIS ALLOCATION BOARD',
    dashProvenance: ({ state }) => `${state.stepLabel.split(' · ')[0]} · RFID 30d Gate · Zero POS Writeback`,
    cadTitle: 'OMNI-CHANNEL MARKDOWN LADDER, BOPIS RINGFENCE & CANNIBALISATION BOARD',
    cadSubtitle: 'BOPIS Safety Ringfence · Inter-Store Reallocation Shuttle · Sibling Cannibalisation Halo',
    taxonomyLabel: 'Merchandising & Store Ontology',
    sliderLabel: 'Seasonal trading cut',
    initialStep: 1,
    modes: [
      { id: 'transfer', label: 'Strategy: Reallocate 140u' },
      { id: 'markdown30', label: 'Strategy: Clearance -30%' },
    ],
    legend: [
      ['action', 'Verified exportable pool / positive transfer lift'],
      ['warn', 'Ringfence-constrained (0 exportable) or cannibalisation drag'],
      ['muted', 'RFID cycle count overdue > 30 d (Unknown, never exportable)'],
    ],
    steps: RETAIL_STEPS,
    signal: options.signal,
    evaluate({ step, mode, stress = 0 }) {
      const effectiveMarkdown = mode === 'markdown30' && markdownPct === 0 && !reallocate ? 30 : markdownPct;
      const plan = evaluateMarkdownPlan({
        markdownPct: effectiveMarkdown,
        reallocate,
        cannibalisationHalo,
        stressPct: stress + (step.stressDelta ?? 0),
      });

      const storeNodes = plan.stores.map(s => {
        const isUnknown = s.auditState === 'Unknown';
        const isZero = s.usableExportable === 0;
        const tone = isUnknown ? 'muted' : isZero ? 'warn' : 'action';
        return {
          id: s.storeId,
          kind: 'store',
          data: s,
          label: `${s.storeId} · ${s.name}`,
          badge: isUnknown ? 'Unknown · RFID 47 d' : `${s.usableExportable} u exportable`,
          tone,
          summary: isUnknown
            ? `On hand ${s.onHand} u nominal · RFID audit ${s.rfidAuditAgeDays} d (> 30 d) · excluded from transfer`
            : `On hand ${s.onHand} u · ringfence ${s.ringfenceTotal} u (BOPIS ${s.bopisRingfence} + display ${s.displayMin})`,
          path: `Store.${s.storeId} → Style.STYLE-401 → Move.${plan.reallocate ? 'Transfer-140' : `Markdown-${plan.markdownPct}`}`,
          facts: [
            ['Physical & ringfence', `${s.onHand} u on hand · ${s.bopisRingfence} BOPIS + ${s.displayMin} fixture min`],
            ['Exportable stock', isUnknown ? 'Unknown (RFID cycle count 47 d > 30 d ceiling)' : `${s.usableExportable} units`],
            ['Transfer action', s.transferDelta === null ? 'Withheld (Unknown shrink)' : `${signedInt(s.transferDelta)} units`],
            ['Store net contribution', s.netContributionEur === null ? 'Provisional / withheld' : fmtEur(s.netContributionEur)],
          ],
          rule: 'Exportable units deduct BOPIS reservations and display minimums first; overdue RFID counts stay Unknown, never exportable.',
        };
      });

      const hero = RETAIL_STYLES[0];
      const sibling = RETAIL_STYLES[1];
      const styleNode = {
        id: 'STYLE-402',
        kind: 'style',
        label: `${sibling.styleId} · ${sibling.name} (Sibling)`,
        badge: plan.cannibalisedEur > 0 ? `\u2212${fmtEur(plan.cannibalisedEur)} halo` : '0 cannibalised',
        tone: plan.cannibalisedEur > 0 ? 'warn' : 'neutral',
        summary: `Cross-price elasticity ${sibling.crossElasticityFrom401} from ${hero.styleId} · full margin EUR ${sibling.unitMarginEur}/u`,
        path: 'Style.STYLE-401 → ElasticityPair → Style.STYLE-402',
        facts: [
          ['Full-price unit margin', `EUR ${sibling.priceEur} retail \u2212 EUR ${sibling.cogsEur} COGS = EUR ${sibling.unitMarginEur}`],
          ['Cross-SKU cannibalisation', plan.cannibalisedEur > 0 ? `\u2212${fmtEur(plan.cannibalisedEur)} lost full-price margin` : 'EUR 0 (no markdown pulled)'],
          ['Accounting basis', plan.cannibalisationHalo === 'naive' ? 'Naive SKU-only (omits sibling halo & promo return surge)' : 'Net omnichannel contribution (halo + returns included)'],
          ['Governance boundary', 'Session-only merchandising rehearsal; zero POS, OMS or WMS writes'],
        ],
        rule: 'Chain-wide markdowns on seasonal hero SKUs erode full-price sibling staples; inter-store reallocation preserves full-price halo.',
      };

      return {
        stepLabel: `${step.label} · ${plan.reallocate ? 'Reallocate 140u' : 'Hold stock'} · Markdown ${plan.markdownPct ? `-${plan.markdownPct}%` : '0%'}`,
        plan,
        nodes: [...storeNodes, styleNode],
        kpis: [
          {
            label: 'Net contribution',
            value: fmtEur(plan.displayedNetEur),
            sub: `${signedEur(plan.liftVsHoldEur)} vs Hold (${fmtEur(7192)})`,
          },
          {
            label: 'Sibling cannibalisation',
            value: plan.cannibalisationHalo === 'naive' ? 'Ignored (naive)' : `\u2212${fmtEur(plan.cannibalisedEur)}`,
            sub: 'STYLE-402 cross-elasticity -0.35',
            alert: plan.cannibalisedEur >= 1120,
          },
          {
            label: 'Return & transfer drag',
            value: `\u2212${fmtEur(plan.totalReturnDragEur + plan.transferCostEur)}`,
            sub: `Returns ${fmtEur(plan.totalReturnDragEur)} · shuttle ${fmtEur(plan.transferCostEur)}`,
          },
          {
            label: 'Store-Harbor (STR-04)',
            value: 'Unknown',
            sub: 'RFID count 47 d (> 30 d ceiling)',
          },
        ],
      };
    },
    buildSections({ state, selectedId, makeEl, makeSvg, uid }) {
      const { plan } = state;
      const holdBase = 7192;
      const grossStrat = plan.displayedNetEur + (plan.cannibalisationHalo === 'naive' ? 0 : plan.cannibalisedEur) + plan.totalReturnDragEur + plan.transferCostEur;
      const afterHalo = grossStrat - (plan.cannibalisationHalo === 'naive' ? 0 : plan.cannibalisedEur);
      const bridgeSteps = [
        { label: 'Hold Base', from: 0, to: holdBase, text: fmtEur(holdBase), isTotal: true, tone: 'neutral' },
        { label: 'Gross Sell', from: holdBase, to: grossStrat, text: signedEur(grossStrat - holdBase), tone: 'action' },
        { id: 'STYLE-402', label: '−Sibling Halo', from: grossStrat, to: afterHalo, text: plan.cannibalisationHalo === 'naive' ? 'Ignored' : `\u2212${fmtEur(plan.cannibalisedEur)}`, tone: plan.cannibalisedEur > 0 ? 'warn' : 'action' },
        { label: '−Ret/Shuttle', from: afterHalo, to: plan.displayedNetEur, text: `\u2212${fmtEur(plan.totalReturnDragEur + plan.transferCostEur)}`, tone: 'warn' },
        { label: 'Net Contrib', from: 0, to: plan.displayedNetEur, text: fmtEur(plan.displayedNetEur), isTotal: true, tone: 'action' },
      ];

      const storeRows = [
        ...plan.stores.map(s => {
          const unk = s.auditState === 'Unknown';
          const tone = unk ? 'muted' : s.usableExportable === 0 ? 'warn' : 'action';
          return {
            id: s.storeId,
            tone,
            cells: [
              `${s.storeId} · ${s.name}`,
              `${s.onHand} u`,
              `${s.ringfenceTotal} u (${s.bopisRingfence}+${s.displayMin})`,
              unk ? 'Unknown (47 d RFID)' : `${s.usableExportable} u`,
              s.transferDelta === null ? 'Withheld' : `${signedInt(s.transferDelta)} u`,
              { pill: unk ? 'Excluded (>30d)' : s.usableExportable === 0 ? 'Ringfenced' : 'Verified', tone },
            ],
          };
        }),
        {
          id: 'STYLE-402',
          tone: plan.cannibalisedEur > 0 ? 'warn' : 'neutral',
          cells: [
            'STYLE-402 · Core Knit (Sibling)',
            'Full-price staple',
            'Elasticity −0.35',
            plan.cannibalisedEur > 0 ? `\u2212${fmtEur(plan.cannibalisedEur)}` : 'EUR 0',
            '—',
            { pill: plan.cannibalisedEur > 0 ? 'Halo drag' : 'Protected', tone: plan.cannibalisedEur > 0 ? 'warn' : 'action' },
          ],
        },
      ];

      const poolBars = plan.stores.map(s => {
        const unk = s.auditState === 'Unknown';
        return {
          id: s.storeId,
          label: `${s.storeId} · ${s.name}`,
          value: unk ? 25 : s.usableExportable,
          text: unk ? `Unknown · RFID ${s.rfidAuditAgeDays} d (> 30 d)` : `${s.usableExportable} u exportable`,
          tone: unk ? 'muted' : s.usableExportable === 0 ? 'warn' : 'action',
          suppressed: unk,
        };
      });

      const holdPlan = evaluateMarkdownPlan({ markdownPct: 0, reallocate: false, cannibalisationHalo: plan.cannibalisationHalo });
      const md30Plan = evaluateMarkdownPlan({ markdownPct: 30, reallocate: false, cannibalisationHalo: plan.cannibalisationHalo });
      const xferPlan = evaluateMarkdownPlan({ markdownPct: 0, reallocate: true, cannibalisationHalo: plan.cannibalisationHalo });
      const stratCols = [
        { label: 'Hold (0%)', value: holdPlan.displayedNetEur, text: fmtEur(holdPlan.displayedNetEur), tone: 'neutral' },
        { id: 'STYLE-402', label: 'Clearance −30%', value: md30Plan.displayedNetEur, text: fmtEur(md30Plan.displayedNetEur), tone: 'warn' },
        { id: 'STR-01', label: 'Reallocate 140u', value: xferPlan.displayedNetEur, text: fmtEur(xferPlan.displayedNetEur), tone: 'action' },
        { label: 'Active Plan', value: plan.displayedNetEur, text: fmtEur(plan.displayedNetEur), tone: 'action' },
      ];

      const stratRows = [
        { cells: ['Hold stock (0% markdown)', '0 u moved', 'EUR 0', fmtEur(holdPlan.totalReturnDragEur), fmtEur(holdPlan.displayedNetEur)] },
        { id: 'STYLE-402', tone: 'warn', cells: ['Chain-wide −30% clearance', '0 u moved', `\u2212${fmtEur(md30Plan.cannibalisedEur)}`, fmtEur(md30Plan.totalReturnDragEur), fmtEur(md30Plan.displayedNetEur)] },
        { id: 'STR-01', tone: 'action', cells: ['Inter-store reallocation (140u)', '140 u (STR-01 → STR-02)', 'EUR 0', fmtEur(xferPlan.totalReturnDragEur + xferPlan.transferCostEur), fmtEur(xferPlan.displayedNetEur)] },
      ];

      return [
        {
          label: 'Margin Bridge',
          summary: `Active merchandising plan delivers ${fmtEur(plan.displayedNetEur)} net contribution (${signedEur(plan.liftVsHoldEur)} vs Hold), accounting for sibling STYLE-402 cannibalisation and inter-store shuttle drag.`,
          visual: renderDashBridgeSvg(makeSvg, {
            uid,
            title: `SEASONAL NET CONTRIBUTION WATERFALL · ${plan.reallocate ? 'REALLOCATE 140U' : `MARKDOWN -${plan.markdownPct}%`}`,
            subtitle: `Hold ${fmtEur(holdBase)} → Net ${fmtEur(plan.displayedNetEur)} (${plan.cannibalisationHalo === 'naive' ? 'Naive SKU-only basis' : 'True net after sibling halo & returns'})`,
            steps: bridgeSteps,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Store allocation pool, BOPIS ringfence, and sibling SKU halo ledger',
            columns: [
              { label: 'Store / Sibling SKU' },
              { label: 'Nominal stock' },
              { label: 'Ringfence / Rule' },
              { label: 'Exportable / Halo', numeric: true },
              { label: 'Transfer move', numeric: true },
              { label: 'Posture' },
            ],
            rows: storeRows,
            selectedId,
          }),
          footnote: 'Reallocating 140 verified units from Flagship-North to Hub-Central preserves full-price sibling margin and avoids promo return surge.',
        },
        {
          label: 'Ringfence & RFID Gate',
          summary: 'Exportable inventory deducts BOPIS reservations and display minimums first; Store-Harbor (STR-04) is excluded with a 47-day overdue RFID cycle count.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: 'EXPORTABLE UNITS AFTER BOPIS RINGFENCE & 30-DAY RFID GATE',
            subtitle: 'Hatched row marks STR-04 (RFID count 47 d > 30 d ceiling: Unknown, never exportable)',
            items: poolBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Store-by-store RFID audit age and BOPIS reservation protection',
            columns: [
              { label: 'Store / SKU' },
              { label: 'On hand' },
              { label: 'Ringfence' },
              { label: 'Exportable', numeric: true },
              { label: 'Transfer', numeric: true },
              { label: 'Audit gate' },
            ],
            rows: storeRows.slice(0, 4),
            selectedId,
          }),
        },
        {
          label: 'Strategy Comparison',
          summary: 'Head-to-head economics contrasting Hold, −30% Chain-Wide Clearance, and 140-unit Inter-Store Reallocation.',
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: 'NET SEASONAL CONTRIBUTION BY MERCHANDISING STRATEGY (EUR)',
            subtitle: 'Reallocate 140u outperforms −30% clearance by +EUR 2,184 on true omnichannel net basis',
            items: stratCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Merchandising strategy comparison table',
            columns: [
              { label: 'Strategy' },
              { label: 'Shuttle volume' },
              { label: 'STYLE-402 halo', numeric: true },
              { label: 'Return + shuttle cost', numeric: true },
              { label: 'Net contribution', numeric: true },
            ],
            rows: stratRows,
            selectedId,
          }),
        },
      ];
    },
    renderCompanion({ host, makeEl, makeSvg, state, requestRender }) {
      const { plan } = state;
      const wrap = deskFrame(makeEl, {
        attr: 'data-retail-desk',
        value: 'markdown',
        label: 'Markdown ladder and inter-store allocation desk',
        title: 'Markdown Ladder & Inter-Store Allocation Desk',
        hint: 'BOPIS ringfence · sibling cannibalisation halo · overdue RFID gate',
      });

      const toolbar = makeEl('div', { class: 'tw-desk-toolbar' });
      toolbar.append(
        deskSegment(makeEl, {
          label: 'Markdown tier',
          attr: 'retail-md',
          options: [['0', '0% Full price'], ['20', '-20% Mid'], ['30', '-30% Clearance']],
          current: String(markdownPct),
          onPick: v => {
            markdownPct = Number(v);
            if (markdownPct > 0) reallocate = false;
            requestRender();
          },
        }),
        deskSegment(makeEl, {
          label: 'Inter-store transfer',
          attr: 'retail-xfer',
          options: [['hold', 'Hold stock'], ['reallocate', 'Reallocate 140u']],
          current: reallocate ? 'reallocate' : 'hold',
          onPick: v => {
            reallocate = v === 'reallocate';
            if (reallocate && markdownPct === 30) markdownPct = 0;
            requestRender();
          },
        }),
        deskSegment(makeEl, {
          label: 'Cannibalisation halo',
          attr: 'retail-halo',
          options: [['included', 'Included (true net)'], ['naive', 'Naive SKU-only']],
          current: cannibalisationHalo,
          onPick: v => {
            cannibalisationHalo = v;
            requestRender();
          },
        }),
      );
      wrap.append(toolbar);

      const grid = makeEl('div', { class: 'tw-desk-grid' });
      const chartPane = makeEl('div', { class: 'tw-desk-pane' });
      chartPane.append(makeEl('h4', { class: 'tw-desk-title' }, 'Seasonal net contribution comparison (EUR)'));

      const holdPlan = evaluateMarkdownPlan({ markdownPct: 0, reallocate: false, cannibalisationHalo });
      const md30Plan = evaluateMarkdownPlan({ markdownPct: 30, reallocate: false, cannibalisationHalo });
      const xferPlan = evaluateMarkdownPlan({ markdownPct: 0, reallocate: true, cannibalisationHalo });
      const bars = [
        ['Hold (0%)', holdPlan.displayedNetEur, 'neutral'],
        ['Clearance -30%', md30Plan.displayedNetEur, 'warn'],
        ['Reallocate 140u', xferPlan.displayedNetEur, 'action'],
        ['Active selection', plan.displayedNetEur, 'action'],
      ];
      const { svg } = deskSvg(makeSvg, { key: 'retail-md', label: 'Seasonal contribution across markdown and transfer strategies' });
      const maxVal = 12000;
      bars.forEach(([label, val, tone], i) => {
        const y = 24 + i * 40;
        const w = Math.max(8, Math.round((val / maxVal) * 188));
        svg.append(
          makeSvg('text', { x: 10, y: y + 16, class: 'tw-desk-svg-label' }, label),
          makeSvg('rect', {
            x: 202,
            y: y + 2,
            width: w,
            height: 18,
            rx: 2,
            class: `tw-desk-bar${tone === 'warn' ? ' is-critical' : ''}`,
          }),
          makeSvg('text', { x: 510, y: y + 16, class: 'tw-desk-svg-label', 'text-anchor': 'end' }, fmtEur(val)),
        );
      });
      chartPane.append(svg);

      const ledgerPane = makeEl('div', { class: 'tw-desk-pane' });
      ledgerPane.append(
        makeEl('h4', { class: 'tw-desk-title' }, 'Store ringfence & RFID audit ledger'),
        deskLedger(
          makeEl,
          'Store BOPIS ringfence and exportable units',
          [['Store', false], ['On hand', true], ['Ringfence', true], ['Exportable', true], ['Transfer', true], ['Audit', false]],
          plan.stores.map(s => [
            s.name,
            String(s.onHand),
            String(s.ringfenceTotal),
            s.usableExportable === null ? 'Unknown' : String(s.usableExportable),
            s.transferDelta === null ? 'Withheld' : signedInt(s.transferDelta),
            s.auditState,
          ]),
        ),
      );

      grid.append(chartPane, ledgerPane);
      wrap.append(
        grid,
        deskFoot(
          makeEl,
          `Active plan nets ${fmtEur(plan.displayedNetEur)} (${signedEur(plan.liftVsHoldEur)} vs Hold). ` +
            `Reallocate 140u nets EUR 10,872 (+EUR 2,184 above true -30% clearance EUR 8,688); STR-04 stays Unknown (47 d RFID).`,
        ),
      );
      host.replaceChildren(wrap);
    },
  });
}

// ---------------------------------------------------------------------------
// 22 AI FINOPS, GPU QUOTA & CARBON TWIN
// ---------------------------------------------------------------------------
export function mountFinopsTwin(root, _facts, options = {}) {
  let batchRouting = 'shift-se';
  let contextCeiling = '32k';
  let carbonBasis = 'hourly';
  let latestWaveFrame = null;

  const doc = globalThis.document;
  const waveListener = ev => {
    if (ev?.detail?.domain === 'finops' && ev?.detail?.frame) {
      latestWaveFrame = ev.detail.frame;
    }
  };
  doc?.addEventListener?.('fabric-telemetry:frame', waveListener);

  const handle = mountTwinWorkbench(root, {
    id: '22',
    cadTitle: 'LIQUID-COOLED H100 AI POD ROW, RDHX MANIFOLD & CARBON ROUTER',
    cadSubtitle: 'HBM KV-Cache Ceiling · Reserved PTU Spillover · Hourly Scope-2 Grid Carbon · Silent PDU Veil',
    taxonomyLabel: 'AI Cluster & FinOps Ontology',
    sliderLabel: '15-minute scheduler telemetry cut',
    initialStep: 1,
    modes: [
      { id: 'shift-se', label: 'Route: Shift batch SE-Central' },
      { id: 'pin-de', label: 'Route: Pin DE-West PAYG' },
    ],
    legend: [
      ['action', 'Within HBM KV-cache & 350 ms TTFT SLO / low-carbon PTU'],
      ['warn', 'HBM KV-cache wall (>= 95%), PAYG spillover or TTFT SLO breach'],
      ['muted', 'PDU/DCIM Redfish silent > 90 s (Unknown, excluded from routing)'],
    ],
    rigConfig: { originX: 168, datumY: 320, sy: 0.23, dx: -52, dy: -28, pivot: [270, 48, 80] },
    steps: FINOPS_STEPS,
    streamDomain: 'finops',
    silentAssets: ['PDU-SE04'],
    signal: options.signal,
    onDispose() {
      doc?.removeEventListener?.('fabric-telemetry:frame', waveListener);
    },
    evaluate({ step, stepIndex, mode, stress = 0 }) {
      const effectiveRoute = mode === 'pin-de' && batchRouting === 'shift-se' && stepIndex === 0 ? 'pin-de' : batchRouting;
      const plan = evaluateFinopsPlan({
        batchRouting: effectiveRoute,
        contextCeiling,
        carbonBasis,
        stressPct: stress,
        waveFrame: latestWaveFrame,
      });

      const podNodes = plan.pods.map(pod => {
        const unknown = pod.status === 'Unknown';
        const warn = pod.status === 'KV-cache wall' || pod.status === 'SLO breach' || pod.status === 'Spillover PAYG' || pod.status === 'Stale telemetry';
        const tone = unknown ? 'muted' : warn ? 'warn' : 'action';
        return {
          id: pod.podId,
          kind: 'pod',
          data: pod,
          label: `${pod.podId} · ${pod.regionId}`,
          badge: unknown ? 'Unknown · PDU silent' : `KV ${pod.kvCachePct}% · ${pod.effectivePowerKw} kW`,
          tone,
          summary: unknown
            ? `${pod.sensorId} silent > 90 s · excluded from overflow placement`
            : `${pod.workloadId} · SM compute ${pod.smComputePct}% · HBM ${pod.usedHbmGb}/${pod.hbmCapacityGb} GB · ${pod.status}`,
          path: `Region.${pod.regionId} → GpuPod.${pod.podId} → Workload.${pod.workloadId}`,
          facts: [
            ['Compute vs HBM KV-cache', unknown ? 'Unknown (PDU-SE04 silent)' : `SM ${pod.smComputePct}% · HBM ${pod.kvCachePct}% (${pod.usedHbmGb} / ${pod.hbmCapacityGb} GB at ${plan.contextCeiling})`],
            ['Latency & token rate', unknown ? 'Unknown' : `P99 TTFT ${pod.ttftMs} ms (SLO <= ${FINOPS_SLO_TTFT_MS} ms) · ${pod.activeTokM}M tok/h`],
            ['Facility power & carbon', unknown ? 'Unknown (withheld from zero)' : `${pod.effectivePowerKw} kW · PUE ${pod.pue} · ${pod.carbonGPerKWh} gCO2/kWh (${pod.scope2KgPerH} kgCO2/h)`],
            ['Placement guardrail', unknown ? 'Quarantined: never treated as 0% utilised free capacity' : pod.reason],
          ],
          rule: 'HBM KV-cache saturates before SM FLOPs on long-context prompts; silent PDU telemetry stays Unknown and blocks placement.',
        };
      });

      return {
        stepLabel: `${step.label} · ${plan.batchRouting} · ${plan.contextCeiling} context`,
        plan,
        nodes: podNodes,
        kpis: [
          {
            label: 'PAYG spillover',
            value: `EUR ${plan.spilloverEurPerH.toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}/h`,
            sub: plan.savingsEurPerH > 0 ? `Saves EUR ${plan.savingsEurPerH.toLocaleString('en-GB')}/h vs DE pin` : `${plan.spilloverTokM}M tok/h at EUR 4.20/1M`,
            alert: plan.spilloverEurPerH > 500,
          },
          {
            label: 'Interactive P99 TTFT',
            value: `${plan.interactiveTtftMs} ms`,
            sub: `SLO <= ${FINOPS_SLO_TTFT_MS} ms (${plan.sloBreached ? 'BREACH' : 'Compliant'})`,
            alert: plan.sloBreached,
          },
          {
            label: 'Batch Scope-2 carbon',
            value: `${plan.batchCarbonKgPerH.toFixed(1)} kgCO2/h`,
            sub: plan.carbonReductionPct > 0 ? `\u2212${plan.carbonReductionPct}% vs DE-West (${plan.carbonBasis})` : `${plan.carbonBasis} grid intensity`,
          },
          {
            label: 'POD-SE04 (PDU-SE04)',
            value: 'Unknown',
            sub: `Known fleet ${plan.knownFleetKw} kW + 1 Unknown pod`,
          },
        ],
      };
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);
      const { plan } = state;

      // Overhead chilled-water supply & return manifold bus
      painter.pipe([[20, 0.25, 64], [555, 0.25, 64]], { tone: 'action', thick: true });
      painter.pipe([[20, 0.38, 58], [555, 0.38, 58]], { tone: 'neutral' });

      // Five H100 liquid-cooled AI pods across DE-West, SE-Central, NL-West
      plan.pods.forEach((pod, idx) => {
        const u = 16 + idx * 112;
        const unknown = pod.status === 'Unknown';
        const warn = pod.status === 'KV-cache wall' || pod.status === 'SLO breach' || pod.status === 'Spillover PAYG';
        const tone = unknown ? 'muted' : warn ? 'warn' : 'action';
        const sel = selectedId === pod.podId;
        const kvH = unknown ? 30 : Math.max(10, Math.round((pod.kvCachePct / 100) * 50));

        // Liquid-cooled rack chassis + rear-door heat exchanger
        painter.box(u, 0.45, 0, 84, 1.15, 52, {
          tone: unknown ? 'muted' : 'neutral',
          hatched: unknown,
          nodeId: pod.podId,
          selected: sel,
        });
        // Vertical HBM KV-cache bar column on front bezel
        painter.box(u + 14, 1.48, 2, 56, 0.22, kvH, {
          tone,
          hatched: unknown,
          nodeId: pod.podId,
          noShadow: true,
        });
        // Manifold drop riser
        painter.pipe([[u + 42, 0.25, 64], [u + 42, 0.55, 52]], {
          tone: unknown ? 'muted' : 'action',
          dashed: unknown,
        });

        painter.badge(
          [u + 42, 1.0, 54],
          pod.podId,
          unknown ? 'Unknown' : `KV ${pod.kvCachePct}%`,
          { tone, nodeId: pod.podId, selected: sel, lift: 14 + (idx % 2) * 8 },
        );
      });

      // Carbon-aware batch routing conduit from POD-DE02 (u=170) to POD-SE01 (u=282)
      if (plan.shiftedBatchTokM > 0) {
        painter.pipe([[170, 1.65, 28], [226, 1.85, 44], [282, 1.65, 28]], {
          tone: plan.sloBreached ? 'warn' : 'action',
          pulse: true,
          thick: true,
        });
        painter.dimension([158, 1.85, 4], [294, 1.85, 4], `${plan.shiftedBatchTokM}M tok/h \u2192 SE Hydro`, { offsetY: 14 });
      }
    },
    renderCompanion({ host, makeEl, makeSvg, state, requestRender }) {
      const { plan } = state;
      const wrap = deskFrame(makeEl, {
        attr: 'data-finops-desk',
        value: 'quota',
        label: 'GPU quota, KV-cache and carbon routing desk',
        title: 'GPU Quota, HBM KV-Cache & Carbon Routing Desk',
        hint: 'Reserved PTU spillover · 350 ms TTFT SLO · hourly grid carbon',
      });

      const toolbar = makeEl('div', { class: 'tw-desk-toolbar' });
      toolbar.append(
        deskSegment(makeEl, {
          label: 'Batch routing policy',
          attr: 'finops-route',
          options: [
            ['pin-de', 'Pin DE-West'],
            ['shift-se', 'Shift SE-Central'],
            ['force-se', 'Force All SE'],
          ],
          current: batchRouting,
          onPick: v => {
            batchRouting = v;
            requestRender();
          },
        }),
        deskSegment(makeEl, {
          label: 'Context ceiling',
          attr: 'finops-ctx',
          options: [['16k', '16k ctx'], ['32k', '32k ctx'], ['64k', '64k ctx']],
          current: contextCeiling,
          onPick: v => {
            contextCeiling = v;
            requestRender();
          },
        }),
        deskSegment(makeEl, {
          label: 'Carbon accounting basis',
          attr: 'finops-carbon',
          options: [['hourly', 'Location hourly'], ['naive-annual', 'Naive annual avg']],
          current: carbonBasis,
          onPick: v => {
            carbonBasis = v;
            requestRender();
          },
        }),
      );
      wrap.append(toolbar);

      const grid = makeEl('div', { class: 'tw-desk-grid' });
      const chartPane = makeEl('div', { class: 'tw-desk-pane' });
      chartPane.append(makeEl('h4', { class: 'tw-desk-title' }, 'Pod HBM KV-cache % vs SM compute %'));

      const { svg, hatch } = deskSvg(makeSvg, { key: 'finops-kv', label: 'Pod HBM KV-cache occupancy against SM compute utilisation' });
      plan.pods.forEach((pod, i) => {
        const y = 18 + i * 35;
        svg.append(makeSvg('text', { x: 10, y: y + 15, class: 'tw-desk-svg-label' }, pod.podId));
        if (pod.status === 'Unknown') {
          svg.append(
            makeSvg('rect', { x: 108, y, width: 260, height: 20, rx: 3, fill: hatch, class: 'tw-desk-gbox' }),
            makeSvg('text', { x: 376, y: y + 15, class: 'tw-desk-svg-label' }, 'Unknown (PDU silent)'),
          );
        } else {
          const kvW = Math.max(6, Math.round(pod.kvCachePct * 2.6));
          const smW = Math.max(4, Math.round(pod.smComputePct * 2.6));
          svg.append(
            makeSvg('rect', { x: 108, y, width: kvW, height: 11, rx: 2, class: `tw-desk-bar${pod.kvCachePct >= 95 ? ' is-critical' : ''}` }),
            makeSvg('rect', { x: 108, y: y + 13, width: smW, height: 7, rx: 2, class: 'tw-desk-slack' }),
            makeSvg('text', { x: 376, y: y + 15, class: 'tw-desk-svg-label' }, `KV ${pod.kvCachePct}% / SM ${pod.smComputePct}%`),
          );
        }
      });
      chartPane.append(svg);

      const ledgerPane = makeEl('div', { class: 'tw-desk-pane' });
      ledgerPane.append(
        makeEl('h4', { class: 'tw-desk-title' }, 'Cluster FinOps, SLO & carbon ledger'),
        deskLedger(
          makeEl,
          'GPU pod KV-cache, power and carbon status',
          [['Pod', false], ['Region', false], ['KV %', true], ['TTFT', true], ['kgCO2/h', true], ['State', false]],
          plan.pods.map(p => [
            p.podId,
            p.regionId,
            p.kvCachePct === null ? 'Unknown' : `${p.kvCachePct}%`,
            p.ttftMs === null ? 'Unknown' : `${p.ttftMs} ms`,
            p.scope2KgPerH === null ? 'Unknown' : p.scope2KgPerH.toFixed(1),
            p.status,
          ]),
        ),
      );

      grid.append(chartPane, ledgerPane);
      wrap.append(
        grid,
        deskFoot(
          makeEl,
          `Spillover EUR ${plan.spilloverEurPerH.toFixed(0)}/h (saves EUR ${plan.savingsEurPerH.toFixed(0)}/h) · ` +
            `Interactive P99 TTFT ${plan.interactiveTtftMs} ms (${plan.sloBreached ? 'BREACH > 350 ms' : '<= 350 ms SLO'}) · ` +
            `Batch carbon ${plan.batchCarbonKgPerH.toFixed(1)} kgCO2/h · POD-SE04 stays Unknown.`,
        ),
      );
      host.replaceChildren(wrap);
    },
  });

  const baseReplay = handle.onReplayFrame;
  handle.onReplayFrame = frame => {
    latestWaveFrame = frame;
    baseReplay?.(frame);
  };
  return handle;
}
