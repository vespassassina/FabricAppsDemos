import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// E02 protected replay (designs 02.md, step 2). Expected values are hand-derived
// from the small seed below, never copied from the producer.
const GENERATORS = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'fabric', 'generators');
const TIMEOUT_MS = 60_000;

// One harness for both modes. Failures come back as data so tests can tell a
// missing module (importError) from a behavioural ValueError or a wrong result.
const HARNESS = `
import json, sys
mode = sys.argv[1]

def summarise(data, out):
    months = [p['month'] for p in data['Period']]
    flows = {m: {'hires': 0, 'exits': 0} for m in months}
    for mv in data['Movement']:
        month = mv['effective'][:7] + '-01'
        if mv['kind'] == 'hire':
            flows[month]['hires'] += 1
        elif mv['kind'] == 'exit':
            flows[month]['exits'] += 1
    closing = {m: 0 for m in months}
    d01 = {'2025-06-01': [], '2025-07-01': []}
    ticks = {m: 0 for m in d01}
    for row in out['Snapshot']:
        closing[row['month']] += 1
        if row['deptId'] == 'D01' and row['month'] in d01:
            d01[row['month']].append(row['personKey'])
            ticks[row['month']] += row['fteTicks']
    # Distinct closing people per month, department and band. Counts only: no keys leave Python.
    depts = [d['deptId'] for d in data['Department']]
    bands = [b['bandId'] for b in data['Band']]
    cells = {}
    for row in out['Snapshot']:
        cells.setdefault((row['month'], row['deptId'], row['bandId']), set()).add(row['personKey'])
    combos = [{'month': m, 'deptId': d, 'bandId': b, 'count': len(cells.get((m, d, b), ()))}
              for m in months for d in depts for b in bands]
    return {
        'months': [{'month': m, 'closing': closing[m], 'hires': flows[m]['hires'], 'exits': flows[m]['exits']} for m in months],
        'd01': {m: {'keys': sorted(d01[m]), 'ticks': ticks[m]} for m in d01},
        'combos': combos,
        'unlistedRows': sum(1 for row in out['Snapshot'] if row['deptId'] not in depts or row['bandId'] not in bands),
    }

try:
    if mode == 'generate':
        import hr_spells
        print(json.dumps({'ok': hr_spells.generate()}))
    elif mode == 'summary':
        import hr_close, hr_spells
        data = hr_spells.generate()
        print(json.dumps({'ok': summarise(data, hr_close.replay(data, None))}))
    elif mode == 'movements':
        import hr_spells
        print(json.dumps({'ok': hr_spells.generate()['Movement']}))
    else:
        import hr_close
        p = json.load(sys.stdin)
        ov = p['overtime']
        if not p.get('rawOvertime'):
            ov = None if ov is None else {(d, k): c for d, k, c in ov}
        print(json.dumps({'ok': hr_close.replay(p['seed'], ov)}))
except ImportError as e:
    print(json.dumps({'importError': str(e)}))
except Exception as e:
    print(json.dumps({'error': type(e).__name__, 'message': str(e)}))
`;

function run(mode, input) {
  const proc = spawnSync('python', ['-B', '-c', HARNESS, mode], {
    cwd: GENERATORS,
    input: JSON.stringify(input ?? {}),
    timeout: TIMEOUT_MS,
    maxBuffer: 8 * 1024 * 1024,
    encoding: 'utf8',
  });
  assert.equal(proc.error, undefined, `python did not run or timed out: ${proc.error?.message}`);
  assert.equal(proc.status, 0, `python exited ${proc.status}: ${String(proc.stderr).slice(-400)}`);
  const out = JSON.parse(proc.stdout);
  assert.equal(out.importError, undefined, `module not importable (missing module?): ${out.importError}`);
  return out;
}

