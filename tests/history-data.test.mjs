import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  history, historyIds, historyRowCount, periodLabels, historyQuery, historyLabel, decodeHistory,
} from '../src/history-schema.mjs';
import { historyTables, history07V2 } from '../fabric/generators/history-data.mjs';

// Hand-derived from periods x categories in src/history-schema.mjs, not copied from generator output.
const expectedRows = {
  '03': 72, '04': 104, '05': 96, '06': 72, '07': 72, '08': 48, '09': 96,
  '10': 96, '11': 72, '12': 72, '13': 96, '14': 72, '15': 78,
  '16': 96, '17': 96, '18': 96, '19': 96, '20': 96, '21': 96, '22': 96,
};

const fields = ['Ordinal', 'Period', 'Category', 'Value', 'Target'];

// Generator rows are [ordinal, periodkey, categorykey, value, target]. The Fabric query returns labels
// through RELATED, so the same join is made here to build the shape decodeHistory receives.
function queryTable(id, rows) {
  const labels = periodLabels(id);
  const categories = history[id][5];
  return {
    columns: fields.map(name => ({ name })),
    rows: rows.map(([ordinal, p, c, value, target]) => [ordinal, labels[p - 1], categories[c - 1], value, target]),
  };
}

const baseline04 = () => queryTable('04', historyTables('04').history.rows);

for (const id of historyIds) {
  test(`history ${id}: generator row count matches the schema`, () => {
    const tables = historyTables(id);
    assert.equal(historyRowCount(id), expectedRows[id]);
    assert.equal(tables.history.rows.length, expectedRows[id]);
    assert.equal(tables.dimperiod.rows.length, history[id][4]);
    assert.equal(tables.dimcategory.rows.length, history[id][5].length);
  });
}

for (const id of historyIds.filter(id => id !== '07')) {
  test(`history ${id}: generated rows pass the query contract`, () => {
    const decoded = decodeHistory(id, queryTable(id, historyTables(id).history.rows));
    assert.equal(decoded.length, expectedRows[id]);
  });
}

test('history 07 original: value above the 10000 basis-point ceiling is rejected', () => {
  const rows = historyTables('07').history.rows;
  assert.equal(rows[0][3], 8832);
  assert.equal(rows[0][4], 9310);
  assert.ok(Math.max(...rows.map(r => r[3])) > 10000);
  assert.throws(() => decodeHistory('07', queryTable('07', rows)), { message: 'Invalid history value' });
});

test('history 07 v2: corrected table passes the 07 contract with 72 rows', () => {
  const table = history07V2();
  assert.deepEqual(Object.keys(table), ['history_v2']);
  const decoded = decodeHistory('07', queryTable('07', table.history_v2.rows));
  assert.equal(decoded.length, 72);
  assert.ok(decoded.every(r => r.value >= 0 && r.value <= 9900));
});

test('history 07 v2: first and last rows match hand-derived values', () => {
  const rows = history07V2().history_v2.rows;
  assert.deepEqual(rows[0], [0, 1, 1, 9108, 9405]);
  assert.deepEqual(rows.at(-1), [71, 24, 3, 9648, 9500]);
});

test('history 07: generation is deterministic and v2 leaves the original table unchanged', () => {
  const before = historyTables('07');
  history07V2();
  assert.deepEqual(historyTables('07'), before);
  assert.deepEqual(history07V2(), history07V2());
});

test('history 04: unmodified baseline decodes to 104 rows', () => {
  assert.equal(decodeHistory('04', baseline04()).length, 104);
});

test('history 04: duplicate period and category is rejected', () => {
  const t = baseline04();
  t.rows[1] = [1, t.rows[0][1], t.rows[0][2], t.rows[1][3], t.rows[1][4]];
  assert.throws(() => decodeHistory('04', t), { message: 'Duplicate history period and category' });
});

test('history 04: missing row is rejected as incomplete', () => {
  const t = baseline04();
  t.rows.pop();
  assert.throws(() => decodeHistory('04', t), { message: 'Incomplete history' });
});

test('history 04: extra row is rejected as incomplete', () => {
  const t = baseline04();
  t.rows.push([104, '2026-W01', 'Line 01', 1, 1]);
  assert.throws(() => decodeHistory('04', t), { message: 'Incomplete history' });
});

