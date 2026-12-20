import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// E02 headcount disclosure (brief 02-hr.md "Movement and disclosure", design 02.md publication schema).
// Interface under test:
//   hr_publish.project_headcount(seed, snapshots, previous=None) returns
//   {SafePath: [{scopeKey, month, pathId, parentKey, level, label, policy}],
//    Cell:     [{scopeKey, metric, bandOrAll, amount, state}],
//    Pair:     [{scopeKey, direction, origin, destination, events}]}.
//   metric is one of Open Hire Exit In Out Close; bandOrAll is ALL; state is available,
//   suppressed or incomplete; amount is an integer only when available, otherwise null.
//   Pair rows exist only for department endpoints, direction In or Out, and no Pair row is
//   published for a month whose pair breakdown is blocked. Month belongs to SafePath, so
//   scopes are matched by SafePath (month, pathId), never by assuming scopeKey equals pathId.
//   A previous edition must match exactly, or the call raises ValueError.
// Threshold: five distinct people. Expected values are hand-derived in the fixture comments.
const GENERATORS = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'fabric', 'generators');
const TIMEOUT_MS = 300_000;
const METRICS = ['Open', 'Hire', 'Exit', 'In', 'Out', 'Close'];
const STATES = ['available', 'suppressed', 'incomplete'];
// No word boundary: "TeamP001" and "Team_P001" carry a person key as surely as "P001" does.
const PERSON_TOKEN = /P\d{3}/;

// One harness for every mode. A missing module comes back as importError, which is a
// discovery failure and never counts as behavioural red. The real mode returns counts and
// the projection only, never a person key outside the projection itself.
const HARNESS = `
import json, sys

def real():
    import hr_close, hr_spells
    seed = hr_spells.generate()
    snaps = hr_close.replay(seed, None)['Snapshot']
    projection = hr_publish.project_headcount(seed, snaps)
    counts = {}
    for s in snaps:
        m = str(s['month'])
        counts[m] = counts.get(m, 0) + 1
    return {'projection': projection, 'closeCounts': counts, 'periodMonths': [str(p['month']) for p in seed['Period']]}

try:
    import hr_publish
    payload = json.load(sys.stdin)
    if sys.argv[1] == 'real':
        out = real()
    elif sys.argv[1] == 'hostile-previous':
        class Oversized(dict):
            def __len__(self):
                return 10 ** 6
            def __iter__(self):
                raise RuntimeError('previous was iterated before its size was checked')
        out = hr_publish.project_headcount(payload['seed'], payload['snapshots'], Oversized())
    else:
        out = hr_publish.project_headcount(payload['seed'], payload['snapshots'], payload.get('previous'))
    print(json.dumps({'ok': out}))
except ImportError as e:
    print(json.dumps({'importError': str(e)}))
except ValueError as e:
    print(json.dumps({'error': 'ValueError', 'message': str(e)}))
except Exception as e:
    print(json.dumps({'error': type(e).__name__, 'message': str(e)}))
`;

function run(mode, payload) {
  const proc = spawnSync('python', ['-B', '-c', HARNESS, mode], {
    cwd: GENERATORS,
    input: JSON.stringify(payload),
    timeout: TIMEOUT_MS,
    maxBuffer: 64 * 1024 * 1024,
    encoding: 'utf8',
  });
  assert.equal(proc.error, undefined, `python did not run or timed out: ${proc.error?.message}`);
  assert.equal(proc.status, 0, `python exited ${proc.status}: ${String(proc.stderr).slice(-400)}`);
  return JSON.parse(proc.stdout);
}

function assertImportable(out) {
  assert.equal(out.importError, undefined, `hr_publish not importable (missing module?): ${out.importError}`);
}

function project(seed, snapshots, previous) {
  const payload = previous === undefined ? { seed, snapshots } : { seed, snapshots, previous };
  const out = run('fixture', payload);
  assertImportable(out);
  assert.equal(out.error, undefined, `project_headcount failed: ${out.error}: ${out.message}`);
  return out.ok;
}

// Only the outcome is ValueError. The message must name fields, never a person key.
function projectError(seed, snapshots, previous) {
  const out = run('fixture', { seed, snapshots, previous });
  assertImportable(out);
  assert.equal(out.error, 'ValueError', `expected ValueError, got ${out.error ?? 'a result'}: ${out.message ?? ''}`);
  assert.ok(out.message, 'ValueError must state what failed');
  assert.doesNotMatch(out.message, /P\d{3}/, 'error messages must not carry person keys');
}

