import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// E02 headcount and cost projection (docs/experiences/02-hr.md, Data and model and
// Movement and disclosure; decisions D30 and D31).
// Small-fixture expectations are hand-derived from the fixture rules below and were
// confirmed against hr_close.replay and hr_publish.project_headcount. Real-seed
// expectations come from Python oracles: hr_close.replay and hr_publish, recomputed in
// the harness. No hr_metrics output is copied into an expectation.
const GENERATORS = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'fabric', 'generators');
const SMALL_TIMEOUT_MS = 60_000;
const REAL_TIMEOUT_MS = 300_000;
const MONTH = '2025-06-01';
const BIGINT_MAX = 2 ** 63 - 1;
const DEPTS = ['D01', 'D02', 'D03'];
const STATES = new Set(['available', 'empty', 'incomplete', 'suppressed']);
const TOP_KEYS = ['Cell', 'Pair', 'SafePath'];
const SAFEPATH_KEYS = ['label', 'level', 'month', 'parentKey', 'pathId', 'policy', 'scopeKey'];
const CELL_KEYS = ['amount', 'bandOrAll', 'metric', 'scopeKey', 'state'];
const PAIR_KEYS = ['destination', 'direction', 'events', 'origin', 'scopeKey'];
const ALL_METRICS = ['Open', 'Close', 'Hire', 'Exit', 'In', 'Out', 'ClosingTicks', 'DayTicks', 'Days', 'Base', 'Charges', 'Overtime', 'Cost'];

// One harness for every mode. A missing module comes back as importError, which the run()
// helper reports as a failed interface, not as a behavioural result.
const HARNESS = `
import hashlib
import json
import sys
from collections import defaultdict

mode = sys.argv[1]


def digest(demo):
    rows = sorted([d, k, c] for (d, k), c in demo.items())
    return hashlib.sha256(json.dumps(rows, separators=(',', ':')).encode('utf-8')).hexdigest()


def summarise_demo(demo):
    values = list(demo.values())
    dates = sorted({d for d, _k in demo})
    return {
        'count': len(demo),
        'keysOk': all(isinstance(k, tuple) and len(k) == 2 and all(isinstance(x, str) for x in k) for k in demo),
        'allInts': all(type(v) is int for v in values),
        'minCents': min(values) if values else None,
        'maxCents': max(values) if values else None,
        'firstDay': dates[0] if dates else None,
        'lastDay': dates[-1] if dates else None,
        'sha256': digest(demo) if demo else None,
    }


def d01_overtime(rep):
    totals = defaultdict(int)
    for r in rep['EmploymentMonth']:
        if r['deptId'] == 'D01':
            totals[r['month']] += r['overtimeCents']
    return {m: totals[m] for m in sorted(totals)}


try:
    import hr_metrics
    if mode == 'exports':
        out = {'project': callable(getattr(hr_metrics, 'project', None)),
               'demoOvertime': callable(getattr(hr_metrics, 'demo_overtime', None))}
    elif mode == 'project':
        p = json.load(sys.stdin)
        ov = p.get('overtime')
        if ov is not None and not p.get('rawOvertime'):
            ov = {(d, k): c for d, k, c in ov}
        out = hr_metrics.project(p['seed'], ov, previous=p.get('previous'))
    elif mode == 'demo':
        import hr_close, hr_spells
        seed = hr_spells.generate()
        demo = hr_metrics.demo_overtime(seed)
        rep = hr_close.replay(seed, demo)
        out = summarise_demo(demo)
        out['d01OvertimeCents'] = d01_overtime(rep)
    elif mode == 'real':
        import hr_close, hr_publish, hr_spells
        seed = hr_spells.generate()
        demo = hr_metrics.demo_overtime(seed)
        result = hr_metrics.project(seed, demo, previous=None)
        rep = hr_close.replay(seed, demo)
        emp = defaultdict(lambda: [0, 0, 0, 0, 0])
        for r in rep['EmploymentMonth']:
            e = emp[(r['month'], r['deptId'])]
            e[0] += r['fteDayTicks']
            e[1] += r['baseCents']
            e[2] += r['chargesCents']
            e[3] += r['overtimeCents']
            e[4] += r['costCents']
        closing = defaultdict(lambda: [0, 0])
        for r in rep['Snapshot']:
            for band in (r['bandId'], 'ALL'):
                c = closing[(r['month'], r['deptId'], band)]
                c[0] += 1
                c[1] += r['fteTicks']
        monthly = defaultdict(int)
        for (d, _k), c in demo.items():
            monthly[d[:7] + '-01'] += c
        head = ('Open', 'Close', 'Hire', 'Exit', 'In', 'Out')
        hp = hr_publish.project_headcount(seed, rep['Snapshot'])
        mine = sorted([c for c in result['Cell'] if c['metric'] in head and c['bandOrAll'] == 'ALL'],
                      key=lambda c: (c['scopeKey'], c['metric']))
        theirs = sorted(hp['Cell'], key=lambda c: (c['scopeKey'], c['metric']))
        text = json.dumps(result)
        out = {
            'result': result,
            'oracle': {
                'employment': [dict(month=m, deptId=d, dayTicks=e[0], base=e[1], charges=e[2], overtime=e[3], cost=e[4])
                               for (m, d), e in sorted(emp.items())],
                'closing': [dict(month=m, deptId=d, bandId=b, people=c[0], ticks=c[1])
                            for (m, d, b), c in sorted(closing.items())],
                'leaf': [dict(month=p['month'], deptId=p['deptId'], pathId=p['pathId'])
                         for p in seed['Path'] if p['level'] == 'department'],
                'demoMonthly': {m: monthly[m] for m in sorted(monthly)},
                'demo': summarise_demo(demo),
                'personKeyLeaks': sum(1 for p in seed['Person'] if ('"%s"' % p['personKey']) in text),
                'headcountMatches': {'SafePath': result['SafePath'] == hp['SafePath'],
                                     'Cell': mine == theirs,
                                     'Pair': result['Pair'] == hp['Pair']},
            },
        }
    elif mode == 'replay':
        import hr_close
        p = json.load(sys.stdin)
        out = hr_close.replay(p['seed'])
    else:
        raise SystemExit('unknown mode: ' + mode)
    print(json.dumps({'ok': out}))
except ImportError as e:
    print(json.dumps({'importError': str(e)}))
except Exception as e:
    print(json.dumps({'error': type(e).__name__, 'message': str(e)}))
`;

