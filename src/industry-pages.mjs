// The 44 industry pages (Report and Detail for each of the 22 demos). Each run() reads only the model
// it is given and returns the finding, a visual and the evidence rows from the same selection.
import { compact, columns, dumbbell, fmt, heat, hbars, hstack, lines, pareto, sgn, strips, table, tiles, timeline, waterfall } from './industry-visuals.mjs';
import { computeApparentMva, computeUsableBessMwh, evaluateLotEligibility, evaluateSliceWindow } from './v11-data.mjs';
import { AIRCRAFT_TYPES, AVIATION_SEED, buildBordereau, computeTurnCpm, evaluateHoldover, evaluateStandFit, evaluateTower, utcAt } from './v12-data.mjs';
import { evaluateFinopsPlan, evaluateMarkdownPlan, evaluateStoreRingfences } from './v15-data.mjs';

const sum = a => a.reduce((x, y) => x + y, 0);
const mean = a => sum(a) / (a.length || 1);
const count = s => parseInt(s, 10);
const pc = bp => `${fmt(bp / 100)}%`;
const money = c => Math.abs(c / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eur = c => `${c < 0 ? '−' : ''}€${money(c)}`;
const seur = c => `${c < 0 ? '−' : c > 0 ? '+' : ''}€${money(c)}`;
const ceur = c => `${c < 0 ? '−' : ''}€${compact.format(Math.abs(c / 100))}`;
const eurVal = (v, digits = 0) => `${v < 0 ? '−' : ''}€${fmt(Math.abs(v), digits)}`;
const share = (n, d) => d ? `${fmt(100 * n / d)}%` : 'Unknown';
const sortBy = (a, f) => [...a].sort((x, y) => f(x) - f(y));
const worst = (a, f) => sortBy(a, f)[0];

// History helpers: rows are { period, category, value, target } at one grain.
const periodsOf = h => [...new Set(h.map(r => r.period))].sort();
const catsOf = h => [...new Set(h.map(r => r.category))];
const pick = (h, category, period) => h.find(r => r.category === category && r.period === period);
const lastPeriods = (h, n) => periodsOf(h).slice(-n);
function windowed(h, n) {
  const periods = lastPeriods(h, n);
  return catsOf(h).map(category => {
    const rows = periods.map(p => pick(h, category, p));
    return { category, rows, value: mean(rows.map(r => r.value)), target: mean(rows.map(r => r.target)) };
  });
}
const seriesOf = (h, periods, selected, map = v => v) =>
  catsOf(h).map(category => ({ name: category, sel: category === selected,
    values: periods.map(p => { const r = pick(h, category, p); return r ? map(r.value) : null; }) }));
// A window control used by most Report pages. The last option is the default.
const windowControl = (unit, options) => ({ label: 'Window', options: options.map(n => `${n} ${unit}`) });

// Shared Report page: mean by category over a window against a target, as bars with a target mark.
function barReport({ name, ask, unit, unitLabel, lowerIsBetter, windows, noun, digits = 1, fmtValue = v => fmt(v, digits) }) {
  return {
    name, ask, controls: [windowControl(noun, windows)],
    run: (d, [w]) => {
      const n = count(w);
      const stats = windowed(d.hist, n)
        .map(s => ({ ...s, miss: lowerIsBetter ? s.value > s.target : s.value < s.target }));
      const adverse = s => lowerIsBetter ? s.value - s.target : s.target - s.value;
      const top = [...stats].sort((a, b) => adverse(b) - adverse(a))[0];
      const periods = lastPeriods(d.hist, n);
      const claim = adverse(top) > 0 ? `${top.category} is furthest from target` : `All categories meet target; ${top.category} has the least margin`;
      return {
        period: `${periods[0]} to ${periods.at(-1)}`,
        finding: `${claim}: ${fmtValue(top.value)} ${unit} against ${fmtValue(top.target)} (average, last ${w}).`,
        svg: hbars(stats.map(s => ({ label: s.category, value: s.value, mark: s.target, cls: s.miss ? 'bar-c' : 'bar-a',
          text: s === top && adverse(top) > 0 ? `${fmtValue(s.value)} · off target` : fmtValue(s.value) })), `${name}: ${unitLabel} by category with target marks`),
        head: ['Category', unitLabel, 'Target', 'Gap', 'Status'],
        rows: stats.map(s => [s.category, fmtValue(s.value), fmtValue(s.target), sgn(s.value - s.target, digits), s.miss ? 'Off target' : 'On target']),
      };
    },
  };
}

// Shared Report page: lines per category with one highlighted, last six periods in the table.
function lineReport({ name, ask, control, unit, map = v => v, goal = r => r.target, digits = 1, direction = 'Target', unitSuffix = '' }) {
  return {
    name, ask,
    controls: [{ label: control, options: d => catsOf(d.hist) }],
    run: (d, [selected]) => {
      const periods = periodsOf(d.hist);
      const category = selected;
      const rows = periods.map(p => pick(d.hist, category, p));
      const last = rows.at(-1);
      const year = rows.at(-13);
      const series = seriesOf(d.hist, periods, category, map);
      return {
        period: `${periods[0]} to ${periods.at(-1)}`,
        finding: `${category} ${unit} is ${fmt(map(last.value), digits)} in ${last.period} against ${fmt(map(goal(last)), digits)} ${direction.toLowerCase()}` +
          `${year ? `, ${sgn(map(last.value) - map(year.value), digits)} on ${year.period}` : ''}.`,
        svg: lines(series, periods, `${name}: ${unit} over time, ${category} highlighted`, { target: mean(rows.map(r => map(goal(r)))), digits, unitSuffix }),
        head: ['Period', unit, direction, 'Gap'],
        rows: rows.slice(-6).map(r => [r.period, fmt(map(r.value), digits), fmt(map(goal(r)), digits), sgn(map(r.value) - map(goal(r)), digits)]),
      };
    },
  };
}

export const pages = {};
const add = (id, report, detail) => { pages[id] = { report, detail }; };

// 01 Executive: signed close read through the finance model; the local edition uses a labelled sample.
const MONTHS_01 = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
// Local Detail: the family selection narrows the account trail only; the finding and waterfall stay fixed.
async function executiveTrail(d, month, version, family) {
  if (family !== 'All' && !d.families.includes(family)) throw new Error(`Unknown account family: ${family}`);
  const { close, accounts } = await d.accounts(month, version);
  const archived = version === 'Original';
  const bridge = [{ label: 'Plan', value: close.planCents, total: true },
    ...close.steps.map(s => ({ label: s.family, value: s.gapCents })),
    { label: 'Actual', value: close.actualCents, total: true }];
  const label = `${version} plan to actual in EUR for ${month}`;
  return {
    period: `${month} close · run ${close.runId} · ${archived ? 'Original, archived synthetic comparison' : 'Approved plan'} · sub-ledger slice of the EUR 4.82M group close`,
    finding: `${version} plan ${eur(close.planCents)}, actual ${eur(close.actualCents)}, gap ${seur(close.gapCents)} in ${month}.`,
    svg: `<div class="ip-bridge">${waterfall(bridge, label, ceur)}` +
      table(label, ['Step', 'Amount'], bridge.map(s => [s.label, s.total ? eur(s.value) : seur(s.value)])) + '</div>',
    head: ['Account', 'Family', 'Plan', 'Actual', 'Gap'],
    rows: accounts.filter(a => family === 'All' || a.family === family)
      .map(a => [`${a.code} ${a.name}`, a.family, eur(a.planCents), eur(a.actualCents), seur(a.gapCents)]),
  };
}

// Local Report (D42): regional offsets lead to the channel units of one region, then to that unit's 36 accounts.
async function executiveLedger(d, month, region, channel, period) {
  const out = await d.ledger(month, region, channel, period);
  const scope = [region === 'All' ? 'All regions' : region, channel === 'All' ? 'all channels' : channel].join(' · ');
  const span = period === 'Month' ? month : `January to ${month}`;
  const label = `${scope}, plan to actual in EUR for ${span}`;
  const bridge = [{ label: 'Plan', value: out.planCents, total: true },
    ...out.families.map(f => ({ label: f.family, value: f.gapCents })),
    { label: 'Actual', value: out.actualCents, total: true }];
  const bps = v => v == null ? 'Unknown' : fmt(v, 1);
  const move = (a, p) => a == null || p == null ? 'Unknown' : sgn(a - p, 1);
  const cmp = (a, p) => `${ceur(a)} vs ${ceur(p)}`;
  const oneOff = out.accounts.find(a => a.code === '6490');
  const level = region === 'All' ? 'region' : channel === 'All' ? 'unit' : 'account';
  const groups = level === 'account' ? [] : [...Map.groupBy(out.units, u => level === 'region' ? u.region : u.channel)].map(([name, own]) => {
    const total = key => sum(own.map(u => u[key]));
    const row = { name, plan: total('planCents'), actual: total('actualCents'), pv: total('planVolumeCents'), av: total('actualVolumeCents'), pn: total('planNetCents'), an: total('actualNetCents') };
    return { ...row, gap: row.actual - row.plan };
  }).sort((a, b) => a.gap - b.gap);
  const rows = level === 'account'
    ? out.accounts.map(a => [`${a.code} ${a.name}`, a.family, eur(a.planCents), eur(a.actualCents), seur(a.gapCents)])
    : groups.map(g => [{ text: g.name, drill: [level === 'region' ? 1 : 2, g.name] }, eur(g.plan), eur(g.actual), seur(g.gap),
      cmp(g.av, g.pv), `${bps(g.av ? g.an * 1e4 / g.av : null)} vs ${bps(g.pv ? g.pn * 1e4 / g.pv : null)}`]);
  const facts = table('Processed EUR is customer payments, not income', ['Measure', 'Approved', 'Actual', 'Gap'], [
    ['Contribution', eur(out.planCents), eur(out.actualCents), seur(out.gapCents)],
    ['Processed EUR', ceur(out.planVolumeCents), ceur(out.actualVolumeCents), `${out.actualVolumeCents < out.planVolumeCents ? '−' : '+'}${ceur(Math.abs(out.actualVolumeCents - out.planVolumeCents))}`],
    ['Net fee yield (bps)', bps(out.planYieldBps), bps(out.actualYieldBps), move(out.actualYieldBps, out.planYieldBps)],
    ['One-off service charge (6490)', eur(oneOff.planCents), eur(oneOff.actualCents), seur(oneOff.gapCents)]]);
  return {
    period: `${span} · approved plan · local synthetic sub-ledger slice; the 2026-11 group close is EUR 4.82M plan, EUR 4.61M signed actual, -EUR 206k`,
    finding: `${scope}: plan ${eur(out.planCents)}, actual ${eur(out.actualCents)}, gap ${seur(out.gapCents)}. ` +
      `Processed ${ceur(out.actualVolumeCents)} against ${ceur(out.planVolumeCents)}, net fee yield ${bps(out.actualYieldBps)} against ${bps(out.planYieldBps)} bps.` +
      `${oneOff.actualCents ? ` Contribution includes a one-off service charge of ${seur(oneOff.actualCents)}, separate from net fee yield.` : ''}`,
    svg: `<div class="ip-bridge">${waterfall(bridge, label, ceur)}` +
      table(label, ['Step', 'Amount'], bridge.map(s => [s.label, s.total ? eur(s.value) : seur(s.value)])) + `</div><div class="ip-yield">${facts}</div>`,
    head: level === 'account' ? ['Account', 'Family', 'Plan', 'Actual', 'Gap']
      : [level === 'region' ? 'Region' : 'Channel unit', 'Plan', 'Actual', 'Gap', 'Processed EUR (A vs P)', 'Yield bps (A vs P)'],
    rows,
  };
}

add('01', {
  name: 'Regional variance waterfall', ask: 'Which region moved the close away from plan?',
  // Local models carry the 24-month ledger; connected models keep the approved six-month close and Month only.
  controls: [{ label: 'Month', options: d => d.closedMonths ?? MONTHS_01, picker: true },
    { label: 'Region', options: d => [...d.regions, 'All'], local: true },
    { label: 'Channel', options: d => [...d.channels, 'All'], local: true },
    { label: 'Period', options: ['Year to date', 'Month'], local: true }],
  reset: [1, 2, 3],
  run: async (d, [month, region, channel, period]) => {
    if (d.ledger) return executiveLedger(d, month, region, channel, period);
    const { close, cells } = await d.month(month, true);
    const regions = sortBy([...new Set(cells.map(c => c.region))].map(region => {
      const own = cells.filter(c => c.region === region);
      return { region, plan: sum(own.map(c => c.planCents)), actual: sum(own.map(c => c.actualCents)), gap: sum(own.map(c => c.gapCents)) };
    }), r => r.gap);
    const adverse = sum(regions.filter(r => r.gap < 0).map(r => -r.gap));
    return {
      period: `${month} close · run ${close.runId}`,
      finding: `${regions[0].region} is ${seur(regions[0].gap)} against plan in ${month}. Total gap ${seur(close.gapCents)}.`,
      svg: waterfall([{ label: 'Plan', value: close.planCents, total: true }, ...regions.map(r => ({ label: r.region, value: r.gap })),
        { label: 'Actual', value: close.actualCents, total: true }], `Plan to actual by region for ${month}`, ceur),
      head: ['Region', 'Plan', 'Actual', 'Gap', 'Share of adverse'],
      rows: regions.map(r => [r.region, eur(r.plan), eur(r.actual), seur(r.gap), r.gap < 0 ? share(-r.gap, adverse) : 'Favourable']),
    };
  },
}, {
  name: 'Monthly close and offsetting movements', ask: 'Which accounts offset each other in the close?',
  controls: [{ label: 'Month', options: MONTHS_01 },
    { label: 'Budget version', options: d => d.versions, local: true },
    { label: 'Account family', options: d => [...d.families, 'All'], local: true }],
  run: async (d, [month, version, family]) => {
    // Connected models have no revisions or accounts: they keep the approved close and the Month control.
    if (d.accounts) return executiveTrail(d, month, version, family);
    const { close } = await d.month(month, false);
    const favourable = sum(close.steps.filter(s => s.gapCents > 0).map(s => s.gapCents));
    const adverse = sum(close.steps.filter(s => s.gapCents < 0).map(s => s.gapCents));
    return {
      period: `${month} close · run ${close.runId}`,
      finding: `Favourable ${seur(favourable)} offsets adverse ${seur(adverse)}: net ${seur(close.gapCents)} in ${month}.`,
      svg: hbars(close.steps.map(s => ({ label: s.family, value: s.gapCents, cls: s.gapCents < 0 ? 'bar-c' : 'bar-a',
        text: `${s.gapCents < 0 ? '▼' : '▲'} ${ceur(s.gapCents)}` })), `Gap to plan by account family, ${month}`, ),
      head: ['Family', 'Actual', 'Plan', 'Gap', 'Direction'],
      rows: close.steps.map(s => [s.family, eur(s.actualCents), eur(s.planCents), seur(s.gapCents), s.gapCents < 0 ? 'Adverse' : 'Favourable']),
    };
  },
});

// 02 HR: groups below five people, or with movements below five, are withheld; no figure is derived from them.
const SCOPES = { Enterprise: 'ENT', 'Region 1': 'R1', 'Division 1': 'V1', 'Department 01': 'LD01', 'Department 02': 'LD02' };
const HR_MONTHS = ['2025-06', '2025-07'];
const hrRow = (d, scope, month) => d.rows.find(r => r.path === SCOPES[scope] && r.month === month);
const withheld = r => !r || [r.Open, r.Close, r.Hire, r.Exit, r.In, r.Out, r.ClosingTicks, r.Cost].some(v => !Number.isFinite(v)) ||
  (r.Close > 0 && r.Close < 5) || [r.Hire, r.Exit, r.In, r.Out].some(v => v > 0 && v < 5);
add('02', {
  name: 'Workforce movement bridge', ask: 'How did people move between June and July 2025, the contract-change audit cut (latest close 2026-12: 3,020.3 FTE, EUR 30.1M)?',
  controls: [{ label: 'Scope', options: ['Enterprise', 'Region 1', 'Division 1', 'Department 01'] }],
  run: (d, [scope]) => {
    const [before, now] = HR_MONTHS.map(m => hrRow(d, scope, m));
    const period = `${HR_MONTHS[1]} contract-change audit cut against ${HR_MONTHS[0]} (latest close 2026-12: 3,020.3 FTE, EUR 30.1M) · groups under five people are withheld`;
    if (withheld(now) || withheld(before)) {
      return { period, finding: `${scope} is suppressed. No movement or derived figure is shown.`,
        svg: '<p class="ip-hold">Suppressed: fewer than five people or movements. Widen to the parent scope.</p>',
        head: ['Measure', 'Value'], rows: [['Opening', 'Suppressed'], ['Closing', 'Suppressed'], ['FTE', 'Suppressed']] };
    }
    const fte = r => r.ClosingTicks / 40;
    return {
      period,
      finding: `${scope} holds ${fmt(now.Close, 0)} people (${sgn(now.Close - before.Close, 0)}); closing FTE ${fmt(fte(now), 2)} against ${fmt(fte(before), 2)} (${sgn(fte(now) - fte(before), 2)}).`,
      svg: waterfall([{ label: 'Opening', value: now.Open, total: true }, { label: 'Hires', value: now.Hire }, { label: 'Exits', value: -now.Exit },
        { label: 'In', value: now.In }, { label: 'Out', value: -now.Out }, { label: 'Closing', value: now.Close, total: true }],
        `People bridge for ${scope}, ${HR_MONTHS[1]}`, v => fmt(v, 0)),
      head: ['Measure', HR_MONTHS[1], HR_MONTHS[0]],
      rows: [['Opening people', now.Open, before.Open], ['Hires', now.Hire, before.Hire], ['Exits', now.Exit, before.Exit],
        ['Transfers in', now.In, before.In], ['Transfers out', now.Out, before.Out], ['Closing people', now.Close, before.Close],
        ['Closing FTE', fmt(fte(now), 2), fmt(fte(before), 2)], ['Bridge check', fmt(now.Open + now.Hire - now.Exit + now.In - now.Out - now.Close, 0), 'Zero reconciles']]
        .map(r => r.map(v => typeof v === 'number' ? fmt(v, 0) : v)),
    };
  },
}, {
  name: 'FTE and cost comparison', ask: 'What changed in FTE and cost, where it is safe to show?',
  controls: [{ label: 'Measure', options: ['People', 'Cost', 'FTE'] }],
  run: (d, [measure]) => {
    const value = r => measure === 'People' ? r.Close : measure === 'Cost' ? r.Cost / 100 : r.ClosingTicks / 40;
    const text = v => measure === 'Cost' ? `${v < 0 ? '−' : ''}€${compact.format(Math.abs(v))}` : fmt(v, measure === 'FTE' ? 2 : 0);
    const digits = measure === 'FTE' ? 2 : 0;
    const scopes = Object.keys(SCOPES).map(scope => {
      const [before, now] = HR_MONTHS.map(m => hrRow(d, scope, m));
      const hidden = withheld(before) || withheld(now);
      return { scope, hidden, before: hidden ? null : value(before), now: hidden ? null : value(now) };
    });
    const shown = scopes.filter(s => !s.hidden);
    const biggest = sortBy(shown, s => -Math.abs((s.now - s.before) / (s.before || 1)))[0];
    return {
      period: `${HR_MONTHS[0]} and ${HR_MONTHS[1]} · suppressed groups stay hidden`,
      finding: `${biggest.scope}: ${measure} ${text(biggest.before)} to ${text(biggest.now)} (${sgn(100 * (biggest.now - biggest.before) / biggest.before)}%).`,
      svg: hbars(scopes.flatMap(s => [HR_MONTHS[0], HR_MONTHS[1]].map((m, i) => ({ label: `${s.scope.replace('Department', 'Dept')} ${i ? 'Jul' : 'Jun'}`,
        value: i ? s.now : s.before, text: s.hidden ? 'Suppressed' : text(i ? s.now : s.before), cls: i ? 'bar-a' : 'bar-n' }))),
        `${measure} by scope, June and July 2025`),
      head: ['Scope', 'June', 'July', 'Change'],
      rows: scopes.map(s => [s.scope, s.hidden ? 'Suppressed' : fmt(s.before, digits), s.hidden ? 'Suppressed' : fmt(s.now, digits),
        s.hidden ? 'Suppressed' : sgn(s.now - s.before, digits)]),
    };
  },
});

// 03 Investigator
const union = ivs => {
  let total = 0;
  let end = -Infinity;
  for (const [a, b] of [...ivs].sort((x, y) => x[0] - y[0])) {
    total += Math.max(0, b - Math.max(a, end));
    end = Math.max(end, b);
  }
  return total;
};
add('03', {
  name: 'Downtime Pareto', ask: 'Which line carries most of the downtime?',
  controls: [windowControl('months', [3, 6, 12])],
  run: (d, [w]) => {
    const stats = sortBy(windowed(d.hist, count(w)).map(s => ({ ...s, value: sum(s.rows.map(r => r.value)), target: sum(s.rows.map(r => r.target)) })), s => -s.value);
    const total = sum(stats.map(s => s.value));
    let cum = 0;
    const periods = lastPeriods(d.hist, count(w));
    return {
      period: `${periods[0]} to ${periods.at(-1)}`,
      finding: `${stats[0].category} holds ${share(stats[0].value, total)} of ${fmt(total, 0)} stoppage minutes in the last ${w}.`,
      svg: pareto(stats.map(s => ({ label: s.category, value: s.value })), 'Stoppage minutes by line with cumulative share'),
      head: ['Line', 'Minutes', 'Share', 'Cumulative', 'Ceiling'],
      rows: stats.map(s => [s.category, fmt(s.value, 0), share(s.value, total), share(cum += s.value, total), fmt(s.target, 0)]),
    };
  },
}, {
  name: 'Pre-stop event timeline', ask: 'What happened just before the stop?',
  controls: [{ label: 'Line', options: ['Filler', 'Packing'] }],
  run: (d, [line]) => {
    const events = d.rows.filter(r => r.Line === line);
    const stops = events.filter(e => e.Kind === 'Stop');
    const signals = events.filter(e => e.Kind !== 'Stop');
    const raw = sum(stops.map(e => e.EndMinute - e.StartMinute));
    const distinct = union(stops.map(e => [e.StartMinute, e.EndMinute]));
    return {
      period: 'Minutes relative to the first stop',
      finding: `${line}: ${signals.length} signals precede the first stop. Stops total ${raw} raw and ${distinct} distinct minutes. Sequence only, not a cause.`,
      svg: timeline([{ label: line, items: events.map(e => ({ at: e.StartMinute, to: e.EndMinute, label: e.Event, stop: e.Kind === 'Stop' })) }],
        `Event timeline for ${line} around the first stop`),
      head: ['Event', 'Kind', 'Start', 'End', 'Minutes'],
      rows: [...events].sort((a, b) => a.StartMinute - b.StartMinute).map(e => [e.Event, e.Kind, e.StartMinute, e.EndMinute, e.EndMinute - e.StartMinute])
        .concat([['Stops, raw', 'Sum', '', '', raw], ['Stops, distinct', 'Union', '', '', distinct]]).map(r => r.map(String)),
    };
  },
});

// 04 Plant
add('04', {
  name: 'Weekly OEE heatmap', ask: 'Which line is below target, week by week?',
  controls: [windowControl('weeks', [4, 8, 13])],
  run: (d, [w]) => {
    const periods = lastPeriods(d.hist, count(w));
    const cats = catsOf(d.hist);
    const cell = (r, c) => {
      const row = pick(d.hist, cats[r], periods[c]);
      const ratio = row.value / row.target;
      return { text: fmt(row.value / 100, 0), level: ratio >= 1 ? 4 : ratio >= 0.95 ? 3 : ratio >= 0.9 ? 2 : 1 };
    };
    const stats = windowed(d.hist, count(w));
    const low = worst(stats, s => s.value / s.target);
    return {
      period: `${periods[0]} to ${periods.at(-1)} · cells show OEE %; shade bands by share of target: under 90%, 90 to 95%, 95 to 100%, at or above target (lightest to strongest in the active theme)`,
      finding: `${low.category} averages ${pc(low.value)} against ${pc(low.target)} over the last ${w}.`,
      svg: heat(cats, periods.map(p => p.slice(-3)), cell, 'Weekly OEE by line against target'),
      head: ['Line', 'Average OEE', 'Target', 'Gap', 'Largest target miss (week)'],
      rows: stats.map(s => { const weak = worst(s.rows, r => r.value - r.target); return [s.category, pc(s.value), pc(s.target), `${sgn((s.value - s.target) / 100)} pts`, `${weak.period} ${pc(weak.value)}`]; }),
    };
  },
}, {
  name: 'Pace versus missing signals', ask: 'Which lines are pacing, and which have gone quiet?',
  controls: [{ label: 'Replay hour', options: [10, 8, 9, 11].map(String) }],
  run: (d, [hour]) => {
    const rows = d.rows.filter(r => r.Hour === Number(hour)).map(r => ({ ...r, pace: r.ProductiveSeconds == null ? null : 100 * r.ProductiveSeconds / r.PlannedSeconds }));
    const quiet = rows.filter(r => r.pace == null);
    const sorted = [...rows.filter(r => r.pace != null).sort((a, b) => b.pace - a.pace), ...quiet];
    return {
      period: `Replay hour ${hour}:00`,
      finding: `${rows.length - quiet.length} of ${rows.length} lines report at ${hour}:00. ${quiet.length ? `${quiet.map(r => r.Line).join(', ')} sent no signal: unknown, not zero.` : 'No line is silent.'}`,
      svg: hbars(sorted.map(r => ({ label: r.Line, value: r.pace, text: r.pace == null ? 'No signal' : `${fmt(r.pace)}%` })), `Pace by line at ${hour}:00, hatched means no signal`, { max: 100 }),
      head: ['Line', 'Productive s', 'Planned s', 'Pace', 'Rejects'],
      rows: sorted.map(r => [r.Line, r.ProductiveSeconds == null ? 'Unknown' : fmt(r.ProductiveSeconds, 0), fmt(r.PlannedSeconds, 0), r.pace == null ? 'Unknown' : `${fmt(r.pace)}%`, fmt(r.Rejects, 0)]),
    };
  },
});

// 05 Logistics
add('05', barReport({ name: 'Arrival accuracy by destination', ask: 'Where are arrival estimates least reliable?', unit: 'h mean error',
  unitLabel: 'Mean error, hours', lowerIsBetter: true, windows: [3, 6, 12], noun: 'months' }), {
  name: 'Shipment delays and ETA revisions', ask: 'Which shipments will arrive late, and which are unknown?',
  controls: [{ label: 'Forecast', options: ['Morning', 'Evening'] }],
  run: (d, [cut]) => {
    // Morning is EstimateHours (can be unknown); Evening is RevisionHours, as in the scenarios.
    const rows = d.rows.map(r => { const estimate = cut === 'Morning' ? r.EstimateHours : r.RevisionHours; return { ...r, estimate, delay: estimate == null ? null : estimate - r.PromiseHours }; });
    const known = rows.filter(r => r.delay != null);
    const late = known.filter(r => r.delay > 0);
    return {
      period: `${cut} forecast against the promised hours`,
      finding: `${late.length} of ${known.length} known shipments are late in the ${cut.toLowerCase()} forecast. ${rows.length - known.length} unknown.`,
      svg: dumbbell(rows.map(r => ({ label: r.Shipment, promise: r.PromiseHours, estimate: r.estimate })), `Promise and ${cut.toLowerCase()} ETA per shipment`),
      head: ['Shipment', 'Route', 'Promise h', 'Estimate h', 'Delay h', 'Slack h', 'Status'],
      rows: rows.map(r => [r.Shipment, `${r.Origin} to ${r.Destination}`, r.PromiseHours, r.estimate ?? 'Unknown', r.delay == null ? 'Unknown' : sgn(r.delay, 0),
        r.SlackHours, r.delay == null ? 'Unknown' : r.delay > 0 ? 'Late' : 'On time'].map(String)),
    };
  },
});

// 06 MTM
add('06', lineReport({ name: 'Commodity exposure curves', ask: 'How is exposure moving by book?', control: 'Book', unit: 'EUR k exposure', digits: 0 }), {
  name: 'Price and currency shock matrix', ask: 'How far does the closing value move under price and FX shocks?',
  controls: [{ label: 'Book', options: d => d.rows.map(r => r.Book) }],
  run: (d, [book]) => {
    const r = d.rows.find(x => x.Book === book);
    const prices = [-20, -10, 0, 10, 20];
    const fx = [-10, -5, 0, 5, 10];
    const value = (p, f) => Math.round(r.ClosingTonnes * (r.MarkUSD * (1 + p / 100) - r.FixedUSD) * (r.ClosingFX * (1 + f / 100)) / 100);
    const all = fx.flatMap(f => prices.map(p => value(p, f)));
    const [low, high] = [Math.min(...all), Math.max(...all)];
    const level = v => 1 + Math.min(3, Math.floor(4 * (v - low) / (high - low || 1)));
    const base = value(0, 0);
    return {
      period: 'Shocks applied to the closing mark and the EUR per USD rate',
      finding: `${book} closes at ${eurVal(base, 0)}. Across the grid it ranges from ${eurVal(low, 0)} to ${eurVal(high, 0)}.`,
      svg: heat(fx.map(f => `FX ${sgn(f, 0)}%`), prices.map(p => `${sgn(p, 0)}%`), (rr, c) => ({ text: fmt(value(prices[c], fx[rr]), 0), level: level(value(prices[c], fx[rr])) }),
        `Closing EUR value of ${book} by price and FX shock`, [2, 2]),
      head: ['FX shock', ...prices.map(p => `Price ${sgn(p, 0)}%`)],
      rows: fx.map(f => [`${sgn(f, 0)}%`, ...prices.map(p => fmt(value(p, f), 0))]),
    };
  },
});

// 07 ML: label coverage is outcome availability, never accuracy. Measured error is monthly and per deployment only.
const errorOf = bp => (10000 - bp) / 100;
add('07', lineReport({ name: 'Deployment accuracy trends', ask: 'Which deployment is getting less accurate?', control: 'Deployment',
  unit: 'measured error %', map: errorOf, direction: 'Ceiling' }), {
  name: 'Drift versus measured error', ask: 'Is drift showing up as measured error?',
  controls: [{ label: 'Grade', options: ['All grades', 'A', 'B'] }],
  run: (d, [grade]) => {
    const rows = d.rows.filter(r => r.Grade === grade).map(r => ({ ...r, drift: Math.abs(r.ReferencePercent - r.ObservedPercent) }));
    const periods = periodsOf(d.hist);
    const latest = v => { const h = pick(d.hist, v, periods.at(-1)); return h ? errorOf(h.value) : null; };
    const top = sortBy(rows, r => -r.drift)[0];
    return {
      period: `Drift from the current cut. Measured error is monthly, per deployment, ${periods.at(-1)}. Label coverage is not accuracy.`,
      finding: `${top.Version} drifts most for ${grade}: ${fmt(top.drift, 0)} pts. Error by grade is not measured. Version-level measured error is ${fmt(latest(top.Version))}%.`,
      svg: hbars(rows.flatMap(r => [{ label: `${r.Version} ref`, value: r.ReferencePercent, cls: 'bar-n', text: `${fmt(r.ReferencePercent, 0)}%` },
        { label: `${r.Version} now`, value: r.ObservedPercent, text: `${fmt(r.ObservedPercent, 0)}%` }]), `Reference and observed share for grade ${grade}`, { max: 100 }) +
        '<p class="ip-sub">Label coverage: labelled outcomes over due, not accuracy</p>' +
        hbars([...new Map(rows.map(r => [r.Version, r])).values()].map(r => ({ label: r.Version, value: 100 * r.Labels / r.Due, text: `${r.Labels}/${r.Due}` })),
          'Label coverage by version', { max: 100 }),
      head: ['Version', 'Grade', 'Reference %', 'Observed %', 'Drift pts', 'Label coverage', 'Grade error', `Error ${periods.at(-1)}`],
      rows: rows.map(r => [r.Version, r.Grade, fmt(r.ReferencePercent, 0), fmt(r.ObservedPercent, 0), fmt(r.drift, 0), `${r.Labels} of ${r.Due} (${share(r.Labels, r.Due)})`,
        'Not measured', latest(r.Version) == null ? 'Not measured' : `${fmt(latest(r.Version))}%`]),
    };
  },
});

// 08 Cars
add('08', {
  name: 'Depot readiness calendar', ask: 'Which depot-months fall short of ready cars?',
  controls: [{ label: 'Year', options: ['2025', '2026'] }],
  run: (d, [year]) => {
    const cats = catsOf(d.hist);
    const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
    const cell = (r, c) => {
      const row = pick(d.hist, cats[r], months[c]);
      if (!row) return null;
      const ratio = row.value / row.target;
      return { text: fmt(row.value / 100, 0), level: ratio >= 1 ? 4 : ratio >= 0.95 ? 3 : ratio >= 0.9 ? 2 : 1 };
    };
    const stats = cats.map(category => { const rs = months.map(m => pick(d.hist, category, m)).filter(Boolean); return { category, rs }; });
    const low = worst(stats, s => mean(s.rs.map(r => r.value / r.target)));
    return {
      period: `${year}, cells show ready share %`,
      finding: `${low.category} is ready ${pc(mean(low.rs.map(r => r.value)))} on average in ${year}, against ${pc(mean(low.rs.map(r => r.target)))}.`,
      svg: heat(cats, months.map(m => m.slice(-2)), cell, `Ready share by depot and month, ${year}`),
      head: ['Depot', 'Average ready', 'Target', 'Months below', 'Lowest month'],
      rows: stats.map(s => { const lo = worst(s.rs, r => r.value); return [s.category, pc(mean(s.rs.map(r => r.value))), pc(mean(s.rs.map(r => r.target))),
        s.rs.filter(r => r.value < r.target).length, `${lo.period} ${pc(lo.value)}`].map(String); }),
    };
  },
}, {
  name: 'Pickup and charging exceptions', ask: 'Which cars can take the next pickups (Central EV-101, EV-102, EV-103, EV-104; Airport EV-201, EV-202, EV-203, EV-204)?',
  controls: [{ label: 'Minimum charge', options: ['40', '60', '80'] }, { label: 'Hour', options: ['9', '10'] }],
  run: (d, [minimum, hour]) => {
    const cars = d.rows.filter(r => r.Hour === Number(hour)).map(r => {
      const status = r.State === 'Stale' ? 'Unknown, stale reading' : r.State === 'Parked' ? (r.Charge >= Number(minimum) ? 'Ready' : 'Below minimum') : r.State;
      return { ...r, status };
    });
    const depots = [...new Set(cars.map(c => c.Depot))];
    const need = Object.fromEntries(depots.map(depot => [depot, cars.find(c => c.Depot === depot).Pickups]));
    const ready = depot => cars.filter(c => c.Depot === depot && c.status === 'Ready').length;
    const short = depots.filter(depot => ready(depot) < need[depot]);
    return {
      period: `Depot hour ${hour}:00, minimum charge ${minimum}%`,
      finding: `${cars.filter(c => c.status === 'Ready').length} of ${cars.length} cars are ready at ${minimum}%. ${short.length ? `${short.join(' and ')} cannot cover the pickups.` : 'Pickups are covered.'}`,
      svg: tiles(cars.map(c => ({ title: c.Vehicle, lines: [`${c.Depot} · ${c.status}`, c.State === 'Stale' ? 'Charge unknown' : `${c.Charge}% charge`],
        bar: c.State === 'Stale' ? null : c.Charge / 100, mark: Number(minimum) / 100, unknown: c.State === 'Stale', cls: c.status === 'Ready' ? 'ok' : '' })),
        `Cars by charge and state against ${minimum}% minimum`, 2),
      head: ['Vehicle', 'Depot', 'Charge %', 'State', 'Status', 'Pickups'],
      rows: cars.map(c => [c.Vehicle, c.Depot, c.State === 'Stale' ? 'Unknown' : c.Charge, c.State, c.status, need[c.Depot]].map(String)),
    };
  },
});

// 09 Building
add('09', barReport({ name: 'Vacant energy by room type', ask: 'Which room types waste energy when empty?', unit: 'kWh vacant',
  unitLabel: 'Vacant kWh per month', lowerIsBetter: true, windows: [3, 6, 12], noun: 'months' }), {
  name: 'Floor and room meter drill', ask: 'Which room meters burn energy while vacant (Floor 1: R101 Reception, R102 Studio, R103 Cafe; Floor 2: R201 Library, R202 Boardroom, R203 Workshop)?',
  controls: [{ label: 'Floor', options: ['1', '2'] }, { label: 'Hour', options: ['16', '22'] }],
  run: (d, [floor, hour]) => {
    const rooms = d.rows.filter(r => r.Floor === Number(floor) && r.Hour === Number(hour));
    const peak = Math.max(...d.rows.map(r => r.EnergyKWh));
    const vacant = sum(rooms.filter(r => r.Occupancy === 'Vacant').map(r => r.EnergyKWh));
    const unknown = sum(rooms.filter(r => r.Occupancy === 'Unknown').map(r => r.EnergyKWh));
    return {
      period: `Floor ${floor} at ${hour}:00 · 15 minute interval`,
      finding: `Floor ${floor} used ${fmt(vacant, 0)} kWh in vacant rooms at ${hour}:00. ${fmt(unknown, 0)} kWh sits in rooms with unknown occupancy and is not counted.`,
      svg: tiles(rooms.map(r => ({ title: r.Room, lines: [`${r.Occupancy === 'Unknown' ? '? Unknown' : r.Occupancy} · ${r.Meter}`, `${r.EnergyKWh} kWh`],
        bar: r.EnergyKWh / peak, unknown: r.Occupancy === 'Unknown', cls: r.Occupancy === 'Vacant' ? 'warn' : '' })), `Room meters on floor ${floor}`, 2),
      head: ['Room', 'Meter', 'Occupancy', 'kWh', 'Counted as vacant'],
      rows: rooms.map(r => [r.Room, r.Meter, r.Occupancy, r.EnergyKWh, r.Occupancy === 'Vacant' ? 'Yes' : 'No'].map(String)),
    };
  },
});

// 10 Hospital
add('10', lineReport({ name: 'Ward occupancy trends', ask: 'Which wards run hot or cold?', control: 'Ward', unit: 'usable occupancy %', map: v => v / 100, unitSuffix: '%' }), {
  name: 'Staffed, blocked and usable beds', ask: 'Which wards have usable spare beds?',
  controls: [{ label: 'Hour', options: ['8', '9'] }],
  run: (d, [hour]) => {
    const wards = d.rows.filter(r => r.Hour === Number(hour)).map(r => {
      const usable = r.Staffed - r.Blocked;
      return { ...r, usable, spare: r.Occupied == null ? null : usable - r.Occupied };
    });
    const spare = sum(wards.map(w => w.spare ?? 0));
    const unknown = wards.filter(w => w.Occupied == null);
    return {
      period: `Census at ${hour}:00`,
      finding: `${spare} spare usable beds across ${wards.length - unknown.length} wards. ${unknown.length ? `${unknown.map(w => w.Ward).join(', ')} occupancy is unknown, not zero.` : ''}`,
      svg: hstack(wards.map(w => ({ label: w.Ward, total: w.spare == null ? 'Unknown' : `${w.spare} spare`, segs: w.Occupied == null ?
        [{ v: w.usable, cls: 'bar-n', hatch: true }, { v: w.Blocked, cls: 'bar-c', text: String(w.Blocked) }] :
        [{ v: w.Occupied, cls: 'bar-a', text: String(w.Occupied) }, { v: w.spare, cls: 'bar-n', text: String(w.spare) }, { v: w.Blocked, cls: 'bar-c', text: String(w.Blocked) }] })),
        `Occupied, spare and blocked beds per ward at ${hour}:00`, 25),
      head: ['Ward', 'Staffed', 'Blocked', 'Usable', 'Occupied', 'Spare', 'Usable occupancy'],
      rows: wards.map(w => [w.Ward, w.Staffed, w.Blocked, w.usable, w.Occupied ?? 'Unknown', w.spare ?? 'Unknown', w.Occupied == null ? 'Unknown' : share(w.Occupied, w.usable)].map(String)),
    };
  },
});

// 11 Sustainment
add('11', {
  name: 'Stock balances by item', ask: 'Which supplies sit under their floor?',
  controls: [windowControl('months', [6, 12, 24])],
  run: (d, [w]) => {
    const periods = lastPeriods(d.hist, count(w));
    const stats = windowed(d.hist, count(w));
    const below = stats.map(s => s.rows.filter(r => r.value < r.target).length);
    const worstIndex = below.indexOf(Math.max(...below));
    return {
      period: `${periods[0]} to ${periods.at(-1)} · net balance against the 0-unit floor`,
      finding: `${stats[worstIndex].category} sat below its floor in ${below[worstIndex]} of the last ${w}.`,
      svg: lines(
        stats.map((s, i) => ({ name: s.category, values: s.rows.map(r => r.value), sel: i === worstIndex })),
        periods,
        'Net units by item against the floor',
        { target: stats[0]?.target ?? 0, digits: 0 },
      ),
      head: ['Item', 'Latest', 'Lowest', 'Floor', 'Months below'],
      rows: stats.map((s, i) => [s.category, fmt(s.rows.at(-1).value, 0), fmt(Math.min(...s.rows.map(r => r.value)), 0), fmt(s.target, 0), below[i]].map(String)),
    };
  },
}, {
  name: 'Delivery-delay scenarios', ask: 'What if the scheduled delivery slips?',
  controls: [{ label: 'Delivery', options: ['On time', '1 day late', '2 days late'] }],
  run: (d, [delay]) => {
    const late = delay === 'On time' ? 0 : count(delay);
    const items = [...new Set(d.rows.map(r => r.Item))];
    const days = [...new Set(d.rows.map(r => r.Day))].sort((a, b) => a - b);
    const balances = items.map(item => {
      const rows = d.rows.filter(r => r.Item === item);
      const arrivals = day => sum(rows.filter(r => r.Scheduled && r.Day + late === day).map(r => r.Scheduled));
      let level = 0;
      return { item, values: days.map(day => {
        const row = rows.find(r => r.Day === day);
        level += row.Opening + arrivals(day) - row.Demand;
        return level;
      }) };
    });
    const short = balances.filter(b => Math.min(...b.values) < 0);
    return {
      period: `Scenario, not a recorded delivery · ${delay} · days ${days[0]} to ${days.at(-1)}`,
      finding: short.length ? `${short.map(b => b.item).join(', ')} run out (${short.map(b => `${b.item} ${fmt(Math.min(...b.values), 0)}`).join(', ')}) with ${delay.toLowerCase()} delivery.` : `No item runs out with ${delay.toLowerCase()} delivery.`,
      svg: lines(balances.map((b, i) => ({ name: b.item, values: b.values, sel: i === 0 })), days.map(day => `Day ${day}`), `Projected balance by item, ${delay}`, { target: 0, digits: 0 }),
      head: ['Item', ...days.map(day => `Day ${day}`), 'Lowest'],
      rows: balances.map(b => [b.item, ...b.values.map(v => fmt(v, 0)), fmt(Math.min(...b.values), 0)]),
    };
  },
});

// 12 Retail
add('12', {
  name: 'Category contribution trends', ask: 'Which category is carrying contribution?',
  controls: [{ label: 'Category', options: d => catsOf(d.hist) }],
  run: (d, [category]) => {
    const periods = lastPeriods(d.hist, 12);
    const cats = catsOf(d.hist);
    const rows = periods.map(p => ({ p, mine: pick(d.hist, category, p), total: sum(cats.map(c => pick(d.hist, c, p).value)) }));
    const last = rows.at(-1);
    return {
      period: `${periods[0]} to ${periods.at(-1)} · EUR k`,
      finding: `${category} contributes ${eurVal(last.mine.value, 0)}k in ${last.p}, ${share(last.mine.value, last.total)} of the total and ${sgn(last.mine.value - last.mine.target, 0)} against target.`,
      svg: hstack(rows.map(r => ({ label: r.p, total: fmt(r.total, 0), segs: [{ v: r.mine.value, cls: 'bar-a', text: fmt(r.mine.value, 0) }, { v: r.total - r.mine.value, cls: 'bar-n' }] })),
        `Monthly contribution, ${category} against the other categories`, undefined, 24),
      head: ['Month', category, 'Target', 'Gap', 'Share of total'],
      rows: rows.map(r => [r.p, fmt(r.mine.value, 0), fmt(r.mine.target, 0), sgn(r.mine.value - r.mine.target, 0), share(r.mine.value, r.total)]),
    };
  },
}, {
  name: 'Channel margin waterfall', ask: 'Where does margin leak between gross sales and contribution?',
  controls: [{ label: 'Campaign', options: ['Regular', 'Promotion'] }, { label: 'Channel', options: ['Store', 'Delivery', 'Collection'] }],
  run: (d, [campaign, channel]) => {
    const rows = d.rows.filter(r => r.Campaign === campaign && r.Channel === channel);
    const total = key => sum(rows.map(r => r[key]));
    const costs = [['Discount', 'Discount'], ['Refund', 'Refund'], ['Cost', 'ProductCost'], ['Service', 'Service'], ['Fulfil.', 'Fulfilment'], ['Handling', 'Handling']];
    const gross = total('Gross');
    const contribution = gross - sum(costs.map(([, k]) => total(k)));
    const net = gross - total('Discount') - total('Refund');
    return {
      period: `${campaign} sales through ${channel}, all categories · scenario alternative`,
      finding: `${channel} ${campaign.toLowerCase()} keeps ${eur(contribution)} of ${eur(gross)} gross: ${share(contribution, net)} of net revenue.`,
      svg: waterfall([{ label: 'Gross', value: gross, total: true }, ...costs.map(([label, k]) => ({ label, value: -total(k) })),
        { label: 'Margin', value: contribution, total: true }], `Gross to contribution, ${channel} ${campaign}`, ceur),
      head: ['Step', 'Amount', 'Share of gross'],
      rows: [['Gross', eur(gross), '100%'], ...costs.map(([, k]) => [k, seur(-total(k)), share(total(k), gross)]), ['Contribution', eur(contribution), share(contribution, gross)]],
    };
  },
});

// 13 Palafabric
add('13', {
  name: 'Service conflict timeline', ask: 'Which services keep having conflicting notices?',
  controls: [windowControl('months', [6, 12, 24])],
  run: (d, [w]) => {
    const periods = lastPeriods(d.hist, count(w));
    const stats = windowed(d.hist, count(w));
    const hot = worst(stats, s => -s.rows.filter(r => r.value > r.target).length);
    return {
      period: `${periods[0]} to ${periods.at(-1)} · month-end open cases`,
      finding: `${hot.category} was above its ceiling in ${hot.rows.filter(r => r.value > r.target).length} of the last ${w}. ${hot.rows.at(-1).value} open now.`,
      svg: stats.map(s => `<p class="ip-sub">${s.category}</p>` + lines([{ name: '', values: s.rows.map(r => r.value), sel: true }], periods, `Open conflicts for ${s.category}`,
        { target: s.target, height: 110, digits: 0 })).join(''),
      head: ['Service', 'Open now', 'Peak', 'Ceiling', 'Months above'],
      rows: stats.map(s => [s.category, fmt(s.rows.at(-1).value, 0), fmt(Math.max(...s.rows.map(r => r.value)), 0), fmt(s.target, 0), s.rows.filter(r => r.value > r.target).length].map(String)),
    };
  },
}, {
  name: 'Notice sources and corrections', ask: 'What do the notices say, and what changed?',
  controls: [{ label: 'Cut', options: ['09:30', '10:30'] }],
  run: (d, [cut]) => {
    const cuts = [...new Set(d.rows.map(r => r.Cut))].sort();
    const previous = cuts[cuts.indexOf(cut) - 1];
    const rows = d.rows.filter(r => r.Cut === cut).map(r => {
      const before = previous && d.rows.find(x => x.Cut === previous && x.Service === r.Service);
      return { ...r, change: before ? (before.Status === r.Status ? 'Unchanged' : `${before.Status} to ${r.Status}`) : 'First cut' };
    });
    const mark = s => s === 'Conflicting' ? '▲' : s === 'Open' ? '●' : '?';
    const conflicts = rows.filter(r => r.Status === 'Conflicting');
    return {
      period: `Knowledge cut ${cut}`,
      finding: `${conflicts.length} service${conflicts.length === 1 ? '' : 's'} conflict at ${cut}, ${sum(rows.map(r => r.Offers))} offers to review. ${rows.filter(r => r.Status === 'Unknown').length} unknown, which is not a closure.`,
      svg: tiles(rows.map(r => ({ title: r.Service, lines: [`${mark(r.Status)} ${r.Status}`, `${r.Offers} offers to review`, r.change], unknown: r.Status === 'Unknown',
        bar: null, cls: r.Status === 'Conflicting' ? 'warn' : '' })), `Service status at ${cut}`, 2),
      head: ['Service', 'Status', 'Offers', 'Change', 'Evidence'],
      rows: rows.map(r => [r.Service, r.Status, r.Offers, r.change, r.Evidence].map(String)),
    };
  },
});

// 14 Spare parts
add('14', {
  name: 'Seal stock cover', ask: 'Which seals are running short of cover?',
  controls: [{ label: 'Month', options: d => periodsOf(d.hist).slice(-6) }],
  run: (d, [month]) => {
    const cats = catsOf(d.hist);
    const periods = periodsOf(d.hist);
    const at = i => cats.map(c => pick(d.hist, c, periods[i]));
    const rows = at(periods.indexOf(month));
    const before = at(periods.indexOf(month) - 1);
    const low = worst(rows, r => r.value - r.target);
    return {
      period: `${month} · days of cover at month end`,
      finding: `${low.category} has ${fmt(low.value, 0)} days of cover against ${fmt(low.target, 0)}.`,
      svg: hbars(rows.map(r => ({ label: r.category, value: r.value, mark: r.target, cls: r.value < r.target ? 'bar-c' : 'bar-a', text: `${fmt(r.value, 0)} d ${r.value < r.target ? '▲ short' : '✓'}` })),
        `Days of seal cover against the target for ${month}`),
      head: ['Seal', 'Cover days', 'Target', 'Gap', 'Change on prior month'],
      rows: rows.map((r, i) => [r.category, fmt(r.value, 0), fmt(r.target, 0), sgn(r.value - r.target, 0), before[i] ? sgn(r.value - before[i].value, 0) : 'No prior month']),
    };
  },
}, {
  name: 'Bearing fit and purchase shortfall', ask: 'Which bearing fits, and how many should we buy?',
  controls: [{ label: 'Units needed', options: ['2', '4', '8'] }],
  run: (d, [needed]) => {
    const need = Number(needed);
    const parts = d.rows.map(p => {
      const free = p.Approved ? Math.max(0, p.OnHand - p.Reserved) : 0;
      const short = Math.max(0, need - free);
      return { ...p, free, short, cost: short * p.PriceCents };
    });
    const approved = parts.filter(p => p.Approved);
    const buy = sum(approved.map(p => p.cost));
    return {
      period: `Scenario for ${need} units · only approved stock counts`,
      finding: `${approved.map(p => `${p.Part} fits the ${p.ShaftMM} mm shaft with ${p.Seal} seals`).join('; ')}. Shortfall for ${need} units: ${sum(approved.map(p => p.short))}, costing ${eur(buy)}. Unapproved parts are not counted.`,
      svg: hstack(parts.map(p => ({ label: p.Part, total: p.Approved ? `${p.short} short` : 'Not approved', segs: [{ v: Math.min(need, p.free), cls: 'bar-a', text: String(p.free) }, { v: p.short, cls: 'bar-c', hatch: true, text: String(p.short) }] })),
        `Free approved stock against ${need} units needed`, need),
      head: ['Part', 'Shaft mm', 'Seal', 'On hand', 'Reserved', 'Approved', 'Shortfall', 'Cost'],
      rows: parts.map(p => [p.Part, p.ShaftMM, p.Seal, p.OnHand, p.Reserved, p.Approved ? 'Yes' : 'No', p.Approved ? p.short : 'Not approved', p.Approved ? eur(p.cost) : 'Not approved'].map(String)),
    };
  },
});

// 15 Kanban
add('15', barReport({ name: 'Shift throughput comparison', ask: 'Which shift delivers the fewest good units?', unit: 'good units per hour',
  unitLabel: 'Good units per hour', lowerIsBetter: false, windows: [4, 8, 13], noun: 'weeks', digits: 0 }), {
  name: 'Hourly shortfall and handover', ask: 'Who will follow up on the missing units?',
  controls: [{ label: 'Handover at hour', options: ['8', '9', '10', '11', '12', '13'] }],
  run: (d, [handover]) => {
    const hours = d.rows.map(r => ({ ...r, gap: r.Good - r.Planned, side: r.Hour < Number(handover) ? 'Outgoing' : 'Incoming' }));
    const missing = side => sum(hours.filter(h => h.side === side && h.gap < 0).map(h => -h.gap));
    const worstHour = worst(hours, h => h.gap);
    const total = missing('Outgoing') + missing('Incoming');
    const hh = String(worstHour.Hour).padStart(2, '0');
    return {
      period: `Handover at ${handover}:00 · shortfall counts only hours under plan`,
      finding: `${missing('Outgoing')} units missing before ${handover}:00 and ${missing('Incoming')} after. Largest single-hour loss at ${hh}:00 is ${sgn(worstHour.gap, 0)} (${-worstHour.gap} units missing in that hour; ${total} cumulative under-plan units across the shift).`,
      svg: columns(hours.map(h => h.Good), hours.map(h => h.Hour), `Good units per hour against plan, handover before ${handover}:00`,
        { target: hours[0].Planned, split: hours.findIndex(h => h.side === 'Incoming') }),
      head: ['Hour', 'Good', 'Planned', 'Gap', 'Shift'],
      rows: hours.map(h => [`${h.Hour}:00`, h.Good, h.Planned, sgn(h.gap, 0), h.side].map(String)),
    };
  },
});

// 16 Grid & BESS Dispatch
add('16', barReport({
  name: 'Feeder apparent MVA thermal load',
  ask: 'Which distribution feeder is exceeding its true apparent MVA conductor rating?',
  unit: 'pct of MVA rating',
  unitLabel: 'Apparent load %',
  lowerIsBetter: true,
  windows: [6, 12, 24],
  noun: 'months',
  digits: 1,
  fmtValue: v => `${fmt(v / 100, 1)}%`,
}), {
  name: 'BESS FCR reserve & dispatch window',
  ask: 'How much peak-shaving MWh remains above the contracted FCR reserve floor?',
  controls: [{ label: 'SCADA cut', options: ['18:15', '17:30'] }, { label: 'FCR floor', options: ['20% FCR floor', '40% FCR floor'] }],
  run: (d, [cut, floorLabel]) => {
    const fcrFloorPct = floorLabel.startsWith('40') ? 40 : 20;
    const slice = d.rows.filter(r => r.Cut === cut);
    const soePct = slice[0]?.BessSOE ?? 62;
    const usableMwh = computeUsableBessMwh({ soePct, capacityMwh: 20, fcrFloorPct, minHardwareSocPct: 12, dischargeEfficiency: 0.92 });
    const feeders = slice.map(r => {
      if (r.ActiveKW === null || r.ReactiveKVAR === null) {
        return { ...r, mva: null, rated: r.RatedKVA / 1000, pctLoad: null, status: 'Unknown (RTU silent)' };
      }
      const mva = computeApparentMva(r.ActiveKW / 1000, r.ReactiveKVAR / 1000);
      const rated = r.RatedKVA / 1000;
      const pctLoad = (mva / rated) * 100;
      const status = pctLoad >= 100 ? 'Thermal overload' : r.Order !== 'None' ? `Curtailed (${r.Order})` : 'Within rating';
      return { ...r, mva, rated, pctLoad, status };
    });
    const known = feeders.filter(f => f.pctLoad !== null);
    const hot = worst(known, f => -f.pctLoad);
    return {
      period: `SCADA cut ${cut} CET · ${fcrFloorPct}% FCR floor · synthetic replay`,
      finding: `${hot.Feeder} reaches ${fmt(hot.mva, 1)} MVA (${fmt(hot.pctLoad, 0)}% of ${fmt(hot.rated, 0)} MVA rating; active-only reads ${fmt((hot.ActiveKW / 1000 / hot.rated) * 100, 0)}%). Usable BESS above ${fcrFloorPct}% FCR + 12% hardware floor is ${fmt(usableMwh, 2)} MWh; ${feeders.length - known.length} silent RTU stays Unknown.`,
      svg: tiles(feeders.map(f => ({
        title: `${f.Feeder} · ${f.Bus}`,
        lines: f.mva === null
          ? ['? RTU silent (> 5 min)', `Rated ${fmt(f.rated, 0)} MVA`, 'Withheld from headroom']
          : [`${fmt(f.mva, 1)} / ${fmt(f.rated, 0)} MVA (${fmt(f.pctLoad, 0)}%)`, `Active ${fmt(f.ActiveKW / 1000, 1)} MW · Reactive ${fmt(f.ReactiveKVAR / 1000, 1)} MVAr`, f.status],
        unknown: f.mva === null,
        bar: f.pctLoad === null ? null : Math.min(100, f.pctLoad),
        cls: (f.pctLoad ?? 0) >= 100 ? 'warn' : '',
      })), `Substation feeder thermal state at ${cut}`, 2),
      head: ['Feeder', 'Bus', 'Active MW', 'Reactive MVAr', 'Apparent MVA', 'Loading', 'State'],
      rows: feeders.map(f => [
        f.Feeder,
        f.Bus,
        f.ActiveKW === null ? 'Unknown' : fmt(f.ActiveKW / 1000, 1),
        f.ReactiveKVAR === null ? 'Unknown' : fmt(f.ReactiveKVAR / 1000, 1),
        f.mva === null ? 'Unknown' : fmt(f.mva, 1),
        f.pctLoad === null ? 'Unknown' : `${fmt(f.pctLoad, 0)}%`,
        f.status,
      ]),
    };
  },
});

// 17 Pharma Cold-Chain Release
add('17', barReport({
  name: 'Biologics lane excursion review',
  ask: 'Which cold-chain shipping lane accumulates the highest out-of-refrigeration minutes?',
  unit: 'minutes above 8 °C',
  unitLabel: 'TOR minutes',
  lowerIsBetter: true,
  windows: [6, 12, 24],
  noun: 'months',
  digits: 0,
}), {
  name: 'Arrhenius MKT & custody genealogy',
  ask: 'Which biologics lots qualify for QP release under Kelvin MKT, cumulative TOR, and NIST calibration?',
  controls: [{ label: 'TOR cap', options: ['24 hours', '16 hours'] }],
  run: (d, [capLabel]) => {
    const maxCumulativeTorHours = capLabel.startsWith('16') ? 16 : 24;
    const lotIds = [...new Set(d.rows.map(r => r.Lot))];
    const lots = lotIds.map(lotId => {
      const lotRows = d.rows.filter(r => r.Lot === lotId);
      const legs = lotRows.map(r => ({
        legId: r.Leg,
        intervalHours: 1,
        tempsC: [...Array(r.HoursAt5C).fill(4.8), ...Array(r.HoursAt11C).fill(10.8), ...(r.MinDeciC !== null && r.MinDeciC < 20 ? [r.MinDeciC / 10] : [])],
        certValid: r.CertValid === 1,
        gapHours: r.GapMinutes / 60,
      }));
      const ev = evaluateLotEligibility({
        lotId,
        protocol: { minAllowedC: 2, maxAllowedC: 8, mktLimitC: 8, maxCumulativeTorHours, freezeFloorC: 0.5 },
        legs,
      });
      return { lotId, product: lotRows[0].Product, legCount: legs.length, ...ev };
    });
    const eligible = lots.filter(l => l.state === 'Eligible').length;
    const breached = lots.filter(l => l.state === 'Breach').length;
    const quarantined = lots.filter(l => l.state.startsWith('Unknown')).length;
    return {
      period: `Full custody chain · ${maxCumulativeTorHours} h cumulative TOR cap · Ea 83.144 kJ/mol`,
      finding: `${eligible} of ${lots.length} lots eligible for QP release; ${breached} breached stability (cumulative cross-leg TOR or sub-zero freeze floor) and ${quarantined} quarantined Unknown due to expired NIST logger calibration.`,
      svg: tiles(lots.map(l => ({
        title: `${l.lotId} · ${l.product}`,
        lines: l.mktC === null
          ? ['? Quarantined (Unknown)', l.reason, `${l.legCount} custody legs`]
          : [`${l.state} · MKT ${fmt(l.mktC, 2)} °C`, `Cumulative TOR ${fmt(l.torHours, 1)} / ${maxCumulativeTorHours} h · min ${fmt(l.minTempC, 1)} °C`, l.reason],
        unknown: l.mktC === null,
        bar: l.torHours === null ? null : Math.min(100, (l.torHours / maxCumulativeTorHours) * 100),
        cls: l.state === 'Breach' ? 'warn' : '',
      })), `Lot disposition review (${maxCumulativeTorHours} h TOR cap)`, 2),
      head: ['Lot', 'Product', 'MKT (°C)', 'Cumulative TOR', 'Min (°C)', 'Disposition', 'Basis'],
      rows: lots.map(l => [
        l.lotId,
        l.product,
        l.mktC === null ? 'Unknown' : fmt(l.mktC, 2),
        l.torHours === null ? 'Unknown' : `${fmt(l.torHours, 1)} h`,
        l.minTempC === null ? 'Unknown' : fmt(l.minTempC, 1),
        l.state,
        l.reason,
      ]),
    };
  },
});

// 18 5G RAN & Fiber Slice Twin
add('18', lineReport({
  name: 'URLLC slice p99 SLA monitor',
  ask: 'Which metro fiber span is breaching the 10 ms URLLC 99th-percentile latency ceiling?',
  control: 'Span',
  unit: 'pooled p99 ms',
  digits: 1,
  direction: 'SLA ceiling',
}), {
  name: 'Shared transport vs RF isolation',
  ask: 'Is the URLLC slice breach caused by shared DWDM fiber congestion or local radio interference?',
  controls: [{ label: 'Window', options: ['09:20', '09:05'] }, { label: 'Ring route', options: ['Primary Span-N2', 'Reroute Span-S1'] }],
  run: (d, [win, routeLabel]) => {
    const reroute = routeLabel.startsWith('Reroute');
    const slice = d.rows.filter(r => r.Window === win);
    const spans = [...new Set(slice.map(r => r.Span))].map(id => {
      const sample = slice.find(r => r.Span === id);
      return { id, utilPct: reroute && id === 'Span-N2' ? 54 : (sample?.SpanUtil ?? 50), queueDelayMs: reroute && id === 'Span-N2' ? 1.2 : 9.2 };
    });
    const sectors = slice.map(r => ({
      id: r.Sector,
      name: r.Sector,
      spanId: reroute && r.Span === 'Span-N2' ? 'Span-S1' : r.Span,
      sinrDb: r.SinrDeciDB === null ? null : r.SinrDeciDB / 10,
      prbPct: 60,
      telemetryState: r.SinrDeciDB === null ? 'silent' : 'live',
      maintenanceId: r.Maint === 'None' ? null : r.Maint,
      breachMinutes: r.BreachMin,
      bins: r.SinrDeciDB === null ? [] : reroute && r.Span === 'Span-N2'
        ? [{ upperMs: 4, count: 400 }, { upperMs: 8, count: 98 }, { upperMs: 12, count: 2 }]
        : [{ upperMs: 4, count: r.Bin4ms }, { upperMs: 8, count: r.Bin8ms }, { upperMs: 16, count: r.Bin16ms }],
    }));
    const ev = evaluateSliceWindow({ slaP99Ms: 10, sectors, spans });
    return {
      period: `TWAMP window ${win} CET · ${routeLabel} · zero subscriber PII`,
      finding: `Pooled URLLC p99 is ${ev.summary.networkPooledP99Ms ?? 'Unknown'} ms with ${ev.summary.slaBreachCount} active SLA breach(es). Planned maintenance MW-409 contributes 0 billable minutes; silent gNodeB stays Unknown.`,
      svg: tiles(ev.sectors.map(s => ({
        title: `${s.name} · ${s.spanId}`,
        lines: s.p99Ms === null
          ? ['? TWAMP collector silent', 'Withheld from pooled p99', 'Never coerced to 0 ms']
          : [`p99 ${fmt(s.p99Ms, 1)} ms · SINR ${fmt(s.sinrDb, 1)} dB`, s.faultDomain, `Billable breach: ${s.billableBreachMinutes} min`],
        unknown: s.p99Ms === null,
        bar: s.p99Ms === null ? null : Math.min(100, (s.p99Ms / 16) * 100),
        cls: s.state === 'SLA breach' ? 'warn' : '',
      })), `URLLC slice fault-domain isolation at ${win}`, 2),
      head: ['Sector', 'Span', 'Pooled p99', 'Radio SINR', 'Fault domain', 'Billable min', 'State'],
      rows: ev.sectors.map(s => [
        s.name,
        s.spanId,
        s.p99Ms === null ? 'Unknown' : `${fmt(s.p99Ms, 1)} ms`,
        s.sinrDb === null ? 'Unknown' : `${fmt(s.sinrDb, 1)} dB`,
        s.faultDomain,
        s.billableBreachMinutes === null ? 'Withheld' : String(s.billableBreachMinutes),
        s.state,
      ]),
    };
  },
});

// 19 Catastrophe Reinsurance Tower
add('19', {
  name: 'Layer Erosion',
  ask: 'Which treaty layers attach once the hours clause splits the storm and quota share is netted?',
  controls: [{ label: 'Hours clause', options: ['168 h', '72 h'] }, { label: 'Loss stress', options: ['0%', '+10%', '+20%'] }],
  run: (d, [clauseLabel, stressLabel]) => {
    const clauseH = clauseLabel.startsWith('72') ? 72 : 168;
    const stressPct = count(stressLabel.replace('+', ''));
    const t = evaluateTower({ clauseH, stressPct });
    const steps = [...t.layers.map(l => ({ label: l.id, value: l.cededEurM })),
      { label: 'Ceded', value: t.totalCededEurM, total: true },
      { label: 'Reinstatement', value: -t.reinstatementPremEurM },
      { label: 'Net benefit', value: t.netBenefitEurM, total: true }];
    const occ = t.occurrences.map(o => `${fmt(o.netSubjectEurM, 0)}`).join(', ');
    const l4 = t.layers[3];
    return {
      period: `WS-EIRA · ${clauseH} h clause · loss stress ${stressLabel} · EUR m`,
      finding: `${t.occurrences.length} occurrence(s) net ${occ} EUR m after 30% quota share cede ${fmt(t.totalCededEurM, 2)} EUR m; reinstatement premium ${fmt(t.reinstatementPremEurM, 2)} EUR m leaves ${fmt(t.netBenefitEurM, 2)} EUR m. ` +
        (l4.status === 'Unknown' ? `L4 stays Unknown: CZ-03 surge is unmodelled (headroom ${fmt(l4.headroomNetEurM, 0)} EUR m net).` : `L4 is ${l4.status}.`),
      svg: waterfall(steps, `Layer erosion for ${clauseH} h clause`, v => fmt(v, 2)),
      head: ['Layer', 'Attachment', 'Ceded', 'Reinstatement premium', 'Aggregate left', 'Status'],
      rows: t.layers.map(l => [l.id, fmt(l.attachmentEurM, 0), fmt(l.cededEurM, 2), fmt(l.reinstatementPremEurM, 2), fmt(l.aggregateLeftEurM, 0), l.status]),
    };
  },
}, {
  name: 'Bordereau Audit',
  ask: 'Which unverified geocodes keep a layer Unknown instead of zero?',
  controls: [{ label: 'Zone', options: ['All zones', 'CZ-03', 'CZ-04'] }],
  run: (d, [zone]) => {
    const b = buildBordereau();
    const zones = b.zones.map(z => {
      const rs = b.risks.filter(r => r.zoneId === z.zoneId);
      const bad = rs.filter(r => r.geocodeStatus === 'unverified');
      return { ...z, risks: rs.length, bad: bad.length, sum: sum(bad.map(r => r.sumInsuredEurM)) };
    });
    const shown = zone === 'All zones' ? zones : zones.filter(z => z.zoneId === zone);
    const t = evaluateTower();
    return {
      period: `1,200 synthetic bordereau risks · ${zone} · zero policyholder PII`,
      finding: `${b.unverified.count} unverified geocodes (${fmt(b.unverified.sumInsuredEurM, 0)} EUR m insured) in ${b.unverified.zones.join(' and ')} keep L4 Unknown with ${fmt(t.layers[3].headroomNetEurM, 0)} EUR m net headroom, not 0 EUR m final.`,
      svg: tiles(shown.map(z => ({
        title: `${z.zoneId} · ${z.basin}`,
        lines: z.bad ? [`${z.bad} unverified of ${z.risks}`, `${fmt(z.sum, 0)} EUR m insured`, 'Unknown until geocoded'] : [`${z.risks} risks verified`, '0 unverified', 'Modelled'],
        unknown: z.bad > 0,
        bar: (100 * z.bad) / z.risks,
        cls: '',
      })), `Bordereau geocode audit, ${zone}`, 2),
      head: ['Zone', 'Basin', 'Risks', 'Unverified', 'Unverified sum insured'],
      rows: shown.map(z => [z.zoneId, z.basin, String(z.risks), String(z.bad), `${fmt(z.sum, 0)} EUR m`]),
    };
  },
});

// 20 Airport Gate Turnaround & De-Icing Twin
const hhmm = iso => `${iso.slice(11, 16)}Z`;
const dsg = n => n > 0 ? `+${n}` : String(n);
add('20', {
  name: 'Slot Risk',
  ask: 'Which departures will miss slot tolerance, and is the cause the critical path or holdover expiry?',
  controls: [{ label: 'Task delay', options: ['None', 'Catering +9 min', 'Fuel +6 min'] }, { label: 'Taxi queue', options: ['0 min', '+3 min', '+4 min'] }],
  run: (d, [delayLabel, queueLabel]) => {
    const cpm = computeTurnCpm({ delays: delayLabel.startsWith('Catering') ? { catering: 9 } : delayLabel.startsWith('Fuel') ? { fuel: 6 } : {} });
    const s = AVIATION_SEED.deice;
    const h = evaluateHoldover({ ...s, queueMin: count(queueLabel.replace('+', '')) });
    const flights = [
      { flight: 'DEP-417', etot: hhmm(cpm.etotUtc), delta: cpm.ctotDeltaMin, ok: cpm.compliant, cause: cpm.compliant ? 'On slot' : 'Critical path' },
      { flight: 'DEP-522', etot: hhmm(h.etotUtc), delta: h.ctotDeltaMin, ok: h.compliant, cause: h.expired ? 'Holdover expired + re-spray' : 'On slot' },
      { flight: 'DEP-438', etot: 'Unknown', delta: null, ok: null, cause: 'Unknown (GSE-FUEL-07 silent)' },
    ];
    const breaches = flights.filter(f => f.ok === false).length;
    return {
      period: `Slot tolerance -5 to +10 min · ${delayLabel} · queue ${queueLabel} · synthetic hub`,
      finding: `${breaches} of 3 departures breach tolerance. DEP-417 is CTOT ${dsg(cpm.ctotDeltaMin)} min; DEP-522 is CTOT ${dsg(h.ctotDeltaMin)} min with holdover ${h.state}. DEP-438 stays Unknown, never on time.`,
      svg: tiles(flights.map(f => ({
        title: f.flight,
        lines: f.delta === null ? ['? TOBT Unknown', 'Silent equipment on a live task', 'Never coerced to on time'] : [`ETOT ${f.etot} · CTOT ${dsg(f.delta)} min`, f.ok ? 'Within -5 to +10' : 'Slot breach', f.cause],
        unknown: f.delta === null,
        bar: f.delta === null ? null : Math.max(0, Math.min(100, ((f.delta + 5) / 25) * 100)),
        cls: f.ok === false ? 'warn' : '',
      })), 'ETOT against CTOT tolerance per departure', 2),
      head: ['Flight', 'ETOT', 'CTOT delta', 'Cause', 'State'],
      rows: flights.map(f => [f.flight, f.etot, f.delta === null ? 'Unknown' : `${dsg(f.delta)} min`, f.cause, f.ok === null ? 'Unknown' : f.ok ? 'Compliant' : 'Breach']),
    };
  },
}, {
  name: 'Stand & HOT Audit',
  ask: 'Which stands accept the delayed inbound, and how much holdover is left per de-iced departure?',
  controls: [{ label: 'Inbound', options: ['WB-E 64.8 m', 'NB-C 35.8 m'] }, { label: 'Precipitation', options: ['Light snow', 'Moderate snow', 'Freezing drizzle'] }],
  run: (d, [typeLabel, precipLabel]) => {
    const aircraft = AIRCRAFT_TYPES.find(a => typeLabel.startsWith(a.typeId));
    const fits = evaluateStandFit({ aircraft, fromUtc: utcAt('07:40'), toUtc: utcAt('08:40') });
    const interesting = fits.filter(f => f.status !== 'Rejected' || /MARS|Occupied/.test(f.reason) || f.standId === 'G-A04').slice(0, 6);
    const precip = precipLabel.toLowerCase().replace(' ', '-');
    const h = evaluateHoldover({ ...AVIATION_SEED.deice, precip });
    const ok = fits.filter(f => f.status === 'Fits').map(f => f.standId);
    return {
      period: `ARR-731 ${aircraft.typeId} · ${precipLabel} · holdover floor ${h.floorMin ?? 'Unknown'} min · synthetic`,
      finding: `${ok.length ? `${ok.join(', ')} accept ${aircraft.typeId}` : `No stand accepts ${aircraft.typeId}`}; silent stand G-B02 is never offered. DEP-522 holdover is ${h.state} at ${h.elapsedMin ?? 'Unknown'} of ${h.floorMin ?? 'Unknown'} min. GSE-FUEL-07 silent 142 s.`,
      svg: tiles(interesting.map(f => ({
        title: f.standId,
        lines: [f.status, f.reason.slice(0, 44), f.status === 'Unknown' ? 'Withheld, not offered' : ''],
        unknown: f.status === 'Unknown',
        bar: f.status === 'Fits' ? 100 : 0,
        cls: f.status === 'Rejected' ? 'warn' : '',
      })), 'Stand fit matrix for ARR-731', 2),
      head: ['Stand', 'Status', 'Reason'],
      rows: fits.map(f => [f.standId, f.status, f.reason]),
    };
  },
});

// 21 Retail Omni-Channel Markdown & Inventory Twin
add('21', {
  name: 'Margin Bridge',
  ask: 'Does reallocating 140 surplus units beat a -30% chain markdown once cannibalisation and promo returns are priced?',
  controls: [
    { label: 'Move', options: ['Reallocate 140u', 'Clearance -30%', 'Clearance -20%', 'Hold'] },
    { label: 'Return stress', options: ['0%', '+10%', '+25%'] },
  ],
  run: (d, [moveLabel, stressLabel]) => {
    const reallocate = moveLabel.startsWith('Reallocate');
    const markdownPct = moveLabel.includes('-30%') ? 30 : moveLabel.includes('-20%') ? 20 : 0;
    const stressPct = count(stressLabel.replace('+', ''));
    const plan = evaluateMarkdownPlan({ markdownPct, reallocate, transferUnits: 140, stressPct });
    const clr30 = evaluateMarkdownPlan({ markdownPct: 30, reallocate: false, stressPct });
    const vsClearance30 = plan.verifiedNetEur - clr30.verifiedNetEur;
    const steps = [
      { label: 'Own gross', value: plan.grossOwnContributionEur, total: true },
      ...(plan.cannibalisedEur ? [{ label: 'Sibling drag', value: -plan.cannibalisedEur }] : []),
      { label: 'Returns', value: -plan.totalReturnDragEur },
      ...(plan.transferCostEur ? [{ label: 'Transfer', value: -plan.transferCostEur }] : []),
      { label: 'Net margin', value: plan.verifiedNetEur, total: true },
    ];
    return {
      period: `SKU-8840 Linen Overshirt · ${moveLabel} · return stress ${stressLabel} · EUR`,
      finding: `${moveLabel} yields ${eurVal(plan.verifiedNetEur)} verified net margin (${sgn(plan.liftVsHoldEur)} EUR vs Hold, ${sgn(vsClearance30)} EUR vs -30% clearance). STR-01 Flagship-North donates to STR-02 Hub-Central and STR-03 Store-West; STR-04 Store-Harbor stays Unknown (RFID 47 d > 30 d).`,
      svg: waterfall(steps, `Realised margin bridge for ${moveLabel}`, v => eurVal(v)),
      head: ['Component', 'Amount', 'Treatment'],
      rows: [
        ['Own SKU gross contribution', eurVal(plan.grossOwnContributionEur), reallocate ? `Includes ${plan.movedUnits}u full-price transfer lift` : `${markdownPct}% chain markdown tier`],
        ['SKU-8842 cannibalisation', eurVal(-plan.cannibalisedEur), 'Cross-elasticity on Core Linen'],
        ['Return processing drag', eurVal(-plan.totalReturnDragEur), `Base + promo return surge (${stressLabel})`],
        ['Inter-store transfer', eurVal(-plan.transferCostEur), `${plan.movedUnits} units moved`],
        ['Verified net margin', eurVal(plan.verifiedNetEur), `${plan.unknownStoreCount} Unknown store withheld`],
      ],
    };
  },
}, {
  name: 'Ringfence & RFID Audit',
  ask: 'Which stores can export backroom stock without breaching BOPIS ringfences or stale RFID rules?',
  controls: [{ label: 'RFID ceiling', options: ['30 d policy', '14 d strict', '60 d relaxed'] }],
  run: (d, [ceilingLabel]) => {
    const maxAge = ceilingLabel.startsWith('14') ? 14 : ceilingLabel.startsWith('60') ? 60 : 30;
    const baseStores = evaluateStoreRingfences();
    const stores = baseStores.map(s => {
      const unknown = s.rfidAuditAgeDays === null || s.rfidAuditAgeDays > maxAge;
      const ring = s.bopisRingfence + s.displayMin;
      const exp = unknown ? null : Math.max(0, s.onHand - ring);
      return { ...s, unknown, ring, usableExportable: exp, auditState: unknown ? 'Unknown' : 'Verified' };
    });
    const knownExport = sum(stores.filter(s => s.usableExportable !== null).map(s => s.usableExportable));
    const unknownList = stores.filter(s => s.unknown).map(s => `${s.storeId} ${s.name}`);
    return {
      period: `4 stores · ${ceilingLabel} · BOPIS + display floor`,
      finding: `${knownExport} verified exportable units across ${stores.filter(s => !s.unknown).length} verified stores. STR-03 is ringfenced to 0 units; ${unknownList.length ? `${unknownList.join(', ')} stay Unknown, never exported.` : 'no store is Unknown at this ceiling.'}`,
      svg: tiles(stores.map(s => ({
        title: `${s.storeId} · ${s.name}`,
        lines: s.unknown
          ? [`RFID age ${s.rfidAuditAgeDays} d (> ${maxAge} d)`, 'Exportable: Unknown', 'Excluded from transfer']
          : [`On hand ${s.onHand}u · ringfence ${s.ring}u`, `Exportable ${s.usableExportable}u`, `${s.weeksOfSupply} wk supply`],
        unknown: s.unknown,
        bar: s.unknown ? null : Math.min(100, Math.round((s.usableExportable / 200) * 100)),
        cls: !s.unknown && s.usableExportable === 0 ? 'warn' : '',
      })), `Exportable backroom stock, ${ceilingLabel}`, 2),
      head: ['Store', 'On hand', 'BOPIS + Display', 'RFID age', 'Exportable', 'Audit state'],
      rows: stores.map(s => [s.storeId, `${s.onHand}u`, `${s.ring}u`, `${s.rfidAuditAgeDays} d`, s.usableExportable === null ? 'Unknown' : `${s.usableExportable}u`, s.auditState]),
    };
  },
});

// 22 AI FinOps, GPU Quota & Carbon Twin
add('22', {
  name: 'Spillover & Carbon',
  ask: 'How much PAYG spillover and Scope-2 carbon does Nordic batch routing save without breaching TTFT SLOs?',
  controls: [
    { label: 'Routing policy', options: ['Shift Batch SE-Central', 'Pin All DE-West', 'Force All SE'] },
    { label: 'Context ceiling', options: ['32k', '16k', '64k'] },
  ],
  run: (d, [policyLabel, ctxLabel]) => {
    const batchRouting = policyLabel.startsWith('Shift') ? 'shift-se' : policyLabel.startsWith('Pin') ? 'pin-de' : 'force-se';
    const plan = evaluateFinopsPlan({ batchRouting, contextCeiling: ctxLabel });
    const knownPods = plan.pods.filter(p => p.status !== 'Unknown');
    return {
      period: `DE-West (380 gCO2/kWh) + SE-Central (28 gCO2/kWh) · ${policyLabel} · ${ctxLabel} ctx`,
      finding: `${policyLabel}: spillover ${eurVal(plan.spilloverEurPerH)}/h (saves ${eurVal(plan.savingsEurPerH)}/h vs Pin DE-West), batch Scope-2 ${fmt(plan.batchCarbonKgPerH, 1)} kgCO2/h (${fmt(plan.carbonReductionPct, 1)}% cut), interactive TTFT ${plan.interactiveTtftMs} ms (${plan.sloBreached ? 'SLO breach' : 'within 350 ms SLO'}). POD-SE04 stays Unknown.`,
      svg: hbars(knownPods.map(p => ({
        label: `${p.podId} (${p.regionId})`,
        value: p.scope2KgPerH,
        mark: 60,
        cls: p.scope2KgPerH > 60 ? 'bar-c' : 'bar-a',
        text: `${fmt(p.scope2KgPerH, 1)} kg/h`,
      })), `Scope-2 kgCO2/h by active GPU pod (${policyLabel})`),
      head: ['Pod', 'Region', 'KV-cache', 'SM compute', 'Facility kW', 'Scope-2 / h', 'State'],
      rows: plan.pods.map(p => [
        p.podId, p.regionId,
        p.kvCachePct === null ? 'Unknown' : `${p.kvCachePct}%`,
        p.smComputePct === null ? 'Unknown' : `${p.smComputePct}%`,
        p.effectivePowerKw === null ? 'Unknown' : `${p.effectivePowerKw} kW`,
        p.scope2KgPerH === null ? 'Unknown' : `${fmt(p.scope2KgPerH, 1)} kg`,
        p.status,
      ]),
    };
  },
}, {
  name: 'KV-Cache & PDU Audit',
  ask: 'Which pods hit the 80 GB HBM KV-cache roof while SM compute stays moderate, and which rack meter is silent?',
  controls: [{ label: 'Routing policy', options: ['Pin All DE-West', 'Shift Batch SE-Central', 'Force All SE'] }],
  run: (d, [policyLabel]) => {
    const batchRouting = policyLabel.startsWith('Shift') ? 'shift-se' : policyLabel.startsWith('Pin') ? 'pin-de' : 'force-se';
    const plan = evaluateFinopsPlan({ batchRouting });
    return {
      period: `${plan.pods.length} liquid-cooled H100 pods · ${policyLabel} · 90 s PDU staleness guard`,
      finding: `Under ${policyLabel}, ${plan.pods.filter(p => (p.kvCachePct ?? 0) >= 88).length} pod(s) approach the 80 GB HBM KV-cache roof while POD-DE01 SM compute stays at ${plan.pods[0].smComputePct}%. PDU-SE04 is silent, keeping POD-SE04 Unknown.`,
      svg: tiles(plan.pods.map(p => ({
        title: `${p.podId} · ${p.regionId}`,
        lines: p.status === 'Unknown'
          ? [`${p.sensorId ?? 'PDU-SE04'} silent (> 90 s)`, 'KV-cache & kW: Unknown', 'Never counted as 0 kW']
          : [`KV ${p.kvCachePct}% (${p.usedHbmGb}/80 GB) · SM ${p.smComputePct}%`, `IT ${p.effectivePowerKw} kW · PUE ${p.pue}`, `${fmt(p.scope2KgPerH, 1)} kgCO2/h`],
        unknown: p.status === 'Unknown',
        bar: p.kvCachePct,
        cls: p.status !== 'Unknown' && p.kvCachePct >= 90 ? 'warn' : '',
      })), `HBM KV-cache watermark & PDU status`, 2),
      head: ['Pod', 'Tier', 'KV-cache', 'SM compute', 'Facility kW', 'Status'],
      rows: plan.pods.map(p => [
        p.podId, p.tier,
        p.kvCachePct === null ? 'Unknown' : `${p.kvCachePct}% (${p.usedHbmGb} GB)`,
        p.smComputePct === null ? 'Unknown' : `${p.smComputePct}%`,
        p.effectivePowerKw === null ? 'Unknown' : `${p.effectivePowerKw} kW`,
        p.status,
      ]),
    };
  },
});

// Control options may depend on the model (categories, books, recent months).
// Controls marked local exist only on models that carry local sample revisions.
export const controlsFor = (id, view, model) => pages[id][view].controls.filter(control => !control.local || model.accounts).map(control => ({
  ...control, picker: control.picker && !!model.ledger, options: typeof control.options === 'function' ? control.options(model) : control.options,
}));
