import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const pyPath = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'fabric', 'generators');

function runPython() {
  const code = `import runpy
result = runpy.run_path('executive.py')
data = result['generate']()
import json
print(json.dumps(data, sort_keys=True))`;
  const proc = spawnSync('python', ['-B', '-c', code], {
    cwd: pyPath,
    timeout: 5000,
    maxBuffer: 10 * 1024 * 1024,
    encoding: 'utf8',
  });
  assert.equal(proc.status, 0, `Python error: ${proc.stderr}`);
  return JSON.parse(proc.stdout);
}

test('ledger: structure, repeatability and data integrity', () => {
  const data = runPython();
  assert.ok(data.units && data.accounts && data.periods && data.balances && data.payment_volume);
  assert.equal(data.units.length, 16);
  assert.equal(data.accounts.length, 36);
  assert.equal(data.periods.length, 24);
  assert.equal(data.periods[23].month, '2026-12');
  assert.equal(data.periods[23].closed, false);

  const balanceKeys = new Set();
  for (const b of data.balances) {
    const key = `${b.month}|${b.unit_id}|${b.account_id}|${b.scenario}`;
    assert.ok(!balanceKeys.has(key));
    balanceKeys.add(key);
  }

  const pvKeys = new Set();
  const periodMonths = new Set(data.periods.map(p => p.month));
  for (const pv of data.payment_volume) {
    const key = `${pv.month}|${pv.unit_id}|${pv.scenario}`;
    assert.ok(!pvKeys.has(key));
    pvKeys.add(key);
    assert.ok(periodMonths.has(pv.month));
  }
});

test('ledger: repeatable and latest closed month variance', () => {
  const data1 = runPython();
  const data2 = runPython();
  assert.equal(JSON.stringify(data1), JSON.stringify(data2));

  const latestClosed = '2026-11';
  let actualIncome = 0, planIncome = 0;
  for (const b of data1.balances) {
    if (b.month === latestClosed && data1.accounts.find(a => a.account_id === b.account_id)?.family === 'Income') {
      if (b.scenario === 'Actual') actualIncome += b.amount_cents;
      else planIncome += b.amount_cents;
    }
  }
  assert.ok(actualIncome > planIncome);

  let northActualCosts = 0, northPlanCosts = 0;
  for (const b of data1.balances) {
    if (b.month === latestClosed) {
      const unit = data1.units.find(u => u.unit_id === b.unit_id);
      const acc = data1.accounts.find(a => a.account_id === b.account_id);
      if (unit?.region === 'North' && acc?.family === 'Costs') {
        if (b.scenario === 'Actual') northActualCosts += b.amount_cents;
        else northPlanCosts += b.amount_cents;
      }
    }
  }
  assert.ok(northActualCosts < northPlanCosts);
});

const ledger = runPython();
const { units, accounts, periods, balances, payment_volume: volumes } = ledger;
const periodByMonth = new Map(periods.map(p => [p.month, p]));
const unitById = new Map(units.map(u => [u.unit_id, u]));
const familyById = new Map(accounts.map(a => [a.account_id, a.family]));
const key = (...parts) => JSON.stringify(parts);

test('ledger: complete calendar and unique dimension keys', () => {
  assert.equal(unitById.size, 16);
  assert.equal(familyById.size, 36);
  for (const id of [...unitById.keys(), ...familyById.keys()]) assert.match(id, /\S/);
  assert.equal(new Set(units.map(u => u.region)).size, 4);
  assert.equal(new Set(units.map(u => u.channel)).size, 4);
  assert.equal(new Set(units.map(u => key(u.region, u.channel))).size, 16);
  for (const u of units) {
    assert.match(u.region, /\S/);
    assert.match(u.channel, /\S/);
  }
  for (let i = 0; i < 24; i++) {
    const month = `${2025 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`;
    assert.equal(periodByMonth.get(month)?.closed, i !== 23, month);
  }
});

test('ledger: full plan and closed actual grids, valid references and consistent versions', () => {
  const versions = new Map();
  for (const rows of [volumes, balances]) {
    const isBalance = rows === balances;
    const seen = new Set();
    for (const row of rows) {
      const { month, unit_id, account_id, scenario, version } = row;
      assert.ok(periodByMonth.has(month) && unitById.has(unit_id));
      if (isBalance) assert.ok(familyById.has(account_id));
      else assert.ok(!('account_id' in row));
      assert.ok(['Actual', 'Plan'].includes(scenario));
      assert.match(version, /\S/);
      if (scenario === 'Plan') assert.equal(version, periodByMonth.get(month).budget_version);
      const edition = key(month, scenario);
      if (!versions.has(edition)) versions.set(edition, version);
      assert.equal(version, versions.get(edition), edition);
      const grain = key(month, unit_id, account_id, scenario);
      assert.ok(!seen.has(grain), `Duplicate ${grain}`);
      seen.add(grain);
    }
    for (const { month, closed } of periods) {
      for (const unitId of unitById.keys()) {
        for (const accountId of isBalance ? familyById.keys() : [undefined]) {
          for (const scenario of closed ? ['Plan', 'Actual'] : ['Plan']) {
            const grain = key(month, unitId, accountId, scenario);
            assert.ok(seen.has(grain), `Missing ${grain}`);
          }
        }
      }
    }
  }
});