function run(mode, input = {}, timeout = SMALL_TIMEOUT_MS) {
  const proc = spawnSync('python', ['-B', '-c', HARNESS, mode], {
    cwd: GENERATORS,
    input: JSON.stringify(input),
    timeout,
    maxBuffer: 64 * 1024 * 1024,
    encoding: 'utf8',
  });
  assert.equal(proc.error, undefined, `python did not run or timed out: ${proc.error?.message}`);
  assert.equal(proc.status, 0, `python exited ${proc.status}: ${String(proc.stderr).slice(-400)}`);
  const out = JSON.parse(proc.stdout);
  assert.equal(out.importError, undefined, `hr_metrics is not importable (interface missing?): ${out.importError}`);
  return out;
}

// ---------- Fixtures -------------------------------------------------------------------

const FULL_BAND = { bandId: 'B40', weeklyHours: 40, referenceHours: 40, baseDayCents: 8000, chargeDayCents: 2000 };
const PART_BAND = { bandId: 'B20', weeklyHours: 20, referenceHours: 40, baseDayCents: 8000, chargeDayCents: 2000 };

const personKey = (n) => `P${String(n).padStart(3, '0')}`;
const deptOf = (n) => DEPTS[Math.floor((n - 1) / 30)];

// 90 full-time people, 30 per department, one 30-day June after a 31-day May baseline.
// Each person pays 8000 base and 2000 charges per day for 40 ticks: 10000 cents per person-day.
function fixture({ payrollThrough = '2025-06-30', bands = [FULL_BAND], band20 = [] } = {}) {
  const people = Array.from({ length: 90 }, (_, i) => i + 1);
  return {
    Period: [
      { month: '2025-05-01', prior: null, days: 31, closedAt: null, payrollThrough: '2025-05-31', complete: true },
      { month: MONTH, prior: '2025-05-01', days: 30, closedAt: null, payrollThrough, complete: true },
    ],
    Department: DEPTS.map((deptId) => ({ deptId, label: `Department ${deptId}` })),
    Band: bands,
    Person: people.map((n) => ({ personKey: personKey(n) })),
    Spell: people.map((n) => ({ spellId: `S${personKey(n)}`, personKey: personKey(n), start: '2024-01-01', endExclusive: null })),
    Contract: people.map((n) => ({
      spellId: `S${personKey(n)}`, start: '2024-01-01', endExclusive: null, bandId: band20.includes(n) ? 'B20' : 'B40',
    })),
    Movement: [],
    Opening: people.map((n) => ({ personKey: personKey(n), deptId: deptOf(n) })),
    Path: [
      { month: MONTH, pathId: 'E', parentId: null, level: 'enterprise', label: 'Enterprise', deptId: null },
      { month: MONTH, pathId: 'RG1', parentId: 'E', level: 'region', label: 'North region', deptId: null },
      { month: MONTH, pathId: 'DV1', parentId: 'RG1', level: 'division', label: 'Division one', deptId: null },
      ...DEPTS.map((d) => ({ month: MONTH, pathId: d, parentId: 'DV1', level: 'department', label: `Department ${d}`, deptId: d })),
    ],
  };
}

// Overtime entries are [date, personKey, cents]. Four people, six entries: P001 and P003 repeat.
const OT_FOUR = [
  ['2025-06-03', 'P001', 1000], ['2025-06-04', 'P001', 500], ['2025-06-10', 'P002', 700],
  ['2025-06-11', 'P003', 300], ['2025-06-12', 'P003', 200], ['2025-06-20', 'P004', 900],
];
const OT_FIVE = [...OT_FOUR, ['2025-06-21', 'P005', 400]];
const OT_D02_FIVE = [
  ['2025-06-05', 'P031', 100], ['2025-06-06', 'P032', 100], ['2025-06-07', 'P033', 100],
  ['2025-06-08', 'P034', 100], ['2025-06-09', 'P035', 100],
];

// ---------- Helpers --------------------------------------------------------------------

function project(seed, overtime = null, extra = {}) {
  const out = run('project', { seed, overtime, ...extra });
  assert.equal(out.error, undefined, `project failed: ${out.error}: ${out.message}`);
  return out.ok;
}

function projectError(seed, overtime = null, extra = {}) {
  const out = run('project', { seed, overtime, ...extra });
  assert.equal(out.error, 'ValueError', `expected ValueError, got ${out.error ?? 'a result'}: ${out.message ?? ''}`);
  assert.ok(out.message, 'ValueError must state what failed');
  return out.message;
}

function scopeOf(result, pathId, month = MONTH) {
  const hits = result.SafePath.filter((s) => s.pathId === pathId && s.month === month);
  assert.equal(hits.length, 1, `expected one ${pathId} scope in ${month}, found ${hits.length}`);
  return hits[0];
}

function cellOf(result, pathId, metric, band = 'ALL', month = MONTH) {
  const scope = scopeOf(result, pathId, month);
  const hits = result.Cell.filter((c) => c.scopeKey === scope.scopeKey && c.metric === metric && c.bandOrAll === band);
  assert.equal(hits.length, 1, `expected one ${metric}/${band} cell for ${pathId} in ${month}, found ${hits.length}`);
  return hits[0];
}

function expectAvailable(row, amount) {
  assert.equal(row.state, 'available', `expected available, got ${row.state}`);
  assert.equal(row.amount, amount);
}

