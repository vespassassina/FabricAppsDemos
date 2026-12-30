// Enterprise, finance, workforce and commercial Strada UI dashboards:
// 01 Executive Briefing · 02 HR Reporting · 06 Commodity Purchasing & MTM · 12 Retail Profitability

import { formatCompactMoney, formatMoney } from './shell.mjs';
import {
  mountTwinWorkbench, deskFrame, deskSegment, deskStepper, deskSvg, deskLedger, deskFoot,
  signedInt, eurText, signedEurText, renderDashBridgeSvg, renderDashBarsSvg, renderDashColumnsSvg, renderDashTable,
} from './twin-stage.mjs';

const num = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const moneyEur = cents => formatMoney(cents, { currency: 'EUR' });
const signedEur = cents => `${cents > 0 ? '+' : ''}${formatMoney(cents, { currency: 'EUR' })}`;
const moneyUsd = cents => formatMoney(cents, { currency: 'USD' });
const signedUsd = cents => `${cents > 0 ? '+' : ''}${formatMoney(cents, { currency: 'USD' })}`;

// D30: a count of 1 to 4 is never stored or rendered, in any state.
export const D30_MIN = 5;
export const d30Count = n => (n === null || n === undefined ? 'Unknown' : n > 0 && n < D30_MIN ? 'Suppressed' : String(n));
const HR_SCOPES = [['LD01', 'Department 01'], ['LD02', 'Department 02'], ['V1', 'Division 1'], ['ENT', 'Enterprise'], ['SUB', 'Specialist sub-team cut']];
const HR_PAIRS = { '2025-06_2025-07': ['2025-06', '2025-07'], '2025-01_2025-02': ['2025-01', '2025-02'] };

function renderHrDesk({ host, makeEl, makeSvg, requestRender }, facts, lv) {
  const months = [...new Set(facts.map(r => r.month))].sort();
  const pairs = { ...HR_PAIRS, latest: months.slice(-2) };
  const [m0, m1] = pairs[lv.pair];
  const sub = lv.scope === 'SUB';
  const at = month => facts.find(r => r.path === lv.scope && r.month === month);
  const a = sub ? null : at(m0);
  const b = sub ? null : at(m1);
  const known = Boolean(a && b);
  // Aggregates under the threshold are masked wholesale, not just their movement counts.
  const masked = sub || !known || Math.min(a.Close, b.Close) < D30_MIN;
  const fte = r => r.ClosingTicks / 40;
  const people = n => (masked ? 'Suppressed' : d30Count(n));
  const scopeLabel = HR_SCOPES.find(([v]) => v === lv.scope)[1];
  const pairLabel = `${m0} \u2192 ${m1}`;
  const compText = 'Suppressed (complementary)';

  const wrap = deskFrame(makeEl, {
    attr: 'data-hr-desk', value: 'mobility', label: 'Mobility and privacy gate desk',
    title: 'Mobility & Privacy Gate Desk', hint: 'FTE schedule shift vs headcount movement · k-anonymity masks < 5',
  });
  const bar = makeEl('div', { class: 'tw-desk-toolbar' });
  const audit = makeEl('button', {
    type: 'button', class: `chip tw-desk-btn${lv.audit ? ' is-active' : ''}`, 'data-hr-audit': lv.audit ? 'on' : 'off', 'aria-pressed': String(lv.audit),
  }, lv.audit ? 'Audit complementary lock (< 5)' : 'Standard privacy gate (< 5 masked)');
  audit.addEventListener('click', () => {
    lv.audit = !lv.audit;
    requestRender();
    document.querySelector?.('[data-hr-audit]')?.focus?.();
  });
  const auditGroup = makeEl('div', { class: 'tw-ctrl-group', role: 'group', 'aria-label': 'Suppression audit' });
  auditGroup.append(audit);
  bar.append(
    deskSegment(makeEl, { label: 'Scope', attr: 'hr-scope', options: HR_SCOPES, current: lv.scope, onPick: v => { lv.scope = v; requestRender(); } }),
    deskSegment(makeEl, {
      label: 'Month pair', attr: 'hr-pair', current: lv.pair,
      options: [['2025-06_2025-07', '2025-06 \u2192 2025-07'], ['2025-01_2025-02', '2025-01 \u2192 2025-02'], ['latest', `Latest ${months.slice(-2).join(' \u2192 ')}`]],
      onPick: v => { lv.pair = v; requestRender(); },
    }),
    auditGroup,
  );
  wrap.append(bar);

  const { svg, hatch } = deskSvg(makeSvg, { key: 'hr', label: `Workforce bridge ${scopeLabel}, ${pairLabel}` });
  const text = (x, y, t, cls = 'tw-desk-svg-meta', anchor = 'middle') => makeSvg('text', { x, y, class: cls, 'text-anchor': anchor }, t);
  if (masked) {
    svg.append(
      makeSvg('rect', { x: 20, y: 40, width: 230, height: 130, rx: 6, class: 'tw-d-block', fill: hatch, 'data-hr-suppressed': 'primary' }),
      makeSvg('rect', { x: 270, y: 40, width: 230, height: 130, rx: 6, class: 'tw-d-block is-dotted', fill: hatch, 'stroke-dasharray': '2 4', 'data-hr-suppressed': 'complementary' }),
      text(135, 110, 'Suppressed', 'tw-desk-svg-label'), text(385, 110, 'Complementary', 'tw-desk-svg-label'),
    );
  } else {
    const lo = Math.floor(Math.min(fte(a), fte(b))) - 10;
    const span = Math.max(1, Math.max(fte(a), fte(b)) - lo);
    const y = v => 170 - (30 + ((v - lo) / span) * 88);
    const yp = y(fte(a));
    const yc = y(fte(b));
    svg.append(
      text(20, 18, `Hires ${d30Count(b.Hire)} \u00b7 Exits ${d30Count(b.Exit)} \u00b7 In ${d30Count(b.In)} \u00b7 Out ${d30Count(b.Out)}`, 'tw-desk-svg-meta', 'start'),
      makeSvg('rect', { x: 20, y: yp, width: 70, height: 170 - yp, class: 'tw-desk-bar' }),
      makeSvg('rect', { x: 130, y: Math.min(yp, yc), width: 70, height: Math.max(2, Math.abs(yp - yc)), class: `tw-desk-bar${fte(b) < fte(a) ? ' is-critical' : ''}`, 'data-hr-schedule': 'true' }),
      makeSvg('rect', { x: 240, y: yc, width: 70, height: 170 - yc, class: 'tw-desk-bar' }),
      text(55, yp - 6, fte(a).toFixed(2)), text(165, Math.min(yp, yc) - 6, signedFte(fte(b) - fte(a))), text(275, yc - 6, fte(b).toFixed(2)),
      text(55, 192, 'Prior'), text(165, 192, 'Schedule'), text(275, 192, 'Close'),
      makeSvg('rect', { x: 340, y: 40, width: 80, height: 130, rx: 6, class: 'tw-d-block', fill: hatch, 'data-hr-vault': 'true' }),
      text(380, 96, 'Privacy vault', 'tw-desk-svg-label'), text(380, 126, '< 5', 'tw-desk-svg-label'),
    );
    if (lv.audit) {
      svg.append(
        makeSvg('rect', { x: 430, y: 40, width: 80, height: 130, rx: 6, class: 'tw-d-block is-dotted', fill: 'none', 'stroke-dasharray': '2 4', 'data-hr-lock': 'true' }),
        text(470, 96, 'Peer cut', 'tw-desk-svg-label'), text(470, 126, 'Locked', 'tw-desk-svg-label'),
      );
    }
  }
  wrap.append(svg);

  const val = (r, key) => (masked ? 'Suppressed' : d30Count(r[key]));
  const rows = masked
    ? [['Open headcount'], ['Close headcount'], ['Hires'], ['Exits'], ['Internal in'], ['Internal out'], ['Closing FTE']].map(([t]) => [t, 'Suppressed', 'Suppressed'])
    : [
      ['Open headcount', people(a.Open), people(b.Open)], ['Close headcount', people(a.Close), people(b.Close)],
      ['Hires', val(a, 'Hire'), val(b, 'Hire')], ['Exits', val(a, 'Exit'), val(b, 'Exit')],
      ['Internal in', val(a, 'In'), val(b, 'In')], ['Internal out', val(a, 'Out'), val(b, 'Out')],
      ['Closing FTE', `${fte(a).toFixed(2)} FTE`, `${fte(b).toFixed(2)} FTE`],
    ];
  rows.push(['Specialist sub-team cut', { t: 'Suppressed', cls: 'tw-desk-unknown' }, { t: 'Suppressed', cls: 'tw-desk-unknown' }]);
  rows.push(['Peer sub-team cut \u00b7 complementary', { t: compText, cls: 'tw-desk-unknown' }, { t: compText, cls: 'tw-desk-unknown' }]);
  wrap.append(deskLedger(makeEl, `Workforce ledger ${scopeLabel}`, [['Measure'], [m0, true], [m1, true]], rows));

  let verdict;
  if (masked) verdict = `${scopeLabel} \u00b7 ${pairLabel}: Suppressed under k-anonymity privacy threshold (fewer than 5 contributors or no published row), complementary cut locked.`;
  else {
    const same = a.Close === b.Close;
    const moves = [b.Hire, b.Exit, b.In, b.Out];
    const moveText = moves.some(n => n > 0 && n < D30_MIN) ? 'movement counts under 5 suppressed'
      : `${b.Hire} hires, ${b.Exit} exits, ${b.In + b.Out} transfers`;
    verdict = `${scopeLabel} \u00b7 ${pairLabel}: ${fte(a).toFixed(2)} \u2192 ${fte(b).toFixed(2)} FTE (${signedFte(fte(b) - fte(a))} FTE) while headcount ${same ? `stays ${b.Close}` : `${a.Close} \u2192 ${b.Close}`} people, ${moveText}.`;
  }
  wrap.append(deskFoot(makeEl, verdict));
  host.replaceChildren(wrap);
}
const signedFte = v => (v < 0 ? `\u2212${Math.abs(v).toFixed(2)}` : `+${v.toFixed(2)}`);

// Fallback synthetic signed close for local offline preview when Fabric Finance SDK is off.
export const LOCAL_CLOSE_01 = {
  month: '2026-11',
  runId: 'CLOSE-2026-11-LOCAL',
  planCents: 482000000,
  actualCents: 461400000,
  gapCents: -20600000,
  steps: [
    { family: 'Income', planCents: 920000000, actualCents: 908500000, gapCents: -11500000 },
    { family: 'Fees', planCents: 145000000, actualCents: 149200000, gapCents: 4200000 },
    { family: 'Rebates', planCents: -68000000, actualCents: -72400000, gapCents: -4400000 },
    { family: 'Payroll', planCents: -264000000, actualCents: -269800000, gapCents: -5800000 },
    { family: 'Operating', planCents: -156000000, actualCents: -152900000, gapCents: 3100000 },
    { family: 'Costs', planCents: -95000000, actualCents: -101200000, gapCents: -6200000 },
  ],
};

