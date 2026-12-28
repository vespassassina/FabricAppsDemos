// Local preview only. Builds the same model shape the Fabric reader returns from the packaged sample
// scenarios and a deterministic history that mirrors fabric/generators/history-data.mjs. It is never
// shipped in the Fabric package: production reads its models and has no sample fallback.
import samples from './sample-data.mjs';
import { history, periodLabels } from './history-schema.mjs';
import { decisionSample } from './decision-sample.mjs';

const SOURCE = 'Local sample, not Fabric data';

function historyRows(id) {
  const [, , , , periods, categories, base, target, lowerIsBetter] = history[id];
  return periodLabels(id).flatMap((period, p) => categories.map((category, c) => {
    const trend = id === '07' ? 0.03 * p / periods : (lowerIsBetter ? -1 : 1) * 0.08 * p / periods;
    const season = Math.sin(2 * Math.PI * p / 12 + c) * (id === '07' ? 0.01 : 0.05);
    const offset = (c - (categories.length - 1) / 2) * (id === '07' ? 0.01 : 0.04);
    const adjust = 1 + ((p + c) % 3 - 1) * (id === '07' ? 0.01 : 0.02);
    const value = Math.max(0, Math.round(base * (1 + trend + season + offset)));
    return { period, category, value: id === '07' ? Math.min(9900, value) : value, target: Math.round(target * adjust) };
  }));
}

const FAMILIES = [['Income', 9000000], ['Fees', 4200000], ['Rebates', -1500000], ['Payroll', -3800000], ['Operating', -2600000], ['Costs', -3100000]];
const REGIONS = ['North', 'South', 'East', 'West'];

// Deterministic close: every family and region gets a small signed gap that changes by month.
function sampleClose(month, withCells) {
  const m = Number(month.slice(5)) + Number(month.slice(2, 4));
  const cells = FAMILIES.flatMap(([family, base], f) => REGIONS.map((region, r) => {
    const planCents = Math.round(base / 4 * (1 + r * 0.05));
    const actualCents = Math.round(planCents * (1 + (((m * 7 + f * 5 + r * 3) % 11) - 5) / 100));
    return { family, region, planCents, actualCents, gapCents: actualCents - planCents };
  }));
  const steps = FAMILIES.map(([family], i) => {
    const own = cells.filter(c => c.family === family);
    const total = key => own.reduce((a, c) => a + c[key], 0);
    return { family, actualCents: total('actualCents'), planCents: total('planCents'), gapCents: total('gapCents'), order: i };
  });
  const total = key => steps.reduce((a, s) => a + s[key], 0);
  const close = { month, runId: 'local-sample', actualCents: total('actualCents'), planCents: total('planCents'), gapCents: total('gapCents'), steps };
  return withCells ? { close, cells } : { close };
}

// Local-only Detail trail. Each family is split into two accounts; the first takes a fixed share, truncated
// toward zero, and the second takes the residual cents so every signed total reconciles exactly.
const VERSIONS = ['Original', 'Approved'];
const ACCOUNTS = {
  Income: [['4010', 'Product revenue'], ['4020', 'Service revenue']],
  Fees: [['4210', 'Subscription fees'], ['4220', 'Transaction fees']],
  Rebates: [['4510', 'Volume rebates'], ['4520', 'Promotional rebates']],
  Payroll: [['6010', 'Salaries and wages'], ['6020', 'Employer contributions']],
  Operating: [['6410', 'Facilities and utilities'], ['6420', 'Software and licences']],
  Costs: [['5010', 'Cost of goods sold'], ['5020', 'Freight and logistics']],
};
// Original is an archived synthetic comparison: each family plan as a percentage of the approved plan.
const ARCHIVE_PERCENT = { Income: 96, Fees: 97, Rebates: 104, Payroll: 98, Operating: 103, Costs: 95 };
const FIRST_SHARE = 58;
const split = cents => { const first = Math.trunc(cents * FIRST_SHARE / 100); return [first, cents - first]; };