// ---- Output helpers. Scopes come from SafePath (month, pathId), never from a guessed key. ----

function safePathOf(out, month, pathId) {
  const rows = out.SafePath.filter((s) => s.month === `${month}-01` && s.pathId === pathId);
  assert.equal(rows.length, 1, `expected one SafePath row for ${month} ${pathId}`);
  return rows[0];
}

function cellOf(out, month, pathId, metric) {
  const scope = safePathOf(out, month, pathId).scopeKey;
  const rows = out.Cell.filter((c) => c.scopeKey === scope && c.metric === metric && c.bandOrAll === 'ALL');
  assert.equal(rows.length, 1, `expected one ${metric} cell for ${month} ${pathId}`);
  return rows[0];
}

function deptCells(out, month) {
  const depts = out.SafePath.filter((s) => s.month === `${month}-01` && s.level === 'department').map((s) => s.scopeKey);
  return out.Cell.filter((c) => depts.includes(c.scopeKey));
}

function pairsOf(out, month) {
  const monthOf = new Map(out.SafePath.map((s) => [s.scopeKey, s.month]));
  return out.Pair.filter((p) => monthOf.get(p.scopeKey) === `${month}-01`);
}

function assertAvailable(cell, amount, label) {
  assert.equal(cell.state, 'available', `${label} must be available`);
  assert.equal(cell.amount, amount, `${label} amount`);
}

function assertHidden(cell, label) {
  assert.equal(cell.state, 'suppressed', `${label} must be suppressed`);
  assert.equal(cell.amount, null, `${label} must carry no amount`);
}

// Shape and disclosure invariants that hold for every projection, fixture or real.
function assertShape(out) {
  assert.deepEqual(Object.keys(out).sort(), ['Cell', 'Pair', 'SafePath']);
  for (const s of out.SafePath) {
    assert.deepEqual(Object.keys(s).sort(), ['label', 'level', 'month', 'parentKey', 'pathId', 'policy', 'scopeKey']);
  }
  const scopes = new Set(out.SafePath.map((s) => s.scopeKey));
  assert.equal(scopes.size, out.SafePath.length, 'SafePath scopeKey must be unique');
  const cellKeys = new Set();
  for (const c of out.Cell) {
    assert.deepEqual(Object.keys(c).sort(), ['amount', 'bandOrAll', 'metric', 'scopeKey', 'state']);
    assert.ok(scopes.has(c.scopeKey), 'Cell must reference a SafePath scope');
    assert.ok(METRICS.includes(c.metric), `unknown metric ${c.metric}`);
    assert.equal(c.bandOrAll, 'ALL', 'headcount publishes only the ALL band');
    assert.ok(STATES.includes(c.state), `unknown state ${c.state}`);
    if (c.state === 'available') assert.ok(Number.isInteger(c.amount) && c.amount >= 0, 'available needs an integer amount');
    else assert.equal(c.amount, null, 'amount is published only when available');
    const k = `${c.scopeKey}|${c.metric}|${c.bandOrAll}`;
    assert.ok(!cellKeys.has(k), 'Cell primary key must be unique');
    cellKeys.add(k);
  }
  for (const p of out.Pair) {
    assert.deepEqual(Object.keys(p).sort(), ['destination', 'direction', 'events', 'origin', 'scopeKey']);
    assert.ok(scopes.has(p.scopeKey), 'Pair must reference a SafePath scope');
    assert.ok(['In', 'Out'].includes(p.direction), `unknown pair direction ${p.direction}`);
    assert.ok(Number.isInteger(p.events) && p.events > 0, 'Pair events must be a positive integer');
  }
  assert.doesNotMatch(JSON.stringify(out), PERSON_TOKEN, 'output must carry no person keys');
  assert.doesNotMatch(JSON.stringify(out), /masked|reason|contributors/i, 'output must carry no mask diagnostics');
}

// ---- Compact fixture builders, same shape as the bridge tests. Persons P001..P100, departments D01..D03. ----

const pad = (n) => String(n).padStart(3, '0');
const key = (n) => `P${pad(n)}`;
const people = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => key(from + i));

function periodRows(months) {
  return months.map((ym, i) => {
    const [y, m] = ym.split('-').map(Number);
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return {
      month: `${ym}-01`,
      prior: i === 0 ? null : `${months[i - 1]}-01`,
      days,
      closedAt: null,
      payrollThrough: `${ym}-${String(days).padStart(2, '0')}`,
      complete: true,
    };
  });
}