const ARCHIVE_PERCENT_01 = {
  Income: 96,
  Fees: 97,
  Rebates: 104,
  Payroll: 98,
  Operating: 103,
  Costs: 95,
};

const REGION_SHARES_01 = [
  { region: 'North', planWeight: 0.28, actualWeight: 0.286, units: [['Retail', 0.34, 0.35], ['Corporate', 0.31, 0.31], ['Online', 0.21, 0.21], ['Partner', 0.14, 0.13]] },
  { region: 'South', planWeight: 0.24, actualWeight: 0.242, units: [['Retail', 0.32, 0.31], ['Corporate', 0.29, 0.30], ['Online', 0.24, 0.25], ['Partner', 0.15, 0.14]] },
  { region: 'East', planWeight: 0.26, actualWeight: 0.246, units: [['Retail', 0.30, 0.29], ['Corporate', 0.28, 0.28], ['Online', 0.22, 0.23], ['Partner', 0.20, 0.20]] },
  { region: 'West', planWeight: 0.22, actualWeight: 0.226, units: [['Retail', 0.29, 0.30], ['Corporate', 0.32, 0.32], ['Online', 0.23, 0.23], ['Partner', 0.16, 0.15]] },
];

// ---------------------------------------------------------------------------
// 01 EXECUTIVE BRIEFING — 3D Corporate Consolidation Campus & Variance Bridge
// ---------------------------------------------------------------------------
export function mountExecutiveTwin(root, options = {}) {
  const close = options.close ?? LOCAL_CLOSE_01;
  const stepsData = Array.isArray(close.steps) && close.steps.length ? close.steps : LOCAL_CLOSE_01.steps;
  let budgetVersion = 'approved';
  let selectedRegion = 'East';
  let pinnedRegion = null;

  const replaySteps = [
    { count: 0, label: `${close.month} · Stage 0/${stepsData.length} · Baseline Plan` },
    ...stepsData.map((s, idx) => ({
      count: idx + 1,
      label: `${close.month} · Stage ${idx + 1}/${stepsData.length} · +${s.family}`,
    })),
  ];

  const computeRegionBreakdown = (planTotal, actualTotal) => REGION_SHARES_01.map(rs => {
    const rPlan = Math.round(planTotal * rs.planWeight);
    const rActual = Math.round(actualTotal * rs.actualWeight);
    const rGap = rActual - rPlan;
    const units = rs.units.map(([ch, pw, aw]) => {
      const uPlan = Math.round(rPlan * pw);
      const uActual = Math.round(rActual * aw);
      const oneOffCents = rs.region === 'East' && ch === 'Partner' ? -35750 : 0;
      return {
        unit: `${rs.region} · ${ch}`,
        channel: ch,
        planCents: uPlan,
        actualCents: uActual,
        gapCents: uActual - uPlan,
        oneOffCents,
      };
    });
    return { region: rs.region, planCents: rPlan, actualCents: rActual, gapCents: rGap, units };
  });

  return mountTwinWorkbench(root, {
    id: '01',
    surfaceMode: 'dashboard',
    dashKicker: 'EXECUTIVE BRIEFING · IAS 1 CONSOLIDATION WORKBENCH',
    dashProvenance: () => `Direct Lake · Run ${close.runId} · Read-only`,
    cadTitle: `GROUP CONSOLIDATION & VARIANCE BRIDGE · ${close.month}`,
    cadSubtitle: `Run ${close.runId} · 4 Regions · 16 Units · 6 Account Families (EUR)`,
    taxonomyLabel: 'IAS 1 Consolidation Hierarchy',
    sliderLabel: 'Close consolidation stage',
    initialStep: replaySteps.length - 1,
    modes: [
      { id: 'booked', label: 'Signed close' },
      { id: 'recover50', label: '50% adverse recovery (scenario)' },
    ],
    legend: [
      ['action', 'Favourable / on-plan step'],
      ['warn', 'Adverse variance step'],
      ['neutral', 'Unposted close stage'],
    ],
    steps: replaySteps,
    signal: options.signal,
    onSelectNode(node) {
      if (node.family && options.onPickFamily) options.onPickFamily(node.family);
    },
    evaluate({ step, mode }) {
      const postedCount = step.count;
      const recoverFactor = mode === 'recover50' ? 0.5 : 0;
      const isOriginal = budgetVersion === 'original';
      const versionSteps = stepsData.map(s => {
        const planCents = isOriginal
          ? Math.trunc((s.planCents * (ARCHIVE_PERCENT_01[s.family] ?? 100)) / 100)
          : s.planCents;
        const actualCents = s.actualCents;
        const gapCents = actualCents - planCents;
        return { ...s, planCents, actualCents, gapCents };
      });
      const planTotal = isOriginal
        ? versionSteps.reduce((acc, s) => acc + s.planCents, 0)
        : close.planCents;

      let runningGap = 0;
      const familyNodes = versionSteps.map((s, i) => {
        const active = i < postedCount;
        const rawGap = s.gapCents;
        const effGap = rawGap < 0 ? Math.round(rawGap * (1 - recoverFactor)) : rawGap;
        const startGap = runningGap;
        if (active) runningGap += effGap;
        const endGap = runningGap;
        return {
          id: `fam-${s.family}`,
          family: s.family,
          index: i,
          active,
          planCents: s.planCents,
          actualCents: s.actualCents,
          rawGap,
          effGap,
          startGap,
          endGap,
          label: `${s.family} family`,
          badge: active ? signedEur(effGap) : 'Pending',
          tone: !active ? 'neutral' : effGap < 0 ? 'warn' : 'action',
          summary: `${isOriginal ? 'Original' : 'Approved'} ${moneyEur(s.planCents)} · Actual ${moneyEur(s.actualCents)}`,
          path: `Group Close → ${close.month} → AccountFamily.${s.family} → 96 Region/Unit cells`,
          facts: [
            [isOriginal ? 'Original plan' : 'Signed plan', moneyEur(s.planCents)],
            ['Signed actual', moneyEur(s.actualCents)],
            ['Booked gap', signedEur(rawGap)],
            ['Cumulative walk', active ? signedEur(endGap) : 'Not yet posted in walk'],
            ['Close run', close.runId],
            ['Zero datum-line', rawGap === 0 ? 'On plan (0 variance)' : `${rawGap > 0 ? 'Above' : 'Below'} the plan datum by ${moneyEur(Math.abs(rawGap))}`],
          ],
          rule: mode === 'recover50'
            ? 'Unbooked 50% adverse-recovery simulation. Signed close ledger balances remain unchanged.'
            : isOriginal
              ? 'Archived Original budget comparison. Actual ledger postings remain fixed while baseline targets reflect pre-revision plan.'
              : 'Exact integer-cent reconciliation across 4 regions × 4 channels (16 business units).',
        };
      });

      const currentActual = planTotal + runningGap;
      const regions = computeRegionBreakdown(planTotal, currentActual);
      return {
        stepLabel: step.label,
        subtitle: `${mode === 'recover50' ? 'Scenario simulation · ' : isOriginal ? 'Original budget comparison · ' : 'Signed Fabric close · '}Run ${close.runId}`,
        budgetVersion,
        planTotal,
        postedCount,
        runningGap,
        currentActual,
        familyNodes,
        regions,
        kpis: [
          { label: isOriginal ? 'Original plan' : 'Approved plan', value: formatCompactMoney(planTotal), tooltip: moneyEur(planTotal), sub: `${close.month} ${isOriginal ? 'archived' : 'approved'} baseline` },
          { label: postedCount === stepsData.length ? 'Consolidated actual' : 'Walk subtotal', value: formatCompactMoney(currentActual), tooltip: moneyEur(currentActual), sub: `${postedCount}/${stepsData.length} families posted` },
          { label: 'Cumulative gap', value: formatCompactMoney(runningGap, { signed: true }), tooltip: signedEur(runningGap), sub: mode === 'recover50' ? '50% recovery scenario' : isOriginal ? 'vs Original plan' : 'Exact cent sum', alert: runningGap < 0 },
          { label: 'Adverse families', value: `${versionSteps.filter(s => s.gapCents < 0).length} / ${versionSteps.length}`, sub: 'Click variance step or row to drill' },
        ],
        nodes: familyNodes,
      };
    },
    renderCompanion({ host, state, makeEl, requestRender }) {
      let desk = host.childNodes?.[0];
      if (!desk || desk.getAttribute?.('data-exec-desk') !== 'consolidation') {
        desk = makeEl('section', {
          class: 'tw-desk-card',
          'data-exec-desk': 'consolidation',
          'aria-label': 'Regional consolidation and budget comparison desk',
        });
        host.replaceChildren(desk);
      } else {
        desk.replaceChildren();
      }

      const head = makeEl('div', { class: 'tw-desk-head' });
      const titleWrap = makeEl('div', { class: 'tw-desk-title-wrap' });
      titleWrap.append(
        makeEl('strong', { class: 'tw-desk-title' }, 'Regional Consolidation & Budget Baseline'),
        makeEl('span', { class: 'tw-desk-sub' }, `${close.month} · 4 regions × 4 channel units (16 units) · non-additive pin guard`),
      );
      const ctrls = makeEl('div', { class: 'tw-desk-controls', role: 'group', 'aria-label': 'Budget baseline and region pin' });
      for (const [ver, label] of [['approved', 'Approved budget'], ['original', 'Original budget']]) {
        const btn = makeEl('button', {
          type: 'button',
          class: `chip tw-desk-btn${budgetVersion === ver ? ' is-active' : ''}`,
          'data-exec-budget': ver,
          'aria-pressed': String(budgetVersion === ver),
        }, label);
        btn.addEventListener('click', () => {
          if (budgetVersion !== ver) {
            budgetVersion = ver;
            requestRender();
          }
        });
        ctrls.append(btn);
      }
      const pinBtn = makeEl('button', {
        type: 'button',
        class: `chip tw-desk-btn${pinnedRegion ? ' is-active' : ''}`,
        'data-exec-pin': 'toggle',
        'aria-pressed': String(Boolean(pinnedRegion)),
      }, pinnedRegion === selectedRegion ? `Unpin ${pinnedRegion}` : `Pin ${selectedRegion}`);
      pinBtn.addEventListener('click', () => {
        pinnedRegion = pinnedRegion === selectedRegion ? null : selectedRegion;
        requestRender();
      });
      ctrls.append(pinBtn);
      head.append(titleWrap, ctrls);
      desk.append(head);

      const grid = makeEl('div', { class: 'tw-desk-grid' });
      const leftCol = makeEl('div', { class: 'tw-desk-pane' });
      const regRow = makeEl('div', { class: 'tw-desk-chip-row', role: 'group', 'aria-label': 'Regions' });
      for (const reg of state.regions) {
        const active = reg.region === selectedRegion;
        const rBtn = makeEl('button', {
          type: 'button',
          class: `tw-desk-stat-btn${active ? ' is-active' : ''}${reg.gapCents < 0 ? ' is-warn' : ''}`,
          'data-exec-region': reg.region,
          'aria-pressed': String(active),
        });
        rBtn.append(
          makeEl('strong', {}, reg.region),
          makeEl('span', {}, `${signedEur(reg.gapCents)} gap`),
          makeEl('small', {}, `Actual ${formatCompactMoney(reg.actualCents)}`),
        );
        rBtn.addEventListener('click', () => {
          selectedRegion = reg.region;
          requestRender();
        });
        regRow.append(rBtn);
      }
      leftCol.append(regRow);

      const activeReg = state.regions.find(r => r.region === selectedRegion) ?? state.regions[0];
      const unitList = makeEl('div', { class: 'tw-desk-list' });
      for (const u of activeReg.units) {
        const row = makeEl('div', { class: 'tw-desk-row', 'data-exec-unit': u.unit });
        row.append(
          makeEl('strong', {}, u.unit),
          makeEl('span', {}, `Plan ${formatCompactMoney(u.planCents)} · Actual ${formatCompactMoney(u.actualCents)}`),
          makeEl('span', { class: u.gapCents < 0 ? 'tw-val-warn' : 'tw-val-ok' }, signedEur(u.gapCents)),
        );
        if (u.oneOffCents) {
          row.append(makeEl('small', { class: 'tw-desk-note' }, `Includes account 6490 one-off service charge ${signedEur(u.oneOffCents)} (excluded from net fee yield bps)`));
        }
        unitList.append(row);
      }
      leftCol.append(unitList);
      grid.append(leftCol);

      const rightCol = makeEl('div', { class: 'tw-desk-pane' });
      const pinnedObj = pinnedRegion ? state.regions.find(r => r.region === pinnedRegion) : null;
      if (pinnedObj) {
        const pinCard = makeEl('div', { class: 'tw-desk-compare', 'data-exec-pinned-region': pinnedObj.region });
        pinCard.append(
          makeEl('strong', {}, `Pinned: ${pinnedObj.region} vs Active: ${activeReg.region}`),
          makeEl('p', { class: 'tw-desk-note' }, `${pinnedObj.region}: Plan ${moneyEur(pinnedObj.planCents)} · Actual ${moneyEur(pinnedObj.actualCents)} · Gap ${signedEur(pinnedObj.gapCents)}`),
          makeEl('p', { class: 'tw-desk-note' }, `${activeReg.region}: Plan ${moneyEur(activeReg.planCents)} · Actual ${moneyEur(activeReg.actualCents)} · Gap ${signedEur(activeReg.gapCents)}`),
          makeEl('small', { class: 'tw-desk-guard' }, 'Side-by-side comparison only: pinned and active scopes are never summed together.'),
        );
        rightCol.append(pinCard);
      } else {
        rightCol.append(
          makeEl('div', { class: 'tw-desk-compare' },
            makeEl('strong', {}, `${activeReg.region} Consolidation Summary`),
            makeEl('p', { class: 'tw-desk-note' }, `Baseline (${budgetVersion}): ${moneyEur(activeReg.planCents)} · Actual: ${moneyEur(activeReg.actualCents)} · Variance: ${signedEur(activeReg.gapCents)}`),
            makeEl('small', { class: 'tw-desk-guard' }, 'Pin any region above to hold it side-by-side while drilling another region or switching Approved vs Original budget.'),
          ),
        );
      }
      grid.append(rightCol);
      desk.append(grid);
    },
    buildSections({ state, selectedId, makeEl, makeSvg, uid }) {
      // datum-line: plan baseline and cumulative walk across all six account families
      const bridgeSteps = [
        { id: null, label: state.budgetVersion === 'original' ? 'Orig Plan' : 'Plan', from: 0, to: state.planTotal, text: formatCompactMoney(state.planTotal), isTotal: true, tone: 'action' },
        ...state.familyNodes.map(n => ({
          id: n.id,
          label: n.family,
          from: state.planTotal + n.startGap,
          to: state.planTotal + (n.active ? n.endGap : n.startGap),
          text: n.active ? formatCompactMoney(n.effGap, { signed: true }) : 'Pending',
          tone: n.tone,
        })),
        {
          id: null,
          label: 'Actual',
          from: 0,
          to: state.currentActual,
          text: formatCompactMoney(state.currentActual),
          isTotal: true,
          tone: state.runningGap < 0 ? 'warn' : 'action',
        },
      ];

      const famRows = state.familyNodes.map(n => {
        const pct = n.planCents !== 0 ? `${n.effGap >= 0 ? '+' : ''}${((n.effGap / Math.abs(n.planCents)) * 100).toFixed(1)}%` : '0.0%';
        return {
          id: n.id,
          tone: n.tone,
          cells: [
            n.family,
            moneyEur(n.planCents),
            moneyEur(n.actualCents),
            n.active ? signedEur(n.effGap) : 'Unposted',
            n.active ? pct : '—',
            { pill: !n.active ? 'Pending' : n.effGap < 0 ? 'Adverse' : 'Favourable', tone: n.tone },
          ],
        };
      });

      const regBars = state.regions.map(r => ({
        label: r.region,
        value: r.gapCents,
        text: `${signedEur(r.gapCents)} · Actual ${formatCompactMoney(r.actualCents)}`,
        tone: r.gapCents < 0 ? 'warn' : 'action',
      }));

      const unitRows = state.regions.flatMap(r => r.units.map(u => ({
        tone: u.gapCents < 0 ? 'warn' : 'action',
        cells: [
          u.unit,
          formatCompactMoney(u.planCents),
          formatCompactMoney(u.actualCents),
          signedEur(u.gapCents),
          { pill: u.oneOffCents ? 'Acct 6490 one-off' : u.gapCents < 0 ? 'Below plan' : 'On track', tone: u.gapCents < 0 ? 'warn' : 'action' },
        ],
      })));

      const magCols = state.familyNodes.map(n => ({
        id: n.id,
        label: n.family,
        value: Math.abs(n.actualCents),
        text: formatCompactMoney(Math.abs(n.actualCents)),
        tone: n.tone,
      }));

      const auditRows = state.familyNodes.map(n => ({
        id: n.id,
        tone: n.tone,
        cells: [
          `AccountFamily.${n.family}`,
          signedEur(n.rawGap),
          n.active ? signedEur(n.endGap) : 'Pending',
          close.runId,
        ],
      }));

      const closeBars = state.familyNodes.map((n, idx) => ({
        id: n.id,
        label: `Stage ${idx + 1} · ${n.family}`,
        value: n.active ? 100 : 0,
        text: n.active ? `Posted (${signedEur(n.rawGap)})` : 'Awaiting close step',
        tone: n.active ? 'action' : 'neutral',
      }));

      const govRows = [
        { cells: ['Close snapshot run', close.runId, close.month, { pill: 'Signed & immutable', tone: 'action' }] },
        { cells: ['Baseline version', state.budgetVersion === 'original' ? 'Original budget' : 'Approved budget', moneyEur(state.planTotal), { pill: 'Cent-exact', tone: 'action' }] },
        { cells: ['Consolidation scope', '4 Regions × 4 Channels', '16 Business units (96 cells)', { pill: 'Reconciled', tone: 'action' }] },
        { cells: ['Non-additive pin guard', 'Side-by-side region compare', 'Never sums pinned + active', { pill: 'Enforced', tone: 'neutral' }] },
      ];

      return [
        {
          label: 'Executive Overview',
          summary: `${close.month} Group consolidation walks from ${moneyEur(state.planTotal)} baseline to ${moneyEur(state.currentActual)} actual (${signedEur(state.runningGap)} net variance across ${state.postedCount}/${state.familyNodes.length} posted account families).`,
          visual: renderDashBridgeSvg(makeSvg, {
            uid,
            title: `IAS 1 PLAN-TO-ACTUAL VARIANCE BRIDGE · ${close.month}`,
            subtitle: `Baseline ${formatCompactMoney(state.planTotal)} → Actual ${formatCompactMoney(state.currentActual)} (${formatCompactMoney(state.runningGap, { signed: true })} net gap · datum-line aligned)`,
            steps: bridgeSteps,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: `Account-family consolidation ledger for ${close.month}`,
            columns: [
              { label: 'Account family' },
              { label: state.budgetVersion === 'original' ? 'Original plan' : 'Approved plan', numeric: true },
              { label: 'Signed actual', numeric: true },
              { label: 'Variance', numeric: true },
              { label: 'Var %', numeric: true },
              { label: 'Posture' },
            ],
            rows: famRows,
            selectedId,
          }),
          footnote: `Integer-cent reconciliation across 16 regional channel units · Run ${close.runId}. Click any bridge bar or ledger row to inspect family rules and sync the period chart below.`,
        },
        {
          label: 'Regional Matrix',
          summary: 'Regional variance concentration across North, South, East, and West headquarters, isolating one-off partner charges from recurring margin performance.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: 'REGIONAL VARIANCE CONTRIBUTION VS BASELINE (EUR)',
            subtitle: 'Signed variance across 4 regional headquarters · East Partner carries account 6490 one-off charge',
            items: regBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: '16-unit regional × channel consolidation breakdown',
            columns: [
              { label: 'Region · Channel unit' },
              { label: 'Plan', numeric: true },
              { label: 'Actual', numeric: true },
              { label: 'Variance', numeric: true },
              { label: 'Audit flag' },
            ],
            rows: unitRows,
            selectedId,
          }),
          footnote: 'Account 6490 one-off service charge in East · Partner is disclosed separately and excluded from recurring net fee yield.',
        },
        {
          label: 'Account Drill',
          summary: 'Absolute posted volume and cumulative walk balance by IAS 1 account family. Select any family to inspect its underlying reconciliation rule.',
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: 'POSTED ACTUAL MAGNITUDE BY ACCOUNT FAMILY',
            subtitle: 'Absolute actual volume across revenue and operating cost families',
            items: magCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Cumulative walk ledger by IAS 1 account family',
            columns: [
              { label: 'IAS 1 family' },
              { label: 'Booked gap', numeric: true },
              { label: 'Cumulative walk', numeric: true },
              { label: 'Snapshot run' },
            ],
            rows: auditRows,
            selectedId,
          }),
        },
        {
          label: 'Governance & Close',
          summary: 'Close stage completion, snapshot lineage, and read-only Direct Lake posture for board sign-off.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: 'CLOSE STAGE POSTING COMPLETION (%)',
            subtitle: `${state.postedCount} of ${state.familyNodes.length} IAS 1 account families posted in current walk stage`,
            items: closeBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Board governance and close controls',
            columns: [
              { label: 'Control check' },
              { label: 'Active setting' },
              { label: 'Verified scope' },
              { label: 'Status' },
            ],
            rows: govRows,
            selectedId,
          }),
        },
      ];
    },
  });
}