test('history 04: rows out of ordinal order are rejected', () => {
  const t = baseline04();
  [t.rows[0], t.rows[1]] = [t.rows[1], t.rows[0]];
  assert.throws(() => decodeHistory('04', t), { message: 'Invalid history value' });
});

test('history 04: oversized row array is rejected before iteration', () => {
  const t = baseline04();
  t.rows = new Array(1_000_000);
  assert.throws(() => decodeHistory('04', t), { message: 'Incomplete history' });
});

test('history 04: unexpected column name is rejected', () => {
  const t = baseline04();
  t.columns[4] = { name: 'Goal' };
  assert.throws(() => decodeHistory('04', t), { message: 'Unexpected history columns' });
});

test('history 04: wrong column count is rejected as incomplete', () => {
  const t = baseline04();
  t.columns.pop();
  assert.throws(() => decodeHistory('04', t), { message: 'Incomplete history' });
});

test('history 04: bracketed column names are accepted', () => {
  const t = baseline04();
  t.columns = fields.map(name => ({ name: `[${name}]` }));
  assert.equal(decodeHistory('04', t).length, 104);
});

test('history 04: short row is rejected as malformed', () => {
  const t = baseline04();
  t.rows[0] = [0, '2026-W01'];
  assert.throws(() => decodeHistory('04', t), { message: 'Malformed history row' });
});

test('history 04: non-object table is rejected as incomplete', () => {
  assert.throws(() => decodeHistory('04', null), { message: 'Incomplete history' });
});

test('history: unknown experience is rejected', () => {
  assert.throws(() => decodeHistory('99', {}), { message: 'No history for this experience' });
  assert.throws(() => historyRowCount('99'), { message: 'No history for this experience' });
});

test('history 04: basis-point ceiling is inclusive at 10000', () => {
  const t = baseline04();
  t.rows[0][3] = 10000;
  assert.equal(decodeHistory('04', t)[0].value, 10000);
});

test('history 04: value or target above 10000 basis points is rejected', () => {
  const valueTable = baseline04();
  valueTable.rows[0][3] = 10001;
  assert.throws(() => decodeHistory('04', valueTable), { message: 'Invalid history value' });
  const targetTable = baseline04();
  targetTable.rows[0][4] = 10001;
  assert.throws(() => decodeHistory('04', targetTable), { message: 'Invalid history value' });
});

test('history 04: negative, fractional, non-finite, unsafe and non-numeric values are rejected', () => {
  for (const bad of [-1, 1.5, NaN, Infinity, 2 ** 53, '100', null]) {
    const t = baseline04();
    t.rows[0][3] = bad;
    assert.throws(() => decodeHistory('04', t), { message: 'Invalid history value' }, `value ${String(bad)}`);
  }
});

test('history 03: non-basis-point units use the 1e9 ceiling', () => {
  const ok = queryTable('03', historyTables('03').history.rows);
  ok.rows[0][3] = 1e9;
  assert.equal(decodeHistory('03', ok).length, 72);
  const over = queryTable('03', historyTables('03').history.rows);
  over.rows[0][3] = 1e9 + 1;
  assert.throws(() => decodeHistory('03', over), { message: 'Invalid history value' });
});

test('history 04: unknown period or category label is rejected', () => {
  const badPeriod = baseline04();
  badPeriod.rows[0][1] = '2099-01';
  assert.throws(() => decodeHistory('04', badPeriod), { message: 'Invalid history value' });
  const badCategory = baseline04();
  badCategory.rows[0][2] = 'Line 99';
  assert.throws(() => decodeHistory('04', badCategory), { message: 'Invalid history value' });
});

test('history query: one bounded TOPN over row count plus one', () => {
  const q = historyQuery('04');
  assert.ok(q.startsWith("EVALUATE TOPN(105, SELECTCOLUMNS('History', "));
  assert.equal(q.split('EVALUATE').length - 1, 1);
  assert.ok(q.endsWith('ORDER BY [Ordinal]'));
});

test('history labels: period labels and target direction', () => {
  assert.equal(periodLabels('15').length, 26);
  assert.equal(periodLabels('15')[0], '2026-W01');
  assert.equal(periodLabels('03')[0], '2025-01');
  assert.equal(periodLabels('03')[12], '2026-01');
  assert.ok(historyLabel('03').includes('Target is a ceiling'));
  assert.ok(historyLabel('04').includes('Target is a floor'));
});
