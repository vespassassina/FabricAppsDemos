import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFinanceClose } from '../src/finance-read.mjs';

const RUN = 'a1b2c3d4e5f60718';
// Logical field names used by the fixture. Live Power BI aliases are bracketed
// ([Run]); Account[family] is a table-qualified column and stays as written.
const LOGICAL_COLUMNS = ['Account[family]', 'Run', 'Closed', 'Actual', 'Plan', 'Gap', 'Order'];
function alias(name) {
  return name === 'Account[family]' ? name : `[${name}]`;
}
const COLUMNS = LOGICAL_COLUMNS.map(alias);

// Column order matches COLUMNS: family, run, closed, actual, plan, gap, order.
const ROWS = [
  ['Costs', RUN, true, 1000, 1200, -200, 3],
  ['Fees', RUN, true, 500, 450, 50, 1],
  ['Income', RUN, true, 9000, 8800, 200, 2],
  ['Operating', RUN, true, 300, 300, 0, 4],
  ['Payroll', RUN, true, 2500, 2600, -100, 5],
  ['Rebates', RUN, true, 75, 60, 15, 6],
];

const EXPECTED = {
  month: '2025-01',
  runId: RUN,
  actualCents: 13375,
  planCents: 13410,
  gapCents: -35,
  steps: [
    { family: 'Fees', actualCents: 500, planCents: 450, gapCents: 50, order: 1 },
    { family: 'Income', actualCents: 9000, planCents: 8800, gapCents: 200, order: 2 },
    { family: 'Costs', actualCents: 1000, planCents: 1200, gapCents: -200, order: 3 },
    { family: 'Operating', actualCents: 300, planCents: 300, gapCents: 0, order: 4 },
    { family: 'Payroll', actualCents: 2500, planCents: 2600, gapCents: -100, order: 5 },
    { family: 'Rebates', actualCents: 75, planCents: 60, gapCents: 15, order: 6 },
  ],
};

function success(rows, columns = COLUMNS) {
  return {
    status: 'success',
    // Copy arrays only; non-array rows pass through so malformed-shape cases reach the producer.
    table: { columns: columns.map(name => ({ name })), rows: rows.map(r => (Array.isArray(r) ? [...r] : r)) },
    requestId: 'req-1',
  };
}

function toColumnOrder(rows, columns) {
  return rows.map(r => columns.map(c => r[LOGICAL_COLUMNS.indexOf(c)]));
}

