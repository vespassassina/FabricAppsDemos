// D71/D92: 19 Catastrophe Reinsurance Tower (Strada UI dashboard) and 20 Airport Gate Turnaround (3D spatial twin).
// Built on mountTwinWorkbench: token-pure, zero raw colours, zero operational writeback.
// Desk levers are session-only rehearsal state held in the mount closure; they never leave the page.

import { mountTwinWorkbench, renderDashBarsSvg, renderDashColumnsSvg, renderDashTable } from './twin-stage.mjs';
import {
  AIRCRAFT_TYPES,
  AVIATION_SEED,
  AVIATION_T417_TASKS,
  CRESTA_ZONES,
  RESPRAY_MIN,
  buildBordereau,
  computeTurnCpm,
  evaluateHoldover,
  evaluateStandFit,
  evaluateTower,
  silentAssetIds,
  turnTobtState,
  utcAt,
} from './v12-data.mjs';

const hhmm = iso => `${iso.slice(11, 16)}Z`;
const signed = n => (n > 0 ? `+${n}` : String(n));

// The top stress slider and the desk buttons drive one value: whichever changed last wins.
function pairedStress() {
  let lastSlider = 0;
  let desk = null;
  return {
    read(slider) {
      if (slider !== lastSlider) {
        lastSlider = slider;
        desk = slider;
      }
      return desk ?? slider;
    },
    set(value) { desk = value; },
  };
}

function deskButton(makeEl, attrs, label, active, onClick) {
  const btn = makeEl('button', {
    type: 'button',
    class: `chip tw-desk-btn${active ? ' is-active' : ''}`,
    'aria-pressed': String(active),
    ...attrs,
  }, label);
  btn.addEventListener('click', onClick);
  return btn;
}

function deskGroup(makeEl, label, buttons) {
  const group = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': label });
  group.append(...buttons);
  return group;
}

function deskRow(makeEl, key, value, cls) {
  const row = makeEl('div', { class: 'tw-desk-row' });
  row.append(makeEl('span', {}, key), makeEl('strong', cls ? { class: cls } : {}, value));
  return row;
}

// ---------------------------------------------------------------------------
// 19 CATASTROPHE REINSURANCE TOWER · Treaty Layers over a Peril Footprint
// ---------------------------------------------------------------------------
const LAYER_TONE = { Exhausted: 'warn', Attached: 'action', 'Not attached': 'neutral', Unknown: 'muted' };

