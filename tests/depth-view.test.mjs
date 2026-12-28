import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateDecisionRows } from '../src/depth-view.mjs';

// Contract for validateDecisionRows(rows): returns rows unchanged or throws.
// Rows: array of 6..500 plain objects with exactly the ten lowercase keys below.
// Text fields: non-blank after trim, at most 512 characters.
// Value fields (baseline, scenario): finite number or null. Zero is a value, not missing.
// ordinal: unique positive safe integer.
// Interpretation: period, segment, entity, metric, unit, evidence and sourcekey are text;
// baseline and scenario are values. Confirm with the developer if scenario is meant as text.

const KEYS = ['ordinal', 'period', 'segment', 'entity', 'metric', 'unit', 'baseline', 'scenario', 'evidence', 'sourcekey'];
const TEXT_FIELDS = ['period', 'segment', 'entity', 'metric', 'unit', 'evidence', 'sourcekey'];
const VALUE_FIELDS = ['baseline', 'scenario'];
const MAX_TEXT = 512;

function row(ordinal, overrides = {}) {
  return {
    ordinal,
    period: '2025-Q1',
    segment: 'Retail',
    entity: 'Synthetic Co',
    metric: 'Gross margin',
    unit: 'percent',
    baseline: 0.12,
    scenario: 0.15,
    evidence: 'Synthetic ledger extract',
    sourcekey: 'SRC-001',
    ...overrides,
  };
}

function rowsOf(count) {
  return Array.from({ length: count }, (_, index) => row(index + 1));
}

function withoutKey(key) {
  const made = row(1);
  delete made[key];
  return made;
}

function withExtraKey() {
  return { ...row(1), extra: 'x' };
}

function assertAccepts(rows) {
  const before = structuredClone(rows);
  const result = validateDecisionRows(rows);
  assert.deepStrictEqual(result, before, 'valid rows must be returned with the same content');
  assert.deepStrictEqual(rows, before, 'validation must not mutate its input');
}

function assertRejects(input, why) {
  assert.throws(
    () => validateDecisionRows(input),
    (error) => error instanceof Error && typeof error.message === 'string' && error.message.trim().length > 0,
    `must throw an Error with a message: ${why}`,
  );
}

// Boundaries of the row count.

test('depth-view 01: six rows are accepted', () => {
  assertAccepts(rowsOf(6));
});

test('depth-view 02: five rows are rejected', () => {
  assertRejects(rowsOf(5), 'below the 6-row minimum');
});

test('depth-view 03: 500 rows are accepted', () => {
  assertAccepts(rowsOf(500));
});

test('depth-view 04: 501 rows are rejected', () => {
  assertRejects(rowsOf(501), 'above the 500-row maximum');
});

test('depth-view 05: empty array is rejected', () => {
  assertRejects([], 'empty');
});

// Container shape.

test('depth-view 06: non-array containers are rejected', () => {
  const bad = [null, undefined, 'rows', 6, {}, new Set(rowsOf(6)), new Map()];
  for (const input of bad) {
    assertRejects(input, `container ${String(input)}`);
  }
});

// Row shape: each element must be a plain object.

test('depth-view 07: non-object elements are rejected', () => {
  const bad = [null, undefined, 1, 'row', true, [], [1, 2], new Date(0)];
  for (const element of bad) {
    const rows = rowsOf(6);
    rows[2] = element;
    assertRejects(rows, `element ${String(element)}`);
  }
});

test('depth-view 08: class instances are rejected as rows', () => {
  class DecisionRow {
    constructor(ordinal) {
      Object.assign(this, row(ordinal));
    }
  }
  const rows = rowsOf(6);
  rows[0] = new DecisionRow(1);
  assertRejects(rows, 'class instance is not a plain object');
});

// Keys: exactly the ten lowercase keys.

test('depth-view 09: each required key is required', () => {
  for (const key of KEYS) {
    const rows = rowsOf(6);
    rows[3] = withoutKey(key);
    assertRejects(rows, `missing key ${key}`);
  }
});

test('depth-view 10: extra keys are rejected', () => {
  const rows = rowsOf(6);
  rows[1] = withExtraKey();
  assertRejects(rows, 'extra key');
});

test('depth-view 11: keys are case-sensitive and must be lowercase', () => {
  const rows = rowsOf(6);
  const upper = withoutKey('period');
  upper.Period = '2025-Q1';
  rows[4] = upper;
  assertRejects(rows, 'capitalised key Period replaces period');
});

test('depth-view 12: a row with exactly the ten lowercase keys is accepted', () => {
  const rows = rowsOf(6);
  for (const made of rows) {
    assert.deepStrictEqual(Object.keys(made).sort(), [...KEYS].sort());
  }
  assertAccepts(rows);
});

// ordinal: unique positive safe integer.

test('depth-view 13: ordinal accepts 1 and Number.MAX_SAFE_INTEGER', () => {
  const low = rowsOf(6);
  low[0] = row(1);
  assertAccepts(low);

  const high = rowsOf(6);
  high[5] = row(Number.MAX_SAFE_INTEGER);
  assertAccepts(high);
});