function expectState(row, state) {
  assert.equal(row.state, state, `expected ${state}, got ${row.state}`);
  assert.equal(row.amount, null, 'only available cells carry an amount');
}

// Connected cuts for the department D01 in the small fixture: division, region, enterprise.
const D01_ANCESTORS = ['DV1', 'RG1', 'E'];

let smallFirst;
function smallBaseline() {
  smallFirst ??= project(fixture());
  // Guard: an empty projection would make every equality against it vacuous.
  assert.equal(smallFirst.Cell.length, 6 * 14, 'small baseline must hold 84 cells before it can serve as a golden');
  return smallFirst;
}

let realRun;
function real() {
  if (!realRun) {
    const out = run('real', {}, REAL_TIMEOUT_MS);
    assert.equal(out.error, undefined, `real projection failed: ${out.error}: ${out.message}`);
    realRun = out.ok;
  }
  return realRun;
}

let demoRun;
function demo() {
  if (!demoRun) {
    const out = run('demo', {}, REAL_TIMEOUT_MS);
    assert.equal(out.error, undefined, `demo_overtime or replay failed: ${out.error}: ${out.message}`);
    demoRun = out.ok;
  }
  return demoRun;
}

function leafPath(oracle, month, deptId) {
  const hits = oracle.leaf.filter((l) => l.month === month && l.deptId === deptId);
  assert.equal(hits.length, 1, `expected one leaf path for ${deptId} in ${month}`);
  return hits[0].pathId;
}

// ---------- Interface ------------------------------------------------------------------

test('hr_metrics exports project(seed, overtime, previous) and demo_overtime(seed)', () => {
  assert.deepEqual(run('exports'), { ok: { project: true, demoOvertime: true } });
});

// ---------- Small fixture: hand-derived values ------------------------------------------

test('small: enterprise totals are EUR 270000 over 108000 ticks, 90 average FTE and EUR 3000 per FTE', () => {
  const r = smallBaseline();
  expectAvailable(cellOf(r, 'E', 'Open'), 90);
  expectAvailable(cellOf(r, 'E', 'Close'), 90);
  expectAvailable(cellOf(r, 'E', 'ClosingTicks'), 3600);
  expectAvailable(cellOf(r, 'E', 'DayTicks'), 108000);
  expectAvailable(cellOf(r, 'E', 'Days'), 30);
  expectAvailable(cellOf(r, 'E', 'Base'), 21600000);
  expectAvailable(cellOf(r, 'E', 'Charges'), 5400000);
  expectAvailable(cellOf(r, 'E', 'Overtime'), 0);
  expectAvailable(cellOf(r, 'E', 'Cost'), 27000000);
  const cost = cellOf(r, 'E', 'Cost').amount;
  const dayTicks = cellOf(r, 'E', 'DayTicks').amount;
  const days = cellOf(r, 'E', 'Days').amount;
  assert.equal(dayTicks / (40 * days), 90, 'average FTE = ticks over 40 per day, over calendar days');
  assert.equal(cost / 100 / (dayTicks / (40 * days)), 3000, 'EUR per average FTE');
});

test('small: department D01 holds 30 people, 1200 closing ticks, 36000 day ticks and EUR 90000 cost', () => {
  const r = smallBaseline();
  expectAvailable(cellOf(r, 'D01', 'Close'), 30);
  expectAvailable(cellOf(r, 'D01', 'ClosingTicks'), 1200);
  expectAvailable(cellOf(r, 'D01', 'DayTicks'), 36000);
  expectAvailable(cellOf(r, 'D01', 'Base'), 7200000);
  expectAvailable(cellOf(r, 'D01', 'Charges'), 1800000);
  expectAvailable(cellOf(r, 'D01', 'Cost'), 9000000);
});

test('small: a B40-only band table is accepted and the enterprise B40 close is 90', () => {
  const r = smallBaseline();
  expectAvailable(cellOf(r, 'E', 'Close', 'B40'), 90);
});

test('small: output has exactly the SafePath, Cell and Pair columns, bounded and without person keys', () => {
  const r = smallBaseline();
  assert.deepEqual(Object.keys(r).sort(), TOP_KEYS);
  assert.equal(r.SafePath.length, 6, 'one month, enterprise, region, division and three departments');
  for (const s of r.SafePath) assert.deepEqual(Object.keys(s).sort(), SAFEPATH_KEYS);
  for (const c of r.Cell) assert.deepEqual(Object.keys(c).sort(), CELL_KEYS);
  for (const p of r.Pair) assert.deepEqual(Object.keys(p).sort(), PAIR_KEYS);
  assert.equal(r.Pair.length, 0, 'no transfers, so no directed pair rows');
  const allBand = r.Cell.filter((c) => c.bandOrAll === 'ALL');
  assert.equal(allBand.length, 6 * ALL_METRICS.length, 'every scope publishes each ALL metric once');
  assert.equal(r.Cell.length, 6 * (ALL_METRICS.length + 1), 'each scope has 13 ALL cells and one B40 close');
  const bandCells = r.Cell.filter((c) => c.bandOrAll !== 'ALL').map((c) => `${c.metric}|${c.bandOrAll}`).sort();
  assert.deepEqual(bandCells, Array(6).fill('Close|B40'), 'this fixture has a B40-only band table, so only B40 close exists');
  assert.equal(new Set(r.Cell.map((c) => `${c.scopeKey}|${c.metric}|${c.bandOrAll}`)).size, r.Cell.length, 'Cell key is unique');
  for (const c of r.Cell) {
    assert.ok(STATES.has(c.state), `unknown state ${c.state}`);
    if (c.state === 'available') assert.ok(Number.isSafeInteger(c.amount) && c.amount >= 0, 'available amounts are non-negative integers');
    else assert.equal(c.amount, null, 'only available cells carry an amount');
  }
  assert.doesNotMatch(JSON.stringify(r), /P\d{3}/, 'no person key shape anywhere in the projection');
});