function withCell(rows, rowIndex, column, value) {
  const copy = rows.map(r => [...r]);
  copy[rowIndex][LOGICAL_COLUMNS.indexOf(column)] = value;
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

// Any failure must reject with an Error and must not expose backend text.
async function assertRejectsWithoutLeak(promise, forbidden = []) {
  await assert.rejects(promise, err => {
    assert.ok(err instanceof Error, 'failure must reject with an Error');
    const text = `${err.name} ${err.message} ${err.code ?? ''}`;
    for (const token of forbidden) {
      assert.ok(!text.includes(token), `error exposed backend text: ${token}`);
    }
    return true;
  });
}

test('readFinanceClose maps columns by name and sorts steps by order', async () => {
  const shuffled = ['Gap', 'Order', 'Account[family]', 'Plan', 'Run', 'Closed', 'Actual'];
  const connector = fakeConnector(success(toColumnOrder(ROWS, shuffled), shuffled.map(alias)));

  const out = await readFinanceClose(connector, '2025-01');

  assert.deepEqual(out, EXPECTED);
  assert.equal(connector.calls.length, 1);
});

test('readFinanceClose dispatches one fixed query shape and accepts the 2025-01 and 2026-12 bounds', async () => {
  const first = fakeConnector(success(ROWS));
  const last = fakeConnector(success(ROWS.map(r => [...r.slice(0, 1), RUN, ...r.slice(2)])));

  const outFirst = await readFinanceClose(first, '2025-01');
  const outLast = await readFinanceClose(last, '2026-12');

  assert.equal(outFirst.month, '2025-01');
  assert.equal(outLast.month, '2026-12');

  const [q1] = first.calls;
  const [q2] = last.calls;
  assert.equal(q1.resultSetRowCountLimit, 7);
  assert.equal(q2.resultSetRowCountLimit, 7);
  assert.match(q1.query, /CALCULATETABLE/);
  assert.match(q1.query, /ADDCOLUMNS/);
  assert.match(q1.query, /DISTINCT\s*\(\s*'Account'\[family\]\s*\)/);
  assert.match(q1.query, /TREATAS/);
  // Run is a column of the Period table, read as a single value. [run_id] is not a measure.
  assert.ok(
    q1.query.includes(`"Run", SELECTEDVALUE('Period'[run_id])`),
    'Run must be read with SELECTEDVALUE(\'Period\'[run_id])',
  );
  assert.doesNotMatch(q1.query, /"Run",\s*\[run_id\]/, 'Run must not reference a nonexistent [run_id] measure');
  assert.match(q1.query, /2025-01/);
  assert.equal(
    q1.query.replaceAll('2025-01', 'MONTH'),
    q2.query.replaceAll('2026-12', 'MONTH'),
    'query must differ only in the validated month literal',
  );
});

test('readFinanceClose rejects invalid months before any dispatch', async () => {
  const invalid = [
    '2024-12', '2027-01', '2025-13', '2025-00', '2025-1', '2025/01', 'Jan-2025',
    '2025-01 ', ' 2025-01', '2025-01"); DROP', '', null, undefined, 202501,
  ];
  for (const month of invalid) {
    const connector = fakeConnector(success(ROWS));
    await assert.rejects(readFinanceClose(connector, month), Error, `month ${String(month)} must reject`);
    assert.equal(connector.calls.length, 0, `month ${String(month)} must not dispatch`);
  }
});

test('readFinanceClose rejects a duplicated account family', async () => {
  const rows = withCell(ROWS, 5, 'Account[family]', 'Costs');
  await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(success(rows)), '2025-01'));
});

test('readFinanceClose rejects mixed or malformed run ids', async () => {
  const mixed = withCell(ROWS, 2, 'Run', 'ffffffffffffffff');
  const uppercase = ROWS.map(r => [r[0], RUN.toUpperCase(), ...r.slice(2)]);
  const short = ROWS.map(r => [r[0], RUN.slice(1), ...r.slice(2)]);
  for (const rows of [mixed, uppercase, short]) {
    await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(success(rows)), '2025-01'));
  }
});

test('readFinanceClose rejects more than six rows and a missing family', async () => {
  const seventh = [...ROWS, ['Other', RUN, true, 0, 0, 0, 7]];
  const missing = ROWS.slice(0, 5);
  await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(success(seventh)), '2025-01'));
  await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(success(missing)), '2025-01'));
});

test('readFinanceClose rejects a malformed result schema', async () => {
  const noGap = ['Account[family]', 'Run', 'Closed', 'Actual', 'Plan', 'Order'];
  const shortRow = ROWS.map((r, i) => (i === 0 ? r.slice(0, -1) : r));
  const nonArrayRow = ROWS.map((r, i) => (i === 0 ? { 0: 'Costs' } : r));
  const cases = [
    success(toColumnOrder(ROWS, noGap), noGap.map(alias)),
    success(shortRow),
    success(nonArrayRow),
    { status: 'success', requestId: 'req-1' },
  ];
  for (const response of cases) {
    await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(response), '2025-01'));
  }
});

test('readFinanceClose rejects invalid order and cents values', async () => {
  const bad = [
    withCell(ROWS, 0, 'Order', 1.5),
    withCell(ROWS, 0, 'Order', Number.NaN),
    withCell(ROWS, 0, 'Order', Number.POSITIVE_INFINITY),
    withCell(ROWS, 0, 'Order', '3'),
    withCell(ROWS, 0, 'Order', 1),
    withCell(ROWS, 0, 'Actual', 1.5),
    withCell(ROWS, 0, 'Actual', Number.NaN),
    withCell(ROWS, 0, 'Plan', 2 ** 53),
    withCell(ROWS, 0, 'Gap', '-200'),
  ];
  for (const rows of bad) {
    await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(success(rows)), '2025-01'));
  }
});

