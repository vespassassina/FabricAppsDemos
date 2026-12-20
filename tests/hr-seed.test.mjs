import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// E02 HR seed contract (designs 02.md, seed step 1). Expected values are
// computed inside Python from the rules below, never copied from the producer.
const generator = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'fabric', 'generators', 'hr_spells.py');
const TIMEOUT_MS = 30_000;

const CHECK_SCRIPT = `
import datetime as dt
import hashlib
import importlib.util
import json
import sys
from collections import Counter, defaultdict

COLUMNS = {
    "Period": ["month", "prior", "days", "closedAt", "payrollThrough", "complete"],
    "Department": ["deptId", "label"],
    "Path": ["month", "pathId", "parentId", "level", "label", "deptId"],
    "Person": ["personKey"],
    "Spell": ["spellId", "personKey", "start", "endExclusive"],
    "Movement": ["moveId", "personKey", "spellId", "effective", "seq", "fromDept", "toDept", "kind"],
    "Band": ["bandId", "weeklyHours", "referenceHours", "baseDayCents", "chargeDayCents"],
    "Contract": ["spellId", "start", "endExclusive", "bandId"],
}
OPENING_COLUMNS = ["personKey", "deptId"]
DATE_FIELDS = {
    "Period": ["month", "prior", "payrollThrough"],
    "Path": ["month"],
    "Spell": ["start", "endExclusive"],
    "Movement": ["effective"],
    "Contract": ["start", "endExclusive"],
}
PERSONAL_WORDS = ["name", "pay", "salary", "wage", "email", "birth", "address"]
BASELINE = "2024-12-31"
ALL_MONTHS = ["2024-12"] + ["2025-%02d" % m for m in range(1, 13)] + ["2026-%02d" % m for m in range(1, 13)]
MOVE_MONTHS = ALL_MONTHS[1:]
HIRES = {m: (60 if m[5:] in ("09", "11") else 30) for m in MOVE_MONTHS}
EXITS = {m: 20 for m in MOVE_MONTHS}
TRANSFERS = {m: 36 for m in MOVE_MONTHS}
PEOPLE = 3000
DEPTS = 24
DIVISIONS = 6
REGIONS = 3
FINAL_FORMULA = PEOPLE + 24 * 10 + 4 * 30

def load_module(path):
    spec = importlib.util.spec_from_file_location("hr_spells", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

def canon(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=True)

def month_of(s):
    return s[:7] if isinstance(s, str) else None

def is_iso(s):
    if not isinstance(s, str) or len(s) != 10:
        return False
    try:
        return dt.date.fromisoformat(s).isoformat() == s
    except ValueError:
        return False

def checks(data):
    out = {}
    def put(key, actual, expected):
        out[key] = {"actual": actual, "expected": expected}
    def rows(name):
        return data.get(name, []) if isinstance(data.get(name), list) else []

    periods, depts, paths = rows("Period"), rows("Department"), rows("Path")
    persons, spells, moves = rows("Person"), rows("Spell"), rows("Movement")
    bands, contracts, opening = rows("Band"), rows("Contract"), rows("Opening")
    person_keys = {p.get("personKey") for p in persons}
    dept_ids = {d.get("deptId") for d in depts}
    band_ids = {b.get("bandId") for b in bands}
    spell_by_id = {s.get("spellId"): s for s in spells}
    by_person = defaultdict(list)
    for s in spells:
        by_person[s.get("personKey")].append(s)
    for ss in by_person.values():
        ss.sort(key=lambda s: s.get("start"))
    contracts_by_spell = defaultdict(list)
    for c in contracts:
        contracts_by_spell[c.get("spellId")].append(c)
    for cs in contracts_by_spell.values():
        cs.sort(key=lambda c: c.get("start"))

    # shape
    put("lists_present", all(isinstance(data.get(n), list) for n in COLUMNS), True)
    put("extra_lists", sorted(set(data) - set(COLUMNS)), ["Opening"])
    put("columns_exact", sum(1 for n in COLUMNS for r in rows(n) if not isinstance(r, dict) or set(r) != set(COLUMNS[n])), 0)
    put("opening_columns_exact", sum(1 for r in opening if not isinstance(r, dict) or set(r) != set(OPENING_COLUMNS)), 0)
    put("iso_date_violations", sum(1 for n, fs in DATE_FIELDS.items() for r in rows(n) for f in fs if r.get(f) is not None and not is_iso(r.get(f))), 0)
    put("period_months", sorted(r.get("month") for r in periods), sorted(m + "-01" for m in ALL_MONTHS))
    put("department_count", len(depts), DEPTS)
    put("department_ids_unique", len(dept_ids) == len(depts), True)

    # hierarchy: 24 departments, 6 divisions, 3 regions per month
    level_counts = defaultdict(lambda: defaultdict(int))
    for r in paths:
        if r.get("level") in ("department", "division", "region"):
            level_counts[r.get("month")][r.get("level")] += 1
    put("path_counts_per_month", {k: dict(sorted(v.items())) for k, v in sorted(level_counts.items())},
        {m + "-01": {"department": DEPTS, "division": DIVISIONS, "region": REGIONS} for m in ALL_MONTHS})
    leaf_pairs = sorted([r.get("month"), r.get("deptId")] for r in paths if r.get("level") == "department")
    expected_pairs = sorted([m + "-01", d] for m in ALL_MONTHS for d in dept_ids)
    put("leaf_deptids_per_month", leaf_pairs == expected_pairs, True)
    label_index = {(r.get("month"), r.get("pathId")): r.get("label") for r in paths}
    division_by_dept = defaultdict(dict)
    for r in paths:
        if r.get("level") == "department":
            division_by_dept[r.get("deptId")][r.get("month")] = label_index.get((r.get("month"), r.get("parentId")))
    changed = 0
    for months in division_by_dept.values():
        seq = [months[m] for m in sorted(months)]
        changed += sum(1 for a, b in zip(seq, seq[1:]) if a != b)
    put("division_reorg_departments_changed", changed >= 1, True)

    # baseline and opening
    base_active = {s.get("personKey") for s in spells
                   if s.get("start") <= BASELINE and (s.get("endExclusive") is None or s.get("endExclusive") > BASELINE)}
    opening_keys = [r.get("personKey") for r in opening]
    put("opening_rows", len(opening), PEOPLE)
    put("opening_keys_match_baseline", sorted(opening_keys) == sorted(base_active) and len(set(opening_keys)) == len(opening_keys), True)
    put("baseline_active_count", len(base_active), PEOPLE)

    # initial mix: one active contract per baseline person, 2100/600/300 at 40/30/20 h
    band_hours = {b.get("bandId"): b.get("weeklyHours") for b in bands}
    base_contract_count = Counter()
    base_hours = Counter()
    for c in contracts:
        s = spell_by_id.get(c.get("spellId"), {})
        if s.get("personKey") in base_active and c.get("start") <= BASELINE and (c.get("endExclusive") is None or c.get("endExclusive") > BASELINE):
            base_contract_count[s.get("personKey")] += 1
            base_hours[str(band_hours.get(c.get("bandId")))] += 1
    put("contracts_active_per_baseline_person_violations", sum(1 for p in base_active if base_contract_count[p] != 1), 0)
    put("initial_mix_hours", dict(sorted(base_hours.items())), {"20": 300, "30": 600, "40": 2100})
    bands_ok = (
        len(bands) == 3
        and sorted(band_hours.values()) == [20, 30, 40]
        and all(b.get("referenceHours", 0) > 0 for b in bands)
        and all(0 <= b.get("weeklyHours", -1) <= b.get("referenceHours", -1) for b in bands)
        and all(b.get("baseDayCents", 1) % 40 == 0 and b.get("chargeDayCents", 1) % 40 == 0 for b in bands)
    )
    put("band_table_valid", bands_ok, True)

    # monthly movement counts, zero-filled over Dec 2024 baseline
    kinds = Counter((month_of(r.get("effective")), r.get("kind")) for r in moves)
    for kind, rule in (("hire", HIRES), ("exit", EXITS), ("transfer", TRANSFERS)):
        put("monthly_" + kind, {m: kinds.get((m, kind), 0) for m in ALL_MONTHS}, {m: rule.get(m, 0) for m in ALL_MONTHS})
    put("unknown_kinds", sum(1 for r in moves if r.get("kind") not in ("hire", "exit", "transfer")), 0)

    # movement integrity
    def endpoint_bad(r):
        k, f, t = r.get("kind"), r.get("fromDept"), r.get("toDept")
        if k == "hire":
            return f is not None or t is None
        if k == "exit":
            return t is not None or f is None
        if k == "transfer":
            return f is None or t is None or f == t
        return True
    put("movement_endpoint_violations", sum(1 for r in moves if endpoint_bad(r)), 0)
    def fk_bad(r):
        s = spell_by_id.get(r.get("spellId"))
        if s is None or s.get("personKey") != r.get("personKey") or r.get("personKey") not in person_keys:
            return True
        return any(x is not None and x not in dept_ids for x in (r.get("fromDept"), r.get("toDept")))
    put("movement_fk_violations", sum(1 for r in moves if fk_bad(r)), 0)
    dup_keys = len(moves) - len({(r.get("personKey"), r.get("effective"), r.get("seq")) for r in moves})
    dup_ids = len(moves) - len({r.get("moveId") for r in moves})
    put("movement_unique_violations", dup_keys + dup_ids, 0)

    overlap = 0
    for ss in by_person.values():
        for i, s in enumerate(ss):
            if s.get("endExclusive") is not None and s.get("endExclusive") <= s.get("start"):
                overlap += 1
            if s.get("endExclusive") is None and i < len(ss) - 1:
                overlap += 1
            if i > 0:
                prev = ss[i - 1]
                if prev.get("endExclusive") is None or prev.get("endExclusive") > s.get("start"):
                    overlap += 1
    put("spell_overlap_violations", overlap, 0)

    cover = 0
    for c in contracts:
        if c.get("spellId") not in spell_by_id or c.get("bandId") not in band_ids:
            cover += 1
    for s in spells:
        cs = contracts_by_spell.get(s.get("spellId"), [])
        if not cs or cs[0].get("start") != s.get("start") or cs[-1].get("endExclusive") != s.get("endExclusive"):
            cover += 1
            continue
        if len({c.get("start") for c in cs}) != len(cs):
            cover += 1
        for prev, cur in zip(cs, cs[1:]):
            if prev.get("endExclusive") is None or prev.get("endExclusive") != cur.get("start"):
                cover += 1
    put("contract_cover_violations", cover, 0)

    # replay from Opening through every movement in (effective, seq) order
    state = {r.get("personKey"): r.get("deptId") for r in opening}
    replay = 0
    for r in sorted(moves, key=lambda r: (r.get("effective"), r.get("seq"))):
        p, k, f, t = r.get("personKey"), r.get("kind"), r.get("fromDept"), r.get("toDept")
        s = spell_by_id.get(r.get("spellId"), {})
        if k == "hire":
            if p in state:
                replay += 1
            state[p] = t
            if s.get("start") != r.get("effective"):
                replay += 1
        elif k == "exit":
            if state.get(p) != f:
                replay += 1
            state.pop(p, None)
            if s.get("endExclusive") != r.get("effective"):
                replay += 1
        elif k == "transfer":
            if p not in state or state[p] != f:
                replay += 1
            state[p] = t
        else:
            replay += 1
    put("replay_violations", replay, 0)
    ongoing = {s.get("personKey") for s in spells if s.get("endExclusive") is None}
    put("replay_final_active_matches_ongoing", set(state) == ongoing, True)

    # final count
    final_active = sum(1 for s in spells if s.get("endExclusive") is None)
    put("final_active_count", final_active, FINAL_FORMULA)
    put("formula_equals_3360", FINAL_FORMULA, 3360)

    # behaviours the seed must reserve
    hire_spells = {r.get("spellId") for r in moves if r.get("kind") == "hire"}
    rehired = sum(1 for ss in by_person.values() if sum(1 for s in ss if s.get("spellId") in hire_spells) >= 2)
    put("rehired_people_positive", rehired >= 1, True)
    transfers_per_person = Counter(r.get("personKey") for r in moves if r.get("kind") == "transfer")
    put("repeat_movers_present", any(v >= 2 for v in transfers_per_person.values()), True)
    move_days = {(r.get("personKey"), r.get("effective")) for r in moves}
    stable_changes = 0
    for cs in contracts_by_spell.values():
        if not cs:
            continue
        person = spell_by_id.get(cs[0].get("spellId"), {}).get("personKey")
        for prev, cur in zip(cs, cs[1:]):
            if prev.get("bandId") != cur.get("bandId") and (person, cur.get("start")) not in move_days:
                stable_changes += 1
    put("stable_team_contract_changes_positive", stable_changes >= 1, True)

    # department membership replayed around the contract change month (2025-07):
    # a whole department with no movement touching it, holding >=5 continuing people
    # who switch 40 h to 30 h in that month.
    CHANGE_MONTH = "2025-07"
    ordered = sorted(moves, key=lambda r: (r.get("effective"), r.get("seq")))
    def apply_move(state, r):
        if r.get("kind") == "exit":
            state.pop(r.get("personKey"), None)
        else:
            state[r.get("personKey")] = r.get("toDept")
    before = {r.get("personKey"): r.get("deptId") for r in opening}
    for r in ordered:
        if month_of(r.get("effective")) >= CHANGE_MONTH:
            break
        apply_move(before, r)
    change_moves = [r for r in ordered if month_of(r.get("effective")) == CHANGE_MONTH]
    after = dict(before)
    for r in change_moves:
        apply_move(after, r)
    touched = set()
    for r in change_moves:
        touched.update(x for x in (r.get("fromDept"), r.get("toDept")) if x is not None)
    switched = set()
    for sid, cs in contracts_by_spell.items():
        person = spell_by_id.get(sid, {}).get("personKey")
        for prev, cur in zip(cs, cs[1:]):
            if (month_of(cur.get("start")) == CHANGE_MONTH
                    and band_hours.get(prev.get("bandId")) == 40 and band_hours.get(cur.get("bandId")) == 30):
                switched.add(person)
    switchers = Counter()
    for p in switched:
        d = before.get(p)
        if d is not None and d == after.get(p):
            switchers[d] += 1
    put("stable_team_department_unchanged_in_change_month",
        any(switchers[d] >= 5 and d not in touched for d in dept_ids), True)

    # department-month growing (closing headcount above opening) with >=5 external exits
    state = {r.get("personKey"): r.get("deptId") for r in opening}
    by_month = defaultdict(list)
    for r in ordered:
        by_month[month_of(r.get("effective"))].append(r)
    growing_with_exits = False
    for m in MOVE_MONTHS:
        opening_heads = Counter(state.values())
        exits_from = Counter(r.get("fromDept") for r in by_month.get(m, []) if r.get("kind") == "exit")
        for r in by_month.get(m, []):
            apply_move(state, r)
        closing_heads = Counter(state.values())
        if any(closing_heads[d] > opening_heads[d] and exits_from[d] >= 5 for d in dept_ids):
            growing_with_exits = True
    put("department_month_growing_with_five_exits", growing_with_exits, True)

    # privacy: no personal fields on person-level tables
    personal = sum(1 for n in ("Person", "Spell", "Movement") for r in rows(n) for k in r
                   if any(w in k.lower() for w in PERSONAL_WORDS))
    put("personal_field_violations", personal, 0)
    return out

def main():
    path, mode = sys.argv[1], sys.argv[2]
    mod = load_module(path)
    if mode == "digest":
        print(json.dumps({"digest": hashlib.sha256(canon(mod.generate()).encode("utf-8")).hexdigest()}))
        return
    data = mod.generate()
    out = checks(data)
    out["determinism_in_process"] = {"actual": canon(data) == canon(mod.generate()), "expected": True}
    print(json.dumps({"checks": out}, sort_keys=True))

main()
`;