// Full hierarchy for one month: enterprise, region, divisions, then one leaf per department.
function pathRows(month, deptDiv) {
  const rows = [
    { month, pathId: 'ENT', parentId: null, level: 'enterprise', label: 'Enterprise', deptId: null },
    { month, pathId: 'R1', parentId: 'ENT', level: 'region', label: 'Region 1', deptId: null },
  ];
  for (const v of [...new Set(Object.values(deptDiv))].sort()) {
    rows.push({ month, pathId: v, parentId: 'R1', level: 'division', label: `Division ${v}`, deptId: null });
  }
  for (const d of Object.keys(deptDiv).sort()) {
    rows.push({ month, pathId: `L${d}`, parentId: deptDiv[d], level: 'department', label: `Department ${d}`, deptId: d });
  }
  return rows;
}

function seedOf(months, hierarchies, movements) {
  const deptIds = [...new Set(hierarchies.flatMap((h) => Object.keys(h)))].sort();
  return {
    Period: periodRows(months),
    Department: deptIds.map((deptId) => ({ deptId, label: `Department ${deptId}` })),
    Path: months.flatMap((ym, i) => pathRows(`${ym}-01`, hierarchies[i])),
    Movement: movements,
  };
}

// rows: [personKey, effective, fromDept|null, toDept|null]. The kind follows the endpoints.
function movesOf(rows) {
  const seen = new Map();
  return rows.map(([personKey, effective, fromDept, toDept], i) => {
    const day = `${personKey}|${effective}`;
    const seq = (seen.get(day) ?? 0) + 1;
    seen.set(day, seq);
    const kind = fromDept === null ? 'hire' : toDept === null ? 'exit' : 'transfer';
    return {
      moveId: `M${String(i + 1).padStart(3, '0')}`,
      personKey,
      spellId: `S${personKey}`,
      effective,
      seq,
      fromDept,
      toDept,
      kind,
    };
  });
}

function place(groups) {
  return new Map(groups.flatMap(([from, to, dept]) => people(from, to).map((k) => [k, dept])));
}

function applyMoves(deptOf, movements) {
  const next = new Map(deptOf);
  for (const m of movements) {
    if (m.toDept === null) next.delete(m.personKey);
    else next.set(m.personKey, m.toDept);
  }
  return next;
}

function countIn(deptOf, dept) {
  return [...deptOf.values()].filter((d) => d === dept).length;
}

function snapshotRows(ym, deptOf) {
  return [...deptOf]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([personKey, deptId]) => ({ month: `${ym}-01`, personKey, deptId, bandId: 'B40', fteTicks: 40 }));
}

const ONE_DIVISION = { D01: 'V1', D02: 'V1', D03: 'V1' };
const TWO_DIVISIONS = { D01: 'V1', D02: 'V1', D03: 'V2' };

// Fixture A: division V1 of 100. P001-P004 each move D01 to D02 (5 Jan) then D02 to D03 (15 Jan).
//   Eight transfer events, four distinct movers, four per directed pair, net zero in V1.
//   Dec: D01 40, D02 30, D03 30. Jan and Feb: D01 36, D02 30, D03 34. V1 is 100 in every month.
function fourMoverFixture() {
  const dec = place([[1, 40, 'D01'], [41, 70, 'D02'], [71, 100, 'D03']]);
  const moves = movesOf([
    ...people(1, 4).map((k) => [k, '2025-01-05', 'D01', 'D02']),
    ...people(1, 4).map((k) => [k, '2025-01-15', 'D02', 'D03']),
  ]);
  const jan = applyMoves(dec, moves);
  assert.equal(jan.size, 100, 'fixture sanity: January holds 100 people');
  assert.deepEqual([countIn(jan, 'D01'), countIn(jan, 'D02'), countIn(jan, 'D03')], [36, 30, 34]);
  return {
    seed: seedOf(['2024-12', '2025-01', '2025-02'], [ONE_DIVISION, ONE_DIVISION, ONE_DIVISION], moves),
    snapshots: [...snapshotRows('2024-12', dec), ...snapshotRows('2025-01', jan), ...snapshotRows('2025-02', jan)],
  };
}