test('readFinanceClose rejects open or incomplete months', async () => {
  const bad = [
    ROWS.map(r => [...r.slice(0, 2), false, ...r.slice(3)]),
    ROWS.map(r => [...r.slice(0, 2), 'true', ...r.slice(3)]),
    ROWS.map(r => [...r.slice(0, 2), null, ...r.slice(3)]),
    withCell(ROWS, 3, 'Actual', null),
  ];
  for (const rows of bad) {
    await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(success(rows)), '2025-01'));
  }
});

test('readFinanceClose rejects gap mismatches and unsafe totals', async () => {
  const gapOff = withCell(ROWS, 0, 'Gap', -199);
  const unsafe = [
    ['Costs', RUN, true, Number.MAX_SAFE_INTEGER, 0, Number.MAX_SAFE_INTEGER, 3],
    ['Fees', RUN, true, 10, 0, 10, 1],
    ...ROWS.slice(2),
  ];
  await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(success(gapOff)), '2025-01'));
  await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(success(unsafe)), '2025-01'));
});

test('readFinanceClose rejects backend error envelopes without exposing details', async () => {
  const apiError = {
    status: 'error',
    error: {
      category: 'api',
      code: 'DatasetExecuteQueriesError',
      message: 'Forbidden for tenant 9f8e',
      details: '{"token":"eyJhbGciSECRET"}',
    },
    requestId: 'req-9',
  };
  const overflowError = {
    status: 'error',
    error: {
      category: 'overflow',
      message: 'More than 1000000 rows in a query result',
      details: 'rows=1000001 host=internal-sql-07',
    },
    requestId: 'req-10',
  };
  const forbidden = ['9f8e', 'SECRET', 'DatasetExecuteQueriesError', 'req-9', 'internal-sql-07', 'rows=1000001', 'More than 1000000'];
  await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(apiError), '2025-01'), forbidden);
  await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(overflowError), '2025-01'), forbidden);
});

test('readFinanceClose rejects thrown connector failures without exposing their text', async () => {
  const forbidden = ['SECRETTOKEN', 'tenant=9f8e', 'socket hang up', 'raw SECRET'];
  await assertRejectsWithoutLeak(
    readFinanceClose(throwingConnector(new Error('socket hang up tenant=9f8e token=SECRETTOKEN')), '2025-01'),
    forbidden,
  );
  await assertRejectsWithoutLeak(
    readFinanceClose(throwingConnector({ message: 'raw SECRET' }), '2025-01'),
    forbidden,
  );
});

test('readFinanceClose accepts a zero bridge order with negative cost balances', async () => {
  // Costs is the opening bridge step (order 0) with negative signed balances.
  // Gap = actual minus plan. Totals: actual 11375, plan 11010, gap 365.
  const rows = [['Costs', RUN, true, -1000, -1200, 200, 0], ...ROWS.slice(1)];
  const out = await readFinanceClose(fakeConnector(success(rows)), '2025-01');

  assert.deepEqual(out, {
    ...EXPECTED,
    actualCents: 11375,
    planCents: 11010,
    gapCents: 365,
    steps: [
      { family: 'Costs', actualCents: -1000, planCents: -1200, gapCents: 200, order: 0 },
      ...EXPECTED.steps.filter(s => s.family !== 'Costs'),
    ],
  });
});

test('readFinanceClose rejects an unknown account family substituted for a known one', async () => {
  // The close must hold exactly the six fixture families; Treasury replaces Costs.
  const rows = withCell(ROWS, 0, 'Account[family]', 'Treasury');
  await assertRejectsWithoutLeak(readFinanceClose(fakeConnector(success(rows)), '2025-01'));
});