test('small: two separate runs of the same input are byte-identical', () => {
  assert.equal(JSON.stringify(project(fixture())), JSON.stringify(smallBaseline()));
});

// ---------- Overtime: distinct contributors, complements and the five-person threshold --

test('overtime: four distinct people across six entries suppress D01 and enterprise overtime and cost', () => {
  const r = project(fixture(), OT_FOUR);
  expectState(cellOf(r, 'D01', 'Overtime'), 'suppressed');
  expectState(cellOf(r, 'D01', 'Cost'), 'suppressed');
  expectState(cellOf(r, 'E', 'Overtime'), 'suppressed');
  expectState(cellOf(r, 'E', 'Cost'), 'suppressed');
  expectAvailable(cellOf(r, 'D01', 'Base'), 7200000);
  expectAvailable(cellOf(r, 'D01', 'Charges'), 1800000);
  expectAvailable(cellOf(r, 'E', 'Base'), 21600000);
  expectAvailable(cellOf(r, 'D02', 'Overtime'), 0);
  expectAvailable(cellOf(r, 'D02', 'Cost'), 9000000);
});

test('overtime: five distinct people publish D01 and enterprise overtime and cost', () => {
  const r = project(fixture(), OT_FIVE);
  expectAvailable(cellOf(r, 'D01', 'Overtime'), 4000);
  expectAvailable(cellOf(r, 'D01', 'Cost'), 9004000);
  expectAvailable(cellOf(r, 'E', 'Overtime'), 4000);
  expectAvailable(cellOf(r, 'E', 'Cost'), 27004000);
});

test('overtime: a small department hides every connected ancestor that would reveal it by subtraction', () => {
  // D01 has four people, D02 has five and D03 has none. Enterprise, division and region each have
  // nine contributors, so their own threshold passes, but enterprise minus D02 reveals D01.
  const r = project(fixture(), [...OT_FOUR, ...OT_D02_FIVE]);
  expectState(cellOf(r, 'D01', 'Overtime'), 'suppressed');
  for (const pathId of D01_ANCESTORS) {
    expectState(cellOf(r, pathId, 'Overtime'), 'suppressed');
    expectState(cellOf(r, pathId, 'Cost'), 'suppressed');
  }
  expectAvailable(cellOf(r, 'D02', 'Overtime'), 500);
});

test('overtime: an empty mapping equals no overtime, and entry order does not change the output', () => {
  const none = project(fixture(), null);
  assert.equal(none.Cell.length, 6 * 14, 'no-overtime projection must hold 84 cells before equality is meaningful');
  assert.deepEqual(project(fixture(), []), none);
  assert.deepEqual(project(fixture(), [...OT_FIVE].reverse()), project(fixture(), OT_FIVE));
});

// ---------- Period payroll: stale pay blocks cost, not people or ticks -------------------

test('payroll: a stale payrollThrough blocks base, charges, overtime and cost but not people or ticks', () => {
  const r = project(fixture({ payrollThrough: '2025-06-27' }));
  for (const pathId of ['E', 'D01']) {
    expectState(cellOf(r, pathId, 'Base'), 'incomplete');
    expectState(cellOf(r, pathId, 'Charges'), 'incomplete');
    expectState(cellOf(r, pathId, 'Overtime'), 'incomplete');
    expectState(cellOf(r, pathId, 'Cost'), 'incomplete');
    expectAvailable(cellOf(r, pathId, 'Open'), cellOf(smallBaseline(), pathId, 'Open').amount);
    expectAvailable(cellOf(r, pathId, 'Close'), cellOf(smallBaseline(), pathId, 'Close').amount);
    expectAvailable(cellOf(r, pathId, 'ClosingTicks'), cellOf(smallBaseline(), pathId, 'ClosingTicks').amount);
    expectAvailable(cellOf(r, pathId, 'DayTicks'), cellOf(smallBaseline(), pathId, 'DayTicks').amount);
    expectAvailable(cellOf(r, pathId, 'Days'), 30);
  }
});

test('payroll: an explicit null payrollThrough is incomplete pay, not an invalid period', () => {
  // designs 02.md: a payroll date is null when unavailable. Null blocks pay only, as a stale date does.
  const r = project(fixture({ payrollThrough: null }));
  for (const pathId of ['E', 'D01']) {
    expectState(cellOf(r, pathId, 'Base'), 'incomplete');
    expectState(cellOf(r, pathId, 'Charges'), 'incomplete');
    expectState(cellOf(r, pathId, 'Overtime'), 'incomplete');
    expectState(cellOf(r, pathId, 'Cost'), 'incomplete');
    expectAvailable(cellOf(r, pathId, 'Open'), cellOf(smallBaseline(), pathId, 'Open').amount);
    expectAvailable(cellOf(r, pathId, 'Close'), cellOf(smallBaseline(), pathId, 'Close').amount);
    expectAvailable(cellOf(r, pathId, 'ClosingTicks'), cellOf(smallBaseline(), pathId, 'ClosingTicks').amount);
    expectAvailable(cellOf(r, pathId, 'DayTicks'), cellOf(smallBaseline(), pathId, 'DayTicks').amount);
    expectAvailable(cellOf(r, pathId, 'Days'), 30);
  }
});

// ---------- Closing bands: small band cells hide siblings and FTE reconstruction ---------

const BAND_FOUR = fixture({ bands: [FULL_BAND, PART_BAND], band20: [27, 28, 29, 30] });
const BAND_FIVE = fixture({ bands: [FULL_BAND, PART_BAND], band20: [26, 27, 28, 29, 30] });