// Fixture B: five distinct people P001-P005 move D01 to D02 once each on 5 Jan. Five events.
function fiveMoverFixture() {
  const dec = place([[1, 10, 'D01'], [11, 20, 'D02']]);
  const moves = movesOf(people(1, 5).map((k) => [k, '2025-01-05', 'D01', 'D02']));
  const jan = applyMoves(dec, moves);
  assert.deepEqual([countIn(jan, 'D01'), countIn(jan, 'D02')], [5, 15]);
  return {
    seed: seedOf(['2024-12', '2025-01'], [ONE_DIVISION, ONE_DIVISION], moves),
    snapshots: [...snapshotRows('2024-12', dec), ...snapshotRows('2025-01', jan)],
  };
}

// Fixture C: four distinct people, five events. P001 moves D01 to D02, back, then to D02 again.
//   P002-P004 move D01 to D02 once. D01 out: 5 events, 4 people. D02 in: 5 events, 4 people.
function repeatMoverFixture() {
  const dec = place([[1, 4, 'D01']]);
  const moves = movesOf([
    ['P001', '2025-01-05', 'D01', 'D02'],
    ['P002', '2025-01-05', 'D01', 'D02'],
    ['P003', '2025-01-05', 'D01', 'D02'],
    ['P004', '2025-01-05', 'D01', 'D02'],
    ['P001', '2025-01-10', 'D02', 'D01'],
    ['P001', '2025-01-20', 'D01', 'D02'],
  ]);
  const jan = applyMoves(dec, moves);
  assert.equal(countIn(jan, 'D02'), 4, 'fixture sanity: all four people end in D02');
  return {
    seed: seedOf(['2024-12', '2025-01'], [ONE_DIVISION, ONE_DIVISION], moves),
    snapshots: [...snapshotRows('2024-12', dec), ...snapshotRows('2025-01', jan)],
  };
}

// Fixture D: small hires and exits beside a larger sibling in the same division.
//   Dec: D01 20 (P001-P020), D02 30 (P021-P050), D03 in V2 20 (P051-P070).
//   Jan: P071-P072 hired to D01 (2). P073-P080 hired to D02 (8). P003-P004 exit from D01 (2).
//   D01 hire 2 and D01 exit 2 are nonempty and under five, so they must not be recoverable from V1.
function smallFlowFixture() {
  const dec = place([[1, 20, 'D01'], [21, 50, 'D02'], [51, 70, 'D03']]);
  const moves = movesOf([
    ...people(71, 72).map((k) => [k, '2025-01-03', null, 'D01']),
    ...people(73, 80).map((k) => [k, '2025-01-03', null, 'D02']),
    ['P003', '2025-01-20', 'D01', null],
    ['P004', '2025-01-20', 'D01', null],
  ]);
  const jan = applyMoves(dec, moves);
  assert.deepEqual([countIn(jan, 'D01'), countIn(jan, 'D02'), countIn(jan, 'D03')], [20, 38, 20]);
  return {
    seed: seedOf(['2024-12', '2025-01'], [TWO_DIVISIONS, TWO_DIVISIONS], moves),
    snapshots: [...snapshotRows('2024-12', dec), ...snapshotRows('2025-01', jan)],
  };
}

// Fixture E: the prior close is missing. Jan has a close of P001-P020 (D01 1-10, D02 11-20).
//   Jan moves: P019 and P020 hired to D02 (2), P021 exits D02 (1). No December snapshot.
function missingPriorFixture() {
  const jan = place([[1, 10, 'D01'], [11, 20, 'D02']]);
  const moves = movesOf([
    ['P019', '2025-01-10', null, 'D02'],
    ['P020', '2025-01-10', null, 'D02'],
    ['P021', '2025-01-12', 'D02', null],
  ]);
  return {
    seed: seedOf(['2024-12', '2025-01'], [ONE_DIVISION, ONE_DIVISION], moves),
    snapshots: snapshotRows('2025-01', jan),
  };
}