function smallSeed() {
  return {
    Period: [
      { month: '2024-12-01', prior: null, days: 31, closedAt: null, payrollThrough: '2024-12-31', complete: true },
      { month: '2025-01-01', prior: '2024-12-01', days: 31, closedAt: null, payrollThrough: '2025-01-31', complete: true },
    ],
    Department: ['D01', 'D02', 'D03'].map((deptId) => ({ deptId, label: `Department ${deptId}` })),
    Band: [
      { bandId: 'B40', weeklyHours: 40, referenceHours: 40, baseDayCents: 4000, chargeDayCents: 800 },
      { bandId: 'B20', weeklyHours: 20, referenceHours: 40, baseDayCents: 4000, chargeDayCents: 800 },
    ],
    Person: [{ personKey: 'P1' }, { personKey: 'P2' }],
    Spell: [
      { spellId: 'S1', personKey: 'P1', start: '2024-01-01', endExclusive: '2025-01-16' },
      { spellId: 'S2', personKey: 'P2', start: '2024-01-01', endExclusive: null },
    ],
    Contract: [
      { spellId: 'S1', start: '2024-01-01', endExclusive: '2025-01-16', bandId: 'B40' },
      { spellId: 'S2', start: '2024-01-01', endExclusive: null, bandId: 'B20' },
    ],
    // P1 goes D01 -> D02 -> D03 on 10 January, then exits on 16 January.
    Movement: [
      { moveId: 'M1', personKey: 'P1', spellId: 'S1', effective: '2025-01-10', seq: 1, fromDept: 'D01', toDept: 'D02', kind: 'transfer' },
      { moveId: 'M2', personKey: 'P1', spellId: 'S1', effective: '2025-01-10', seq: 2, fromDept: 'D02', toDept: 'D03', kind: 'transfer' },
      { moveId: 'M3', personKey: 'P1', spellId: 'S1', effective: '2025-01-16', seq: 1, fromDept: 'D03', toDept: null, kind: 'exit' },
    ],
    Opening: [{ personKey: 'P1', deptId: 'D01' }, { personKey: 'P2', deptId: 'D03' }],
  };
}

const OVERTIME = [['2025-01-10', 'P1', 1500]];
const SNAPSHOT_COLUMNS = ['bandId', 'deptId', 'fteTicks', 'month', 'personKey'];
const EMPLOYMENT_COLUMNS = ['baseCents', 'chargesCents', 'costCents', 'deptId', 'fteDayTicks', 'month', 'overtimeCents', 'personKey'];

function replay(seed, overtime = null) {
  const out = run('replay', { seed, overtime });
  assert.equal(out.error, undefined, `replay failed: ${out.error}: ${out.message}`);
  return out.ok;
}

function replayError(mutate, overtime = null) {
  const seed = smallSeed();
  mutate(seed);
  const out = run('replay', { seed, overtime });
  assert.equal(out.error, 'ValueError', `expected ValueError, got ${out.error ?? 'a result'}: ${out.message ?? ''}`);
  assert.ok(out.message, 'ValueError must state what failed');
}

test('replay: Snapshot is the Dec 2024 baseline plus the Jan 2025 close with exact columns', () => {
  const { Snapshot } = replay(smallSeed(), OVERTIME);
  for (const row of Snapshot) assert.deepEqual(Object.keys(row).sort(), SNAPSHOT_COLUMNS);
  assert.deepEqual(Snapshot, [
    { month: '2024-12-01', personKey: 'P1', deptId: 'D01', bandId: 'B40', fteTicks: 40 },
    { month: '2024-12-01', personKey: 'P2', deptId: 'D03', bandId: 'B20', fteTicks: 20 },
    { month: '2025-01-01', personKey: 'P2', deptId: 'D03', bandId: 'B20', fteTicks: 20 },
  ]);
});

test('replay: EmploymentMonth excludes baseline and pays exact days, ticks, base, charges and overtime', () => {
  const { EmploymentMonth } = replay(smallSeed(), OVERTIME);
  for (const row of EmploymentMonth) assert.deepEqual(Object.keys(row).sort(), EMPLOYMENT_COLUMNS);
  // P1: 9 days in D01 (1-9 Jan); 6 days in D03 (10-15 Jan), 16 Jan exit unpaid; no D02 row.
  // 40 ticks = 4000 base + 800 charges per day. 20 ticks = 2000 base + 400 charges per day.
  // Overtime 1500 on 10 Jan belongs once to D03, the working department after that day's moves.
  assert.deepEqual(EmploymentMonth, [
    { month: '2025-01-01', personKey: 'P1', deptId: 'D01', fteDayTicks: 360, baseCents: 36000, chargesCents: 7200, overtimeCents: 0, costCents: 43200 },
    { month: '2025-01-01', personKey: 'P1', deptId: 'D03', fteDayTicks: 240, baseCents: 24000, chargesCents: 4800, overtimeCents: 1500, costCents: 30300 },
    { month: '2025-01-01', personKey: 'P2', deptId: 'D03', fteDayTicks: 620, baseCents: 62000, chargesCents: 12400, overtimeCents: 0, costCents: 74400 },
  ]);
});