test('bands: four B20 people suppress the small band, its sibling B40 and the ticks of every connected cut', () => {
  const r = project(BAND_FOUR);
  expectState(cellOf(r, 'D01', 'Close', 'B20'), 'suppressed');
  expectState(cellOf(r, 'D01', 'Close', 'B40'), 'suppressed');
  expectAvailable(cellOf(r, 'D01', 'Close'), 30);
  for (const pathId of ['D01', ...D01_ANCESTORS]) {
    expectState(cellOf(r, pathId, 'ClosingTicks'), 'suppressed');
    expectState(cellOf(r, pathId, 'DayTicks'), 'suppressed');
  }
  expectState(cellOf(r, 'E', 'Close', 'B20'), 'suppressed');
});

test('bands: five B20 people are allowed, with exact band counts, ticks and day ticks', () => {
  const r = project(BAND_FIVE);
  expectAvailable(cellOf(r, 'D01', 'Close', 'B20'), 5);
  expectAvailable(cellOf(r, 'D01', 'Close', 'B40'), 25);
  expectAvailable(cellOf(r, 'D01', 'ClosingTicks'), 1100);
  expectAvailable(cellOf(r, 'D01', 'DayTicks'), 33000);
});

// Pay scales with band ticks: a B20 person is paid half the daily rate. Confirmed on this
// fixture by hr_close.replay: D01 base is 6720000 against 7200000 without the small band, so
// base, charges and cost reveal the B20 count. Withheld with ticks, and for every connected
// cut, because the enterprise base minus the other departments' base gives D01 base back.
test('bands: D01 base, charges and cost do not reveal the small B20 band, nor do connected cuts', () => {
  const r = project(BAND_FOUR);
  for (const pathId of ['D01', ...D01_ANCESTORS]) {
    for (const metric of ['Base', 'Charges', 'Cost']) {
      expectState(cellOf(r, pathId, metric), 'suppressed');
    }
  }
});

test('bands: a four-person small band also suppresses the sibling department band cells D02 and D03', () => {
  // D30: a small cohort withholds the whole sibling breakdown, not only the small row.
  const r = project(BAND_FOUR);
  for (const pathId of ['D02', 'D03']) {
    expectState(cellOf(r, pathId, 'Close', 'B20'), 'suppressed');
    expectState(cellOf(r, pathId, 'Close', 'B40'), 'suppressed');
    expectAvailable(cellOf(r, pathId, 'Close'), 30);
  }
});

// June has four B20 people (27 to 30). Person 26 moves from B40 to B20 on 2025-07-01, so July
// has five. Adjacent snapshots can be differenced, so July stays withheld with June.
const JULY = '2025-07-01';

function adjacentFixture() {
  const seed = fixture({ bands: [FULL_BAND, PART_BAND], band20: [27, 28, 29, 30] });
  seed.Period.push({ month: JULY, prior: MONTH, days: 31, closedAt: null, payrollThrough: '2025-07-31', complete: true });
  seed.Path.push(...seed.Path.filter((p) => p.month === MONTH).map((p) => ({ ...p, month: JULY })));
  seed.Contract = seed.Contract.flatMap((c) => (c.spellId === `S${personKey(26)}`
    ? [{ ...c, endExclusive: JULY }, { spellId: c.spellId, start: JULY, endExclusive: null, bandId: 'B20' }]
    : [c]));
  return seed;
}

test('bands: a four-person band that becomes five by an hours change next month stays withheld in both months', () => {
  const r = project(adjacentFixture());
  assert.equal(r.SafePath.length, 12, 'two months of six scopes each');
  for (const month of [MONTH, JULY]) {
    for (const pathId of ['D01', ...D01_ANCESTORS]) {
      expectState(cellOf(r, pathId, 'Close', 'B20', month), 'suppressed');
      expectState(cellOf(r, pathId, 'Close', 'B40', month), 'suppressed');
      for (const metric of ['ClosingTicks', 'DayTicks']) expectState(cellOf(r, pathId, metric, 'ALL', month), 'suppressed');
      for (const metric of ['Base', 'Charges', 'Cost']) expectState(cellOf(r, pathId, metric, 'ALL', month), 'suppressed');
    }
  }
});

// ---------- July reorganisation: a new division and a late band change --------------------
// June: four B20 people (27 to 30) in D01, so the band is small and withheld.
// July: D01 moves under a new division DV2, and person 26 becomes B20 on 2025-07-31. Five B20
// people then hold on the last day of July. Day-31 closing: 25 x 40 + 5 x 20 = 1100 ticks.
// Days 1 to 30: 26 x 40 + 4 x 20 = 1120 ticks. July day ticks: 30 x 1120 + 1100 = 34700.
// June day ticks: 30 x 1120 = 33600. Person 26 is in D01 for both months.

function reorganisedJulyFixture() {
  const seed = fixture({ bands: [FULL_BAND, PART_BAND], band20: [27, 28, 29, 30] });
  seed.Period.push({ month: JULY, prior: MONTH, days: 31, closedAt: null, payrollThrough: '2025-07-31', complete: true });
  seed.Path.push(...seed.Path.filter((p) => p.month === MONTH).map((p) => ({ ...p, month: JULY })));
  seed.Path.push({ month: JULY, pathId: 'DV2', parentId: 'RG1', level: 'division', label: 'Division two', deptId: null });
  seed.Path = seed.Path.map((p) => (p.month === JULY && p.pathId === 'D01' ? { ...p, parentId: 'DV2' } : p));
  seed.Contract = seed.Contract.flatMap((c) => (c.spellId === `S${personKey(26)}`
    ? [{ ...c, endExclusive: '2025-07-31' }, { spellId: c.spellId, start: '2025-07-31', endExclusive: null, bandId: 'B20' }]
    : [c]));
  return seed;
}

function replayOf(seed) {
  const out = run('replay', { seed });
  assert.equal(out.error, undefined, `replay failed: ${out.error}: ${out.message}`);
  return out.ok;
}

const sumOf = (rows, field, pred) => rows.filter(pred).reduce((acc, r) => acc + r[field], 0);