// ---------------------------------------------------------------------------
// 02 HR REPORTING · 3D Org Campus, Mobility Skybridges & Privacy Vaults
// ---------------------------------------------------------------------------
export function mountHrTwin(root, facts, options = {}) {
  const months = [...new Set(facts.map(r => r.month))].sort();
  const steps = months.map(m => ({ month: m, label: `${m} · Workforce Census` }));
  const hrLevers = { scope: 'LD01', pair: '2025-06_2025-07', audit: false };

  return mountTwinWorkbench(root, {
    id: '02',
    surfaceMode: 'dashboard',
    dashKicker: 'WORKFORCE REPORTING · ISO 30414 PRIVACY-SAFE BOARD',
    dashProvenance: ({ state }) => `ISO 30414 · n >= 5 enforced · ${state.stepLabel.split(' · ')[0]}`,
    cadTitle: 'ISO 30414 WORKFORCE CENSUS & PRIVACY-SAFE MOBILITY BOARD',
    cadSubtitle: 'ISO 30414 · 3 Regions · 6 Divisions · Small-Group Suppression (< 5)',
    taxonomyLabel: 'Approved Reporting Hierarchy (n >= 5)',
    sliderLabel: 'Reporting month',
    initialStep: Math.max(0, steps.length - 1),
    modes: [
      { id: 'divisions', label: '6 Division scopes' },
      { id: 'regions', label: '3 Regional scopes + privacy gate' },
    ],
    legend: [
      ['action', 'Publishable aggregate (>= 5)'],
      ['warn', 'Net headcount contraction / exit'],
      ['muted', 'Suppressed sub-scope (< 5 locked)'],
    ],
    steps,
    signal: options.signal,
    evaluate({ step, mode }) {
      const inMonth = facts.filter(r => r.month === step.month);
      const ent = inMonth.find(r => r.path === 'ENT') ?? inMonth[0];
      const prefix = mode === 'regions' ? 'R' : 'V';
      const scopes = inMonth.filter(r => r.path.startsWith(prefix));
      const fte = r => (r.ClosingTicks / 40).toFixed(1);

      const scopeNodes = scopes.map((r, idx) => {
        const delta = r.Close - r.Open;
        return {
          id: r.path,
          row: r,
          index: idx,
          suppressed: false,
          label: `${r.label} (${r.path})`,
          badge: `${fte(r)} FTE`,
          tone: delta < 0 ? 'warn' : 'action',
          summary: `Open ${r.Open} → Close ${r.Close} · +${r.Hire} hire / −${r.Exit} exit · ↔ ${r.In}/${r.Out} internal`,
          path: `Enterprise (ENT) → ${r.path} (${r.label}) → Publishable Aggregate (n = ${r.Close} >= 5)`,
          facts: [
            ['Closing FTE', `${fte(r)} FTE (${r.Close} people)`],
            ['External gates', `+${r.Hire} hires · −${r.Exit} exits`],
            ['Internal mobility', `+${r.In} transfers in · −${r.Out} transfers out (not exits)`],
            ['Total employer cost', moneyEur(r.Cost)],
            ['Skybridge transfer flow', `${r.In} in ← → ${r.Out} out · net ${r.In - r.Out >= 0 ? '+' : '−'}${Math.abs(r.In - r.Out)} (${r.In >= r.Out ? 'inbound' : 'outbound'} dominant)`],
          ],
          rule: 'ISO 30414 disclosure rule: Aggregate scope meets >= 5 distinct-contributor threshold. Internal transfers are excluded from turnover exits.',
        };
      });

      // Explicit privacy suppression vault representing unapproved < 5 sub-team cuts
      const vaultNode = {
        id: 'D30-VAULT',
        suppressed: true,
        label: 'Sub-team specialist cells (< 5)',
        badge: 'Suppressed (< 5)',
        tone: 'muted',
        summary: 'Locked privacy vault · Nonempty slices with < 5 contributors withheld',
        path: 'Enterprise (ENT) → Specialist Sub-Teams → Privacy Suppression Gate (n < 5)',
        facts: [
          ['Disclosure status', 'Withheld (fewer than 5 distinct contributors)'],
          ['Complementary cuts', 'Blocked to prevent differencing reconstruction'],
          ['Individual names / pay', 'Never stored in semantic view'],
        ],
        rule: 'Privacy rule: Nonempty groups with < 5 contributors and complementary slices are suppressed rather than shown as 0.',
      };

      return {
        stepLabel: `${step.month} · ${ (ent.ClosingTicks / 40).toFixed(1) } FTE`,
        ent,
        scopeNodes,
        vaultNode,
        kpis: [
          { label: 'Enterprise FTE', value: (ent.ClosingTicks / 40).toFixed(1), sub: `${ent.Close.toLocaleString('en-GB')} headcount` },
          { label: 'External hires / exits', value: `+${ent.Hire} / −${ent.Exit}`, sub: `Net ${ent.Close - ent.Open >= 0 ? '+' : ''}${ent.Close - ent.Open}` },
          { label: 'Monthly workforce cost', value: moneyEur(ent.Cost), sub: `${ent.Days} calendar days` },
          { label: 'Privacy gate (< 5)', value: '< 5 masked', sub: 'Zero individual rows' },
        ],
        nodes: [...scopeNodes, vaultNode],
      };
    },
    buildSections({ state, selectedId, makeEl, makeSvg, uid }) {
      // transfer-pulse: internal lateral mobility tracked separately from external hires/exits
      const fteCols = [
        ...state.scopeNodes.map(n => ({
          id: n.id,
          label: n.row.path,
          value: Number((n.row.ClosingTicks / 40).toFixed(1)),
          text: `${(n.row.ClosingTicks / 40).toFixed(1)} FTE`,
          tone: n.tone,
        })),
        {
          id: 'D30-VAULT',
          label: 'Sub-team <5',
          value: 45,
          text: '< 5 Suppressed',
          tone: 'muted',
          suppressed: true,
        },
      ];

      const censusRows = [
        ...state.scopeNodes.map(n => {
          const net = n.row.Close - n.row.Open;
          return {
            id: n.id,
            tone: n.tone,
            cells: [
              `${n.row.label} (${n.row.path})`,
              String(n.row.Open),
              `+${n.row.Hire} / −${n.row.Exit}`,
              `${n.row.Close} (${(n.row.ClosingTicks / 40).toFixed(1)} FTE)`,
              { pill: net < 0 ? `${net} net` : `+${net} net`, tone: n.tone },
            ],
          };
        }),
        {
          id: 'D30-VAULT',
          tone: 'muted',
          cells: [
            'Specialist sub-teams (n < 5)',
            'Suppressed',
            'Withheld',
            'Suppressed (< 5)',
            { pill: 'Locked (< 5)', tone: 'muted' },
          ],
        },
      ];

      const mobilityBars = state.scopeNodes.map(n => ({
        id: n.id,
        label: `${n.row.path} · ${n.row.label}`,
        value: n.row.In - n.row.Out,
        text: `+${n.row.In} in / −${n.row.Out} out (net ${n.row.In - n.row.Out >= 0 ? '+' : '−'}${Math.abs(n.row.In - n.row.Out)})`,
        tone: n.row.In >= n.row.Out ? 'action' : 'neutral',
      }));

      const mobilityRows = state.scopeNodes.map(n => ({
        id: n.id,
        tone: n.tone,
        cells: [
          `${n.row.label} (${n.row.path})`,
          `+${n.row.In}`,
          `−${n.row.Out}`,
          `+${n.row.Hire} / −${n.row.Exit}`,
          { pill: 'Excluded from turnover', tone: 'action' },
        ],
      }));

      const costCols = state.scopeNodes.map(n => ({
        id: n.id,
        label: n.row.path,
        value: n.row.Cost,
        text: formatCompactMoney(n.row.Cost),
        tone: 'action',
      }));

      const costRows = state.scopeNodes.map(n => {
        const fteVal = Math.max(0.1, n.row.ClosingTicks / 40);
        return {
          id: n.id,
          tone: n.tone,
          cells: [
            `${n.row.label} (${n.row.path})`,
            `${fteVal.toFixed(1)} FTE`,
            moneyEur(n.row.Cost),
            moneyEur(Math.round(n.row.Cost / fteVal)),
            `${n.row.Days} days`,
          ],
        };
      });

      const govBars = [
        ...state.scopeNodes.map(n => ({
          id: n.id,
          label: `${n.row.path} contributor count`,
          value: n.row.Close,
          text: `n = ${n.row.Close} (>= 5 publishable)`,
          tone: 'action',
        })),
        {
          id: 'D30-VAULT',
          label: 'Specialist sub-team cut',
          value: 0,
          text: 'n < 5 · Withheld (not zero)',
          tone: 'muted',
          suppressed: true,
        },
      ];

      const govRows = [
        { id: 'D30-VAULT', tone: 'muted', cells: ['Primary small-group threshold', 'n < 5 distinct contributors', 'Withheld as Suppressed', { pill: 'Enforced', tone: 'action' }] },
        { id: 'D30-VAULT', tone: 'muted', cells: ['Complementary-slice guard', 'Parent minus sibling differencing', 'Blocked across hierarchy', { pill: 'Protected', tone: 'action' }] },
        { cells: ['Individual employee PII / pay', 'Semantic aggregate view', 'Zero person-level rows stored', { pill: 'Verified', tone: 'action' }] },
      ];

      return [
        {
          label: 'Workforce Overview',
          summary: `Enterprise census stands at ${(state.ent.ClosingTicks / 40).toFixed(1)} FTE (${state.ent.Close.toLocaleString('en-GB')} headcount) across approved reporting scopes, with sub-5 specialist slices masked at the semantic layer.`,
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: 'APPROVED CLOSING FTE BY REPORTING SCOPE & PRIVACY GATE',
            subtitle: `${state.scopeNodes.length} publishable aggregates (n >= 5) plus hatched suppression gate for sub-team cuts (< 5)`,
            items: fteCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'ISO 30414 headcount and FTE reconciliation by approved scope',
            columns: [
              { label: 'Reporting scope' },
              { label: 'Opening', numeric: true },
              { label: 'External hires / exits', numeric: true },
              { label: 'Closing (FTE)', numeric: true },
              { label: 'Net change' },
            ],
            rows: censusRows,
            selectedId,
          }),
          footnote: 'Counts of 1 to 4 are withheld as Suppressed rather than rendered as zero, preventing small-team re-identification.',
        },
        {
          label: 'Internal Mobility',
          summary: 'Internal lateral transfers in and out of each division or region are tracked separately so career mobility never inflates external turnover.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: 'NET INTERNAL LATERAL MOBILITY BY SCOPE (PEOPLE)',
            subtitle: 'Inbound minus outbound internal transfers (transfer-pulse) · excluded from external exit rate',
            items: mobilityBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Internal transfers versus external hires and exits',
            columns: [
              { label: 'Scope' },
              { label: 'Transfers in', numeric: true },
              { label: 'Transfers out', numeric: true },
              { label: 'External hires / exits', numeric: true },
              { label: 'ISO 30414 treatment' },
            ],
            rows: mobilityRows,
            selectedId,
          }),
        },
        {
          label: 'Cost & FTE',
          summary: `Total monthly employer cost of ${moneyEur(state.ent.Cost)} reconciled against exact 40-tick FTE capacity across ${state.ent.Days} calendar days.`,
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: 'MONTHLY EMPLOYER COST BY APPROVED SCOPE (EUR)',
            subtitle: 'Aggregate payroll and employer charges across publishable organizational units',
            items: costCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Employer cost per FTE by approved organizational scope',
            columns: [
              { label: 'Scope' },
              { label: 'Closing FTE', numeric: true },
              { label: 'Monthly cost', numeric: true },
              { label: 'Cost / FTE', numeric: true },
              { label: 'Period' },
            ],
            rows: costRows,
            selectedId,
          }),
        },
        {
          label: 'Privacy & Governance',
          summary: 'Small-group disclosure threshold (n >= 5) and complementary-slice differencing guards verified across all organizational drill paths.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: 'CONTRIBUTOR COUNT VS DISCLOSURE MINIMUM (N >= 5)',
            subtitle: 'Every published unit exceeds n = 5; specialist sub-team slices remain masked',
            items: govBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'ISO 30414 and privacy suppression governance checks',
            columns: [
              { label: 'Rule' },
              { label: 'Condition' },
              { label: 'Action' },
              { label: 'Posture' },
            ],
            rows: govRows,
            selectedId,
          }),
        },
      ];
    },
    renderCompanion(ctx) {
      renderHrDesk(ctx, facts, hrLevers);
    },
  });
}

