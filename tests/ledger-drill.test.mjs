import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as finance from '../src/finance-read.mjs';

// Fixture oracle: 16 units x 6 Income accounts = 96 rows for 2026-11.
// Unit n sits in REGIONS[floor((n-1)/4)] x CHANNELS[(n-1)%4]. This mapping is a fixture choice.
// Gap rule: gap = ((unit + account) mod 5 - 1) * 50, so gaps are negative, zero and positive.
const MONTH = '2026-11';
const RUN = 'a1b2c3d4e5f60718';
const BUDGET = 'FY2026-Budget-v1';
const ROW_LIMIT = 97;
const REGIONS = ['North', 'South', 'East', 'West'];
const CHANNELS = ['Retail', 'Corporate', 'Online', 'Partner'];
// Bracketed aliases follow the live Power BI convention used by finance-read.test.mjs.
const COLUMNS = [
  '[Month]', '[Run]', '[Family]', '[Unit]', '[Region]', '[Channel]', '[Account]',
  '[Label]', '[Actual]', '[Plan]', '[ActualRef]', '[PlanRef]', '[Budget]',
];
const STEP = { family: 'Income', actualCents: 1044960, planCents: 1040160, gapCents: 4800 };

const pad = n => String(n).padStart(2, '0');

function records(run = RUN) {
  const out = [];
  for (let u = 1; u <= 16; u++) {
    for (let a = 1; a <= 6; a++) {
      const unit = `U${pad(u)}`;
      const account = `ACC${pad(a)}`;
      const actualCents = 10000 + 100 * u + 10 * a;
      const gapCents = ((u + a) % 5 - 1) * 50;
      out.push({
        unit,
        region: REGIONS[Math.floor((u - 1) / 4)],
        channel: CHANNELS[(u - 1) % 4],
        account,
        label: `Income account ${pad(a)}`,
        actualCents,
        planCents: actualCents - gapCents,
        gapCents,
        actualRef: `actual-${MONTH}-${unit}-${account}`,
        planRef: `plan-${MONTH}-${unit}-${account}`,
        budget: BUDGET,
      });
    }
  }
  return out.map(r => ({ ...r, run }));
}

const toRow = r => [MONTH, r.run, STEP.family, r.unit, r.region, r.channel, r.account, r.label,
  r.actualCents, r.planCents, r.actualRef, r.planRef, r.budget];
const CANON = records().map(toRow);
const byCell = (a, b) => (`${a.unit}|${a.account}` < `${b.unit}|${b.account}` ? -1 : 1);
const sorted = rows => [...rows].sort(byCell);
const EXPECTED = sorted(records().map(({ run, ...r }) => r));

function success(rows, columns = COLUMNS) {
  return {
    status: 'success',
    table: { columns: columns.map(name => ({ name })), rows: rows.map(r => (Array.isArray(r) ? [...r] : r)) },
    requestId: 'req-drill-1',
  };
}

function withCell(rows, index, name, value) {
  const copy = rows.map(r => [...r]);
  copy[index][COLUMNS.indexOf(name)] = value;
  return copy;
}

function fakeConnector(response) {
  const calls = [];
  return {
    calls,
    async executeQuery(input) {
      calls.push(input);
      return response;
    },
  };
}

function throwingConnector(thrown) {
  const calls = [];
  return {
    calls,
    async executeQuery(input) {
      calls.push(input);
      throw thrown;
    },
  };
}

// The export check runs synchronously, so a missing export fails the test rather than
// counting as a rejection. The call itself is async so producer throws become rejections.
// Defaults apply only to omitted arguments; an explicit undefined reaches the producer unchanged.
function call(connector, ...args) {
  assert.equal(typeof finance.readFamilyLedger, 'function', 'src/finance-read.mjs must export readFamilyLedger');
  const month = args.length > 0 ? args[0] : MONTH;
  const runId = args.length > 1 ? args[1] : RUN;
  const step = args.length > 2 ? args[2] : STEP;
  return (async () => finance.readFamilyLedger(connector, month, runId, step))();
}

// Any failure must reject with a producer Error (not an AssertionError) and must not expose backend text.
async function assertRejectsCleanly(promise, forbidden = []) {
  await assert.rejects(promise, err => {
    assert.ok(err instanceof Error, 'failure must reject with an Error');
    assert.notEqual(err.name, 'AssertionError', 'the producer, not the test harness, must reject');
    const text = `${err.name} ${err.message} ${err.code ?? ''}`;
    for (const token of forbidden) assert.ok(!text.includes(token), `error exposed backend text: ${token}`);
    return true;
  });
}