test('reorg oracle: replay gives D01 four B20 in June and five in July, with July day ticks 34700', () => {
  const rep = replayOf(reorganisedJulyFixture());
  const b20 = (month) => rep.Snapshot.filter((s) => s.month === month && s.deptId === 'D01' && s.bandId === 'B20').length;
  assert.equal(b20(MONTH), 4, 'June closes with four B20 people in D01');
  assert.equal(b20(JULY), 5, 'July closes with five B20 people in D01');
  assert.equal(sumOf(rep.Snapshot, 'fteTicks', (s) => s.month === JULY && s.deptId === 'D01'), 1100, 'July closing ticks');
  assert.equal(sumOf(rep.EmploymentMonth, 'fteDayTicks', (e) => e.month === MONTH && e.deptId === 'D01'), 33600, 'June day ticks');
  assert.equal(sumOf(rep.EmploymentMonth, 'fteDayTicks', (e) => e.month === JULY && e.deptId === 'D01'), 34700, 'July day ticks');
});

// After the reorganisation, D01 and its July ancestors must all hide the small June band's ticks.
// DV2 is new in July; a small month's tree must not be the only source of ancestors to hide.
const JULY_CONNECTED = ['D01', 'DV2', 'RG1', 'E'];

test('reorg ticks: July ClosingTicks and DayTicks are suppressed at D01 and every new ancestor', () => {
  const r = project(reorganisedJulyFixture());
  for (const pathId of JULY_CONNECTED) {
    expectState(cellOf(r, pathId, 'ClosingTicks', 'ALL', JULY), 'suppressed');
    expectState(cellOf(r, pathId, 'DayTicks', 'ALL', JULY), 'suppressed');
  }
});

test('reorg pay: July Base, Charges and Cost are suppressed at D01 and every new ancestor', () => {
  const r = project(reorganisedJulyFixture());
  for (const pathId of JULY_CONNECTED) {
    for (const metric of ['Base', 'Charges', 'Cost']) {
      expectState(cellOf(r, pathId, metric, 'ALL', JULY), 'suppressed');
    }
  }
});

// Renamed leaf: the July department row for D01 gets a new pathId, NewD01. Only pathId
// changes. deptId stays D01, so the people, ticks and pay are the same as in the reorganised
// fixture. The original fixture stays unchanged for the prior tests above.
function renamedJulyLeafFixture() {
  const seed = reorganisedJulyFixture();
  seed.Path = seed.Path.map((p) => (p.month === JULY && p.pathId === 'D01' ? { ...p, pathId: 'NewD01' } : p));
  return seed;
}

test('renamed leaf: July D01 pathId NewD01 keeps deptId D01 and suppresses its ticks, base, charges and cost', () => {
  const seed = renamedJulyLeafFixture();
  const julyLeaves = seed.Path.filter((p) => p.month === JULY && p.level === 'department');
  assert.equal(julyLeaves.length, 3, 'July holds three department leaves');
  const leaf = julyLeaves.find((p) => p.deptId === 'D01');
  assert.equal(leaf.pathId, 'NewD01', 'the July D01 leaf is renamed NewD01');
  assert.equal(seed.Path.some((p) => p.month === JULY && p.pathId === 'D01'), false, 'no July row keeps pathId D01');
  const r = project(seed);
  for (const metric of ['ClosingTicks', 'DayTicks', 'Base', 'Charges', 'Cost']) {
    expectState(cellOf(r, 'NewD01', metric, 'ALL', JULY), 'suppressed');
  }
});

// ---------- Person keys: WorkerABC is a valid key, TeamWorkerABC and labels are rejected --

function withWorkerABC() {
  const seed = fixture();
  const old = personKey(1);
  seed.Person = seed.Person.map((p) => (p.personKey === old ? { personKey: 'WorkerABC' } : p));
  seed.Spell = seed.Spell.map((s) => (s.personKey === old ? { ...s, spellId: 'SWorkerABC', personKey: 'WorkerABC' } : s));
  seed.Contract = seed.Contract.map((c) => (c.spellId === `S${old}` ? { ...c, spellId: 'SWorkerABC' } : c));
  seed.Opening = seed.Opening.map((o) => (o.personKey === old ? { ...o, personKey: 'WorkerABC' } : o));
  return seed;
}

// The metadata rejections only mean something when the actual key is in the seed and the
// key chain stays valid, so each negative test checks both before it mutates anything.
function assertWorkerABCChain(seed) {
  const people = new Set(seed.Person.map((p) => p.personKey));
  assert.ok(people.has('WorkerABC'), 'the seed must hold the actual key WorkerABC');
  assert.ok(seed.Spell.every((s) => people.has(s.personKey)), 'every Spell.personKey must reference Person');
  const spells = new Set(seed.Spell.map((s) => s.spellId));
  assert.ok(seed.Contract.every((c) => spells.has(c.spellId)), 'every Contract.spellId must reference Spell');
  assert.ok(seed.Opening.every((o) => people.has(o.personKey)), 'every Opening.personKey must reference Person');
}

test('personKey: WorkerABC is a valid FK chain and gives the same projection as P001', () => {
  const r = project(withWorkerABC());
  assert.equal(JSON.stringify(r), JSON.stringify(smallBaseline()));
  assert.doesNotMatch(JSON.stringify(r), /WorkerABC/, 'the projection never carries a person key');
});

test('band: a band id containing WorkerABC is rejected with ValueError, with no echo', () => {
  const seed = withWorkerABC();
  assertWorkerABCChain(seed);
  seed.Band = seed.Band.map((b) => ({ ...b, bandId: 'TeamWorkerABC' }));
  seed.Contract = seed.Contract.map((c) => ({ ...c, bandId: 'TeamWorkerABC' }));
  const message = projectError(seed);
  assert.doesNotMatch(message, /WorkerABC/, 'ValueError must name the field, not echo the person key');
});