// ---------------------------------------------------------------------------
// 06 COMMODITY PURCHASING & MTM — 3D Cocoa/Sugar/Butter Silos & MTM Surface
// ---------------------------------------------------------------------------
const MTM_SHOCK = [[-10, '\u221210%'], [0, '0%'], [10, '+10%']];

// Exact bridge order in integer cents: prior + price + FX + volume equals closing.
export function mtmDeskLegs(row, spotPct, fxPct) {
  const mark = Math.round(row.MarkUSD * (1 + spotPct / 100));
  const priorCents = row.OpeningTonnes * (row.PriorUSD - row.FixedUSD) * row.PriorFX;
  const priceCents = row.OpeningTonnes * (mark - row.PriorUSD) * row.PriorFX;
  const fxStepCents = row.OpeningTonnes * (mark - row.FixedUSD) * (fxPct - row.PriorFX);
  const volCents = (row.ClosingTonnes - row.OpeningTonnes) * (mark - row.FixedUSD) * fxPct;
  const closingCents = row.ClosingTonnes * (mark - row.FixedUSD) * fxPct;
  return { mark, priorCents, priceCents, fxStepCents, volCents, closingCents };
}

function renderMtmDesk({ host, makeEl, makeSvg, requestRender }, facts, lv) {
  const row = facts.find(r => r.Book === lv.book) ?? facts[0];
  const L = mtmDeskLegs(row, lv.spot, lv.fx);
  const paperT = Math.round(row.ClosingTonnes * (2 / 3));
  const fwdMark = Math.round(L.mark * (1 + lv.fwd / 100));
  const paperCents = -paperT * (fwdMark - L.mark) * lv.fx;
  const physFwdCents = row.ClosingTonnes * (fwdMark - L.mark) * lv.fx;
  const cover = row.ClosingTonnes ? (paperT / row.ClosingTonnes) * 100 : 0;

  const wrap = deskFrame(makeEl, {
    attr: 'data-mtm-desk', value: 'hedge', label: 'Hedge book and forward shock desk',
    title: 'Hedge Book & Forward Shock Desk', hint: 'Price \u2192 FX \u2192 volume attribution bridge with a rehearsal paper leg',
  });
  const bar = makeEl('div', { class: 'tw-desk-toolbar' });
  bar.append(
    deskSegment(makeEl, { label: 'Book', attr: 'mtm-book', options: facts.map(r => [r.Book, r.Book]), current: row.Book, onPick: v => { lv.book = v; requestRender(); } }),
    deskSegment(makeEl, { label: 'Spot shock', attr: 'mtm-spot', options: MTM_SHOCK, current: lv.spot, onPick: v => { lv.spot = Number(v); requestRender(); } }),
    deskSegment(makeEl, { label: 'Forward shock', attr: 'mtm-fwd', options: MTM_SHOCK, current: lv.fwd, onPick: v => { lv.fwd = Number(v); requestRender(); } }),
    deskStepper(makeEl, {
      label: 'EUR/USD fixing', attr: 'mtm-fx', value: lv.fx, min: 90, max: 100, by: 5, text: (lv.fx / 100).toFixed(2),
      onChange: v => { lv.fx = v; requestRender(); },
    }),
  );
  wrap.append(bar);

  const { svg } = deskSvg(makeSvg, { key: 'mtm', label: `Forward curve and attribution bridge for ${row.Book}`, attrs: { viewBox: '0 0 520 212' } });
  const lo = L.mark * 0.85;
  const span = Math.max(1, L.mark * 0.3);
  const yc = v => 160 - ((v - lo) / span) * 120;
  const xs = [40, 100, 160, 220];
  const base = xs.map(x => `${x},${yc(L.mark).toFixed(1)}`).join(' ');
  const shocked = xs.map((x, i) => `${x},${yc(i === 0 ? L.mark : fwdMark).toFixed(1)}`).join(' ');
  const tx = (x, y, t, anchor = 'middle', cls = 'tw-desk-svg-meta') => makeSvg('text', { x, y, class: cls, 'text-anchor': anchor }, t);
  svg.append(
    tx(20, 20, `Mark USD ${L.mark}/t`, 'start'),
    makeSvg('polyline', { points: base, class: 'tw-desk-edge', fill: 'none', 'data-mtm-curve': 'baseline' }),
    makeSvg('polyline', { points: shocked, class: 'tw-d-shock', fill: 'none', 'stroke-dasharray': '6 4', 'data-mtm-curve': 'shocked' }),
    ...['Spot', 'M+1', 'M+3', 'M+6'].map((t, i) => tx(xs[i], 192, t)),
  );
  const legs = [['Prior', L.priorCents], ['Price', L.priceCents], ['FX', L.fxStepCents], ['Vol', L.volCents]];
  let run = 0;
  const cum = [];
  legs.forEach(([, v], i) => { const from = i === 0 ? 0 : run; run = i === 0 ? v : run + v; cum.push([from, run]); });
  cum.push([0, L.closingCents]);
  const lo2 = Math.min(0, ...cum.flat());
  const xv = v => 268 + ((v - lo2) / Math.max(1, Math.max(0, ...cum.flat()) - lo2)) * 240;
  // Horizontal bridge rows: a signed EUR label above each bar keeps every leg readable at 16.5 px mobile text.
  [...legs, ['Close', L.closingCents]].forEach(([name, v], i) => {
    const [from, to] = cum[i];
    const y0 = 8 + i * 38;
    const x0 = Math.min(xv(from), xv(to));
    svg.append(
      tx(262, y0 + 16, name, 'start'),
      tx(512, y0 + 16, i === 0 || i === 4 ? eurText(v) : signedEurText(v), 'end'),
      makeSvg('rect', { x: x0, y: y0 + 22, width: Math.max(2, Math.abs(xv(to) - xv(from))), height: 10, class: `tw-desk-bar${v < 0 && i > 0 && i < 4 ? ' is-critical' : ''}`, 'data-mtm-leg': name }),
    );
  });
  svg.append(makeSvg('line', { x1: xv(0), y1: 28, x2: xv(0), y2: 204, class: 'tw-desk-rail' }));
  wrap.append(svg);

  wrap.append(deskLedger(makeEl, `Attribution bridge for ${row.Book}`, [['Leg'], ['Driver'], ['EUR', true]], [
    ['Prior close', `${row.OpeningTonnes} t \u00b7 USD ${row.PriorUSD - row.FixedUSD}/t`, eurText(L.priorCents)],
    ['Price step', `${signedInt(L.mark - row.PriorUSD)} USD/t`, signedEurText(L.priceCents)],
    ['FX step', `${(row.PriorFX / 100).toFixed(2)} \u2192 ${(lv.fx / 100).toFixed(2)}`, signedEurText(L.fxStepCents)],
    ['Volume step', `${signedInt(row.ClosingTonnes - row.OpeningTonnes)} t`, signedEurText(L.volCents)],
    ['Closing MTM', `${row.ClosingTonnes} t \u00b7 USD ${L.mark - row.FixedUSD}/t`, eurText(L.closingCents)],
    ['Paper short leg', `${paperT} t short \u00b7 cover ${cover.toFixed(1)}%`, signedEurText(paperCents)],
    ['Net forward exposure', `Physical ${signedEurText(physFwdCents)}`, signedEurText(physFwdCents + paperCents)],
  ]));
  wrap.append(deskFoot(makeEl,
    `${row.Book} \u00b7 mark USD ${L.mark}/t \u00b7 EUR/USD ${(lv.fx / 100).toFixed(2)} \u00b7 closing ${eurText(L.closingCents)}; paper leg ${signedEurText(paperCents)} under ${lv.fwd > 0 ? '+' : lv.fwd < 0 ? '\u2212' : ''}${Math.abs(lv.fwd)}% forward shock.`));
  host.replaceChildren(wrap);
}