function run(mode) {
  const proc = spawnSync('python', ['-B', '-c', CHECK_SCRIPT, generator, mode], {
    cwd: dirname(generator),
    timeout: TIMEOUT_MS,
    maxBuffer: 1024 * 1024,
    encoding: 'utf8',
  });
  assert.equal(proc.error, undefined, `python did not run: ${proc.error?.message}`);
  assert.equal(proc.status, 0, `hr_spells check exited ${proc.status}: ${String(proc.stderr).slice(-800)}`);
  return proc.stdout.trim();
}

let cached;
function checks() {
  cached ??= JSON.parse(run('checks')).checks;
  return cached;
}

function expectCheck(key) {
  const entry = checks()[key];
  assert.ok(entry, `missing check ${key}`);
  assert.deepStrictEqual(entry.actual, entry.expected, key);
}

const CHECK_KEYS = [
  'lists_present', 'extra_lists', 'columns_exact', 'opening_columns_exact', 'iso_date_violations',
  'period_months', 'department_count', 'department_ids_unique',
  'path_counts_per_month', 'leaf_deptids_per_month', 'division_reorg_departments_changed',
  'opening_rows', 'opening_keys_match_baseline', 'baseline_active_count',
  'contracts_active_per_baseline_person_violations', 'initial_mix_hours', 'band_table_valid',
  'monthly_hire', 'monthly_exit', 'monthly_transfer', 'unknown_kinds',
  'movement_endpoint_violations', 'movement_fk_violations', 'movement_unique_violations',
  'spell_overlap_violations', 'contract_cover_violations',
  'replay_violations', 'replay_final_active_matches_ongoing', 'final_active_count', 'formula_equals_3360',
  'rehired_people_positive', 'repeat_movers_present', 'stable_team_contract_changes_positive',
    'stable_team_department_unchanged_in_change_month', 'department_month_growing_with_five_exits',
  'personal_field_violations', 'determinism_in_process',
];

for (const key of CHECK_KEYS) {
  test(`hr seed: ${key}`, () => expectCheck(key));
}

test('hr seed: two separate processes produce the same digest', () => {
  const first = JSON.parse(run('digest')).digest;
  const second = JSON.parse(run('digest')).digest;
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.equal(second, first);
});
