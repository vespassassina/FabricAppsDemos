import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// E02 HR bridge (designs 02.md, seed step 3). Interface under test:
//   hr_bridge.reconcile(seed, snapshots) returns a list with one row per nonbaseline month and path:
//   {month: 'YYYY-MM-01', pathId, Open, Hire, Exit, In, Out, Close,
//    contributors: {Open, Hire, Exit, In, Out, Close -> integer count of distinct personKeys}}.
//   Hire, Exit, In and Out count events, one per move ID. contributors counts distinct people
//   for each measure. Open and Close count distinct people. No row carries person keys.
//   Open and contributors.Open are null only when the prior close is missing.
//   Invalid data or absent current evidence raises ValueError.
// Expected values are hand-derived in the fixture comments, never copied from the producer.
const GENERATORS = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'fabric', 'generators');
const TIMEOUT_MS = 120_000;
const KEYS = ['Open', 'Hire', 'Exit', 'In', 'Out', 'Close'];
const ROW_KEYS = ['Close', 'Exit', 'Hire', 'In', 'Open', 'Out', 'contributors', 'month', 'pathId'];

// One harness for both modes. A missing module comes back as importError, so a discovery
// failure is never mistaken for a behavioural result. The real-seed mode runs an independent
// oracle in Python and returns counts and field names only, never person keys.
const HARNESS = `
import json, sys
KEYS = ['Open', 'Hire', 'Exit', 'In', 'Out', 'Close']

def oracle(seed, snaps):
    prior = dict((p['month'], p['prior']) for p in seed['Period'])
    by_month = {}
    for s in snaps:
        by_month.setdefault(s['month'], {})[s['personKey']] = s['deptId']
    expected = {}
    for month, pm in prior.items():
        if pm is None:
            continue
        paths = [p for p in seed['Path'] if p['month'] == month]
        parent = dict((p['pathId'], p['parentId']) for p in paths)
        leaf = dict((p['deptId'], p['pathId']) for p in paths if p['level'] == 'department')
        moves = [v for v in seed['Movement'] if v['effective'][:7] == month[:7]]
        opened = by_month.get(pm, {})
        closed = by_month.get(month, {})
        for p in paths:
            pid = p['pathId']
            def inside(dept, pid=pid, leaf=leaf, parent=parent):
                cur = leaf.get(dept)
                while cur is not None:
                    if cur == pid:
                        return True
                    cur = parent[cur]
                return False
            ev = {
                'Hire': [v['personKey'] for v in moves if v['kind'] == 'hire' and inside(v['toDept'])],
                'Exit': [v['personKey'] for v in moves if v['kind'] == 'exit' and inside(v['fromDept'])],
                'In': [v['personKey'] for v in moves if v['kind'] == 'transfer' and not inside(v['fromDept']) and inside(v['toDept'])],
                'Out': [v['personKey'] for v in moves if v['kind'] == 'transfer' and inside(v['fromDept']) and not inside(v['toDept'])],
            }
            people = {
                'Open': [k for k, d in opened.items() if inside(d)],
                'Close': [k for k, d in closed.items() if inside(d)],
            }
            counts = {'Open': len(people['Open']), 'Close': len(people['Close'])}
            contrib = {'Open': set(people['Open']), 'Close': set(people['Close'])}
            for k in ['Hire', 'Exit', 'In', 'Out']:
                counts[k] = len(ev[k])
                contrib[k] = set(ev[k])
            expected[(month, pid)] = (counts, contrib)
    return expected

def compare(rows, expected):
    got = dict(((r['month'], r['pathId']), r) for r in rows)
    bad = []
    for key in sorted(expected):
        counts, contrib = expected[key]
        r = got.get(key)
        if r is None:
            bad.append([key[0], key[1], 'missing'])
            continue
        for k in KEYS:
            if r[k] != counts[k] or r['contributors'][k] != len(contrib[k]):
                bad.append([key[0], key[1], k])
    return bad, len(got) - len(expected)

def real():
    import hr_close, hr_spells
    seed = hr_spells.generate()
    snaps = hr_close.replay(seed, None)['Snapshot']
    rows = hr_bridge.reconcile(seed, snaps)
    bad, extra = compare(rows, oracle(seed, snaps))
    kinds = {}
    for v in seed['Movement']:
        month = v['effective'][:7] + '-01'
        kinds.setdefault(month, {})
        kinds[month][v['kind']] = kinds[month].get(v['kind'], 0) + 1
    summary = []
    for r in rows:
        item = {'month': r['month'], 'pathId': r['pathId']}
        for k in KEYS:
            item[k] = r[k]
        item['contributors'] = dict((k, r['contributors'][k]) for k in KEYS)
        summary.append(item)
    per_person = {}
    for v in seed['Movement']:
        cell = (v['effective'][:7], v['personKey'])
        per_person[cell] = per_person.get(cell, 0) + 1
    repeats = sum(1 for n in per_person.values() if n > 1)
    return {'rows': summary, 'mismatches': bad[:10], 'mismatchCount': len(bad), 'extraRows': extra, 'kinds': kinds, 'repeatPersonMonths': repeats}

try:
    import hr_bridge
    payload = json.load(sys.stdin)
    if sys.argv[1] == 'real':
        out = real()
    else:
        out = hr_bridge.reconcile(payload['seed'], payload['snapshots'])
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
    maxBuffer: 16 * 1024 * 1024,
    encoding: 'utf8',
  });
  assert.equal(proc.error, undefined, `python did not run or timed out: ${proc.error?.message}`);
  assert.equal(proc.status, 0, `python exited ${proc.status}: ${String(proc.stderr).slice(-400)}`);
  return JSON.parse(proc.stdout);
}

function assertImportable(out) {
  assert.equal(out.importError, undefined, `hr_bridge not importable (missing module?): ${out.importError}`);
}

function reconcile(seed, snapshots) {
  const out = run('fixture', { seed, snapshots });
  assertImportable(out);
  assert.equal(out.error, undefined, `reconcile failed: ${out.error}: ${out.message}`);
  return out.ok;
}

// Only the outcome is ValueError. The message must name fields, never a person key.
function reconcileError(seed, snapshots) {
  const out = run('fixture', { seed, snapshots });
  assertImportable(out);
  assert.equal(out.error, 'ValueError', `expected ValueError, got ${out.error ?? 'a result'}: ${out.message ?? ''}`);
  assert.ok(out.message, 'ValueError must state what failed');
  assert.doesNotMatch(out.message, /P\d{3}/, 'error messages must not carry person keys');
}

// ---- Compact fixture builders. Person keys are P001..P130 and departments D01..D03. ----

const pad = (n) => String(n).padStart(3, '0');
const key = (n) => `P${pad(n)}`;
const people = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => key(from + i));

// Departments D01 and D02 share division V1; D03 sits in V2. All under region R1.
const DEPT_DIV = { D01: 'V1', D02: 'V1', D03: 'V2' };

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

// hierarchies[i] maps each department to its division in months[i].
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

// groups: [fromPerson, toPerson, deptId] inclusive ranges.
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

function snapshotRows(ym, deptOf) {
  return [...deptOf]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([personKey, deptId]) => ({ month: `${ym}-01`, personKey, deptId, bandId: 'B40', fteTicks: 40 }));
}

function rowOf(rows, month, pathId) {
  const row = rows.find((r) => r.month === month && r.pathId === pathId);
  assert.ok(row, `missing row ${month} ${pathId}`);
  return row;
}

function assertCounts(row, want) {
  for (const k of Object.keys(want)) assert.equal(row[k], want[k], `${row.pathId} ${k}`);
}

function assertContributors(row, want) {
  for (const k of Object.keys(want)) assert.equal(row.contributors[k], want[k], `${row.pathId} contributors.${k}`);
}

const memo = (fn) => {
  let value;
  let done = false;
  return () => {
    if (!done) {
      value = fn();
      done = true;
    }
    return value;
  };
};

// Fixture A: 100 + 10 - 5 + 10 - 5 = 110 in division V1 for January 2025.
//   Dec close: P001-P060 in D01, P061-P100 in D02, P101-P120 in D03 (120 people).
//   Hires P121-P130 into D01. Exits P001-P005 from D01 (external).
//   Inbound P101-P110 from D03 to D01. Outbound P011-P015 from D01 to D03.
//   Internal (cancel at V1): P030-P032 D01 to D02, and P061 D02 to D01.
//   Jan close: D01 68, D02 42, D03 15 (125 in total = 120 + 10 - 5).
function bridgeFixture() {
  const dec = place([[1, 60, 'D01'], [61, 100, 'D02'], [101, 120, 'D03']]);
  const moves = movesOf([
    ...people(121, 130).map((k) => [k, '2025-01-02', null, 'D01']),
    ...people(101, 110).map((k) => [k, '2025-01-10', 'D03', 'D01']),
    ...people(11, 15).map((k) => [k, '2025-01-10', 'D01', 'D03']),
    ...people(30, 32).map((k) => [k, '2025-01-10', 'D01', 'D02']),
    ['P061', '2025-01-10', 'D02', 'D01'],
    ...people(1, 5).map((k) => [k, '2025-01-16', 'D01', null]),
  ]);
  const jan = applyMoves(dec, moves);
  assert.equal(jan.size, 125, 'fixture sanity: January close is 125 people');
  return {
    seed: seedOf(['2024-12', '2025-01'], [DEPT_DIV, DEPT_DIV], moves),
    snapshots: [...snapshotRows('2024-12', dec), ...snapshotRows('2025-01', jan)],
  };
}

// Fixture B: four people in D01. P001 moves D01 to D02, back to D01, then to D02 again.
//   P002-P004 each move D01 to D02 once. Events: D01 out 5 (4 people), D02 in 5 (4 people).
//   Both departments sit in V1, and D03 is empty in both months.
function repeatFixture() {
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
  assert.equal(jan.size, 4, 'fixture sanity: all four people end in D02');
  return {
    seed: seedOf(['2024-12', '2025-01'], [DEPT_DIV, DEPT_DIV], moves),
    snapshots: [...snapshotRows('2024-12', dec), ...snapshotRows('2025-01', jan)],
  };
}

// Fixture C: no movement. D02 moves from V1 to V2 on 1 Feb 2025 (reorganisation only).
//   Dec and Jan: P001 in D01 (V1), P002 in D02 (V1), P003 in D03 (V2).
//   Feb: P001 in V1; P002 and P003 in V2. The restated V1 opening is 1, not 2.
function reorgFixture() {
  const close = place([[1, 1, 'D01'], [2, 2, 'D02'], [3, 3, 'D03']]);
  const febHierarchy = { D01: 'V1', D02: 'V2', D03: 'V2' };
  return {
    seed: seedOf(['2024-12', '2025-01', '2025-02'], [DEPT_DIV, DEPT_DIV, febHierarchy], []),
    snapshots: [
      ...snapshotRows('2024-12', close),
      ...snapshotRows('2025-01', close),
      ...snapshotRows('2025-02', close),
    ],
  };
}

// Fixture D: the December close is missing. January has a hire P003 into D01.
//   Jan close: P001 and P003 in D01, P002 in D02 (3 people).
function missingPriorFixture() {
  const dec = place([[1, 1, 'D01'], [2, 2, 'D02']]);
  const moves = movesOf([['P003', '2025-01-08', null, 'D01']]);
  const jan = applyMoves(dec, moves);
  return {
    seed: seedOf(['2024-12', '2025-01'], [DEPT_DIV, DEPT_DIV], moves),
    snapshots: snapshotRows('2025-01', jan),
  };
}

// Small valid base for invalid-input tests: P001 moves D01 to D02 on 10 January.
function smallFixture() {
  const dec = place([[1, 1, 'D01'], [2, 2, 'D02']]);
  const moves = movesOf([['P001', '2025-01-10', 'D01', 'D02']]);
  const jan = applyMoves(dec, moves);
  return {
    seed: seedOf(['2024-12', '2025-01'], [DEPT_DIV, DEPT_DIV], moves),
    snapshots: [...snapshotRows('2024-12', dec), ...snapshotRows('2025-01', jan)],
  };
}

const bridgeRows = memo(() => {
  const fx = bridgeFixture();
  return reconcile(fx.seed, fx.snapshots);
});
const repeatRows = memo(() => {
  const fx = repeatFixture();
  return reconcile(fx.seed, fx.snapshots);
});
const reorgRows = memo(() => {
  const fx = reorgFixture();
  return reconcile(fx.seed, fx.snapshots);
});
const missingRows = memo(() => {
  const fx = missingPriorFixture();
  return reconcile(fx.seed, fx.snapshots);
});

// ---- Hand-derived fixture A (January 2025) ----

test('bridge: one row per nonbaseline month and path with the agreed keys', () => {
  const rows = bridgeRows();
  assert.equal(rows.length, 7, 'ENT, R1, V1, V2 and three departments for January 2025 only');
  assert.deepEqual(rows.map((r) => r.pathId).sort(), ['ENT', 'LD01', 'LD02', 'LD03', 'R1', 'V1', 'V2']);
  for (const r of rows) {
    assert.deepEqual(Object.keys(r).sort(), ROW_KEYS);
    assert.deepEqual(Object.keys(r.contributors).sort(), [...KEYS].sort());
    for (const k of KEYS) {
      const c = r.contributors[k];
      assert.ok(Number.isSafeInteger(c) && c >= 0, `${r.pathId} contributors.${k} must be a count, got ${c}`);
    }
    assert.equal(r.month, '2025-01-01', 'the 2024-12 baseline is never returned');
  }
});

test('bridge: every row satisfies opening + hires - exits + in - out = closing', () => {
  const rows = bridgeRows();
  assert.ok(rows.length > 0, 'an empty result would satisfy the identity vacuously');
  for (const r of rows) {
    assert.equal(r.Open + r.Hire - r.Exit + r.In - r.Out, r.Close, `${r.pathId}`);
  }
});

test('bridge: division V1 reads 100 + 10 - 5 + 10 - 5 = 110 with hand-derived contributor counts', () => {
  const v1 = rowOf(bridgeRows(), '2025-01-01', 'V1');
  assertCounts(v1, { Open: 100, Hire: 10, Exit: 5, In: 10, Out: 5, Close: 110 });
  assertContributors(v1, { Open: 100, Hire: 10, Exit: 5, In: 10, Out: 5, Close: 110 });
});

test('bridge: department rows keep internal transfers that the division cancels', () => {
  const rows = bridgeRows();
  const d01 = rowOf(rows, '2025-01-01', 'LD01');
  assertCounts(d01, { Open: 60, Hire: 10, Exit: 5, In: 11, Out: 8, Close: 68 });
  assertContributors(d01, { Open: 60, Hire: 10, Exit: 5, In: 11, Out: 8, Close: 68 });

  const d02 = rowOf(rows, '2025-01-01', 'LD02');
  assertCounts(d02, { Open: 40, Hire: 0, Exit: 0, In: 3, Out: 1, Close: 42 });
  assertContributors(d02, { Open: 40, Hire: 0, Exit: 0, In: 3, Out: 1, Close: 42 });

  const d03 = rowOf(rows, '2025-01-01', 'LD03');
  assertCounts(d03, { Open: 20, Hire: 0, Exit: 0, In: 5, Out: 10, Close: 15 });
  assertContributors(d03, { Open: 20, Hire: 0, Exit: 0, In: 5, Out: 10, Close: 15 });
});

test('bridge: division V2 and the enterprise carry only boundary flows, never internal ones', () => {
  const rows = bridgeRows();
  const v2 = rowOf(rows, '2025-01-01', 'V2');
  assertCounts(v2, { Open: 20, Hire: 0, Exit: 0, In: 5, Out: 10, Close: 15 });
  assertContributors(v2, { Open: 20, Hire: 0, Exit: 0, In: 5, Out: 10, Close: 15 });
  const ent = rowOf(rows, '2025-01-01', 'ENT');
  assertCounts(ent, { Open: 120, Hire: 10, Exit: 5, In: 0, Out: 0, Close: 125 });
  assertContributors(ent, { Open: 120, Hire: 10, Exit: 5, In: 0, Out: 0, Close: 125 });
});

// ---- Repeated movers: events count per move ID, contributors per distinct person ----

test('bridge: a repeat mover adds one event per move but one contributor per person', () => {
  const rows = repeatRows();
  const d01 = rowOf(rows, '2025-01-01', 'LD01');
  assertCounts(d01, { Open: 4, Hire: 0, Exit: 0, In: 1, Out: 5, Close: 0 });
  assertContributors(d01, { Open: 4, Hire: 0, Exit: 0, In: 1, Out: 4, Close: 0 });

  const d02 = rowOf(rows, '2025-01-01', 'LD02');
  assertCounts(d02, { Open: 0, Hire: 0, Exit: 0, In: 5, Out: 1, Close: 4 });
  assertContributors(d02, { Open: 0, Hire: 0, Exit: 0, In: 4, Out: 1, Close: 4 });
});

test('bridge: moves that stay inside one division leave its boundary flows at zero', () => {
  const rows = repeatRows();
  const v1 = rowOf(rows, '2025-01-01', 'V1');
  assertCounts(v1, { Open: 4, Hire: 0, Exit: 0, In: 0, Out: 0, Close: 4 });
  assertContributors(v1, { Open: 4, Hire: 0, Exit: 0, In: 0, Out: 0, Close: 4 });
  const v2 = rowOf(rows, '2025-01-01', 'V2');
  assertCounts(v2, { Open: 0, Hire: 0, Exit: 0, In: 0, Out: 0, Close: 0 });
});

// ---- Reorganisation: restated openings, no ghost transfers ----

test('bridge: a reorganisation restates division openings without manufacturing transfers', () => {
  const rows = reorgRows();
  const janV1 = rowOf(rows, '2025-01-01', 'V1');
  assertCounts(janV1, { Open: 2, In: 0, Out: 0, Close: 2 });
  assertContributors(janV1, { Open: 2, In: 0, Out: 0, Close: 2 });

  const febV1 = rowOf(rows, '2025-02-01', 'V1');
  assertCounts(febV1, { Open: 1, Hire: 0, Exit: 0, In: 0, Out: 0, Close: 1 });
  assertContributors(febV1, { Open: 1, Hire: 0, Exit: 0, In: 0, Out: 0, Close: 1 });

  const febV2 = rowOf(rows, '2025-02-01', 'V2');
  assertCounts(febV2, { Open: 2, Hire: 0, Exit: 0, In: 0, Out: 0, Close: 2 });
  assertContributors(febV2, { Open: 2, Hire: 0, Exit: 0, In: 0, Out: 0, Close: 2 });

  const febD02 = rowOf(rows, '2025-02-01', 'LD02');
  assertCounts(febD02, { Open: 1, In: 0, Out: 0, Close: 1 });
  assertContributors(febD02, { Open: 1, In: 0, Out: 0, Close: 1 });
});

// ---- Missing prior close: Open null, current close preserved ----

test('bridge: a missing prior close nulls Open only and keeps the current close', () => {
  const rows = missingRows();
  const ent = rowOf(rows, '2025-01-01', 'ENT');
  assert.equal(ent.Open, null, 'Open must be null without a prior snapshot');
  assert.equal(ent.contributors.Open, null, 'contributors.Open must be null too');
  assertCounts(ent, { Hire: 1, Exit: 0, In: 0, Out: 0, Close: 3 });
  assertContributors(ent, { Hire: 1, Exit: 0, In: 0, Out: 0, Close: 3 });

  const d01 = rowOf(rows, '2025-01-01', 'LD01');
  assert.equal(d01.Open, null);
  assert.equal(d01.contributors.Open, null);
  assertCounts(d01, { Hire: 1, Close: 2 });
  assertContributors(d01, { Hire: 1, Close: 2 });
});

// ---- Invalid evidence and data: ValueError ----

test('bridge: absent current evidence (no January close rows) raises ValueError', () => {
  const fx = smallFixture();
  reconcileError(fx.seed, fx.snapshots.filter((s) => s.month === '2024-12-01'));
});

test('bridge: wrong closing membership with matching department counts raises ValueError', () => {
  // Counts per department match (one person each), but no movement explains P001 and P002 swapping.
  const dec = place([[1, 1, 'D01'], [2, 2, 'D02']]);
  const swapped = place([[1, 1, 'D02'], [2, 2, 'D01']]);
  reconcileError(seedOf(['2024-12', '2025-01'], [DEPT_DIV, DEPT_DIV], []), [
    ...snapshotRows('2024-12', dec),
    ...snapshotRows('2025-01', swapped),
  ]);
});

test('bridge: one person listed twice in a closing snapshot raises ValueError', () => {
  const fx = smallFixture();
  fx.snapshots.push({ month: '2025-01-01', personKey: 'P002', deptId: 'D01', bandId: 'B40', fteTicks: 40 });
  reconcileError(fx.seed, fx.snapshots);
});

test('bridge: duplicate move IDs raise ValueError rather than counting an event twice', () => {
  const fx = smallFixture();
  fx.seed.Movement.push({ ...fx.seed.Movement[0] });
  reconcileError(fx.seed, fx.snapshots);
});

const BAD_PATHS = {
  'a department leaf naming an unknown department': (s) => {
    s.Path.find((p) => p.pathId === 'LD02').deptId = 'D09';
  },
  'two leaf paths for one department in one month': (s) => {
    s.Path.push({ ...s.Path.find((p) => p.pathId === 'LD01'), pathId: 'LD01B' });
  },
  'a division whose parent path is missing': (s) => {
    s.Path.find((p) => p.pathId === 'V1').parentId = 'R9';
  },
  'an unknown hierarchy level': (s) => {
    s.Path.find((p) => p.pathId === 'V2').level = 'cluster';
  },
  'a path row for a month with no Period': (s) => {
    s.Path.push({ ...s.Path[0], month: '2026-01-01' });
  },
};
for (const [name, mutate] of Object.entries(BAD_PATHS)) {
  test(`bridge rejects ${name} with ValueError`, () => {
    const fx = smallFixture();
    mutate(fx.seed);
    reconcileError(fx.seed, fx.snapshots);
  });
}

const BAD_MOVES = {
  'a hire that names an origin': (s) => {
    s.Movement = [{ ...s.Movement[0], kind: 'hire' }];
  },
  'an exit that names a destination': (s) => {
    s.Movement = [{ ...s.Movement[0], kind: 'exit' }];
  },
  'a transfer into a department missing from Department': (s) => {
    s.Movement[0].toDept = 'D09';
  },
  'a transfer that stays in one department': (s) => {
    s.Movement[0].toDept = 'D01';
  },
  'a movement dated outside the Period months': (s) => {
    s.Movement[0].effective = '2025-03-02';
  },
  'a movement with an unknown kind': (s) => {
    s.Movement[0].kind = 'relocate';
  },
  'Movement that is not a list': (s) => {
    s.Movement = null;
  },
};
for (const [name, mutate] of Object.entries(BAD_MOVES)) {
  test(`bridge rejects ${name} with ValueError`, () => {
    const fx = smallFixture();
    mutate(fx.seed);
    reconcileError(fx.seed, fx.snapshots);
  });
}

// ---- No baseline: repeated hires must be rejected from the movements alone ----

// Fixture E: no December close. P003 is hired into D01 on 8 January (M001, seq 1), then hired
//   again into D02 with a new move ID, with no exit between. The January close lists P003 once
//   in D02, so the last destination matches the close and only the double hire is wrong.
function duplicateHireFixture(secondDay) {
  const moves = movesOf([
    ['P003', '2025-01-08', null, 'D01'],
    ['P003', secondDay, null, 'D02'],
  ]);
  const jan = applyMoves(new Map(), moves);
  assert.equal(jan.get('P003'), 'D02', 'fixture sanity: the last destination matches the January close');
  assert.equal(jan.size, 1, 'fixture sanity: one person in the January close');
  return {
    seed: seedOf(['2024-12', '2025-01'], [DEPT_DIV, DEPT_DIV], moves),
    snapshots: snapshotRows('2025-01', jan),
  };
}

// Same day gives the second hire seq 2. A later day keeps seq 1, so only the move ID differs.
for (const [name, day] of [['on the same day with sequence 2', '2025-01-08'], ['on a later day with sequence 1', '2025-01-20']]) {
  test(`bridge: no baseline and a second hire of one person ${name} raises ValueError`, () => {
    const fx = duplicateHireFixture(day);
    reconcileError(fx.seed, fx.snapshots);
  });
}

// Guard for the fix above: hire, exit and rehire is legal without a baseline and must stay accepted.
// Fixture F: P001 hired into D01 on 2 January, exits on 15 January, rehired into D02 on 20 January.
test('bridge: no baseline and a rehire after an exit is accepted and counts two hires, one exit', () => {
  const moves = movesOf([
    ['P001', '2025-01-02', null, 'D01'],
    ['P001', '2025-01-15', 'D01', null],
    ['P001', '2025-01-20', null, 'D02'],
  ]);
  const jan = applyMoves(new Map(), moves);
  const rows = reconcile(seedOf(['2024-12', '2025-01'], [DEPT_DIV, DEPT_DIV], moves), snapshotRows('2025-01', jan));
  const ent = rowOf(rows, '2025-01-01', 'ENT');
  assert.equal(ent.Open, null, 'Open is null without a prior close');
  assert.equal(ent.contributors.Open, null, 'contributors.Open is null without a prior close');
  assertCounts(ent, { Hire: 2, Exit: 1, In: 0, Out: 0, Close: 1 });
  assertContributors(ent, { Hire: 1, Exit: 1, Close: 1 });
  assertCounts(rowOf(rows, '2025-01-01', 'LD02'), { Hire: 1, Close: 1 });
});

// ---- List-valued kind: must be ValueError, never a leaked TypeError ----

for (const [name, value] of [['a list', ['transfer']], ['an object', { kind: 'transfer' }]]) {
  test(`bridge rejects a movement kind that is ${name} with ValueError`, () => {
    const fx = smallFixture();
    fx.seed.Movement[0].kind = value;
    reconcileError(fx.seed, fx.snapshots);
  });
}

// ---- Real seed: hr_spells.generate() replayed by hr_close.replay(seed, None)['Snapshot'] ----

let realCache;
function real() {
  realCache ??= run('real', {});
  assertImportable(realCache);
  assert.equal(realCache.error, undefined, `real seed failed: ${realCache.error}: ${realCache.message}`);
  return realCache.ok;
}

const sumOf = (rows, k) => rows.reduce((total, r) => total + r[k], 0);

test('real seed: reconcile returns 24 months by 34 paths and no baseline month', () => {
  const s = real();
  assert.equal(s.rows.length, 816);
  const months = [...new Set(s.rows.map((r) => r.month))].sort();
  assert.equal(months.length, 24);
  assert.equal(months[0], '2025-01-01');
  assert.equal(months.at(-1), '2026-12-01');
  for (const m of months) assert.equal(s.rows.filter((r) => r.month === m).length, 34, m);
});

test('real seed: every row agrees with an independent movement and close oracle', () => {
  const s = real();
  assert.equal(s.mismatchCount, 0, `mismatches (month, path, field): ${JSON.stringify(s.mismatches)}`);
  assert.equal(s.extraRows, 0);
});

test('real seed: every row satisfies the bridge identity', () => {
  const rows = real().rows;
  assert.ok(rows.length > 0, 'an empty result would satisfy the identity vacuously');
  for (const r of rows) {
    assert.equal(r.Open + r.Hire - r.Exit + r.In - r.Out, r.Close, `${r.month} ${r.pathId}`);
  }
});

test('real seed: enterprise January 2025 is 3000 + 30 - 20 = 3010 with no boundary transfers', () => {
  const ent = rowOf(real().rows, '2025-01-01', 'ENT');
  assertCounts(ent, { Open: 3000, Hire: 30, Exit: 20, In: 0, Out: 0, Close: 3010 });
});

test('real seed: enterprise December 2026 closes at 3360', () => {
  const ent = rowOf(real().rows, '2026-12-01', 'ENT');
  assert.equal(ent.Close, 3360);
});

test('real seed: department flows sum to the movement ledger in every month', () => {
  const s = real();
  for (const [month, kinds] of Object.entries(s.kinds)) {
    const depts = s.rows.filter((r) => r.month === month && r.pathId.startsWith('LD'));
    const ent = rowOf(s.rows, month, 'ENT');
    assert.equal(depts.length, 24, month);
    assert.equal(sumOf(depts, 'In'), kinds.transfer ?? 0, `${month} transfers in`);
    assert.equal(sumOf(depts, 'Out'), kinds.transfer ?? 0, `${month} transfers out`);
    assert.equal(sumOf(depts, 'Hire'), kinds.hire ?? 0, `${month} hires`);
    assert.equal(sumOf(depts, 'Exit'), kinds.exit ?? 0, `${month} exits`);
    assert.equal(sumOf(depts, 'Open'), ent.Open, `${month} opening partition`);
    assert.equal(sumOf(depts, 'Close'), ent.Close, `${month} closing partition`);
  }
});

test('real seed: division rows partition the enterprise and cancel their boundary flows', () => {
  const s = real();
  assert.ok(s.rows.length > 0, 'an empty result would pass the partition checks vacuously');
  for (const month of new Set(s.rows.map((r) => r.month))) {
    const divs = s.rows.filter((r) => r.month === month && /^V\d$/.test(r.pathId));
    const ent = rowOf(s.rows, month, 'ENT');
    assert.equal(divs.length, 6, month);
    assert.equal(sumOf(divs, 'Open'), ent.Open, `${month} opening partition`);
    assert.equal(sumOf(divs, 'Close'), ent.Close, `${month} closing partition`);
    assert.equal(sumOf(divs, 'In'), sumOf(divs, 'Out'), `${month} boundary flows must balance`);
  }
});

test('real seed: distinct contributor counts equal event counts because no person moves twice in a month', () => {
  const s = real();
  assert.ok(s.rows.length > 0, 'an empty result would pass the equality check vacuously');
  assert.equal(s.repeatPersonMonths, 0, 'precondition: no person has two moves in one month, so the equality below holds');
  for (const r of s.rows) {
    for (const k of KEYS) assert.equal(r.contributors[k], r[k], `${r.month} ${r.pathId} ${k}`);
  }
});

test('real seed: the January 2026 reorganisation restates division openings without ghost flows', () => {
  const s = real();
  const divs = (month) => s.rows.filter((r) => r.month === month && /^V\d$/.test(r.pathId));
  const dec25 = divs('2025-12-01');
  const jan26 = divs('2026-01-01');
  assert.equal(sumOf(jan26, 'Open'), rowOf(s.rows, '2025-12-01', 'ENT').Close, 'restated openings must partition the December close');
  const restated = jan26.filter((r) => r.Open !== dec25.find((d) => d.pathId === r.pathId).Close);
  assert.ok(restated.length >= 1, 'twelve departments change division, so at least one division opening must be restated');
  assert.equal(sumOf(jan26, 'In'), s.kinds['2026-01-01'].transfer, 'division inflows come from real transfers only');
  assert.equal(sumOf(jan26, 'Out'), s.kinds['2026-01-01'].transfer, 'division outflows come from real transfers only');
});