test('readFamilyLedger returns the 96 signed Income cells that the step reconciles', async () => {
  const connector = fakeConnector(success(CANON));
  const out = await call(connector);

  assert.equal(connector.calls.length, 1);
  assert.equal(out.length, 96);
  assert.deepEqual(sorted(out), EXPECTED);
  assert.equal(new Set(out.map(r => `${r.region}/${r.channel}`)).size, 16);
  // Hand-checked against the gap rule, not recomputed by the fixture loop.
  assert.deepEqual(out.find(r => r.unit === 'U01' && r.account === 'ACC01'), {
    unit: 'U01', region: 'North', channel: 'Retail', account: 'ACC01', label: 'Income account 01',
    actualCents: 10110, planCents: 10060, gapCents: 50,
    actualRef: 'actual-2026-11-U01-ACC01', planRef: 'plan-2026-11-U01-ACC01', budget: BUDGET,
  });
  assert.deepEqual(out.find(r => r.unit === 'U01' && r.account === 'ACC04'), {
    unit: 'U01', region: 'North', channel: 'Retail', account: 'ACC04', label: 'Income account 04',
    actualCents: 10140, planCents: 10190, gapCents: -50,
    actualRef: 'actual-2026-11-U01-ACC04', planRef: 'plan-2026-11-U01-ACC04', budget: BUDGET,
  });
  assert.deepEqual(out.find(r => r.unit === 'U16' && r.account === 'ACC06'), {
    unit: 'U16', region: 'West', channel: 'Partner', account: 'ACC06', label: 'Income account 06',
    actualCents: 11660, planCents: 11610, gapCents: 50,
    actualRef: 'actual-2026-11-U16-ACC06', planRef: 'plan-2026-11-U16-ACC06', budget: BUDGET,
  });
});

test('signed cents reconcile: row gap is actual minus plan and column sums equal the step', async () => {
  const out = await call(fakeConnector(success(CANON)));
  const sum = key => out.reduce((total, r) => total + r[key], 0);

  assert.equal(sum('actualCents'), STEP.actualCents);
  assert.equal(sum('planCents'), STEP.planCents);
  assert.equal(sum('gapCents'), STEP.gapCents);
  for (const r of out) assert.equal(r.gapCents, r.actualCents - r.planCents, `${r.unit}/${r.account}`);
  assert.ok(out.some(r => r.gapCents < 0), 'fixture must include a negative gap');
  assert.ok(out.some(r => r.gapCents === 0), 'fixture must include a zero gap');
  assert.ok(out.some(r => r.gapCents > 0), 'fixture must include a positive gap');
});

test('columns match by name and rows match in any order', async () => {
  const order = [...COLUMNS.keys()].reverse();
  const columns = order.map(i => COLUMNS[i]);
  const rows = CANON.map(row => order.map(i => row[i])).reverse();
  const out = await call(fakeConnector(success(rows, columns)));
  assert.deepEqual(sorted(out), EXPECTED);
});

test('one connector call with a 97-row limit and a month-scoped query', async () => {
  const connector = fakeConnector(success(CANON));
  await call(connector);
  assert.equal(connector.calls.length, 1);
  assert.equal(connector.calls[0].resultSetRowCountLimit, ROW_LIMIT);
  assert.match(connector.calls[0].query, /2026-11/);
});

test('rejects an unknown month or family before any connector call', async () => {
  const badMonths = [
    '2024-12', '2027-01', '2026-13', '2026-1', '2026/11', 'Nov-2026', '2026-11 ', ' 2026-11',
    '2026-11"); DROP', '', null, undefined, 202611,
  ];
  const badFamilies = ['Treasury', 'income', ' Income', 'Income ', '', null, undefined];
  for (const month of badMonths) {
    const connector = fakeConnector(success(CANON));
    await assertRejectsCleanly(call(connector, month));
    assert.equal(connector.calls.length, 0, `month ${String(month)} must not dispatch`);
  }
  for (const family of badFamilies) {
    const connector = fakeConnector(success(CANON));
    await assertRejectsCleanly(call(connector, MONTH, RUN, { ...STEP, family }));
    assert.equal(connector.calls.length, 0, `family ${String(family)} must not dispatch`);
  }
});

test('rejects a stale or mixed run id and a malformed requested run id', async () => {
  const stale = records('0123456789abcdef').map(toRow);
  const mixed = withCell(CANON, 40, '[Run]', '0123456789abcdef');
  for (const rows of [stale, mixed]) {
    await assertRejectsCleanly(call(fakeConnector(success(rows))));
  }
  for (const runId of ['A1B2C3D4E5F60718', 'a1b2c3d4e5f6071', 'g1b2c3d4e5f60718', '']) {
    await assertRejectsCleanly(call(fakeConnector(success(CANON)), MONTH, runId));
  }
});

test('rejects empty, short, over-limit and huge row counts', async () => {
  const cases = [
    success([]),
    success(CANON.slice(0, 95)),
    success([...CANON, CANON[0]]),
    success(Array.from({ length: 10000 }, (_, i) => CANON[i % 96])),
  ];
  for (const response of cases) {
    await assertRejectsCleanly(call(fakeConnector(response)));
  }
});

test('rejects duplicate, short and non-array rows', async () => {
  const duplicate = CANON.map((row, i) => (i === 1 ? CANON[0] : row));
  const short = CANON.map((row, i) => (i === 5 ? row.slice(0, 12) : row));
  const nonArray = CANON.map((row, i) => (i === 5 ? { 0: MONTH } : row));
  for (const rows of [duplicate, short, nonArray]) {
    await assertRejectsCleanly(call(fakeConnector(success(rows))));
  }
});