// Fixture F: three departments of 20 in division V1 (A = D01, B = D02, C = D03), 60 people.
//   P001-P004 move A to B (4). P005-P010 move A to C (6). P041-P046 move C to B (6).
//   Sixteen distinct people, each moving once. Every boundary leg is at least five:
//   A Out 10, B In 10, C In 6, C Out 6. A Out minus C In is 4, which is the hidden A to B pair.
//   Jan: D01 10, D02 30, D03 20. Feb: the same as Jan. V1 is 60 in every month.
function boundaryLegsFixture() {
  const dec = place([[1, 20, 'D01'], [21, 40, 'D02'], [41, 60, 'D03']]);
  const moves = movesOf([
    ...people(1, 4).map((k) => [k, '2025-01-05', 'D01', 'D02']),
    ...people(5, 10).map((k) => [k, '2025-01-05', 'D01', 'D03']),
    ...people(41, 46).map((k) => [k, '2025-01-05', 'D03', 'D02']),
  ]);
  const jan = applyMoves(dec, moves);
  assert.deepEqual([countIn(jan, 'D01'), countIn(jan, 'D02'), countIn(jan, 'D03')], [10, 30, 20]);
  return {
    seed: seedOf(['2024-12', '2025-01', '2025-02'], [ONE_DIVISION, ONE_DIVISION, ONE_DIVISION], moves),
    snapshots: [...snapshotRows('2024-12', dec), ...snapshotRows('2025-01', jan), ...snapshotRows('2025-02', jan)],
  };
}

// Fixture G: stable division V1 with no exits. Dec: D01 20 (P001-P020), D02 20 (P021-P040),
//   D03 20 (P041-P060). On 3 Jan, P061-P062 are hired to D01 (a hire of 2). Nothing leaves V1.
//   Jan and Feb: D01 22, D02 20, D03 20. V1 Open is 60 and V1 Close is 62 in January.
function smallHireFixture() {
  const dec = place([[1, 20, 'D01'], [21, 40, 'D02'], [41, 60, 'D03']]);
  const moves = movesOf(people(61, 62).map((k) => [k, '2025-01-03', null, 'D01']));
  const jan = applyMoves(dec, moves);
  assert.deepEqual([countIn(jan, 'D01'), countIn(jan, 'D02'), countIn(jan, 'D03')], [22, 20, 20]);
  return {
    seed: seedOf(['2024-12', '2025-01', '2025-02'], [ONE_DIVISION, ONE_DIVISION, ONE_DIVISION], moves),
    snapshots: [...snapshotRows('2024-12', dec), ...snapshotRows('2025-01', jan), ...snapshotRows('2025-02', jan)],
  };
}

// ---- Tests ----

test('four people A to B to C: division of 100 stays visible and every department cell is hidden', () => {
  const { seed, snapshots } = fourMoverFixture();
  const out = project(seed, snapshots);
  assertShape(out);

  // Division of 100 keeps its opening and closing and a zero boundary (no transfer leaves V1).
  for (const m of ['2025-01', '2025-02']) {
    assertAvailable(cellOf(out, m, 'V1', 'Open'), 100, `V1 Open ${m}`);
    assertAvailable(cellOf(out, m, 'V1', 'Close'), 100, `V1 Close ${m}`);
  }
  for (const metric of ['Hire', 'Exit', 'In', 'Out']) {
    assertAvailable(cellOf(out, '2025-01', 'V1', metric), 0, `V1 ${metric} Jan`);
  }

  // Every department cell in the affected month and in both adjacent months is hidden.
  for (const m of ['2025-01', '2025-02']) {
    const cells = deptCells(out, m);
    assert.equal(cells.length, 18, `three departments times six metrics in ${m}`);
    for (const c of cells) assert.equal(c.state, 'suppressed', `department ${c.metric} ${m} must be suppressed`);
  }

  // The four-person pair (4 on A to B, 4 on B to C) is never published and no 4 or 8 is recoverable.
  assert.equal(pairsOf(out, '2025-01').length, 0, 'no Pair row may publish in the blocked month');
  for (const c of out.Cell) {
    if (c.state === 'available') assert.ok(![4, 8].includes(c.amount), `no available cell may equal 4 or 8 (${c.metric})`);
  }
});

test('five distinct movers publish their directed pair and the department cells', () => {
  const { seed, snapshots } = fiveMoverFixture();
  const out = project(seed, snapshots);
  assertShape(out);

  const pairs = pairsOf(out, '2025-01');
  const byDirection = Object.fromEntries(pairs.map((p) => [p.direction, p]));
  assert.equal(pairs.length, 2, 'one Out row and one In row for the single directed pair');
  for (const dir of ['Out', 'In']) {
    assert.equal(byDirection[dir].origin, 'D01', `${dir} origin`);
    assert.equal(byDirection[dir].destination, 'D02', `${dir} destination`);
    assert.equal(byDirection[dir].events, 5, `${dir} events`);
  }
  assert.equal(byDirection.Out.scopeKey, safePathOf(out, '2025-01', 'LD01').scopeKey, 'Out belongs to the origin department');
  assert.equal(byDirection.In.scopeKey, safePathOf(out, '2025-01', 'LD02').scopeKey, 'In belongs to the destination department');

  assertAvailable(cellOf(out, '2025-01', 'LD01', 'Out'), 5, 'D01 Out with five distinct people');
  assertAvailable(cellOf(out, '2025-01', 'LD02', 'In'), 5, 'D02 In with five distinct people');
});