test('replay: overtime None means no overtime cost', () => {
  const { EmploymentMonth } = replay(smallSeed(), null);
  assert.ok(EmploymentMonth.every((r) => r.overtimeCents === 0));
  const p1d3 = EmploymentMonth.find((r) => r.personKey === 'P1' && r.deptId === 'D03');
  assert.equal(p1d3.costCents, 28800);
});

test('replay: a same-day transfer chain never yields an intermediate department row', () => {
  const { EmploymentMonth } = replay(smallSeed(), OVERTIME);
  assert.ok(EmploymentMonth.some((r) => r.personKey === 'P1' && r.deptId === 'D03'), 'final department C must be paid');
  assert.equal(EmploymentMonth.filter((r) => r.deptId === 'D02').length, 0);
});

const REJECTS = {
  'an unknown spell reference': (s) => { s.Movement[2].spellId = 'S9'; },
  'two movements with the same person, date and sequence': (s) => s.Movement.push({ ...s.Movement[0], moveId: 'M4', toDept: 'D03' }),
  'a transfer whose origin is not the previous department': (s) => { s.Movement[1].fromDept = 'D01'; },
  'overlapping spells for one person': (s) => {
    s.Spell.push({ spellId: 'S3', personKey: 'P2', start: '2024-06-01', endExclusive: null });
    s.Contract.push({ spellId: 'S3', start: '2024-06-01', endExclusive: null, bandId: 'B20' });
  },
  'an ongoing spell whose contract stops before month end': (s) => { s.Contract[1].endExclusive = '2025-01-20'; },
  'a band with zero reference hours': (s) => { s.Band[0].referenceHours = 0; },
};
for (const [name, mutate] of Object.entries(REJECTS)) test(`replay rejects ${name}`, () => replayError(mutate));
test('replay rejects overtime on an inactive day (exit day)', () => replayError(() => {}, [['2025-01-16', 'P1', 100]]));

// Regressions for reproduced silent overwrites and bypasses. Each case has one expected outcome.
function assertReplayRejects(payload, expected = 'ValueError') {
  const out = run('replay', payload);
  assert.equal(out.error, expected, `expected ${expected}, got ${out.error ?? 'a result'}: ${out.message ?? ''}`);
  assert.ok(out.message, `${expected} must state what failed`);
}

test('replay rejects one person with differing overtime on one day written as 2025-01-10 and 20250110', () => {
  assertReplayRejects({ seed: smallSeed(), overtime: [['2025-01-10', 'P1', 1500], ['20250110', 'P1', 1700]] });
});

test('replay rejects a raw empty overtime list instead of treating it as no overtime', () => {
  assertReplayRejects({ seed: smallSeed(), overtime: [], rawOvertime: true });
});

test('replay rejects a raw overtime list of triples where a map is required', () => {
  assertReplayRejects({ seed: smallSeed(), overtime: [['2025-01-10', 'P1', 1500]], rawOvertime: true });
});

test('replay rejects a monthly cost above the BIGINT range', () => {
  const seed = smallSeed();
  for (const band of seed.Band) band.baseDayCents = 1000000000000000000;
  assertReplayRejects({ seed, overtime: null });
});

// Malformed foreign keys (lists or objects) must fail as ValueError, not as an unhashable TypeError.
const MALFORMED_FK = {
  'a Spell personKey that is a list': (s) => { s.Spell[0].personKey = ['P1']; },
  'a Contract spellId that is a list': (s) => { s.Contract[0].spellId = ['S1']; },
  'a Contract bandId that is a list': (s) => { s.Contract[0].bandId = ['B40']; },
  'a Movement personKey that is a list': (s) => { s.Movement[0].personKey = ['P1']; },
  'a Movement spellId that is a list': (s) => { s.Movement[0].spellId = ['S1']; },
  'a Movement fromDept that is an object': (s) => { s.Movement[1].fromDept = { id: 'D02' }; },
  'an Opening personKey that is a list': (s) => { s.Opening[0].personKey = ['P1']; },
  'an Opening deptId that is a list': (s) => { s.Opening[0].deptId = ['D01']; },
};
for (const [name, mutate] of Object.entries(MALFORMED_FK)) {
  test(`replay rejects ${name} with ValueError`, () => replayError(mutate));
}