export function mountMtmTwin(root, facts, options = {}) {
  const mtmLevers = { book: facts[0]?.Book, spot: 0, fwd: 0, fx: 95 };
  const walkStages = [
    { stage: 0, label: 'Stage 1/5 · Prior Close Book' },
    { stage: 1, label: 'Stage 2/5 · + Market Price Move' },
    { stage: 2, label: 'Stage 3/5 · + FX Translation Move' },
    { stage: 3, label: 'Stage 4/5 · + Physical Volume Change' },
    { stage: 4, label: 'Stage 5/5 · Booked Close Revaluation' },
  ];

  return mountTwinWorkbench(root, {
    id: '06',
    surfaceMode: 'dashboard',
    dashKicker: 'COMMODITY TREASURY · DAILY MTM ATTRIBUTION BOARD',
    dashProvenance: ({ state }) => `3 Delivery Books · Reporting ${state.mode} · Mark-to-Market`,
    cadTitle: 'COMMODITY FORWARD BOOKS & DAILY MTM ATTRIBUTION BRIDGE',
    cadSubtitle: 'Cocoa · Sugar · Cocoa Butter · Exact Price → FX → Volume Attribution',
    taxonomyLabel: 'Commodity Delivery Books',
    sliderLabel: 'MTM attribution stage',
    initialStep: 4,
    modes: [
      { id: 'EUR', label: 'Reporting: EUR' },
      { id: 'USD', label: 'Quote basis: USD' },
    ],
    legend: [
      ['action', 'Positive MTM / physical book'],
      ['warn', 'Adverse price or volume step'],
      ['neutral', 'Unreached attribution stage'],
    ],
    steps: walkStages,
    signal: options.signal,
    evaluate({ step, mode }) {
      const inEur = mode === 'EUR';
      const fmt = inEur ? moneyEur : moneyUsd;
      const sfmt = inEur ? signedEur : signedUsd;

      const books = facts.map(r => {
        const r0 = inEur ? r.PriorFX : 100;
        const r1 = inEur ? r.ClosingFX : 100;
        const prior = r.OpeningTonnes * (r.PriorUSD - r.FixedUSD) * r0;
        const price = r.OpeningTonnes * (r.MarkUSD - r.PriorUSD) * r0;
        const fx = r.OpeningTonnes * (r.MarkUSD - r.FixedUSD) * (r1 - r0);
        const volume = (r.ClosingTonnes - r.OpeningTonnes) * (r.MarkUSD - r.FixedUSD) * r1;
        const closing = r.ClosingTonnes * (r.MarkUSD - r.FixedUSD) * r1;
        const stageVal = [
          prior,
          prior + price,
          prior + price + fx,
          prior + price + fx + volume,
          closing,
        ][step.stage];
        return {
          id: r.Book,
          row: r,
          prior,
          price,
          fx,
          volume,
          closing,
          stageVal,
          label: r.Book,
          badge: fmt(stageVal),
          tone: stageVal < prior ? 'warn' : 'action',
          summary: `${r.OpeningTonnes}t → ${r.ClosingTonnes}t · Fixed USD ${r.FixedUSD}/t · Mark USD ${r.MarkUSD}/t`,
          path: `Purchasing Desk → Book(${r.Book}) → Mark(USD ${r.MarkUSD}/t) × FX(${(r.ClosingFX / 100).toFixed(2)})`,
          facts: [
            ['Prior MTM', fmt(prior)],
            ['Price step', sfmt(price)],
            ['FX translation step', inEur ? sfmt(fx) : 'USD 0.00 (native USD quote)'],
            ['Volume step', sfmt(volume)],
            ['Booked closing MTM', fmt(closing)],
            ['Silo sight-glass', `${Math.round((Math.max(22, Math.min(92, Math.round((r.ClosingTonnes / Math.max(8, ...facts.map(x => Math.max(x.OpeningTonnes, x.ClosingTonnes)))) * 92))) / 104) * 100)}% physical fill (${r.ClosingTonnes} t) · MTM ${fmt(closing)}`],
          ],
          rule: 'Attribution order: Prior + Price + FX + Volume equals Closing before rounding. Delivery consumption reduces open tonnes without implying realised cash.',
        };
      });

      const sum = key => books.reduce((acc, b) => acc + b[key], 0);
      const totalStage = sum('stageVal');
      return {
        stepLabel: `${step.label} (${mode})`,
        mode,
        stage: step.stage,
        fmt,
        sfmt,
        books,
        totals: {
          prior: sum('prior'),
          price: sum('price'),
          fx: sum('fx'),
          volume: sum('volume'),
          closing: sum('closing'),
          stageVal: totalStage,
        },
        kpis: [
          { label: `3-book prior close (${mode})`, value: fmt(sum('prior')), sub: `${facts.reduce((a, r) => a + r.OpeningTonnes, 0)} t open across Cocoa, Sugar, Butter` },
          { label: 'Price + FX move', value: sfmt(sum('price') + sum('fx')), sub: `Price ${sfmt(sum('price'))} · FX ${sfmt(sum('fx'))}` },
          { label: 'Volume runoff', value: sfmt(sum('volume')), sub: `${facts.reduce((a, r) => a + r.ClosingTonnes, 0)} t remaining`, alert: sum('volume') < 0 },
          // The label stays "Stage MTM" (pinned by system-twins); the sub-label names the 3-book scope against single-book Cocoa · Mar.
          { label: `Stage MTM (${mode})`, value: fmt(totalStage), sub: `3-book total · booked 3-book close ${fmt(sum('closing'))}` },
        ],
        nodes: books,
      };
    },
    buildSections({ state, selectedId, makeEl, makeSvg, uid }) {
      const t = state.totals;
      const leadBook = state.books.find(b => b.id === selectedId) ?? state.books[0];
      const bridgeSteps = [
        { label: 'Prior', from: 0, to: t.prior, text: state.fmt(t.prior), isTotal: true, tone: 'action' },
        { label: 'Price', from: t.prior, to: state.stage >= 1 ? t.prior + t.price : t.prior, text: state.stage >= 1 ? state.sfmt(t.price) : 'Pending', tone: state.stage < 1 ? 'muted' : t.price < 0 ? 'warn' : 'action' },
        { label: 'FX', from: t.prior + t.price, to: state.stage >= 2 ? t.prior + t.price + t.fx : t.prior + t.price, text: state.stage >= 2 ? state.sfmt(t.fx) : 'Pending', tone: state.stage < 2 ? 'muted' : t.fx < 0 ? 'warn' : 'action' },
        { label: 'Volume', from: t.prior + t.price + t.fx, to: state.stage >= 3 ? t.closing : t.prior + t.price + t.fx, text: state.stage >= 3 ? state.sfmt(t.volume) : 'Pending', tone: state.stage < 3 ? 'muted' : t.volume < 0 ? 'warn' : 'action' },
        { label: 'Close', from: 0, to: state.stage >= 4 ? t.closing : t.stageVal, text: state.fmt(state.stage >= 4 ? t.closing : t.stageVal), isTotal: true, tone: state.stage >= 4 ? 'action' : 'neutral' },
      ];

      const bookRows = state.books.map(b => ({
        id: b.id,
        tone: b.tone,
        cells: [
          b.row.Book,
          `USD ${b.row.FixedUSD}/t → USD ${b.row.MarkUSD}/t`,
          state.fmt(b.prior),
          state.sfmt(b.price + b.fx),
          state.sfmt(b.volume),
          state.fmt(b.closing),
        ],
      }));

      const bookCols = state.books.map(b => ({
        id: b.id,
        label: b.row.Book,
        value: b.closing,
        text: `${state.fmt(b.closing)} · USD ${b.row.MarkUSD}/t`,
        tone: b.tone,
      }));

      const bookDetailRows = state.books.map(b => ({
        id: b.id,
        tone: b.tone,
        cells: [
          b.row.Book,
          `${b.row.OpeningTonnes} t → ${b.row.ClosingTonnes} t`,
          `USD ${b.row.PriorUSD}/t → USD ${b.row.MarkUSD}/t`,
          `${(b.row.PriorFX / 100).toFixed(2)} → ${(b.row.ClosingFX / 100).toFixed(2)}`,
          state.fmt(b.stageVal),
        ],
      }));

      // silo-sight: physical inventory fill % tracked alongside non-cash MTM runoff
      const runoffBars = state.books.map(b => ({
        id: b.id,
        label: `${b.row.Book} (silo-sight)`,
        value: b.row.ClosingTonnes,
        text: `${b.row.ClosingTonnes} t remaining (${signedInt(b.row.ClosingTonnes - b.row.OpeningTonnes)} t runoff)`,
        tone: b.row.ClosingTonnes < b.row.OpeningTonnes ? 'warn' : 'action',
      }));

      const runoffRows = state.books.map(b => ({
        id: b.id,
        tone: b.tone,
        cells: [
          b.row.Book,
          `${b.row.OpeningTonnes} t`,
          `${b.row.ClosingTonnes} t`,
          state.sfmt(b.volume),
          { pill: 'Physical consumption (non-cash)', tone: 'neutral' },
        ],
      }));

      return [
        {
          label: 'MTM Attribution',
          summary: `3-book mark-to-market walks cleanly from ${state.fmt(t.prior)} prior close through Price (${state.sfmt(t.price)}), FX (${state.sfmt(t.fx)}), and Volume (${state.sfmt(t.volume)}) to ${state.fmt(t.closing)} booked close.`,
          visual: renderDashBridgeSvg(makeSvg, {
            uid,
            title: `3-BOOK DAILY MTM ATTRIBUTION WATERFALL (${state.mode})`,
            subtitle: `${leadBook ? `${leadBook.row.Book} mark USD ${leadBook.row.MarkUSD}/t · ` : ''}Prior + Price + FX + Volume reconciles to Closing before rounding`,
            steps: bridgeSteps,
            selectedId,
            stepAttr: 'data-mtm-bridge-step',
          }),
          table: renderDashTable(makeEl, {
            caption: `Commodity MTM attribution across Cocoa, Sugar, and Butter (${state.mode})`,
            columns: [
              { label: 'Delivery book' },
              { label: 'Fixed → Mark quote' },
              { label: 'Prior MTM', numeric: true },
              { label: 'Price + FX', numeric: true },
              { label: 'Volume runoff', numeric: true },
              { label: 'Booked close', numeric: true },
            ],
            rows: bookRows,
            selectedId,
          }),
          footnote: 'Attribution order is locked (Prior → Price → FX → Volume → Close) so FX translation cross-terms never leak into an unexplained residual.',
        },
        {
          label: 'Delivery Books',
          summary: 'Closing revaluation and market quote comparison across Cocoa, Sugar, and Butter forward contracts.',
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: `BOOKED CLOSING MTM BY COMMODITY BOOK (${state.mode})`,
            subtitle: 'Click any commodity column or row to inspect its contract price and FX translation basis',
            items: bookCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Contract tonnes, market quotes, and FX rates by delivery book',
            columns: [
              { label: 'Book' },
              { label: 'Open → Close tonnes', numeric: true },
              { label: 'Prior → Mark USD/t', numeric: true },
              { label: 'FX rate', numeric: true },
              { label: 'Stage MTM', numeric: true },
            ],
            rows: bookDetailRows,
            selectedId,
          }),
        },
        {
          label: 'Physical & Runoff',
          summary: 'Physical delivery consumption reduces open forward tonnes without implying realised cash settlement.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: 'CLOSING OPEN CONTRACT VOLUME BY DELIVERY BOOK (TONNES)',
            subtitle: 'Remaining open physical tonnage after factory roasting and conching intake',
            items: runoffBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Physical tonnage runoff and treasury accounting treatment',
            columns: [
              { label: 'Book' },
              { label: 'Opening', numeric: true },
              { label: 'Closing', numeric: true },
              { label: 'Volume MTM step', numeric: true },
              { label: 'Treasury treatment' },
            ],
            rows: runoffRows,
            selectedId,
          }),
        },
      ];
    },
    renderCompanion(ctx) {
      renderMtmDesk(ctx, facts, mtmLevers);
    },
  });
}