function sampleAccounts(month, version) {
  if (!VERSIONS.includes(version)) throw new Error(`Unknown budget version: ${version}`);
  const base = sampleClose(month, false).close;
  const steps = base.steps.map(s => {
    const planCents = version === 'Original' ? Math.trunc(s.planCents * ARCHIVE_PERCENT[s.family] / 100) : s.planCents;
    return { ...s, planCents, gapCents: s.actualCents - planCents };
  });
  const total = key => steps.reduce((a, s) => a + s[key], 0);
  const close = { ...base, planCents: total('planCents'), gapCents: total('gapCents'), steps };
  const accounts = steps.flatMap(s => {
    const plan = split(s.planCents), actual = split(s.actualCents);
    return ACCOUNTS[s.family].map(([code, name], i) => ({ code, name, family: s.family, planCents: plan[i], actualCents: actual[i], gapCents: actual[i] - plan[i] }));
  });
  return { close, accounts };
}

// Local-only expanded Executive ledger (D42): 24 closed months, 16 region x channel units and 36 accounts.
// Every month is anchored to the D41 region x family close above, then split into channels and accounts
// with largest-remainder cents, so each level reconciles exactly. Processed volume is its own fact per
// unit and month; net fee yield (Fees plus Rebates over volume) is derived, never stored per account.
const CHANNELS = ['Retail', 'Corporate', 'Online', 'Partner'];
const LOWER_YIELD = ['Online', 'Partner'];
const PERIODS = ['Year to date', 'Month'];
const monthsBetween = (from, to) => {
  const out = [];
  for (let y = Number(from.slice(0, 4)), m = Number(from.slice(5)); `${y}-${String(m).padStart(2, '0')}` <= to; m++) {
    if (m > 12) { y++; m = 1; }
    out.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  return out;
};
const CLOSED_MONTHS = monthsBetween('2024-12', '2026-11');
const monthIndex = month => (Number(month.slice(0, 4)) - 2024) * 12 + Number(month.slice(5)) - 1;
const D41_START = monthIndex('2026-06');
// [code, name, weight %]. Operating's last account is the one-off service charge: zero except East Partner, 2026-11.
const LEDGER_ACCOUNTS = {
  Income: [['4010', 'Product revenue', 30], ['4020', 'Service revenue', 24], ['4030', 'Licence income', 16], ['4040', 'Interest income', 12], ['4050', 'Advisory income', 10], ['4060', 'Other income', 8]],
  Fees: [['4210', 'Subscription fees', 28], ['4220', 'Transaction fees', 26], ['4230', 'Card scheme fees', 16], ['4240', 'Settlement fees', 12], ['4250', 'FX fees', 10], ['4260', 'Account fees', 8]],
  Rebates: [['4510', 'Volume rebates', 30], ['4520', 'Promotional rebates', 22], ['4530', 'Partner rebates', 16], ['4540', 'Scheme rebates', 12], ['4550', 'Loyalty rebates', 12], ['4560', 'Other rebates', 8]],
  Payroll: [['6010', 'Salaries and wages', 40], ['6020', 'Employer contributions', 20], ['6030', 'Bonuses', 12], ['6040', 'Contractors', 12], ['6050', 'Training', 6], ['6060', 'Benefits', 10]],
  Operating: [['6410', 'Facilities and utilities', 30], ['6420', 'Software and licences', 24], ['6430', 'Travel', 14], ['6440', 'Professional fees', 18], ['6450', 'Marketing', 14], ['6490', 'One-off service charge', 0]],
  Costs: [['5010', 'Cost of goods sold', 34], ['5020', 'Freight and logistics', 22], ['5030', 'Payment processing', 16], ['5040', 'Fraud losses', 8], ['5050', 'Chargeback costs', 8], ['5060', 'Bank charges', 12]],
};
const ONE_OFF = { month: '2026-11', region: 'East', channel: 'Partner', family: 'Operating', code: '6490', cents: -35750 };
const CHANNEL_SHARE = { Retail: 0.38, Corporate: 0.32, Online: 0.17, Partner: 0.13 };
const NET_SHARE = { Retail: 36, Corporate: 32, Online: 18, Partner: 14 };
const FEE_BPS10 = { Retail: 340, Corporate: 300, Online: 190, Partner: 160 };
const REBATE_BPS10 = { Retail: 60, Corporate: 80, Online: 50, Partner: 50 };
const REGION_VOLUME_CENTS = 250000000;

// Deterministic noise in [0, 1) so every build and reader sees the same synthetic history.
function noise(...parts) {
  let h = 2166136261;
  for (const c of parts.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}
const jitter = (spread, ...key) => 1 + (noise(...key) - 0.5) * 2 * spread;

// Largest-remainder split of a signed integer by integer weights; the parts always sum to the total.
function allocate(total, weights) {
  const sign = total < 0 ? -1 : 1, t = Math.abs(total), w = weights.reduce((a, b) => a + b, 0);
  if (!(w > 0)) throw new Error('Ledger split has no weight to allocate to');
  const parts = weights.map(x => Math.floor(t * x / w));
  let left = t - parts.reduce((a, b) => a + b, 0);
  weights.map((x, i) => [t * x % w, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left-- > 0) parts[i]++; });
  return parts.map(p => sign * p);
}

const closeCache = new Map();
// One month of cells: units[] with volumes and cells[code] = { plan, actual }. History from 2024-01 supports year to date.
function ledgerMonth(month) {
  if (closeCache.has(month)) return closeCache.get(month);
  const i = monthIndex(month);
  const growth = i >= D41_START ? 1 : 0.78 + 0.22 * i / D41_START;
  const season = i >= D41_START ? 1 : 1 + 0.04 * Math.sin(2 * Math.PI * (i % 12) / 12);
  const anchors = sampleClose(month, true).cells;
  const units = REGIONS.flatMap((region, r) => CHANNELS.map(channel => {
    const key = [month, region, channel];
    const planVolumeCents = Math.round(REGION_VOLUME_CENTS * (1 + r * 0.05) * CHANNEL_SHARE[channel] * growth *
      (1 + 0.05 * Math.sin(2 * Math.PI * (i % 12) / 12 + r)) * jitter(0.03, 'volume', ...key));
    // Mix shifts toward the lower-yield channels over time; November 2026 closes above plan volume.
    const level = month === '2026-11' ? 1.03 : 1 + (noise('level', month) - 0.4) * 0.06;
    const shift = LOWER_YIELD.includes(channel) ? (month === '2026-11' ? 0.06 : 0.02 + 0.05 * i / 34) : 0;
    const actualVolumeCents = Math.round(planVolumeCents * (level + shift) * jitter(0.01, 'actual', ...key));
    return { region, channel, planVolumeCents, actualVolumeCents, cells: {} };
  }));
  const oneOffHere = (region, family) => month === ONE_OFF.month && region === ONE_OFF.region && family === ONE_OFF.family;
  for (const region of REGIONS) for (const [family, accounts] of Object.entries(LEDGER_ACCOUNTS)) {
    const anchor = anchors.find(c => c.region === region && c.family === family);
    const own = units.filter(u => u.region === region);
    for (const side of ['plan', 'actual']) {
      let total = Math.round(anchor[`${side}Cents`] * (season * growth));
      const oneOff = side === 'actual' && oneOffHere(region, family) ? ONE_OFF.cents : 0;
      total -= oneOff;
      const weights = own.map(u => family === 'Fees' ? Math.round(u[`${side}VolumeCents`] / 1e4 * FEE_BPS10[u.channel] * jitter(0.05, 'fee', month, u.channel))
        : family === 'Rebates' ? Math.round(u[`${side}VolumeCents`] / 1e4 * REBATE_BPS10[u.channel])
          : Math.round(NET_SHARE[u.channel] * 100 * jitter(0.06, 'mix', month, region, family, side, u.channel)));
      const shares = allocate(total, weights);
      own.forEach((u, k) => {
        const parts = allocate(shares[k], accounts.map(([code, , w]) => Math.round(w * 100 * jitter(0.15, 'acct', month, region, u.channel, code, side))));
        accounts.forEach(([code], a) => {
          u.cells[code] ??= { plan: 0, actual: 0 };
          u.cells[code][side] = parts[a];
        });
        if (oneOff && u.channel === ONE_OFF.channel) u.cells[ONE_OFF.code].actual = oneOff;
      });
    }
  }
  // An incomplete or drifting close must never reach a reader: every region and family returns to its anchor.
  for (const a of anchors) {
    const mine = units.filter(u => u.region === a.region).flatMap(u => LEDGER_ACCOUNTS[a.family].map(([code]) => u.cells[code]));
    const sumOf = key => mine.reduce((x, c) => x + c[key], 0);
    const scale = season * growth;
    if (sumOf('plan') !== Math.round(a.planCents * scale) || sumOf('actual') !== Math.round(a.actualCents * scale)) {
      throw new Error(`Ledger close for ${month} is incomplete: ${a.region} ${a.family} does not reconcile`);
    }
  }
  closeCache.set(month, units);
  return units;
}

const yieldBps = (netCents, volumeCents) => volumeCents > 0 ? netCents * 10000 / volumeCents : null;
function ledger(month, region = 'All', channel = 'All', period = 'Month') {
  const bad = (field, value, allowed) => new Error(`Unknown ${field} ${JSON.stringify(value)}. Choose one of ${allowed.join(', ')}.`);
  if (!CLOSED_MONTHS.includes(month)) throw bad('month', month, ['a closed month from 2024-12 to 2026-11']);
  if (region !== 'All' && !REGIONS.includes(region)) throw bad('region', region, [...REGIONS, 'All']);
  if (channel !== 'All' && !CHANNELS.includes(channel)) throw bad('channel', channel, [...CHANNELS, 'All']);
  if (!PERIODS.includes(period)) throw bad('period', period, PERIODS);
  const months = period === 'Month' ? [month] : monthsBetween(`${month.slice(0, 4)}-01`, month);
  const unitMap = new Map(), accountMap = new Map();
  for (const m of months) for (const u of ledgerMonth(m)) {
    if ((region !== 'All' && u.region !== region) || (channel !== 'All' && u.channel !== channel)) continue;
    const mine = unitMap.get(`${u.region}/${u.channel}`) ?? unitMap.set(`${u.region}/${u.channel}`, {
      region: u.region, channel: u.channel, planCents: 0, actualCents: 0, planVolumeCents: 0, actualVolumeCents: 0, planNetCents: 0, actualNetCents: 0,
    }).get(`${u.region}/${u.channel}`);
    mine.planVolumeCents += u.planVolumeCents;
    mine.actualVolumeCents += u.actualVolumeCents;
    for (const [family, accounts] of Object.entries(LEDGER_ACCOUNTS)) for (const [code, name] of accounts) {
      const cell = u.cells[code];
      const acc = accountMap.get(code) ?? accountMap.set(code, { code, name, family, planCents: 0, actualCents: 0 }).get(code);
      acc.planCents += cell.plan;
      acc.actualCents += cell.actual;
      mine.planCents += cell.plan;
      mine.actualCents += cell.actual;
      if (family === 'Fees' || family === 'Rebates') { mine.planNetCents += cell.plan; mine.actualNetCents += cell.actual; }
    }
  }
  const finish = row => ({ ...row, gapCents: row.actualCents - row.planCents });
  const units = [...unitMap.values()].map(u => ({ ...finish(u),
    planYieldBps: yieldBps(u.planNetCents, u.planVolumeCents), actualYieldBps: yieldBps(u.actualNetCents, u.actualVolumeCents) }));
  const accounts = [...accountMap.values()].map(finish);
  const sumOf = (rows, key) => rows.reduce((a, r) => a + r[key], 0);
  const net = side => accounts.filter(a => a.family === 'Fees' || a.family === 'Rebates').reduce((a, r) => a + r[`${side}Cents`], 0);
  const planVolumeCents = sumOf(units, 'planVolumeCents'), actualVolumeCents = sumOf(units, 'actualVolumeCents');
  return {
    month, region, channel, period, months: months.length,
    planCents: sumOf(accounts, 'planCents'), actualCents: sumOf(accounts, 'actualCents'),
    gapCents: sumOf(accounts, 'actualCents') - sumOf(accounts, 'planCents'),
    planVolumeCents, actualVolumeCents,
    planYieldBps: yieldBps(net('plan'), planVolumeCents), actualYieldBps: yieldBps(net('actual'), actualVolumeCents),
    families: Object.keys(LEDGER_ACCOUNTS).map(family => finish({ family,
      planCents: sumOf(accounts.filter(a => a.family === family), 'planCents'), actualCents: sumOf(accounts.filter(a => a.family === family), 'actualCents') })),
    units, accounts,
  };
}

export async function localIndustry(id) {
  if (id === '01') {
    return {
      source: SOURCE, versions: VERSIONS, families: FAMILIES.map(([family]) => family),
      month: async (month, withCells) => sampleClose(month, withCells),
      accounts: sampleAccounts,
      ledger: async (month, region, channel, period) => ledger(month, region, channel, period),
      closedMonths: CLOSED_MONTHS, regions: REGIONS, channels: CHANNELS,
      depth: async () => decisionSample(id),
    };
  }
  const { fields, rows } = samples[id];
  return {
    source: SOURCE,
    rows: rows.map(row => Object.fromEntries(fields.map((f, i) => [f.name, row[i]]))),
    hist: history[id] ? historyRows(id) : null,
    depth: async () => decisionSample(id),
  };
}