test('four repeat movers with five events stay suppressed and publish no pair', () => {
  const { seed, snapshots } = repeatMoverFixture();
  const out = project(seed, snapshots);
  assertShape(out);

  assert.equal(pairsOf(out, '2025-01').length, 0, 'four distinct people is below five, so no pair is published');
  assertHidden(cellOf(out, '2025-01', 'LD01', 'Out'), 'D01 Out: 5 events from 4 people');
  assertHidden(cellOf(out, '2025-01', 'LD02', 'In'), 'D02 In: 5 events from 4 people');
});

test('small hire and exit hide the sibling and the ancestor breakdown', () => {
  const { seed, snapshots } = smallFlowFixture();
  const out = project(seed, snapshots);
  assertShape(out);

  // D01 hires 2: suppressed. D02 hires 8 is a sibling whose subtraction from V1 would reveal D01.
  assertHidden(cellOf(out, '2025-01', 'LD01', 'Hire'), 'D01 Hire of 2');
  assertHidden(cellOf(out, '2025-01', 'LD02', 'Hire'), 'D02 Hire of 8 (sibling of a small hire)');
  assertHidden(cellOf(out, '2025-01', 'V1', 'Hire'), 'V1 Hire, ancestor that would reveal D01 by subtraction');

  // D01 exits 2: suppressed. The zero-person sibling D02 Exit and the ancestor V1 Exit are withheld too.
  assertHidden(cellOf(out, '2025-01', 'LD01', 'Exit'), 'D01 Exit of 2');
  assertHidden(cellOf(out, '2025-01', 'LD02', 'Exit'), 'D02 Exit (sibling breakdown withheld)');
  assertHidden(cellOf(out, '2025-01', 'V1', 'Exit'), 'V1 Exit, ancestor that would reveal D01 by subtraction');
});

test('missing prior hides the opening and turnover, but the current close stays safe', () => {
  const { seed, snapshots } = missingPriorFixture();
  const out = project(seed, snapshots);
  assertShape(out);

  const open = cellOf(out, '2025-01', 'ENT', 'Open');
  assert.equal(open.state, 'incomplete', 'Open without a prior close is incomplete, not zero');
  assert.equal(open.amount, null);
  for (const metric of ['Hire', 'Exit', 'In', 'Out']) {
    const cell = cellOf(out, '2025-01', 'ENT', metric);
    assert.equal(cell.state, 'incomplete', `${metric} must not reveal the opening by movement arithmetic`);
    assert.equal(cell.amount, null);
  }
  assertAvailable(cellOf(out, '2025-01', 'ENT', 'Close'), 20, 'enterprise Close is a separately safe cell');
  assertAvailable(cellOf(out, '2025-01', 'V1', 'Close'), 20, 'division Close is a separately safe cell');
  assert.equal(pairsOf(out, '2025-01').length, 0, 'missing prior blocks the pair breakdown');
});

test('an exact prior edition is permitted and a differing one fails closed', () => {
  const { seed, snapshots } = fiveMoverFixture();
  const first = project(seed, snapshots);

  assertAvailable(cellOf(first, '2025-01', 'LD02', 'Close'), 15, 'D02 Close in the released edition');

  const again = project(seed, snapshots, first);
  assert.deepEqual(again, first, 'the same released edition must be accepted unchanged');

  const tampered = structuredClone(first);
  const cell = tampered.Cell.find((c) => c.state === 'available' && c.amount !== null);
  assert.ok(cell, 'fixture sanity: an available cell exists to change');
  cell.amount += 1;
  projectError(seed, snapshots, tampered);
});