export function mountReinsuranceTwin(root, _facts, options = {}) {
  let clauseH = 168;
  const stressState = pairedStress();
  const zones = buildBordereau();

  return mountTwinWorkbench(root, {
    id: '19',
    surfaceMode: 'dashboard',
    dashKicker: 'REINSURANCE TREATY · CAT XL LAYER STACK & HOURS CLAUSE BOARD',
    dashProvenance: ({ state }) => `CAT-XL-2026 · ${state.stepLabel} · Zero Writeback`,
    cadTitle: 'CAT XL TREATY LAYER STACK, HOURS CLAUSE & UNKNOWN SURGE GATE',
    cadSubtitle: 'Hours Clause · Inuring Quota Share · Aggregate & Reinstatement · Unknown Surge Veil',
    taxonomyLabel: 'Treaty & Peril Ontology',
    sliderLabel: 'Treaty year 2026 (single event window)',
    initialStep: 0,
    legend: [
      ['action', 'Layer attached, aggregate remaining'],
      ['warn', 'Aggregate limit exhausted'],
      ['muted', 'Unknown (unmodelled surge or unverified geocodes)'],
    ],
    steps: [{ label: 'WS-EIRA windstorm · Jan 2026' }],
    signal: options.signal,
    evaluate({ stress = 0 }) {
      const stressPct = stressState.read(stress);
      const t = evaluateTower({ clauseH, stressPct });
      const occText = t.occurrences.map(o => `${o.netSubjectEurM.toFixed(0)}`).join(' / ');
      const layerNodes = t.layers.map(l => ({
        id: l.id,
        kind: 'layer',
        data: l,
        label: `${l.id} · attaches ${l.attachmentEurM} EUR m`,
        badge: l.status === 'Unknown' ? `Unknown · ${l.headroomNetEurM} EUR m headroom` : `${l.cededEurM.toFixed(2)} EUR m · ${l.status}`,
        tone: LAYER_TONE[l.status],
        summary: `Limit ${l.limitEurM} EUR m · aggregate left ${l.aggregateLeftEurM} EUR m · ${l.status}`,
        path: `Treaty.CAT-XL-2026 → Layer.${l.id}`,
        facts: [
          ['Attachment', `${l.attachmentEurM} EUR m net of quota share, per occurrence`],
          ['Ceded', `${l.cededEurM.toFixed(2)} EUR m (reinstatement premium ${l.reinstatementPremEurM.toFixed(2)} EUR m)`],
          ['Aggregate left', `${l.aggregateLeftEurM} EUR m of ${l.limitEurM * 2} EUR m`],
          ['Status', l.status === 'Unknown'
            ? `Unknown: CZ-03 surge unmodelled, ${l.headroomNetEurM} EUR m net headroom, never 0 EUR m final`
            : l.status],
        ],
        rule: 'Each occurrence nets inuring quota share first, then faces retention; the hours clause decides how many occurrences exist.',
      }));
      const nodes = [
        {
          id: 'RET',
          kind: 'ret',
          label: 'RET · Retention 50 EUR m',
          badge: `${t.occurrences.length} occ · net ${occText}`,
          tone: 'neutral',
          summary: `${clauseH} h clause · QS-30 inuring · each occurrence faces a fresh retention`,
          path: 'Treaty.CAT-XL-2026 → Retention',
          facts: [
            ['Occurrences', `${t.occurrences.length} (${t.occurrences.map(o => `${o.windowStartUtc.slice(5, 16)}Z`).join(', ')})`],
            ['Net subject loss (EUR m)', occText],
            ['Hours clause', `${clauseH} h half-open window: +${clauseH} h starts a new occurrence`],
            ['Safety boundary', 'Rehearsal only; zero claims, treaty or accounting writes, zero policyholder data'],
          ],
          rule: 'A loss at exactly window start plus clause hours belongs to the next occurrence.',
        },
        ...layerNodes,
        {
          id: 'CZ-03',
          kind: 'zone',
          label: 'CZ-03 · Storm surge Unknown',
          badge: 'Unknown',
          tone: 'muted',
          summary: `Surge unmodelled · ${zones.unverified.count} unverified geocodes (${zones.unverified.sumInsuredEurM} EUR m insured) in CZ-03 and CZ-04`,
          path: 'CrestaZone.CZ-03 → LossNotice.LN-S3',
          facts: [
            ['Surge notice LN-S3', 'No modelled loss: Unknown, never 0'],
            ['Unverified geocodes', `${zones.unverified.count} risks, ${zones.unverified.sumInsuredEurM} EUR m sum insured`],
            ['Effect', `Layer 4 stays Unknown with ${t.layers[3].headroomNetEurM ?? 'n/a'} EUR m net headroom`],
          ],
          rule: 'Unmodelled or unverified exposure blocks net sign-off; it is never coerced to a zero loss.',
        },
      ];
      return {
        stepLabel: `${clauseH} h clause · loss stress ${stressPct === 0 ? '0%' : `+${stressPct}%`}`,
        tower: t,
        stressPct,
        nodes,
        kpis: [
          { label: 'Total ceded', value: `${t.totalCededEurM.toFixed(2)} EUR m`, sub: `${t.occurrences.length} occurrence(s) · net ${occText}` },
          { label: 'Reinstatement premium', value: `${t.reinstatementPremEurM.toFixed(2)} EUR m`, sub: '100% pro rata as to amount' },
          { label: 'Net benefit', value: `${t.netBenefitEurM.toFixed(2)} EUR m`, sub: 'Ceded less reinstatement premium' },
          {
            label: 'Layer 4',
            value: t.layers[3].status,
            sub: t.layers[3].status === 'Unknown' ? `${t.layers[3].headroomNetEurM} EUR m net headroom` : `${t.layers[3].cededEurM.toFixed(2)} EUR m ceded`,
            alert: t.layers[3].status === 'Attached',
          },
        ],
      };
    },
    buildSections({ state, selectedId, makeEl, makeSvg, uid }) {
      const t = state.tower;
      const stackBars = [
        ...[...t.layers].reverse().map(l => ({
          id: l.id,
          label: `${l.id} (${l.limitEurM} xs ${l.attachmentEurM} EUR m)`,
          value: l.status === 'Unknown' ? l.limitEurM * 0.35 : l.cededEurM,
          text: l.status === 'Unknown' ? `Unknown · ${l.headroomNetEurM} EUR m headroom` : `${l.cededEurM.toFixed(2)} / ${l.limitEurM} EUR m (${l.status})`,
          tone: LAYER_TONE[l.status],
          suppressed: l.status === 'Unknown',
        })),
        {
          id: 'RET',
          label: 'RET · Net Retention (50 EUR m)',
          value: 50 * t.occurrences.length,
          text: `${t.occurrences.length} occ × 50 EUR m retention`,
          tone: 'neutral',
        },
        {
          id: 'CZ-03',
          label: 'CZ-03 · Storm Surge Notice',
          value: 0,
          text: 'Unknown (unmodelled surge)',
          tone: 'muted',
          suppressed: true,
        },
      ];

      const layerRows = [
        ...t.layers.map(l => ({
          id: l.id,
          tone: LAYER_TONE[l.status],
          cells: [
            l.id,
            `${l.limitEurM} xs ${l.attachmentEurM} EUR m`,
            l.status === 'Unknown' ? 'Unknown' : `${l.cededEurM.toFixed(2)} EUR m`,
            `${l.reinstatementPremEurM.toFixed(2)} EUR m`,
            `${l.aggregateLeftEurM} EUR m`,
            { pill: l.status, tone: LAYER_TONE[l.status] },
          ],
        })),
        {
          id: 'RET',
          tone: 'neutral',
          cells: ['RET (Retention)', '50 EUR m / occ', `${t.occurrences.length} occ`, '0.00 EUR m', '—', { pill: `${clauseH}h clause`, tone: 'neutral' }],
        },
        {
          id: 'CZ-03',
          tone: 'muted',
          cells: ['CZ-03 Surge (LN-S3)', 'Unmodelled peril', 'Unknown', 'Withheld', 'Blocks net sign-off', { pill: 'Unknown', tone: 'muted' }],
        },
      ];

      const occCols = t.occurrences.map(o => ({
        id: 'RET',
        label: `OCC-${o.seq} (${o.windowStartUtc.slice(5, 16)}Z)`,
        value: o.netSubjectEurM,
        text: `${o.netSubjectEurM.toFixed(1)} EUR m net`,
        tone: o.provisional ? 'muted' : 'action',
        suppressed: Boolean(o.provisional),
      }));

      const occRows = t.occurrences.map(o => ({
        id: 'RET',
        tone: o.provisional ? 'muted' : 'action',
        cells: [
          `OCC-${o.seq}`,
          `${o.windowStartUtc.slice(0, 16)}Z`,
          `${clauseH} h half-open`,
          `${o.gulEurM.toFixed(1)} EUR m`,
          `${o.netSubjectEurM.toFixed(1)} EUR m`,
          { pill: o.provisional ? 'Provisional' : 'Settled window', tone: o.provisional ? 'muted' : 'action' },
        ],
      }));

      const zoneBars = CRESTA_ZONES.map(z => {
        const unv = z.zoneId === 'CZ-03' || z.zoneId === 'CZ-04';
        return {
          id: z.zoneId === 'CZ-03' ? 'CZ-03' : null,
          label: `${z.zoneId} · ${z.name ?? z.peril ?? 'CRESTA'}`,
          value: z.sumInsuredEurM ?? 80,
          text: unv ? 'Unverified geocodes / Unknown surge' : `${z.sumInsuredEurM ?? 80} EUR m verified`,
          tone: unv ? 'muted' : 'action',
          suppressed: unv,
        };
      });

      const zoneRows = [
        { id: 'CZ-03', tone: 'muted', cells: ['CZ-03 Storm surge (LN-S3)', 'Unmodelled coastal surge', 'Unknown (never 0 EUR m)', { pill: 'Blocks L4 sign-off', tone: 'muted' }] },
        { id: 'CZ-03', tone: 'warn', cells: ['CZ-03 / CZ-04 Geocodes', `${zones.unverified.count} unverified risks`, `${zones.unverified.sumInsuredEurM} EUR m sum insured`, { pill: 'Audit hold', tone: 'warn' }] },
        { id: 'L4', tone: LAYER_TONE[t.layers[3].status], cells: ['Layer 4 posture', `${t.layers[3].limitEurM} xs ${t.layers[3].attachmentEurM} EUR m`, `${t.layers[3].headroomNetEurM ?? 0} EUR m net headroom`, { pill: t.layers[3].status, tone: LAYER_TONE[t.layers[3].status] }] },
      ];

      return [
        {
          label: 'Treaty Layer Stack',
          summary: `Under the ${clauseH} h hours clause (${t.occurrences.length} occurrence${t.occurrences.length === 1 ? '' : 's'}), total ceded recovery is ${t.totalCededEurM.toFixed(2)} EUR m less ${t.reinstatementPremEurM.toFixed(2)} EUR m reinstatement premium (${t.netBenefitEurM.toFixed(2)} EUR m net benefit).`,
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: `CAT-XL-2026 TREATY TOWER EROSION & ATTACHMENT STACK (${clauseH}H CLAUSE)`,
            subtitle: 'Ordered top-down L4 → L1 → Retention; hatched bars denote Unknown unmodelled surge exposure',
            items: stackBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'CAT XL treaty layer attachment, recovery, reinstatement, and aggregate remaining',
            columns: [
              { label: 'Layer / Node' },
              { label: 'Structure' },
              { label: 'Ceded recovery', numeric: true },
              { label: 'Reinstatement prem.', numeric: true },
              { label: 'Aggregate left', numeric: true },
              { label: 'Status' },
            ],
            rows: layerRows,
            selectedId,
          }),
          footnote: 'Inuring 30% quota share applies prior to excess-of-loss retention; unmodelled CZ-03 storm surge keeps Layer 4 Unknown rather than 0 EUR m.',
        },
        {
          label: 'Occurrences & Clause',
          summary: 'Switching between the 168 h and 72 h hours clause tests whether multi-wave windstorm losses aggregate into one retention or split across two.',
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: `NET SUBJECT LOSS BY OCCURRENCE WINDOW (${clauseH}H CLAUSE)`,
            subtitle: 'Net of QS-30 inuring quota share · each occurrence faces a fresh 50 EUR m retention',
            items: occCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Occurrence window aggregation under selected hours clause',
            columns: [
              { label: 'Occurrence' },
              { label: 'Window start (UTC)' },
              { label: 'Clause rule' },
              { label: 'Gross loss', numeric: true },
              { label: 'Net subject', numeric: true },
              { label: 'State' },
            ],
            rows: occRows,
            selectedId,
          }),
        },
        {
          label: 'CRESTA & Unknown Gate',
          summary: 'CRESTA zone bordereau completeness and unmodelled storm-surge sign-off gate.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: 'CRESTA ZONE EXPOSURE & GEOCODE VERIFICATION (EUR M)',
            subtitle: 'Hatched zones carry unverified geocodes or unmodelled coastal storm surge',
            items: zoneBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Unmodelled peril and unverified geocode governance gate',
            columns: [
              { label: 'Exposure item' },
              { label: 'Condition' },
              { label: 'Measured impact' },
              { label: 'Gate' },
            ],
            rows: zoneRows,
            selectedId,
          }),
        },
      ];
    },
    renderCompanion({ host, makeEl, makeSvg, state, selectedId, pickNode, requestRender }) {
      const t = state.tower;
      const wrap = makeEl('section', {
        class: 'tw-companion-card',
        'data-reins-desk': 'tower',
        'aria-label': 'Treaty aggregation and reinstatement desk',
      });
      const head = makeEl('div', { class: 'tw-companion-head' });
      head.append(
        makeEl('strong', {}, 'Treaty Aggregation & Reinstatement Desk'),
        makeEl('span', { class: 'tw-companion-hint' }, 'Session-only rehearsal · clause, stress and layer ledger'),
      );
      wrap.append(head);

      const bar = makeEl('div', { class: 'tw-desk-toolbar' });
      bar.append(
        deskGroup(makeEl, 'Hours clause', [168, 72].map(h => deskButton(makeEl, { 'data-reins-clause': String(h) }, `${h} h clause`, clauseH === h, () => {
          clauseH = h;
          requestRender();
        }))),
        deskGroup(makeEl, 'Loss stress', [0, 10, 20].map(v => deskButton(makeEl, { 'data-reins-stress': String(v) }, v ? `+${v}%` : '0%', state.stressPct === v, () => {
          stressState.set(v);
          requestRender();
        }))),
      );
      wrap.append(bar);
      wrap.append(makeEl('p', { class: 'tw-desk-note', role: 'status', 'aria-live': 'polite' },
        `${t.occurrences.length} occurrence(s) · ceded ${t.totalCededEurM.toFixed(2)} EUR m · reinstatement premium ${t.reinstatementPremEurM.toFixed(2)} EUR m · net benefit ${t.netBenefitEurM.toFixed(2)} EUR m`));

      const grid = makeEl('div', { class: 'tw-desk-grid' });

      // Pane 1: erosion per occurrence against layer attachments.
      const erosion = makeEl('div', { class: 'tw-desk-pane' });
      erosion.append(makeEl('h4', { class: 'tw-desk-title' }, 'Net loss per occurrence vs attachments (EUR m)'));
      const rows = t.occurrences.length;
      const height = 40 + rows * 34;
      const sx = 480 / 560;
      const svg = makeSvg('svg', {
        class: 'tw-desk-svg',
        viewBox: `0 0 520 ${height}`,
        role: 'img',
        'aria-label': 'Net loss per occurrence against layer attachment points',
        'data-reins-erosion': 'true',
      });
      for (const l of t.layers) {
        const x = Math.round(20 + l.attachmentEurM * sx);
        svg.append(
          makeSvg('line', { x1: x, y1: 24, x2: x, y2: height - 6, class: 'tw-desk-datum' }),
          makeSvg('text', { x, y: 18, 'text-anchor': 'middle', class: 'tw-desk-svg-title' }, l.id),
        );
      }
      t.occurrences.forEach((o, i) => {
        const y = 36 + i * 34;
        const w = Math.max(4, Math.round(o.netSubjectEurM * sx));
        svg.append(
          makeSvg('rect', { x: 20, y, width: w, height: 18, rx: 3, class: `tw-desk-bar${o.provisional ? ' is-muted' : ''}` }),
          makeSvg('text', { x: 24, y: y + 14, class: 'tw-desk-svg-meta' }, `OCC-${o.seq} net ${o.netSubjectEurM.toFixed(0)}`),
        );
      });
      erosion.append(svg);

      // Pane 2: layer ledger.
      const ledger = makeEl('div', { class: 'tw-desk-pane' });
      ledger.append(makeEl('h4', { class: 'tw-desk-title' }, 'Layer ledger'));
      for (const l of t.layers) {
        const active = selectedId === l.id;
        const item = makeEl('button', { type: 'button', class: `tw-desk-item${active ? ' is-selected' : ''}`, 'aria-pressed': String(active) });
        item.append(
          makeEl('strong', {}, `${l.id} · ${l.status}`),
          makeEl('span', { class: 'tw-desk-sub' },
            l.status === 'Unknown'
              ? `Headroom ${l.headroomNetEurM} EUR m net (${l.headroomGrossEurM} gross)`
              : `Att ${l.attachmentEurM} · ceded ${l.cededEurM.toFixed(2)} · prem ${l.reinstatementPremEurM.toFixed(2)} · left ${l.aggregateLeftEurM}`),
        );
        item.addEventListener('click', () => pickNode(l.id));
        ledger.append(item);
      }

      // Pane 3: Unknown gate.
      const gate = makeEl('div', { class: 'tw-desk-pane' });
      gate.append(makeEl('h4', { class: 'tw-desk-title' }, 'Unknown gate'));
      const unknown = makeEl('span', { class: 'tw-desk-unknown' }, 'Unknown');
      gate.append(
        deskRow(makeEl, 'CZ-03 storm surge', 'Unmodelled', 'tw-val-warn'),
        deskRow(makeEl, 'Unverified geocodes', `${zonesCount()} risks`, 'tw-val-warn'),
        deskRow(makeEl, 'Layer 4', t.layers[3].status, t.layers[3].status === 'Unknown' ? 'tw-val-warn' : 'tw-val-ok'),
        makeEl('p', { class: 'tw-desk-note' }, 'Unknown blocks net sign-off. It is never shown as 0 EUR m final.'),
      );
      gate.append(unknown);

      grid.append(erosion, ledger, gate);
      wrap.append(grid);
      host.replaceChildren(wrap);
    },
  });
}

