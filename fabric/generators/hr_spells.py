"""Deterministic synthetic HR spell schedule for E02 (designs 02.md, seed step 1).

Pure standard library, no clock, no randomness, no files. Every choice below is a
function of the month index and the stable person key order, so repeated runs
return identical lists. All people, departments and rates are invented.
"""
import calendar
import datetime as dt

PEOPLE = 3000
DEPTS = 24
DIVISIONS = 6
REGIONS = 3
BASELINE_MONTH = (2024, 12)
MONTHS = [BASELINE_MONTH] + [(2025, m) for m in range(1, 13)] + [(2026, m) for m in range(1, 13)]
REORG_FROM = (2026, 1)
STABLE_CHANGE = dt.date(2025, 7, 1)
RESERVED_EXIT_INDEX = 2   # 2025-03 among movement months
REHIRE_INDEX = 13         # 2026-02 among movement months
STABLE_DEPT = 0           # D01 has no hire, exit or transfer in the July change month
STABLE_SIZE = 10
RESERVED_SIZE = 5
HIRES_PER_CLUSTER = 6
TRANSFER_PAIRS = 6
TRANSFERS_PER_PAIR = 6
BANDS = (("B40", 40), ("B30", 30), ("B20", 20))
BASE_DAY_CENTS = 24000    # full-time standard daily rates, divisible by 40
CHARGE_DAY_CENTS = 8000


def _first(month):
    return dt.date(month[0], month[1], 1)


def _band_for(n):
    """Seven 40 h, two 30 h, one 20 h per ten."""
    r = n % 10
    return "B40" if r < 7 else ("B30" if r < 9 else "B20")