test('rejects swapped actual and plan references', async () => {
  const swapped = withCell(withCell(CANON, 7, '[ActualRef]', CANON[7][11]), 7, '[PlanRef]', CANON[7][10]);
  await assertRejectsCleanly(call(fakeConnector(success(swapped))));
});

test('rejects bad step totals, including a step whose gap is not actual minus plan', async () => {
  const steps = [
    { ...STEP, actualCents: STEP.actualCents + 1 },
    { ...STEP, planCents: STEP.planCents - 1 },
    { ...STEP, gapCents: STEP.gapCents + 1 },
    { ...STEP, gapCents: NaN },
  ];
  for (const step of steps) {
    await assertRejectsCleanly(call(fakeConnector(success(CANON)), MONTH, RUN, step));
  }
});

test('rejects non-integer, non-finite or unsafe cents in any row', async () => {
  const bad = [1.5, Number.NaN, Number.POSITIVE_INFINITY, '10110', 2 ** 53, -(2 ** 53), null];
  for (const value of bad) {
    await assertRejectsCleanly(call(fakeConnector(success(withCell(CANON, 3, '[Actual]', value)))));
    await assertRejectsCleanly(call(fakeConnector(success(withCell(CANON, 3, '[Plan]', value)))));
  }
});

test('rejects a row whose month, family or budget disagrees with the request', async () => {
  const rows = [
    withCell(CANON, 2, '[Month]', '2026-10'),
    withCell(CANON, 2, '[Family]', 'Fees'),
    withCell(CANON, 2, '[Budget]', 'FY2026-Budget-v2'),
  ];
  for (const bad of rows) {
    await assertRejectsCleanly(call(fakeConnector(success(bad))));
  }
});

test('rejects denied backend errors and thrown connector failures without leaking details', async () => {
  const denied = {
    status: 'error',
    error: {
      category: 'api',
      code: 'DatasetExecuteQueriesError',
      message: 'Forbidden for tenant 9f8e',
      details: '{"token":"eyJhbGciSECRET"}',
    },
    requestId: 'req-9',
  };
  const forbiddenDenied = ['9f8e', 'SECRET', 'DatasetExecuteQueriesError', 'req-9', 'internal-sql-07'];
  await assertRejectsCleanly(call(fakeConnector(denied)), forbiddenDenied);
  await assertRejectsCleanly(
    call(throwingConnector(new Error('socket hang up tenant=9f8e token=SECRETTOKEN'))),
    ['SECRETTOKEN', '9f8e', 'socket hang up'],
  );
});

// Approved budget for 2026 is FY2026-Budget-v1 (fabric/generators/executive.py). The producer
// currently accepts any non-empty budget that is consistent across rows, so this must fail.
test('rejects a consistent budget that is not the approved FY2026-Budget-v1', async () => {
  const budgetIndex = COLUMNS.indexOf('[Budget]');
  assert.equal(CANON[0][budgetIndex], BUDGET, 'fixture must seed FY2026-Budget-v1');
  const wrong = CANON.map(row => row.map((value, i) => (i === budgetIndex ? 'FY2026-Budget-v2' : value)));
  assert.ok(wrong.every(row => row[budgetIndex] === 'FY2026-Budget-v2'), 'every row must agree on the wrong budget');
  await assertRejectsCleanly(call(fakeConnector(success(wrong))));
});

// Account(accountId) owns its display name, so one account cannot carry different labels across units.
test('rejects one account label that differs from the same account in other units', async () => {
  const labelIndex = COLUMNS.indexOf('[Label]');
  const unitIndex = COLUMNS.indexOf('[Unit]');
  const accountIndex = COLUMNS.indexOf('[Account]');
  const target = 6;
  assert.equal(CANON[target][unitIndex], 'U02', 'fixture target must be unit U02');
  assert.equal(CANON[target][accountIndex], 'ACC01', 'fixture target must be account ACC01');
  assert.equal(CANON[0][labelIndex], CANON[target][labelIndex], 'fixture must start with one label per account');
  const rows = withCell(CANON, target, '[Label]', 'Income account 99');
  await assertRejectsCleanly(call(fakeConnector(success(rows))));
});

// Labels are external text, so the producer must cap their length before accepting them.
test('rejects a label longer than 128 characters', async () => {
  const longLabel = `Income account 01 ${'x'.repeat(111)}`;
  assert.equal(longLabel.length, 129, 'fixture label must be 129 characters');
  const labelIndex = COLUMNS.indexOf('[Label]');
  const accountIndex = COLUMNS.indexOf('[Account]');
  // Apply to every ACC01 row so the label is consistent and only its length is wrong.
  const rows = CANON.map(row => row.map((value, i) => (i === labelIndex && row[accountIndex] === 'ACC01' ? longLabel : value)));
  assert.ok(rows.filter(row => row[accountIndex] === 'ACC01').every(row => row[labelIndex] === longLabel));
  await assertRejectsCleanly(call(fakeConnector(success(rows))));
});