// Period cap: 25 months (baseline plus 24) is the v1 maximum; 26 must be refused before any replay.
function periodsFrom(count) {
  const periods = [];
  for (let i = 0; i < count; i += 1) {
    const first = new Date(Date.UTC(2024, 11 + i, 1));
    const year = first.getUTCFullYear();
    const monthIndex = first.getUTCMonth();
    const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const month = first.toISOString().slice(0, 10);
    const through = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(days).padStart(2, '0')}`;
    const prior = i === 0 ? null : periods[i - 1].month;
    periods.push({ month, prior, days, closedAt: null, payrollThrough: through, complete: true });
  }
  return periods;
}

test('replay accepts 25 periods, the cap itself', () => {
  replay({ ...smallSeed(), Period: periodsFrom(25) }, null);
});

test('replay rejects 26 periods, one above the cap', () => {
  assertReplayRejects({ seed: { ...smallSeed(), Period: periodsFrom(26) }, overtime: null });
});

// Same-day exit and rehire. S1 ends exclusively on 16 Jan, so 16 Jan is the first day out and
// S3 starts the same day. Each fixture differs only in its movement chain.
function rehireSeed(moves) {
  const seed = smallSeed();
  seed.Spell.push({ spellId: 'S3', personKey: 'P1', start: '2025-01-16', endExclusive: null });
  seed.Contract.push({ spellId: 'S3', start: '2025-01-16', endExclusive: null, bandId: 'B20' });
  seed.Movement = moves;
  return seed;
}

// Valid: transfer on 15 Jan, exit on 16 Jan, then rehire to D02 under S3 on 16 Jan.
const REHIRE_VALID = [
  { moveId: 'M1', personKey: 'P1', spellId: 'S1', effective: '2025-01-15', seq: 1, fromDept: 'D01', toDept: 'D03', kind: 'transfer' },
  { moveId: 'M2', personKey: 'P1', spellId: 'S1', effective: '2025-01-16', seq: 1, fromDept: 'D03', toDept: null, kind: 'exit' },
  { moveId: 'M3', personKey: 'P1', spellId: 'S3', effective: '2025-01-16', seq: 2, fromDept: null, toDept: 'D02', kind: 'hire' },
];

// Phantom: the same balanced chain, but the transfer is moved onto S1's exclusive end (16 Jan),
// so it happens after S1 has ended. The exit origin is adjusted to the transfer destination.
const REHIRE_PHANTOM = [
  { moveId: 'M1', personKey: 'P1', spellId: 'S1', effective: '2025-01-16', seq: 1, fromDept: 'D01', toDept: 'D03', kind: 'transfer' },
  { moveId: 'M2', personKey: 'P1', spellId: 'S1', effective: '2025-01-16', seq: 2, fromDept: 'D03', toDept: null, kind: 'exit' },
  { moveId: 'M3', personKey: 'P1', spellId: 'S3', effective: '2025-01-16', seq: 3, fromDept: null, toDept: 'D02', kind: 'hire' },
];

test('replay rejects a transfer on the exclusive end day of the old spell before its same-day exit and rehire', () => {
  assertReplayRejects({ seed: rehireSeed(REHIRE_PHANTOM), overtime: null });
});

test('replay: same-day exit then rehire pays the new department only, with overtime and a valid prior-day transfer', () => {
  // Hand-derived. P1 is in D01 for 1-14 Jan (14 days, B40 = 40 ticks, 4000 base, 800 charges per day).
  // The transfer on 15 Jan puts P1 in D03 for that day only. From 16 Jan P1 is in D02 under S3 (B20 = 20 ticks,
  // 2000 base, 400 charges per day) for 16 days. Overtime 1700 on 16 Jan is paid once, to D02 only.
  // P2 is unchanged: 31 days in D03 at B20.
  const { Snapshot, EmploymentMonth } = replay(rehireSeed(REHIRE_VALID), [['2025-01-16', 'P1', 1700]]);
  assert.deepEqual(Snapshot, [
    { month: '2024-12-01', personKey: 'P1', deptId: 'D01', bandId: 'B40', fteTicks: 40 },
    { month: '2024-12-01', personKey: 'P2', deptId: 'D03', bandId: 'B20', fteTicks: 20 },
    { month: '2025-01-01', personKey: 'P1', deptId: 'D02', bandId: 'B20', fteTicks: 20 },
    { month: '2025-01-01', personKey: 'P2', deptId: 'D03', bandId: 'B20', fteTicks: 20 },
  ]);
  assert.deepEqual(EmploymentMonth, [
    { month: '2025-01-01', personKey: 'P1', deptId: 'D01', fteDayTicks: 560, baseCents: 56000, chargesCents: 11200, overtimeCents: 0, costCents: 67200 },
    { month: '2025-01-01', personKey: 'P1', deptId: 'D02', fteDayTicks: 320, baseCents: 32000, chargesCents: 6400, overtimeCents: 1700, costCents: 40100 },
    { month: '2025-01-01', personKey: 'P1', deptId: 'D03', fteDayTicks: 40, baseCents: 4000, chargesCents: 800, overtimeCents: 0, costCents: 4800 },
    { month: '2025-01-01', personKey: 'P2', deptId: 'D03', fteDayTicks: 620, baseCents: 62000, chargesCents: 12400, overtimeCents: 0, costCents: 74400 },
  ]);
});

// Independent check of the real generator: derive closes from raw Movement, Contract and
// Band rows, with no use of hr_close and no copied producer output.
let generated;
const generate = () => (generated ??= run('generate').ok);

function closeAt(data, day) {
  const dept = new Map(data.Opening.map((o) => [o.personKey, o.deptId]));
  const moves = [...data.Movement].sort((a, b) => a.effective.localeCompare(b.effective) || a.seq - b.seq);
  for (const m of moves) {
    if (m.effective > day) break;
    if (m.toDept === null) dept.delete(m.personKey); else dept.set(m.personKey, m.toDept);
  }
  const person = new Map(data.Spell.map((s) => [s.spellId, s.personKey]));
  const hours = new Map(data.Band.map((b) => [b.bandId, b.weeklyHours]));
  return data.Contract
    .filter((c) => c.start <= day && (c.endExclusive === null || day < c.endExclusive))
    .map((c) => ({ dept: dept.get(person.get(c.spellId)), ticks: hours.get(c.bandId) }))
    .filter((r) => r.dept !== undefined);
}

test('hr_spells: 3360 ongoing spells at the end of the schedule', () => {
  const ongoing = generate().Spell.filter((s) => s.endExclusive === null).length;
  assert.equal(ongoing, 3360);
});

test('hr_spells: D01 June 2025 close has 116 people and 110.75 FTE', () => {
  const rows = closeAt(generate(), '2025-06-30').filter((r) => r.dept === 'D01');
  assert.equal(rows.length, 116);
  assert.equal(rows.reduce((sum, r) => sum + r.ticks, 0) / 40, 110.75);
});

test('hr_spells: D01 July 2025 close has 116 people and 108.25 FTE', () => {
  const rows = closeAt(generate(), '2025-07-31').filter((r) => r.dept === 'D01');
  assert.equal(rows.length, 116);
  assert.equal(rows.reduce((sum, r) => sum + r.ticks, 0) / 40, 108.25);
});

// Real replay of the generated schedule. Python returns only a 25-month summary and the
// D01 keys for two months, so no Snapshot or EmploymentMonth history reaches the logs.
let summary;
function replaySummary() {
  if (summary === undefined) {
    const out = run('summary');
    assert.equal(out.error, undefined, `replay of hr_spells.generate() failed: ${out.error}: ${out.message}`);
    summary = out.ok;
  }
  return summary;
}

test('replay(hr_spells.generate()): final closing headcount is 3360', () => {
  const { months } = replaySummary();
  assert.equal(months.length, 25);
  assert.equal(months.at(-1).month, '2026-12-01');
  assert.equal(months.at(-1).closing, 3360);
});

test('replay(hr_spells.generate()): D01 June and July 2025 hold the same 116 people with 4430 and 4330 ticks', () => {
  const { d01 } = replaySummary();
  assert.equal(d01['2025-06-01'].keys.length, 116);
  assert.equal(d01['2025-07-01'].keys.length, 116);
  assert.deepEqual(d01['2025-07-01'].keys, d01['2025-06-01'].keys);
  assert.equal(d01['2025-06-01'].ticks, 4430);
  assert.equal(d01['2025-07-01'].ticks, 4330);
});

test('replay(hr_spells.generate()): monthly closing equals opening plus hires minus exits', () => {
  const { months } = replaySummary();
  let checked = 0;
  for (let i = 1; i < months.length; i += 1) {
    const opening = months[i - 1].closing;
    const { month, closing, hires, exits } = months[i];
    assert.equal(closing, opening + hires - exits, `${month}: closing ${closing} != opening ${opening} + hires ${hires} - exits ${exits}`);
    checked += 1;
  }
  assert.equal(checked, 24);
  assert.ok(months.some((m) => m.hires > 0 && m.exits > 0), 'the schedule must contain both hires and exits');
});

// Department drill coverage: every month (baseline included), department and band must hold
// at least five distinct closing people, so a drill never rests on a cell of one to four people.
const DRILL_MIN_PEOPLE = 5;
const DRILL_MONTHS = 25;
const DRILL_DEPARTMENTS = 24;
const DRILL_BANDS = 3;

function drillCells() {
  const { months, combos, unlistedRows } = replaySummary();
  const data = generate();
  assert.equal(months.length, DRILL_MONTHS, 'Period must hold 25 months, baseline included');
  assert.equal(data.Department.length, DRILL_DEPARTMENTS, 'Department must hold 24 departments');
  assert.equal(data.Band.length, DRILL_BANDS, 'Band must hold 3 bands');
  assert.equal(unlistedRows, 0, `${unlistedRows} Snapshot rows name a department or band outside the tables`);
  assert.equal(combos.length, DRILL_MONTHS * DRILL_DEPARTMENTS * DRILL_BANDS, 'expected exactly 1800 month x department x band cells');
  return combos;
}

test('replay(hr_spells.generate()): every month, department and band cell exists exactly once, baseline included', () => {
  const combos = drillCells();
  const keys = new Set(combos.map((c) => `${c.month}|${c.deptId}|${c.bandId}`));
  assert.equal(keys.size, combos.length, 'each month x department x band cell must appear once');
  assert.equal(combos[0].month, '2024-12-01', 'the baseline month must be included');
});

test('replay(hr_spells.generate()): no month, department and band cell is empty', () => {
  const empty = drillCells().filter((c) => c.count === 0);
  assert.equal(empty.length, 0, `${empty.length} month x department x band cells hold no closing people; first: ${JSON.stringify(empty.slice(0, 5))}`);
});

test('replay(hr_spells.generate()): every month, department and band cell holds at least 5 distinct closing people', () => {
  const small = drillCells().filter((c) => c.count < DRILL_MIN_PEOPLE);
  assert.equal(small.length, 0, `${small.length} month x department x band cells hold fewer than ${DRILL_MIN_PEOPLE} closing people; first: ${JSON.stringify(small.slice(0, 5))}`);
});

// Movement ledger identity. The digest is computed here in Node from the Movement table alone,
// not from the Python producer's own serialisation or from any replay output.
const MOVEMENT_LEDGER_SHA256 = '20a3401ec57949b721d76e95cca2c92bd0850598f19e5365332c1eae253c2f56';

function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

let movementLedger;
function movements() {
  if (movementLedger === undefined) {
    const out = run('movements');
    assert.equal(out.error, undefined, `generate() Movement failed: ${out.error}: ${out.message}`);
    movementLedger = out.ok;
  }
  return movementLedger;
}

test('replay(hr_spells.generate()): Movement ledger canonical SHA-256 is unchanged', () => {
  const digest = createHash('sha256').update(canonicalJson(movements()), 'utf8').digest('hex');
  assert.equal(digest, MOVEMENT_LEDGER_SHA256, 'the Movement ledger changed; the rebalance must keep every movement row');
});