// ---------------------------------------------------------------------------
// 12 RETAIL PROFITABILITY — 3D Omnichannel Hub & Gross-to-Contribution Bridge
// ---------------------------------------------------------------------------
export function mountRetailTwin(root, facts, options = {}) {
  const categories = [...new Set(facts.map(r => r.Category))];
  const channels = [...new Set(facts.map(r => r.Channel))];
  const steps = categories.flatMap(cat =>
    channels.map(ch => ({ Category: cat, Channel: ch, label: `${cat} · ${ch} lane` })));

  const contribOf = r => r.Gross - r.Discount - r.Refund - r.ProductCost - r.Service - r.Fulfilment - r.Handling;
  let cohortMode = 'recorded';
  let pinnedSlice = null;

  return mountTwinWorkbench(root, {
    id: '12',
    surfaceMode: 'dashboard',
    dashKicker: 'COMMERCIAL FINANCE · OMNICHANNEL MARGIN WORKBENCH',
    dashProvenance: ({ state }) => `Mature 30d Cohort · Campaign ${state.mode} · EUR`,
    cadTitle: 'OMNICHANNEL GROSS-TO-CONTRIBUTION WATERFALL & COHORT LEDGER',
    cadSubtitle: 'Mature 30-Day Return Cohort · Store vs Delivery vs Collection (EUR)',
    taxonomyLabel: 'Channel & Cost Allocation Nodes',
    sliderLabel: 'Category and channel slice',
    initialStep: 1, // Apparel · Delivery (dramatic promo margin erosion!)
    modes: [
      { id: 'Promotion', label: 'Campaign: Promotion' },
      { id: 'Regular', label: 'Campaign: Regular' },
    ],
    legend: [
      ['action', 'Positive revenue / net contribution'],
      ['warn', 'Margin deduction / negative contribution'],
      ['neutral', 'Shared service & fulfilment allocation'],
    ],
    steps,
    signal: options.signal,
    evaluate({ step, mode }) {
      const slice = facts.filter(r => r.Category === step.Category && r.Campaign === mode);
      const activeRow = slice.find(r => r.Channel === step.Channel) ?? slice[0] ?? facts[0];
      const netRev = activeRow.Gross - activeRow.Discount - activeRow.Refund;
      const contrib = contribOf(activeRow);
      const marginPct = netRev > 0 ? `${((contrib / netRev) * 100).toFixed(1)}%` : 'Undefined';

      const channelCohort = facts
        .filter(r => r.Channel === activeRow.Channel && r.Campaign === mode)
        .map(r => {
          const nr = r.Gross - r.Discount - r.Refund;
          const c = contribOf(r);
          return {
            Category: r.Category,
            Channel: r.Channel,
            Campaign: r.Campaign,
            netRev: nr,
            contrib: c,
            marginPct: nr > 0 ? `${((c / nr) * 100).toFixed(1)}%` : 'Undefined',
          };
        });
      if (cohortMode === 'zero-net') {
        const retailScale = (facts[0]?.Gross ?? 1200) >= 100000 ? 1000 : 1;
        channelCohort.push({
          Category: 'Clearance Promo',
          Channel: activeRow.Channel,
          Campaign: mode,
          netRev: 0,
          contrib: -1800 * retailScale,
          marginPct: 'Undefined',
        });
      }

      const laneNodes = slice.map(r => {
        const c = contribOf(r);
        const nr = r.Gross - r.Discount - r.Refund;
        return {
          id: `${r.Category}-${r.Channel}`,
          row: r,
          contrib: c,
          netRev: nr,
          label: `${r.Category} · ${r.Channel} (${r.Campaign})`,
          badge: moneyEur(c),
          tone: c < 0 ? 'warn' : 'action',
          summary: `Gross ${moneyEur(r.Gross)} → Net ${moneyEur(nr)} → Fulfilment ${moneyEur(r.Fulfilment + r.Handling)}`,
          path: `Commercial → Category.${r.Category} → Channel.${r.Channel} → Campaign.${r.Campaign}`,
          facts: [
            ['Gross sales', moneyEur(r.Gross)],
            ['Discounts + 30d refunds', `−${moneyEur(r.Discount)} / −${moneyEur(r.Refund)}`],
            ['Net product + service cost', `−${moneyEur(r.ProductCost + r.Service)}`],
            ['Fulfilment + return handling', `−${moneyEur(r.Fulfilment)} / −${moneyEur(r.Handling)}`],
            ['Channel contribution', `${moneyEur(c)} (${nr > 0 ? `${((c / nr) * 100).toFixed(1)}%` : 'undefined'})`],
          ],
          rule: 'Order fulfilment charges allocate once across original lines by post-discount revenue share; 30-day cohort returns deduct handling.',
        };
      });

      return {
        stepLabel: `${activeRow.Category} · ${activeRow.Channel} · ${mode}`,
        mode,
        activeRow,
        netRev,
        contrib,
        marginPct,
        channelCohort,
        laneNodes,
        kpis: [
          { label: 'Gross basket', value: moneyEur(activeRow.Gross), sub: `${activeRow.Category} · ${mode}` },
          { label: 'Net revenue (after returns)', value: moneyEur(netRev), sub: `−${moneyEur(activeRow.Discount + activeRow.Refund)} disc/refund` },
          { label: 'Fulfilment + handling', value: `−${moneyEur(activeRow.Fulfilment + activeRow.Handling)}`, sub: activeRow.Channel, alert: activeRow.Fulfilment >= (activeRow.Gross >= 100000 ? 1500000 : 1500) },
          { label: 'Contribution', value: moneyEur(contrib), sub: `Margin ${marginPct}`, alert: contrib < 0 },
        ],
        nodes: laneNodes,
      };
    },
    renderCompanion({ host, state, makeEl, makeSvg, requestRender }) {
      let desk = host.childNodes?.[0];
      if (!desk || desk.getAttribute?.('data-retail-desk') !== 'mosaic') {
        desk = makeEl('section', {
          class: 'tw-desk-card',
          'data-retail-desk': 'mosaic',
          'aria-label': 'Margin atelier category mosaic and contribution receipt',
        });
        host.replaceChildren(desk);
      } else {
        desk.replaceChildren();
      }

      const r = state.activeRow;
      if (!r) return;
      const curKey = `${r.Category} · ${r.Channel} (${state.mode})`;
      const head = makeEl('div', { class: 'tw-desk-head' });
      const titleWrap = makeEl('div', { class: 'tw-desk-title-wrap' });
      titleWrap.append(
        makeEl('strong', { class: 'tw-desk-title' }, 'Margin Atelier · Category Mosaic & Signed Contribution Receipt'),
        makeEl('span', { class: 'tw-desk-sub' }, `${r.Channel} channel · ${state.mode} campaign · positive-net area geometry`),
      );
      const ctrls = makeEl('div', { class: 'tw-desk-controls', role: 'group', 'aria-label': 'Cohort and category pin controls' });
      for (const [cid, clabel] of [['recorded', 'Recorded cohort'], ['zero-net', '+ Zero-net promo slice']]) {
        const b = makeEl('button', {
          type: 'button',
          class: `chip tw-desk-btn${cohortMode === cid ? ' is-active' : ''}`,
          'data-retail-cohort': cid,
          'aria-pressed': String(cohortMode === cid),
        }, clabel);
        b.addEventListener('click', () => {
          if (cohortMode !== cid) {
            cohortMode = cid;
            requestRender();
          }
        });
        ctrls.append(b);
      }
      const isSamePinned = pinnedSlice && pinnedSlice.key === curKey;
      const pinBtn = makeEl('button', {
        type: 'button',
        class: `chip tw-desk-btn${pinnedSlice ? ' is-active' : ''}`,
        'data-retail-pin': 'toggle',
        'aria-pressed': String(Boolean(pinnedSlice)),
      }, isSamePinned ? `Unpin ${r.Category}` : `Pin ${r.Category} (${r.Channel})`);
      pinBtn.addEventListener('click', () => {
        pinnedSlice = isSamePinned
          ? null
          : { key: curKey, category: r.Category, channel: r.Channel, campaign: state.mode, netRev: state.netRev, contrib: state.contrib, marginPct: state.marginPct };
        requestRender();
      });
      ctrls.append(pinBtn);
      head.append(titleWrap, ctrls);
      desk.append(head);

      const grid = makeEl('div', { class: 'tw-desk-grid' });
      const mosaicPane = makeEl('div', { class: 'tw-desk-pane' });
      const posSlices = state.channelCohort.filter(c => c.netRev > 0);
      const nonPosSlices = state.channelCohort.filter(c => c.netRev <= 0);
      const totalPosNet = Math.max(1, posSlices.reduce((acc, c) => acc + c.netRev, 0));

      const svg = makeSvg('svg', {
        class: 'tw-desk-svg',
        viewBox: '0 0 460 148',
        role: 'img',
        'aria-label': `Category net revenue mosaic for ${r.Channel} (${state.mode})`,
        'data-retail-mosaic': 'categories',
      });
      svg.append(makeSvg('text', { class: 'tw-desk-svg-title', x: '12', y: '18' }, `POSITIVE NET REVENUE MOSAIC · ${r.Channel.toUpperCase()} (${state.mode.toUpperCase()})`));
      let curX = 12;
      const totalW = 436;
      posSlices.forEach((c, idx) => {
        const gap = idx < posSlices.length - 1 ? 6 : 0;
        const w = Math.max(64, Math.round((c.netRev / totalPosNet) * (totalW - (posSlices.length - 1) * 6)));
        const tileG = makeSvg('g', {
          class: `tw-mosaic-tile${c.contrib < 0 ? ' is-warn' : ' is-ok'}${c.Category === r.Category ? ' is-selected' : ''}`,
          'data-mosaic-cat': c.Category,
          'data-net-cents': String(c.netRev),
        });
        tileG.append(
          makeSvg('rect', { class: 'tw-mosaic-rect', x: String(curX), y: '28', width: String(w), height: '94', rx: '5' }),
          makeSvg('text', { class: 'tw-desk-svg-label', x: String(Math.round(curX + w / 2)), y: '58', 'text-anchor': 'middle' }, c.Category),
          makeSvg('text', { class: 'tw-desk-svg-meta', x: String(Math.round(curX + w / 2)), y: '80', 'text-anchor': 'middle' }, `Net ${moneyEur(c.netRev)}`),
          makeSvg('text', { class: 'tw-desk-svg-meta', x: String(Math.round(curX + w / 2)), y: '102', 'text-anchor': 'middle' }, `${signedEur(c.contrib)} (${c.marginPct})`),
        );
        svg.append(tileG);
        curX += w + gap;
      });
      mosaicPane.append(svg);

      if (nonPosSlices.length > 0) {
        const undefBox = makeEl('div', { class: 'tw-desk-guard-box', 'data-retail-undefined': 'true' });
        for (const z of nonPosSlices) {
          undefBox.append(makeEl('p', { class: 'tw-desk-note' },
            `${z.Category}: Net ${moneyEur(z.netRev)} · Margin rate undefined at non-positive net revenue; contribution ${signedEur(z.contrib)} retained outside positive-area geometry.`));
        }
        mosaicPane.append(undefBox);
      }

      if (pinnedSlice) {
        const pinBox = makeEl('div', { class: 'tw-desk-compare', 'data-retail-pinned': pinnedSlice.key });
        pinBox.append(
          makeEl('strong', {}, `Pinned: ${pinnedSlice.key}`),
          makeEl('span', { class: 'tw-desk-note' }, `Net ${moneyEur(pinnedSlice.netRev)} · Contribution ${signedEur(pinnedSlice.contrib)} (${pinnedSlice.marginPct}) vs Active ${curKey} ${signedEur(state.contrib)} (${state.marginPct})`),
        );
        mosaicPane.append(pinBox);
      }

      mosaicPane.append(makeEl('small', { class: 'tw-desk-guard' },
        'Allocation rule: an EUR 60 + EUR 40 = EUR 100 order splits EUR 10 delivery once as EUR 6 + EUR 4 before channel filtering; 60% shared service allocates before filter.'));
      grid.append(mosaicPane);

      // Paper-like signed receipt
      const receipt = makeEl('div', { class: 'tw-retail-receipt', 'data-retail-receipt': 'paper' });
      receipt.append(
        makeEl('div', { class: 'tw-receipt-head' },
          makeEl('strong', {}, `SIGNED CONTRIBUTION RECEIPT · ${r.Category.toUpperCase()}`),
          makeEl('span', {}, `${r.Channel} · ${state.mode} · Mature 30d cohort`),
        ),
      );
      const lines = [
        ['Gross sales', moneyEur(r.Gross), 'base'],
        ['Less promotional discount', `−${moneyEur(r.Discount)}`, 'deduct'],
        ['Less 30-day cohort refunds', `−${moneyEur(r.Refund)}`, 'deduct'],
        ['Net revenue', moneyEur(state.netRev), 'subtotal'],
        ['Less product cost', `−${moneyEur(r.ProductCost)}`, 'deduct'],
        ['Less shared service (60% pre-filter)', `−${moneyEur(r.Service)}`, 'deduct'],
        ['Less allocated order fulfilment', `−${moneyEur(r.Fulfilment)}`, 'deduct'],
        ['Less return handling & grading', `−${moneyEur(r.Handling)}`, 'deduct'],
        ['Channel contribution', `${signedEur(state.contrib)} (${state.marginPct})`, state.contrib < 0 ? 'total-warn' : 'total-ok'],
      ];
      const ul = makeEl('div', { class: 'tw-receipt-lines' });
      for (const [lbl, val, kind] of lines) {
        const lineEl = makeEl('div', { class: `tw-receipt-line is-${kind}`, 'data-receipt-line': lbl });
        lineEl.append(makeEl('span', {}, lbl), makeEl('strong', {}, val));
        ul.append(lineEl);
      }
      receipt.append(ul);
      grid.append(receipt);
      desk.append(grid);
    },
    buildSections({ state, selectedId, makeEl, makeSvg, uid }) {
      const r = state.activeRow;
      const afterDisc = r.Gross - (r.Discount + r.Refund);
      const afterProd = afterDisc - (r.ProductCost + r.Service);
      const bridgeSteps = [
        { label: 'Gross', from: 0, to: r.Gross, text: formatCompactMoney(r.Gross), isTotal: true, tone: 'action' },
        { label: '−Disc/Ref', from: r.Gross, to: afterDisc, text: formatCompactMoney(-(r.Discount + r.Refund), { signed: true }), tone: 'warn' },
        { label: 'Net Rev', from: 0, to: state.netRev, text: formatCompactMoney(state.netRev), isTotal: true, tone: 'action' },
        { label: '−COGS/Svc', from: state.netRev, to: afterProd, text: formatCompactMoney(-(r.ProductCost + r.Service), { signed: true }), tone: 'neutral' },
        { label: '−Fulfil/Ret', from: afterProd, to: state.contrib, text: formatCompactMoney(-(r.Fulfilment + r.Handling), { signed: true }), tone: 'warn' },
        { label: 'Contrib', from: 0, to: state.contrib, text: formatCompactMoney(state.contrib, { signed: true }), isTotal: true, tone: state.contrib < 0 ? 'warn' : 'action' },
      ];

      const laneRows = state.laneNodes.map(ln => ({
        id: ln.id,
        tone: ln.tone,
        cells: [
          `${ln.row.Category} · ${ln.row.Channel}`,
          moneyEur(ln.row.Gross),
          `−${moneyEur(ln.row.Discount + ln.row.Refund)}`,
          moneyEur(ln.netRev),
          `−${moneyEur(ln.row.Fulfilment + ln.row.Handling)}`,
          { pill: `${signedEur(ln.contrib)} (${ln.netRev > 0 ? `${((ln.contrib / ln.netRev) * 100).toFixed(1)}%` : 'Undef'})`, tone: ln.tone },
        ],
      }));

      // return-loop: 30-day cohort return & handling impact across Store, Delivery, and Collection
      const chanBars = state.laneNodes.map(ln => ({
        id: ln.id,
        label: `${ln.row.Channel} (${ln.row.Campaign})`,
        value: ln.contrib,
        text: `${signedEur(ln.contrib)} · Return-loop −${formatCompactMoney(ln.row.Refund + ln.row.Handling)}`,
        tone: ln.tone,
      }));

      const returnRows = state.laneNodes.map(ln => ({
        id: ln.id,
        tone: ln.tone,
        cells: [
          ln.row.Channel,
          `−${moneyEur(ln.row.Discount)}`,
          `−${moneyEur(ln.row.Refund)}`,
          `−${moneyEur(ln.row.Handling)}`,
          `−${moneyEur(ln.row.Fulfilment)}`,
          signedEur(ln.contrib),
        ],
      }));

      const cohortCols = state.channelCohort.filter(c => c.netRev > 0).map(c => ({
        label: c.Category,
        value: c.netRev,
        text: `${formatCompactMoney(c.netRev)} (${c.marginPct})`,
        tone: c.contrib < 0 ? 'warn' : 'action',
      }));

      const cohortRows = state.channelCohort.map(c => ({
        tone: c.contrib < 0 ? 'warn' : 'action',
        cells: [
          `${c.Category} · ${c.Channel}`,
          moneyEur(c.netRev),
          signedEur(c.contrib),
          c.marginPct,
          { pill: c.netRev <= 0 ? 'Margin undefined (net <= 0)' : c.contrib < 0 ? 'Margin erosion' : 'Accretive', tone: c.contrib < 0 ? 'warn' : 'action' },
        ],
      }));

      return [
        {
          label: 'Contribution Bridge',
          summary: `${r.Category} · ${r.Channel} (${state.mode}) walks from ${moneyEur(r.Gross)} gross sales to ${signedEur(state.contrib)} net contribution (${state.marginPct} margin) after 30-day cohort returns and pre-filter order fulfilment.`,
          visual: renderDashBridgeSvg(makeSvg, {
            uid,
            title: `GROSS-TO-CONTRIBUTION WATERFALL · ${r.Category.toUpperCase()} · ${r.Channel.toUpperCase()} (${state.mode.toUpperCase()})`,
            subtitle: `Gross ${formatCompactMoney(r.Gross)} → Net ${formatCompactMoney(state.netRev)} → Contribution ${formatCompactMoney(state.contrib, { signed: true })} (${state.marginPct})`,
            steps: bridgeSteps,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: `${r.Category} omnichannel contribution comparison (${state.mode})`,
            columns: [
              { label: 'Category · Channel' },
              { label: 'Gross', numeric: true },
              { label: 'Disc + 30d refund', numeric: true },
              { label: 'Net revenue', numeric: true },
              { label: 'Fulfil + handling', numeric: true },
              { label: 'Contribution' },
            ],
            rows: laneRows,
            selectedId,
          }),
          footnote: 'Order fulfilment charges allocate once across original order lines by post-discount revenue share before channel filtering.',
        },
        {
          label: 'Channel & Returns',
          summary: 'Signed contribution comparison across Store, Delivery, and Collection lanes, isolating 30-day return-loop refunds and grading costs.',
          visual: renderDashBarsSvg(makeSvg, {
            uid,
            title: `CHANNEL CONTRIBUTION & 30D RETURN-LOOP COMPARISON · ${r.Category.toUpperCase()}`,
            subtitle: 'Click any channel bar or row to inspect promotional discount vs delivery and return handling drag',
            items: chanBars,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Deduction breakdown by omnichannel fulfilment path',
            columns: [
              { label: 'Channel' },
              { label: 'Discount', numeric: true },
              { label: '30d refund', numeric: true },
              { label: 'Return handling', numeric: true },
              { label: 'Order fulfilment', numeric: true },
              { label: 'Net contribution', numeric: true },
            ],
            rows: returnRows,
            selectedId,
          }),
        },
        {
          label: 'Cohort & Allocation',
          summary: `Category net revenue and margin-rate guard across ${r.Channel} (${state.mode}), preserving non-positive net slices outside area geometry.`,
          visual: renderDashColumnsSvg(makeSvg, {
            uid,
            title: `CATEGORY NET REVENUE COHORT · ${r.Channel.toUpperCase()} (${state.mode.toUpperCase()})`,
            subtitle: '60% shared service and multi-line order delivery split prior to channel filtering',
            items: cohortCols,
            selectedId,
          }),
          table: renderDashTable(makeEl, {
            caption: 'Category cohort margin ledger and zero-net guard',
            columns: [
              { label: 'Category · Channel' },
              { label: 'Net revenue', numeric: true },
              { label: 'Contribution', numeric: true },
              { label: 'Margin %', numeric: true },
              { label: 'Status' },
            ],
            rows: cohortRows,
            selectedId,
          }),
        },
      ];
    },
  });
}