test('real seed: exactly 24 nonbaseline months, 816 scopes, 4896 cells, all 24 enterprise comparisons and a safe drill', () => {
  const out = run('real', {});
  assertImportable(out);
  assert.equal(out.error, undefined, `real seed projection failed: ${out.error}: ${out.message}`);
  const { projection, closeCounts, periodMonths } = out.ok;
  assertShape(projection);

  // Oracle: the seed is the 2024-12 baseline plus 24 nonbaseline months. Only the 24 publish.
  const BASELINE = '2024-12-01';
  assert.equal(periodMonths.length, 25, 'fixture sanity: baseline plus 24 nonbaseline months');
  assert.equal(periodMonths[0], BASELINE, 'fixture sanity: the baseline is the first period');
  const nonbaseline = periodMonths.slice(1);
  assert.equal(nonbaseline.length, 24, 'exactly 24 nonbaseline months');
  const published = [...new Set(projection.SafePath.map((s) => s.month))].sort();
  assert.deepEqual(published, [...nonbaseline].sort(), 'published months are exactly the 24 nonbaseline months, with no baseline');

  // Totals: 24 months by 34 paths is 816 scopes; six metrics on each scope is 4896 cells.
  assert.equal(projection.SafePath.length, 816, 'SafePath holds 24 months by 34 paths');
  assert.equal(projection.Cell.length, 4896, 'Cell holds 816 scopes by six metrics');

  // Structure: every published month holds the full 34-path tree with 24 department leaves.
  const byMonth = new Map();
  for (const s of projection.SafePath) byMonth.set(s.month, [...(byMonth.get(s.month) ?? []), s]);
  for (const [month, rows] of byMonth) {
    assert.equal(rows.length, 34, `${month} path count`);
    assert.equal(rows.filter((r) => r.level === 'department').length, 24, `${month} department count`);
  }

  // Enterprise opening equals the prior close and enterprise closing equals the current close.
  // All 24 comparisons run; a missing close fails here and is never skipped.
  for (const cur of nonbaseline) {
    assert.ok(closeCounts[cur] !== undefined, `fixture sanity: a close exists for ${cur}`);
  }
  let checked = 0;
  for (let i = 1; i < periodMonths.length; i++) {
    const cur = periodMonths[i].slice(0, 7);
    const prev = periodMonths[i - 1];
    assertAvailable(cellOf(projection, cur, 'ENT', 'Close'), closeCounts[periodMonths[i]], `enterprise Close ${cur}`);
    assertAvailable(cellOf(projection, cur, 'ENT', 'Open'), closeCounts[prev], `enterprise Open ${cur}`);
    checked += 1;
  }
  assert.equal(checked, 24, 'all 24 enterprise opening and closing comparisons are checked');

  // A useful drill: each nonbaseline month releases at least one department closing count.
  for (const month of nonbaseline) {
    const cells = deptCells(projection, month.slice(0, 7)).filter((c) => c.metric === 'Close' && c.state === 'available');
    assert.ok(cells.length >= 1, `${month} has no safe department closing cell`);
  }
});

test('hidden four-person pair with every boundary leg at least five: no pair and department cells suppressed', () => {
  const { seed, snapshots } = boundaryLegsFixture();
  const out = project(seed, snapshots);
  assertShape(out);

  // Division of 60 stays visible: no movement crosses the V1 boundary, so 60 to 60 in both months.
  for (const m of ['2025-01', '2025-02']) {
    assertAvailable(cellOf(out, m, 'V1', 'Open'), 60, `V1 Open ${m}`);
    assertAvailable(cellOf(out, m, 'V1', 'Close'), 60, `V1 Close ${m}`);
  }
  for (const metric of ['Hire', 'Exit', 'In', 'Out']) {
    assertAvailable(cellOf(out, '2025-01', 'V1', metric), 0, `V1 ${metric} Jan`);
  }

  // The A to B pair holds four people, so the Pair breakdown is blocked for January.
  assert.equal(pairsOf(out, '2025-01').length, 0, 'no Pair row may publish while the A to B pair holds four people');

  // Every department headcount and flow in January and in the adjacent February is hidden,
  // including the boundary legs (A Out 10, C In 6) that are each five or more.
  for (const m of ['2025-01', '2025-02']) {
    const cells = deptCells(out, m);
    assert.equal(cells.length, 18, `three departments times six metrics in ${m}`);
    for (const c of cells) assertHidden(c, `department ${c.metric} ${m}`);
  }
});