test('depth-view 14: ordinal rejects zero, negatives, fractions and non-finite values', () => {
  const bad = [0, -1, -0.5, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const ordinal of bad) {
    const rows = rowsOf(6);
    rows[0] = row(ordinal);
    assertRejects(rows, `ordinal ${ordinal}`);
  }
});

test('depth-view 15: ordinal rejects values above the safe integer range', () => {
  const rows = rowsOf(6);
  rows[0] = row(Number.MAX_SAFE_INTEGER + 1);
  assertRejects(rows, 'ordinal above MAX_SAFE_INTEGER');
});

test('depth-view 16: ordinal rejects strings, null and missing values', () => {
  const bad = ['1', '', null, undefined];
  for (const ordinal of bad) {
    const rows = rowsOf(6);
    rows[0] = row(ordinal);
    assertRejects(rows, `ordinal ${String(ordinal)}`);
  }
});

test('depth-view 17: duplicate ordinals are rejected', () => {
  const rows = rowsOf(6);
  rows[5] = row(rows[0].ordinal);
  assertRejects(rows, 'duplicate ordinal 1');
});

// Text fields: non-blank, string, at most 512 characters.

test('depth-view 18: text fields accept exactly 512 characters', () => {
  for (const field of TEXT_FIELDS) {
    const rows = rowsOf(6);
    rows[0] = row(1, { [field]: 'a'.repeat(MAX_TEXT) });
    assertAccepts(rows);
  }
});

test('depth-view 19: text fields reject 513 characters', () => {
  for (const field of TEXT_FIELDS) {
    const rows = rowsOf(6);
    rows[0] = row(1, { [field]: 'a'.repeat(MAX_TEXT + 1) });
    assertRejects(rows, `${field} at 513 characters`);
  }
});

test('depth-view 20: text fields reject blank and whitespace-only values', () => {
  const blanks = ['', ' ', '   ', '\t', '\n', ' \t\r\n '];
  for (const field of TEXT_FIELDS) {
    for (const value of blanks) {
      const rows = rowsOf(6);
      rows[0] = row(1, { [field]: value });
      assertRejects(rows, `${field} blank ${JSON.stringify(value)}`);
    }
  }
});

test('depth-view 21: text fields reject non-string values', () => {
  const bad = [null, undefined, 0, 42, true, ['text'], { text: 'x' }];
  for (const field of TEXT_FIELDS) {
    for (const value of bad) {
      const rows = rowsOf(6);
      rows[0] = row(1, { [field]: value });
      assertRejects(rows, `${field} non-string ${String(value)}`);
    }
  }
});

test('depth-view 22: text fields accept markup-looking text as plain text', () => {
  const rows = rowsOf(6);
  rows[0] = row(1, { evidence: '<img src=x onerror="alert(1)">' });
  assertAccepts(rows);
});

// Value fields: finite number or null. Zero is a real value.

test('depth-view 23: value fields accept finite numbers including zero, and null', () => {
  const accepted = [0, -0.25, 1, 0.12, Number.MAX_VALUE, Number.MIN_VALUE, null];
  for (const field of VALUE_FIELDS) {
    for (const value of accepted) {
      const rows = rowsOf(6);
      rows[0] = row(1, { [field]: value });
      assertAccepts(rows);
    }
  }
});

test('depth-view 24: zero stays zero and is not treated as missing', () => {
  const rows = rowsOf(6);
  rows[0] = row(1, { baseline: 0, scenario: 0 });
  rows[1] = row(2, { baseline: null, scenario: null });
  const result = validateDecisionRows(rows);
  assert.equal(result[0].baseline, 0);
  assert.equal(result[0].scenario, 0);
  assert.equal(result[1].baseline, null);
  assert.equal(result[1].scenario, null);
});

test('depth-view 25: value fields reject NaN and infinities', () => {
  const bad = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const field of VALUE_FIELDS) {
    for (const value of bad) {
      const rows = rowsOf(6);
      rows[0] = row(1, { [field]: value });
      assertRejects(rows, `${field} non-finite ${value}`);
    }
  }
});

test('depth-view 26: value fields reject undefined, strings, booleans and objects', () => {
  const bad = [undefined, '0', '', '0.12', true, false, [0.12], { value: 0.12 }];
  for (const field of VALUE_FIELDS) {
    for (const value of bad) {
      const rows = rowsOf(6);
      rows[0] = row(1, { [field]: value });
      assertRejects(rows, `${field} wrong type ${String(value)}`);
    }
  }
});

test('depth-view 27: a missing value key is rejected, not defaulted to zero or null', () => {
  for (const field of VALUE_FIELDS) {
    const rows = rowsOf(6);
    rows[0] = withoutKey(field);
    assertRejects(rows, `missing ${field}`);
  }
});

// Whole-input behaviour.

test('depth-view 28: one bad row rejects the whole input even when others are valid', () => {
  const rows = rowsOf(50);
  rows[49] = row(50, { segment: '   ' });
  assertRejects(rows, 'last row has blank segment');
});

test('depth-view 29: validation is deterministic across repeated calls', () => {
  const rows = rowsOf(10);
  const first = validateDecisionRows(rows);
  const second = validateDecisionRows(rows);
  assert.deepStrictEqual(second, first);
});