def _division_of(dept_index, month):
    shift = 2 if month >= REORG_FROM else 0
    return ((dept_index + shift) // 4) % DIVISIONS


def _key(n):
    return "P%05d" % n


def _dept(i):
    return "D%02d" % (i + 1)


SWAP_COUNT = 6


def _rebalance_opening_bands(opening, contract_of, spell_of_opening, moves, fixed_out):
    """Give every department a 20 h and 30 h population without changing any ledger row.

    The 7/2/1 cycle is parity-locked to department, so even departments start with no 20 h
    people. Each even/odd neighbour pair re-bands people who never move and never change
    contract. Even department: six 40->20 and twelve 30->40 (hours net zero). Odd
    department: six 20->30 and six 40->30 (hours net zero). Totals per band are unchanged.
    """
    touched = {m["personKey"] for m in moves} | set(fixed_out)
    pools = {}
    for o in opening:
        k = o["personKey"]
        if k in touched:
            continue
        band = contract_of[spell_of_opening[k]][0]["bandId"]
        pools.setdefault((o["deptId"], band), []).append(k)

    def retag(dept, old, new, count):
        pool = sorted(pools.get((dept, old), []), reverse=True)
        picked = pool[:count]
        if len(picked) < count:
            raise ValueError("not enough unmoved %s people in %s to rebalance" % (old, dept))
        pools[(dept, old)] = [k for k in pool if k not in picked]
        for k in picked:
            contract_of[spell_of_opening[k]][0]["bandId"] = new

    for i in range(0, DEPTS, 2):
        even, odd = _dept(i), _dept(i + 1)
        retag(even, "B40", "B20", SWAP_COUNT)
        retag(even, "B30", "B40", 2 * SWAP_COUNT)
        retag(odd, "B20", "B30", SWAP_COUNT)
        retag(odd, "B40", "B30", SWAP_COUNT)


def generate():
    depts = [{"deptId": _dept(i), "label": "Department %02d" % (i + 1)} for i in range(DEPTS)]
    bands = [{"bandId": b, "weeklyHours": h, "referenceHours": 40,
              "baseDayCents": BASE_DAY_CENTS, "chargeDayCents": CHARGE_DAY_CENTS} for b, h in BANDS]

    periods, paths = [], []
    for idx, ym in enumerate(MONTHS):
        first = _first(ym)
        days = calendar.monthrange(*ym)[1]
        last = dt.date(ym[0], ym[1], days)
        closed = last + dt.timedelta(days=1)
        periods.append({
            "month": first.isoformat(),
            "prior": _first(MONTHS[idx - 1]).isoformat() if idx else None,
            "days": days,
            "closedAt": closed.isoformat() + "T05:00:00Z",
            "payrollThrough": last.isoformat(),
            "complete": True,
        })
        m = first.isoformat()
        paths.append({"month": m, "pathId": "ENT", "parentId": None, "level": "enterprise",
                      "label": "Enterprise", "deptId": None})
        for r in range(REGIONS):
            paths.append({"month": m, "pathId": "R%d" % (r + 1), "parentId": "ENT", "level": "region",
                          "label": "Region %d" % (r + 1), "deptId": None})
        for v in range(DIVISIONS):
            paths.append({"month": m, "pathId": "V%d" % (v + 1), "parentId": "R%d" % (v * REGIONS // DIVISIONS + 1),
                          "level": "division", "label": "Division %d" % (v + 1), "deptId": None})
        for i in range(DEPTS):
            paths.append({"month": m, "pathId": "L" + _dept(i), "parentId": "V%d" % (_division_of(i, ym) + 1),
                          "level": "department", "label": "Department %02d" % (i + 1), "deptId": _dept(i)})

    # Opening population: keys cycle through departments; bands follow the 7/2/1 pattern.
    persons, spells, contracts, opening = [], [], [], []
    dept_of = {}          # active people only
    spell_of = {}         # active person -> spellId
    spell_rows = {}
    contract_of = {}      # spellId -> its contract rows, in order
    spell_no = 0

    def new_spell(person, start, band):
        nonlocal spell_no
        spell_no += 1
        sid = "S%06d" % spell_no
        row = {"spellId": sid, "personKey": person, "start": start.isoformat(), "endExclusive": None}
        spells.append(row)
        spell_rows[sid] = row
        c = {"spellId": sid, "start": start.isoformat(), "endExclusive": None, "bandId": band}
        contracts.append(c)
        contract_of[sid] = [c]
        spell_of[person] = sid
        return sid

    for n in range(1, PEOPLE + 1):
        key = _key(n)
        persons.append({"personKey": key})
        dept_of[key] = _dept((n - 1) % DEPTS)
        opening.append({"personKey": key, "deptId": dept_of[key]})
        new_spell(key, dt.date(2024, 1, 1), _band_for(n - 1))
    spell_of_opening = dict(spell_of)

    # Reserved cohorts, fixed up front so generic picks never touch them.
    initial = sorted(dept_of)
    stable = [k for k in initial if dept_of[k] == _dept(STABLE_DEPT)
              and contract_of[spell_of[k]][0]["bandId"] == "B40"][:STABLE_SIZE]
    # Reserved leavers are hired the month before their cluster exit so the rehire
    # is a second hire spell for the same person.
    exit_dept = _dept((RESERVED_EXIT_INDEX * 3) % DEPTS)
    reserved = []
    fixed_out = set(stable)

    moves = []

    def move(person, day, kind, src, dst, sid):
        moves.append({"personKey": person, "spellId": sid, "effective": day.isoformat(), "seq": 1,
                      "fromDept": src, "toDept": dst, "kind": kind})

    next_key = PEOPLE
    hire_count = PEOPLE
    for t, ym in enumerate(MONTHS[1:]):
        moved = set()
        first = _first(ym)

        if ym == (STABLE_CHANGE.year, STABLE_CHANGE.month):
            for k in stable:
                rows = contract_of[spell_of[k]]
                rows[-1]["endExclusive"] = STABLE_CHANGE.isoformat()
                row = {"spellId": spell_of[k], "start": STABLE_CHANGE.isoformat(), "endExclusive": None,
                       "bandId": "B30"}
                rows.append(row)
                contracts.append(row)

        # Exits cluster in three rotating departments.
        exit_day = first.replace(day=16)
        cluster = [(t * 3 + k) % DEPTS for k in range(3)]
        for ci, q in zip(cluster, (7, 7, 6)):
            d = _dept(ci)
            chosen = list(reserved) if t == RESERVED_EXIT_INDEX and d == exit_dept else []
            pool = sorted(k for k, dd in dept_of.items() if dd == d and k not in fixed_out and k not in moved)
            mid = len(pool) // 2
            chosen += pool[mid:mid + q - len(chosen)]
            for k in chosen:
                sid = spell_of.pop(k)
                spell_rows[sid]["endExclusive"] = exit_day.isoformat()
                contract_of[sid][-1]["endExclusive"] = exit_day.isoformat()
                move(k, exit_day, "exit", dept_of.pop(k), None, sid)
                moved.add(k)

        # Transfers: six directed pairs of six people, lowest eligible keys first.
        xfer_day = first.replace(day=10)
        for j in range(TRANSFER_PAIRS):
            o = _dept((t * 5 + j * 4) % DEPTS)
            dst = _dept(((t * 5 + j * 4) % DEPTS + 7 + j) % DEPTS)
            pool = sorted(k for k, dd in dept_of.items() if dd == o and k not in fixed_out and k not in moved)
            for k in pool[:TRANSFERS_PER_PAIR]:
                move(k, xfer_day, "transfer", dept_of[k], dst, spell_of[k])
                dept_of[k] = dst
                moved.add(k)

        # Seasonal hires in six rotating departments; the reserved leavers return first.
        n_hires = 60 if ym[1] in (9, 11) else 30
        hire_cluster = [_dept((t * 6 + k) % DEPTS) for k in range(HIRES_PER_CLUSTER)]
        returning = list(reserved) if t == REHIRE_INDEX else []
        for i in range(n_hires):
            d = hire_cluster[i % HIRES_PER_CLUSTER]
            if returning:
                k = returning.pop(0)
            else:
                next_key += 1
                k = _key(next_key)
                persons.append({"personKey": k})
            if t == RESERVED_EXIT_INDEX - 1 and d == exit_dept and len(reserved) < RESERVED_SIZE:
                reserved.append(k)
                fixed_out.add(k)
            sid = new_spell(k, first, _band_for(hire_count))
            hire_count += 1
            dept_of[k] = d
            move(k, first, "hire", None, d, sid)
        if t == REHIRE_INDEX:
            fixed_out -= set(reserved)

    _rebalance_opening_bands(opening, contract_of, spell_of_opening, moves, fixed_out)

    moves.sort(key=lambda r: (r["effective"], r["personKey"], r["seq"]))
    for i, r in enumerate(moves, 1):
        r["moveId"] = "M%06d" % i

    return {
        "Period": periods,
        "Department": depts,
        "Path": paths,
        "Person": persons,
        "Spell": spells,
        "Movement": moves,
        "Band": bands,
        "Contract": contracts,
        "Opening": opening,
    }