test('small hire of two into a stable division: no ancestor Open and Close pair discloses the two', () => {
  const { seed, snapshots } = smallHireFixture();
  const out = project(seed, snapshots);
  assertShape(out);

  // The hire of two into D01 is itself withheld at its department.
  assertHidden(cellOf(out, '2025-01', 'LD01', 'Hire'), 'D01 Hire of 2');

  // Reading rule: across January and February, the published Open and Close amounts of one
  // ancestor must never differ by two. Feb Open equals Jan Close, so the adjacent month counts.
  for (const pid of ['ENT', 'R1', 'V1']) {
    const published = [
      cellOf(out, '2025-01', pid, 'Open'),
      cellOf(out, '2025-01', pid, 'Close'),
      cellOf(out, '2025-02', pid, 'Open'),
      cellOf(out, '2025-02', pid, 'Close'),
    ]
      .filter((c) => c.state === 'available')
      .map((c) => c.amount);
    for (const a of published) {
      for (const b of published) {
        assert.notEqual(b - a, 2, `${pid} published Open/Close amounts ${a} and ${b} disclose the hire of 2`);
      }
    }
  }
});

test('an incomplete period fails closed with ValueError', () => {
  const { seed, snapshots } = fiveMoverFixture();
  const incomplete = structuredClone(seed);
  const january = incomplete.Period.find((p) => p.month === '2025-01-01');
  assert.ok(january, 'fixture sanity: the January period exists');
  january.complete = false;
  projectError(incomplete, snapshots);
});

test('a previous edition with a zero amount replaced by false is rejected', () => {
  const { seed, snapshots } = fiveMoverFixture();
  const first = project(seed, snapshots);

  // Python treats False == 0, so a bare equality check would accept this tampered edition.
  const tampered = structuredClone(first);
  const zero = tampered.Cell.find((c) => c.state === 'available' && c.amount === 0);
  assert.ok(zero, 'fixture sanity: an available cell with amount zero exists');
  zero.amount = false;
  projectError(seed, snapshots, tampered);
});

// ---- Person tokens hidden inside otherwise valid labels and identifiers. ----

// Rewrites one pathId and every parentId that points at it. The hierarchy stays valid.
function renamePath(seed, from, to) {
  const Path = seed.Path.map((p) => ({
    ...p,
    pathId: p.pathId === from ? to : p.pathId,
    parentId: p.parentId === from ? to : p.parentId,
  }));
  return { ...seed, Path };
}

function relabelPath(seed, pathId, label) {
  const Path = seed.Path.map((p) => (p.pathId === pathId ? { ...p, label } : p));
  return { ...seed, Path };
}

// Asserts the one outcome: ValueError naming the exact field, never the token itself.
function assertRejectsField(seed, snapshots, field) {
  const out = run('fixture', { seed, snapshots });
  assertImportable(out);
  assert.equal(out.error, 'ValueError', `expected ValueError naming ${field}, got ${out.error ?? 'a result'}: ${out.message ?? ''}`);
  assert.ok(out.message.includes(field), `message must name ${field}: ${out.message}`);
  assert.doesNotMatch(out.message, PERSON_TOKEN, 'error messages must not carry person keys');
}

test('a person token embedded without a word boundary in a path label fails closed with ValueError', () => {
  const { seed, snapshots } = fiveMoverFixture();
  project(seed, snapshots); // the unmodified hierarchy is valid
  assert.match('TeamP001', PERSON_TOKEN, 'fixture sanity: the token is embedded with no boundary');

  assertRejectsField(relabelPath(seed, 'V1', 'TeamP001'), snapshots, 'Path.label');
});

test('a person token embedded without a word boundary in a path id fails closed with ValueError', () => {
  const { seed, snapshots } = fiveMoverFixture();
  project(seed, snapshots); // the unmodified hierarchy is valid

  assertRejectsField(renamePath(seed, 'V1', 'Team_P001'), snapshots, 'Path.pathId');
});

test('an oversized previous dict subclass whose __iter__ raises is rejected with ValueError before iteration', () => {
  const { seed, snapshots } = fiveMoverFixture();
  project(seed, snapshots); // the same inputs without a hostile previous are valid

  const out = run('hostile-previous', { seed, snapshots });
  assertImportable(out);
  assert.equal(out.error, 'ValueError', `expected ValueError before iteration, got ${out.error ?? 'a result'}: ${out.message ?? ''}`);
  assert.match(out.message, /previous/, 'message must name previous');
  assert.doesNotMatch(out.message, PERSON_TOKEN, 'error messages must not carry person keys');
});