test('label: a path label containing WorkerABC is rejected with ValueError, with no echo', () => {
  const seed = withWorkerABC();
  assertWorkerABCChain(seed);
  seed.Path = seed.Path.map((p) => (p.pathId === 'D01' ? { ...p, label: 'Department WorkerABC' } : p));
  const message = projectError(seed);
  assert.doesNotMatch(message, /WorkerABC/, 'ValueError must name the field, not echo the person key');
});

// ---------- Previous edition: exact match or ValueError ----------------------------------

test('previous: an identical edition is accepted and returns the same projection', () => {
  const first = smallBaseline();
  assert.deepEqual(project(fixture(), null, { previous: first }), first);
});

test('previous: a differing amount is rejected with ValueError', () => {
  const first = structuredClone(smallBaseline());
  cellOf(first, 'E', 'Open').amount = 91;
  projectError(fixture(), null, { previous: first });
});

test('previous: a missing table is rejected with ValueError', () => {
  const first = structuredClone(smallBaseline());
  delete first.Pair;
  projectError(fixture(), null, { previous: first });
});

// ---------- Hostile and bounded inputs: each has one expected ValueError ----------------

const HOSTILE = [
  ['negative cents', [['2025-06-03', 'P001', -5]]],
  ['fractional cents', [['2025-06-03', 'P001', 1.5]]],
  ['boolean cents', [['2025-06-03', 'P001', true]]],
  ['null cents', [['2025-06-03', 'P001', null]]],
  ['cents above BIGINT', [['2025-06-03', 'P001', BIGINT_MAX + 2]]],
  ['date in the baseline month', [['2025-05-10', 'P001', 100]]],
  ['date after the last month', [['2025-07-01', 'P001', 100]]],
  ['unknown person', [['2025-06-03', 'P999', 100]]],
  ['compact date', [['20250610', 'P001', 100]]],
];

for (const [name, overtime] of HOSTILE) {
  test(`hostile overtime: ${name} is rejected with ValueError`, () => {
    projectError(fixture(), overtime);
  });
}

test('hostile overtime: a raw list where a map is required is rejected with ValueError', () => {
  projectError(fixture(), [], { rawOvertime: true });
});

test('hostile band: the reserved ALL band id is rejected with ValueError, not a duplicate Close|ALL key', () => {
  projectError(fixture({ bands: [FULL_BAND, { ...PART_BAND, bandId: 'ALL' }] }));
});

test('hostile band: an id that embeds a person key shape is rejected with ValueError, with Band and Contract renamed together', () => {
  const seed = fixture({ bands: [{ ...FULL_BAND, bandId: 'TeamP001' }] });
  seed.Contract = seed.Contract.map((c) => ({ ...c, bandId: 'TeamP001' }));
  projectError(seed);
});

test('bounds: 26 periods, one above the cap, are rejected with ValueError', () => {
  const seed = fixture();
  seed.Period = Array.from({ length: 26 }, () => seed.Period[0]);
  projectError(seed);
});

// ---------- Real seed: hand-derived D01 facts plus Python oracles -----------------------

test('real: 816 scopes, 34 per month, 16 cells per scope and a Pair set equal to the reviewed projection', () => {
  const { result, oracle } = real();
  assert.equal(result.SafePath.length, 816);
  assert.equal(result.Cell.length, 816 * 16);
  const months = [...new Set(result.SafePath.map((s) => s.month))].sort();
  assert.equal(months.length, 24);
  assert.equal(months[0], '2025-01-01');
  assert.equal(months.at(-1), '2026-12-01');
  for (const m of months) assert.equal(result.SafePath.filter((s) => s.month === m).length, 34);
  assert.deepEqual(oracle.headcountMatches, { SafePath: true, Cell: true, Pair: true });
});

test('real: every scope has exactly 16 cells, 13 ALL metrics plus a Close cell for B20, B30 and B40', () => {
  const { result } = real();
  const want = [...ALL_METRICS.map((m) => `${m}|ALL`), 'Close|B20', 'Close|B30', 'Close|B40'].sort();
  const byScope = new Map();
  for (const c of result.Cell) {
    if (!byScope.has(c.scopeKey)) byScope.set(c.scopeKey, []);
    byScope.get(c.scopeKey).push(`${c.metric}|${c.bandOrAll}`);
  }
  assert.equal(byScope.size, 816);
  for (const [scope, got] of byScope) assert.deepEqual(got.sort(), want, `cells in ${scope}`);
});

test('real: D01 closes 116 people in June and July 2025 with 4430 and 4330 ticks over 30 and 31 days', () => {
  const { result, oracle } = real();
  const june = leafPath(oracle, '2025-06-01', 'D01');
  const july = leafPath(oracle, '2025-07-01', 'D01');
  expectAvailable(cellOf(result, june, 'Close', 'ALL', '2025-06-01'), 116);
  expectAvailable(cellOf(result, june, 'ClosingTicks', 'ALL', '2025-06-01'), 4430);
  expectAvailable(cellOf(result, june, 'Days', 'ALL', '2025-06-01'), 30);
  expectAvailable(cellOf(result, july, 'Close', 'ALL', '2025-07-01'), 116);
  expectAvailable(cellOf(result, july, 'ClosingTicks', 'ALL', '2025-07-01'), 4330);
  expectAvailable(cellOf(result, july, 'Days', 'ALL', '2025-07-01'), 31);
});

test('real: D01 band closes equal the closing oracle and sum to the ALL close in June and July 2025', () => {
  const { result, oracle } = real();
  for (const month of ['2025-06-01', '2025-07-01']) {
    const pathId = leafPath(oracle, month, 'D01');
    const bands = ['B20', 'B30', 'B40'].map((b) => {
      const want = oracle.closing.find((c) => c.month === month && c.deptId === 'D01' && c.bandId === b);
      const got = cellOf(result, pathId, 'Close', b, month);
      assert.equal(got.state, 'available', `${b} close must be available: every band holds at least five people`);
      assert.equal(got.amount, want.people, `${b} close ${month}`);
      return got.amount;
    });
    assert.equal(bands.reduce((a, b) => a + b, 0), cellOf(result, pathId, 'Close', 'ALL', month).amount);
  }
});