test('ledger: one frozen approved budget per calendar year', () => {
  const budgets = new Map();
  for (const { month, budget_version } of periods) {
    const year = month.slice(0, 4);
    assert.match(budget_version, /\S/);
    if (!budgets.has(year)) budgets.set(year, budget_version);
    assert.equal(budget_version, budgets.get(year), month);
  }
});

function instant(value, label) {
  assert.match(value, /T\d\d:\d\d.*(?:Z|[+-]\d\d:\d\d)$/, label);
  const time = Date.parse(value);
  assert.ok(Number.isFinite(time), label);
  return time;
}

test('ledger: only closed months carry a close instant', () => {
  for (const p of periods) {
    if (p.closed) instant(p.closed_at, p.month);
    else assert.equal(p.closed_at, null);
  }
});

test('ledger: every posting is timestamped and precedes or matches close', () => {
  for (const b of balances) {
    const posted = instant(b.posted_at, b.source_ref);
    const period = periodByMonth.get(b.month);
    if (period.closed) assert.ok(posted <= instant(period.closed_at, b.month), b.source_ref);
  }
});

test('ledger: unique source line for each balance', () => {
  const sources = new Set();
  for (const { source_ref } of balances) {
    assert.match(source_ref, /\S/);
    assert.ok(!sources.has(source_ref), `Duplicate source ${source_ref}`);
    sources.add(source_ref);
  }
});

test('ledger: signed integer cents and positive processed values', () => {
  const positive = ['Income', 'Fees'];
  const negative = ['Rebates', 'Payroll', 'Operating', 'Costs'];
  assert.deepEqual(new Set(familyById.values()), new Set([...positive, ...negative]));
  for (const { amount_cents, account_id, source_ref } of balances) {
    assert.ok(Number.isSafeInteger(amount_cents), source_ref);
    assert.ok(positive.includes(familyById.get(account_id)) ? amount_cents >= 0 : amount_cents <= 0, source_ref);
  }
  for (const { processed_cents } of volumes) {
    assert.ok(Number.isSafeInteger(processed_cents) && processed_cents > 0);
  }
});

function totals(scenario, region) {
  const matches = row => row.month === '2026-11' && row.scenario === scenario &&
    (region === undefined || unitById.get(row.unit_id).region === region);
  let fees = 0n, costs = 0n, processed = 0n;
  for (const row of balances.filter(matches)) {
    const family = familyById.get(row.account_id);
    if (['Fees', 'Rebates'].includes(family)) fees += BigInt(row.amount_cents);
    if (['Payroll', 'Operating', 'Costs'].includes(family)) costs += BigInt(row.amount_cents);
  }
  for (const row of volumes.filter(matches)) processed += BigInt(row.processed_cents);
  return { fees, costs, processed };
}

test('ledger: latest closed actual processed value exceeds plan', () => {
  assert.ok(totals('Actual').processed > totals('Plan').processed);
});

test('ledger: latest closed blended net fee yield is below plan', () => {
  const actual = totals('Actual'), plan = totals('Plan');
  assert.ok(actual.fees * plan.processed < plan.fees * actual.processed);
});

test('ledger: one region loses more on costs than it gains in net fees', () => {
  const regions = new Set(units.map(u => u.region));
  assert.ok([...regions].some(region => {
    const actual = totals('Actual', region), plan = totals('Plan', region);
    const gain = actual.fees - plan.fees;
    return gain > 0n && gain + actual.costs - plan.costs < 0n;
  }));
});

test('ledger: one unexpected posting explains the November contribution shortfall', () => {
  const charge = accounts.find(a => a.label === 'One-off Service Charge');
  assert.ok(charge);
  const postings = balances.filter(b => b.account_id === charge.account_id && b.amount_cents !== 0);
  assert.equal(postings.length, 1);
  const [posting] = postings;
  assert.equal(posting.month, '2026-11');
  assert.equal(posting.scenario, 'Actual');
  assert.equal(unitById.get(posting.unit_id).region, 'North');
  const contribution = scenario => balances
    .filter(b => b.month === posting.month && b.scenario === scenario)
    .reduce((sum, b) => sum + b.amount_cents, 0);
  const actual = contribution('Actual'), plan = contribution('Plan');
  assert.ok(0 < actual && actual < plan && actual - posting.amount_cents > plan);
  assert.ok(totals('Actual').fees > totals('Plan').fees);
  assert.ok(instant(ledger.run.generated_at, 'run') >= instant(periodByMonth.get(posting.month).closed_at, 'close'));
});