let cachedUnverified = null;
function zonesCount() {
  cachedUnverified ??= buildBordereau().unverified.count;
  return cachedUnverified;
}

// ---------------------------------------------------------------------------
// 20 AIRPORT GATE TURNAROUND & DE-ICING TWIN · Terminal Pier, Stands & Remote Pad
// ---------------------------------------------------------------------------
const DELAY_PRESETS = [
  ['none', 'No delay', {}],
  ['catering+9', 'Catering +9', { catering: 9 }],
  ['fuel+6', 'Fuel +6', { fuel: 6 }],
  ['cabin+6', 'Cabin clean +6', { cabinClean: 6 }],
  ['cabin+7', 'Cabin clean +7', { cabinClean: 7 }],
];
const PRECIPS = [
  ['light-snow', 'Light snow'],
  ['moderate-snow', 'Moderate snow'],
  ['freezing-drizzle', 'Freezing drizzle'],
];
const WB_E = AIRCRAFT_TYPES.find(a => a.typeId === 'WB-E');

export function mountAviationTwin(root, _facts, options = {}) {
  let preset = 'none';
  let precip = 'light-snow';
  const stressState = pairedStress();
  const silent = silentAssetIds();

  return mountTwinWorkbench(root, {
    id: '20',
    cadTitle: 'HUB TERMINAL PIER, CONTACT STANDS & REMOTE DE-ICING APRON CUTAWAY',
    cadSubtitle: 'Critical-Path TOBT · Slot Tolerance -5 to +10 min · Holdover Floor · Silent Equipment Veil',
    taxonomyLabel: 'Turnaround & Slot Ontology',
    sliderLabel: 'Taxi queue before take-off (minutes)',
    initialStep: 0,
    legend: [
      ['action', 'On slot, holdover protected or stand fits'],
      ['warn', 'Slot breach or holdover expired'],
      ['muted', 'Unknown (silent equipment or stand sensor)'],
    ],
    rigConfig: { originX: 168, datumY: 320, sy: 0.23, dx: -52, dy: -28, pivot: [270, 48, 80] },
    steps: [{ label: 'Hub morning bank · 2026-12-16' }],
    streamDomain: 'aviation',
    silentAssets: ['GSE-FUEL-07'],
    signal: options.signal,
    evaluate({ stress = 0 }) {
      const queueMin = stressState.read(stress);
      const delays = DELAY_PRESETS.find(p => p[0] === preset)[2];
      const cpm = computeTurnCpm({ delays });
      const deice = AVIATION_SEED.deice;
      const hot = evaluateHoldover({ ...deice, precip, queueMin });
      const fit = evaluateStandFit({ aircraft: WB_E, fromUtc: utcAt('07:40'), toUtc: utcAt('08:40') });
      const fitting = fit.filter(s => s.status === 'Fits').map(s => s.standId);
      const t438 = turnTobtState(AVIATION_SEED.turns.find(t => t.turnId === 'T-438'), silent);
      const ctotText = `CTOT ${signed(cpm.ctotDeltaMin)}`;
      const nodes = [
        {
          id: 'T-417',
          label: 'T-417 · Gate G-A03 turn',
          badge: `TOBT ${hhmm(cpm.tobtUtc)} · ${ctotText}`,
          tone: cpm.compliant ? 'action' : 'warn',
          summary: `ETOT ${hhmm(cpm.etotUtc)} · ${ctotText} min · ${cpm.compliant ? 'within -5 to +10' : 'slot breach'}`,
          path: 'Flight.DEP-417 → Turn.T-417 → TurnTask',
          facts: [
            ['Door close', `Minute ${cpm.efDoorsCloseMin} after on-block 05:10Z`],
            ['Zero-slack tasks', Object.entries(cpm.tasks).filter(([, c]) => c.critical).map(([k]) => k).join(', ')],
            ['Slot', `${ctotText} min against tolerance -5 to +10`],
            ['Safety boundary', 'Read-only synthetic hub; zero airline, airport or ATC writes, zero passenger data'],
          ],
          rule: 'Ready time is the longest dependency path, not the sum of delays; slack absorbs a delay up to its size.',
        },
        {
          id: 'DEP-522',
          label: 'DEP-522 · PAD-W1 holdover',
          badge: hot.elapsedMin === null ? 'Holdover Unknown' : `HOT ${hot.elapsedMin}/${hot.floorMin} min`,
          tone: hot.state === 'Unknown' ? 'muted' : hot.expired ? 'warn' : 'action',
          summary: `Type IV · ${precip.replace('-', ' ')} · ${hot.state} · ETOT ${hhmm(hot.etotUtc)} (${ctotSigned(hot)})`,
          path: 'Flight.DEP-522 → DeiceApplication → DeicePad.PAD-W1',
          facts: [
            ['Holdover floor', hot.floorMin === null ? 'Unknown' : `${hot.floorMin} min (equal is still protected)`],
            ['Elapsed', hot.elapsedMin === null ? 'Unknown' : `${hot.elapsedMin} min since final step 06:30Z`],
            ['Re-spray', hot.expired ? `+${RESPRAY_MIN} min (6 taxi back, 8 spray, 4 taxi out)` : 'Not required'],
            ['Guidance', 'Illustrative synthetic floors, never operational guidance'],
          ],
          rule: 'Expired iff ETOT minus final step exceeds the floor; expiry adds a re-spray and usually loses the slot.',
        },
        {
          id: 'ARR-731',
          label: 'ARR-731 · WB-E 64.8 m',
          badge: fitting.length ? `Fits ${fitting.join(', ')}` : 'No stand',
          tone: fitting.length ? 'action' : 'warn',
          summary: 'G-A04 Code C 36.0 m rejected · G-B06 MARS half G-B06R occupied · silent G-B02 never offered',
          path: 'Flight.ARR-731 → AircraftType.WB-E → Stand',
          facts: fit.filter(s => ['G-A04', 'G-B06', 'G-B05', 'G-B02'].includes(s.standId)).map(s => [s.standId, `${s.status}: ${s.reason}`]),
          rule: 'Span must be below the stand limit and every MARS half must be free for the interval.',
        },
        {
          id: 'GSE-FUEL-07',
          label: 'GSE-FUEL-07 · fuel bowser',
          badge: 'Silent 142 s',
          tone: 'muted',
          summary: `Silent over 90 s · T-438 TOBT ${t438.state}`,
          path: 'GseAsset.GSE-FUEL-07 → TurnTask.fuel → Turn.T-438',
          facts: [
            ['Last pulse', '142 s ago, past the 90 s limit (90 s stays live)'],
            ['Effect', `T-438 TOBT ${t438.state}: ${t438.reason}`],
          ],
          rule: 'A silent asset on an unfinished task makes the dependent time Unknown, never on time.',
        },
        {
          id: 'G-B02',
          label: 'G-B02 · silent stand sensor',
          badge: 'Stand Unknown',
          tone: 'muted',
          summary: 'Occupancy Unknown: withheld from stand offers',
          path: 'Stand.G-B02 → Pier.B',
          facts: [['Occupancy', 'Unknown: stand sensor silent, never offered']],
          rule: 'Unknown occupancy is not a free stand.',
        },
      ];
      return {
        stepLabel: `${ctotText} min · holdover ${hot.state}`,
        cpm,
        hot,
        fit,
        fitting,
        queueMin,
        preset,
        precip,
        t438,
        nodes,
        kpis: [
          { label: 'TOBT T-417', value: hhmm(cpm.tobtUtc), sub: `Door close minute ${cpm.efDoorsCloseMin}` },
          { label: 'Slot T-417', value: `${ctotText} min`, sub: cpm.compliant ? 'Within -5 to +10' : 'Outside tolerance', alert: !cpm.compliant },
          { label: 'Holdover DEP-522', value: hot.elapsedMin === null ? 'Unknown' : `${hot.elapsedMin} / ${hot.floorMin} min`, sub: hot.state, alert: hot.expired === true },
          { label: 'Silent assets', value: String(silent.size), sub: `T-438 TOBT ${t438.state}`, alert: t438.state === 'Unknown' },
        ],
      };
    },
    drawScene(painter, state, { selectedId }) {
      painter.slab(-20, -0.35, 605, 2.45, 10, 68, 0.8);

      // Concourse spine with jet bridges to six contact stands on pier A.
      painter.box(20, 0.1, 0, 400, 0.4, 26, { tone: 'neutral' });
      for (let i = 0; i < 6; i += 1) {
        const u = 36 + i * 66;
        const isTurn = i === 2;
        const cpm = state.cpm;
        painter.pipe([[u + 24, 0.5, 14], [u + 24, 0.82, 10]], { tone: 'neutral' });
        painter.box(u, 0.82, 0, 48, 0.5, isTurn ? 16 : 9, {
          tone: isTurn ? (cpm.compliant ? 'action' : 'warn') : 'neutral',
          nodeId: isTurn ? 'T-417' : undefined,
          selected: isTurn && selectedId === 'T-417',
        });
      }
      painter.badge([36 + 2 * 66 + 24, 1.1, 16], 'T-417', `TOBT ${hhmm(state.cpm.tobtUtc)}`, {
        tone: state.cpm.compliant ? 'action' : 'warn', nodeId: 'T-417', selected: selectedId === 'T-417', lift: 16,
      });

      // Pier B stands with the widebody stand G-B05 and the silent stand G-B02.
      for (let i = 0; i < 6; i += 1) {
        const u = 20 + i * 60;
        const id = `G-B0${i + 1}`;
        const silentStand = id === 'G-B02';
        const fits = state.fitting.includes(id);
        painter.box(u, 1.5, 0, 52, 0.55, silentStand ? 8 : 6, {
          tone: silentStand ? 'muted' : fits ? 'action' : 'neutral',
          hatched: silentStand,
          nodeId: silentStand ? 'G-B02' : undefined,
          selected: silentStand && selectedId === 'G-B02',
          noShadow: true,
        });
      }
      painter.badge([20 + 4 * 60 + 26, 1.75, 8], 'ARR-731', state.fitting.length ? `Fits ${state.fitting[0]}` : 'No stand', {
        tone: state.fitting.length ? 'action' : 'warn', nodeId: 'ARR-731', selected: selectedId === 'ARR-731', lift: 14,
      });
      painter.badge([20 + 1 * 60 + 26, 1.75, 8], 'G-B02', 'Unknown', {
        tone: 'muted', nodeId: 'G-B02', selected: selectedId === 'G-B02', lift: 14,
      });
      const t438 = state.t438.state === 'Unknown';
      painter.box(300, 1.5, 0, 22, 0.55, 12, { tone: t438 ? 'muted' : 'neutral', hatched: t438, nodeId: 'GSE-FUEL-07', selected: selectedId === 'GSE-FUEL-07', noShadow: true });
      painter.badge([311, 1.75, 12], 'GSE-FUEL-07', 'Silent 142 s', {
        tone: 'muted', nodeId: 'GSE-FUEL-07', selected: selectedId === 'GSE-FUEL-07', lift: 16,
      });

      // Remote de-icing pad PAD-W1: ring turns hatched when the holdover has expired.
      const hot = state.hot;
      const padTone = hot.state === 'Unknown' ? 'muted' : hot.expired ? 'warn' : 'action';
      painter.cylinderV(500, 1.2, 0, 62, 0.8, 5, { tone: padTone, hatched: hot.expired === true, nodeId: 'DEP-522', selected: selectedId === 'DEP-522', noShadow: true });
      painter.box(470, 1.0, 5, 60, 0.4, 14, { tone: 'neutral', nodeId: 'DEP-522', noShadow: true });
      painter.badge([500, 1.2, 19], 'DEP-522', hot.elapsedMin === null ? 'Unknown' : `HOT ${hot.elapsedMin}/${hot.floorMin} min`, {
        tone: padTone, nodeId: 'DEP-522', selected: selectedId === 'DEP-522', lift: 18,
      });
    },
    renderCompanion({ host, makeEl, makeSvg, state, selectedId, pickNode, requestRender }) {
      const { cpm, hot } = state;
      const wrap = makeEl('section', {
        class: 'tw-companion-card',
        'data-aviation-desk': 'turnaround',
        'aria-label': 'Critical path and holdover desk',
      });
      const head = makeEl('div', { class: 'tw-companion-head' });
      head.append(
        makeEl('strong', {}, 'Critical-Path & Holdover Desk'),
        makeEl('span', { class: 'tw-companion-hint' }, 'Session-only rehearsal · task delays, precipitation and taxi queue'),
      );
      wrap.append(head);

      const bar = makeEl('div', { class: 'tw-desk-toolbar' });
      bar.append(
        deskGroup(makeEl, 'Task delay', DELAY_PRESETS.map(([key, label]) => deskButton(makeEl, { 'data-av-preset': key }, label, preset === key, () => {
          preset = key;
          requestRender();
        }))),
        deskGroup(makeEl, 'Precipitation', PRECIPS.map(([key, label]) => deskButton(makeEl, { 'data-av-precip': key }, label, precip === key, () => {
          precip = key;
          requestRender();
        }))),
        deskGroup(makeEl, 'Taxi queue', [0, 3, 4].map(v => deskButton(makeEl, { 'data-av-queue': String(v) }, v ? `Queue +${v}` : 'Queue 0', state.queueMin === v, () => {
          stressState.set(v);
          requestRender();
        }))),
      );
      wrap.append(bar);
      wrap.append(makeEl('p', { class: 'tw-desk-note', role: 'status', 'aria-live': 'polite' },
        `T-417 TOBT ${hhmm(cpm.tobtUtc)} · ETOT ${hhmm(cpm.etotUtc)} · CTOT ${signed(cpm.ctotDeltaMin)} min${cpm.compliant ? '' : ' · slot breach'} | DEP-522 holdover ${hot.state}${hot.expired ? `, ETOT ${hhmm(hot.etotUtc)} CTOT ${signed(hot.ctotDeltaMin)} min, slot ${hot.slotLost ? 'lost' : 'kept'}` : ''}`));

      const grid = makeEl('div', { class: 'tw-desk-grid' });

      // Pane 1: parallel CPM Gantt with dashed slack tails.
      const gantt = makeEl('div', { class: 'tw-desk-pane' });
      gantt.append(makeEl('h4', { class: 'tw-desk-title' }, 'T-417 task Gantt and slack (min after on-block)'));
      const ids = AVIATION_T417_TASKS.map(t => t.taskId);
      const span = Math.max(60, cpm.efDoorsCloseMin + 6);
      const sx = 380 / span;
      const gh = 30 + ids.length * 24;
      const svg = makeSvg('svg', {
        class: 'tw-desk-svg',
        viewBox: `0 0 560 ${gh}`,
        role: 'img',
        'aria-label': 'Critical path Gantt with slack tails',
        'data-av-gantt': 'cpm',
      });
      ids.forEach((id, i) => {
        const c = cpm.tasks[id];
        const y = 22 + i * 24;
        svg.append(
          makeSvg('text', { x: 6, y: y + 14, class: 'tw-desk-svg-label' }, `${id} ${c.slackMin}`),
          makeSvg('rect', { x: 160 + Math.round(c.esMin * sx), y, width: Math.max(3, Math.round(c.durationMin * sx)), height: 16, rx: 3, class: `tw-desk-bar${c.critical ? ' is-critical' : ''}` }),
        );
        if (c.slackMin > 0) {
          svg.append(makeSvg('rect', { x: 160 + Math.round(c.efMin * sx), y, width: Math.round(c.slackMin * sx), height: 16, rx: 3, class: 'tw-desk-slack' }));
        }
      });
      const tobtX = 160 + Math.round(cpm.efDoorsCloseMin * sx);
      svg.append(
        makeSvg('line', { x1: tobtX, y1: 14, x2: tobtX, y2: gh - 4, class: 'tw-desk-datum' }),
        makeSvg('text', { x: tobtX - 4, y: 14, 'text-anchor': 'end', class: 'tw-desk-svg-title' }, `TOBT ${hhmm(cpm.tobtUtc)}`),
      );
      gantt.append(svg);

      // Pane 2: holdover bar and slot ledger.
      const holdover = makeEl('div', { class: 'tw-desk-pane' });
      holdover.append(makeEl('h4', { class: 'tw-desk-title' }, 'DEP-522 holdover elapsed vs floor'));
      const hs = makeSvg('svg', {
        class: 'tw-desk-svg',
        viewBox: '0 0 520 96',
        role: 'img',
        'aria-label': 'Holdover elapsed minutes against the floor',
        'data-av-holdover': 'bar',
      });
      if (hot.floorMin === null) {
        hs.append(
          makeSvg('rect', { x: 20, y: 28, width: 480, height: 40, rx: 6, class: 'tw-desk-gbox' }),
          makeSvg('text', { x: 260, y: 54, 'text-anchor': 'middle', class: 'tw-desk-gtext' }, 'HOLDOVER UNKNOWN'),
        );
      } else {
        const hx = 460 / Math.max(hot.floorMin, hot.elapsedMin) / 1.1;
        hs.append(
          makeSvg('rect', { x: 20, y: 30, width: Math.round(hot.floorMin * hx), height: 22, rx: 3, class: 'tw-desk-slack' }),
          makeSvg('rect', { x: 20, y: 30, width: Math.max(3, Math.round(hot.elapsedMin * hx)), height: 22, rx: 3, class: `tw-desk-bar${hot.expired ? ' is-critical' : ''}` }),
          makeSvg('text', { x: 20, y: 22, class: 'tw-desk-svg-meta' }, `Elapsed ${hot.elapsedMin} of ${hot.floorMin} min`),
          makeSvg('text', { x: 20, y: 80, class: 'tw-desk-svg-title' }, `${hot.state}${hot.expired ? ` · re-spray +${RESPRAY_MIN} min` : ''}`),
        );
      }
      holdover.append(hs);
      holdover.append(
        deskRow(makeEl, 'DEP-522 slot', `ETOT ${hhmm(hot.etotUtc)} · CTOT ${signed(hot.ctotDeltaMin)}`, hot.slotLost ? 'tw-val-warn' : 'tw-val-ok'),
        deskRow(makeEl, 'T-417 slot', `CTOT ${signed(cpm.ctotDeltaMin)}`, cpm.compliant ? 'tw-val-ok' : 'tw-val-warn'),
      );

      // Pane 3: stand fit and silent pulse.
      const stands = makeEl('div', { class: 'tw-desk-pane' });
      stands.append(makeEl('h4', { class: 'tw-desk-title' }, 'ARR-731 stand fit and silent pulse'));
      for (const s of state.fit.filter(f => ['G-A04', 'G-B06', 'G-B05', 'G-B02'].includes(f.standId))) {
        const active = selectedId === (s.standId === 'G-B02' ? 'G-B02' : 'ARR-731');
        const item = makeEl('button', { type: 'button', class: `tw-desk-item${active ? ' is-selected' : ''}`, 'aria-pressed': String(active) });
        item.append(makeEl('strong', {}, `${s.standId} · ${s.status}`), makeEl('span', { class: 'tw-desk-sub' }, s.reason));
        item.addEventListener('click', () => pickNode(s.standId === 'G-B02' ? 'G-B02' : 'ARR-731'));
        stands.append(item);
      }
      stands.append(
        deskRow(makeEl, 'GSE-FUEL-07 silent', '142 s (limit 90 s)', 'tw-val-warn'),
        deskRow(makeEl, 'T-438 TOBT', state.t438.state, state.t438.state === 'Unknown' ? 'tw-val-warn' : 'tw-val-ok'),
      );

      grid.append(gantt, holdover, stands);
      wrap.append(grid);
      host.replaceChildren(wrap);
    },
  });
}

function ctotSigned(hot) {
  return hot.ctotDeltaMin === undefined ? 'Unknown' : `CTOT ${signed(hot.ctotDeltaMin)}`;
}