test('real: D01 day ticks, base and charges equal the employment oracle in every month', () => {
  const { result, oracle } = real();
  const rows = oracle.employment.filter((e) => e.deptId === 'D01');
  assert.equal(rows.length, 24, 'one D01 employment row per nonbaseline month');
  for (const e of rows) {
    const pathId = leafPath(oracle, e.month, 'D01');
    expectAvailable(cellOf(result, pathId, 'DayTicks', 'ALL', e.month), e.dayTicks);
    expectAvailable(cellOf(result, pathId, 'Base', 'ALL', e.month), e.base);
    expectAvailable(cellOf(result, pathId, 'Charges', 'ALL', e.month), e.charges);
  }
});

test('real: department base and charges sum to the enterprise total in every month', () => {
  const { result, oracle } = real();
  const months = [...new Set(oracle.employment.map((e) => e.month))];
  for (const month of months) {
    const enterprise = scopeOf(result, 'ENT', month);
    const depts = oracle.employment.filter((e) => e.month === month);
    assert.equal(depts.length, 24);
    for (const metric of ['Base', 'Charges']) {
      const total = depts.reduce((sum, e) => sum + e[metric.toLowerCase()], 0);
      const cell = cellOf(result, 'ENT', metric, 'ALL', month);
      assert.equal(cell.scopeKey, enterprise.scopeKey);
      expectAvailable(cell, total);
    }
  }
});

test('real: enterprise overtime equals the demo total in every month, and D01 overtime rises from June to July 2025', () => {
  const { result, oracle } = real();
  for (const [month, total] of Object.entries(oracle.demoMonthly)) {
    expectAvailable(cellOf(result, 'ENT', 'Overtime', 'ALL', month), total);
  }
  const june = leafPath(oracle, '2025-06-01', 'D01');
  const july = leafPath(oracle, '2025-07-01', 'D01');
  const juneCell = cellOf(result, june, 'Overtime', 'ALL', '2025-06-01');
  const julyCell = cellOf(result, july, 'Overtime', 'ALL', '2025-07-01');
  assert.equal(juneCell.state, 'available', 'D01 holds enough overtime contributors for the trend');
  assert.equal(julyCell.state, 'available', 'D01 holds enough overtime contributors for the trend');
  assert.ok(juneCell.amount > 0, 'June overtime is positive');
  assert.ok(julyCell.amount > juneCell.amount, 'July overtime is higher than June');
});

test('real: cost is available exactly when overtime is, and equals base plus charges plus overtime', () => {
  const { result } = real();
  const byScope = new Map();
  for (const c of result.Cell) {
    if (c.bandOrAll !== 'ALL') continue;
    if (!byScope.has(c.scopeKey)) byScope.set(c.scopeKey, {});
    byScope.get(c.scopeKey)[c.metric] = c;
  }
  assert.equal(byScope.size, 816);
  for (const [key, m] of byScope) {
    assert.equal(m.Cost.state === 'available', m.Overtime.state === 'available', `cost and overtime disagree in ${key}`);
    if (m.Overtime.state === 'available') {
      assert.equal(m.Cost.amount, m.Base.amount + m.Charges.amount + m.Overtime.amount, `cost identity in ${key}`);
    }
  }
});

test('real: every scope publishes available ticks, days, base, charges and each close band', () => {
  const { result } = real();
  for (const s of result.SafePath) {
    for (const metric of ['ClosingTicks', 'DayTicks', 'Days', 'Base', 'Charges']) {
      const row = result.Cell.find((c) => c.scopeKey === s.scopeKey && c.metric === metric && c.bandOrAll === 'ALL');
      assert.equal(row.state, 'available', `${metric} in ${s.scopeKey}`);
    }
  }
  const bands = result.Cell.filter((c) => c.metric === 'Close' && c.bandOrAll !== 'ALL');
  assert.equal(bands.length, 816 * 3);
  assert.ok(bands.every((c) => c.state === 'available'), 'every department band holds at least five people');
});

test('real: no person key appears in the projection and every amount is a non-negative integer', () => {
  const { result, oracle } = real();
  assert.equal(result.Cell.length, 816 * 16, 'real projection must hold 13,056 cells before the leak check means anything');
  assert.equal(oracle.personKeyLeaks, 0);
  assert.ok(result.Cell.every((c) => c.state === 'available' ? Number.isSafeInteger(c.amount) && c.amount >= 0 : c.amount === null));
});

// ---------- demo_overtime: deterministic, positive, inside the replay window -------------

test('demo overtime: every value is a positive integer keyed by (date, person) inside the replay window', () => {
  const d = demo();
  assert.equal(d.keysOk, true);
  assert.equal(d.allInts, true);
  assert.ok(d.count > 0 && d.count <= 200000, `count ${d.count} must be within the overtime cap`);
  assert.ok(d.minCents >= 1, 'no zero or negative entries');
  assert.ok(d.maxCents <= BIGINT_MAX);
  assert.ok(d.firstDay >= '2025-01-01' && d.lastDay <= '2026-12-31', `window ${d.firstDay}..${d.lastDay}`);
});

test('demo overtime: D01 is positive in June 2025 and higher in July 2025', () => {
  const june = demo().d01OvertimeCents['2025-06-01'];
  const july = demo().d01OvertimeCents['2025-07-01'];
  assert.ok(june > 0, 'June overtime is positive');
  assert.ok(july > june, 'July overtime is higher than June');
});

test('demo overtime: two separate processes produce the same digest', () => {
  assert.ok(demo().count > 0, 'demo overtime must hold entries before a digest match is meaningful');
  const second = run('demo', {}, REAL_TIMEOUT_MS).ok;
  assert.equal(second.sha256, demo().sha256);
});
