"""Protected HR close replay for E02 (designs 02.md, seed step 2).

Pure standard library: no clock, no randomness, no files, no network. replay()
walks every day after the baseline month, applies movements in (sequence, id)
order, and pays each active person once per day to the department held after
that day's moves. Any inconsistency raises ValueError. Messages name tables and
fields only, never keys, so no personal detail reaches a log.
"""
import bisect
import calendar
import datetime as dt

TICKS = 40  # FTE is expressed in exact 1/40 ticks
# Caps sized from the v1 seed (3,000 people, 24 months) with generous headroom.
MAX_MONTHS = 25
MAX_DEPTS = 100
MAX_BANDS = 100
MAX_PEOPLE = 20000
MAX_SPELLS = 40000
MAX_CONTRACTS = 80000
MAX_MOVES = 200000
MAX_OVERTIME = 200000
INT_MAX = 2 ** 31 - 1     # Delta INT
BIGINT_MAX = 2 ** 63 - 1  # Delta BIGINT


def _fail(msg):
    raise ValueError(msg)


def _rows(seed, table, cap):
    rows = seed.get(table) if isinstance(seed, dict) else None
    if not isinstance(rows, list):
        _fail("%s must be a list" % table)
    if len(rows) > cap:
        _fail("%s has %d rows, above the cap of %d" % (table, len(rows), cap))
    for r in rows:
        if not isinstance(r, dict):
            _fail("%s rows must be objects" % table)
    return rows


def _get(row, table, field):
    if field not in row:
        _fail("%s row is missing %s" % (table, field))
    return row[field]


def _int(v, table, field, low=0, high=INT_MAX):
    if isinstance(v, bool) or not isinstance(v, int) or not low <= v <= high:
        _fail("%s.%s must be an integer from %d to %d" % (table, field, low, high))
    return v


def _str(v, table, field):
    if not isinstance(v, str) or not v:
        _fail("%s.%s must be a non-empty string" % (table, field))
    return v


def _date(v, table, field, nullable=False):
    if v is None and nullable:
        return None
    try:
        parsed = dt.date.fromisoformat(v)
        if parsed.isoformat() == v:  # reject aliases such as 20250110
            return parsed
    except (TypeError, ValueError):
        pass
    _fail("%s.%s must be an ISO date as YYYY-MM-DD" % (table, field))


def _unique(rows, table, field):
    seen = set()
    for r in rows:
        k = _str(_get(r, table, field), table, field)
        if k in seen:
            _fail("%s.%s has a duplicate" % (table, field))
        seen.add(k)
    return seen


def _month_end(first):
    return first.replace(day=calendar.monthrange(first.year, first.month)[1])


def _months(seed):
    periods = _rows(seed, "Period", MAX_MONTHS)
    if len(periods) < 2:
        _fail("Period needs a baseline and at least one month")
    firsts = []
    for p in periods:
        first = _date(_get(p, "Period", "month"), "Period", "month")
        if first.day != 1:
            _fail("Period.month must be a first day")
        if _int(_get(p, "Period", "days"), "Period", "days", 1) != _month_end(first).day:
            _fail("Period.days does not match the calendar")
        firsts.append((first, _get(p, "Period", "prior")))
    firsts.sort(key=lambda x: x[0])
    for i, (first, prior) in enumerate(firsts):
        if i == 0:
            want = None
        else:
            want = firsts[i - 1][0].isoformat()
            prev = firsts[i - 1][0]
            if prev.year * 12 + prev.month + 1 != first.year * 12 + first.month:
                _fail("Period months must be consecutive")
        if prior != want:
            _fail("Period.prior must chain consecutive months from a null baseline")
    return [f for f, _ in firsts]


def _bands(seed):
    info = {}
    rows = _rows(seed, "Band", MAX_BANDS)
    _unique(rows, "Band", "bandId")
    for b in rows:
        hours = _int(_get(b, "Band", "weeklyHours"), "Band", "weeklyHours")
        ref = _int(_get(b, "Band", "referenceHours"), "Band", "referenceHours", 1)
        base = _int(_get(b, "Band", "baseDayCents"), "Band", "baseDayCents", 0, BIGINT_MAX)
        chg = _int(_get(b, "Band", "chargeDayCents"), "Band", "chargeDayCents", 0, BIGINT_MAX)
        if hours > ref or (hours * TICKS) % ref:
            _fail("Band hours must be 0..reference and an exact multiple of 1/%d FTE" % TICKS)
        ticks = hours * TICKS // ref
        if (base * ticks) % TICKS or (chg * ticks) % TICKS:
            _fail("Band daily cents must divide exactly by ticks / %d" % TICKS)
        info[b["bandId"]] = (ticks, base * ticks // TICKS, chg * ticks // TICKS)
    return info


def replay(seed, overtime=None):
    months = _months(seed)
    base_day = _month_end(months[0])
    final_day = _month_end(months[-1])

    depts = _unique(_rows(seed, "Department", MAX_DEPTS), "Department", "deptId")
    bands = _bands(seed)
    people = _unique(_rows(seed, "Person", MAX_PEOPLE), "Person", "personKey")

    # Spells: known person, no overlap per person.
    spells = {}
    by_person = {}
    srows = _rows(seed, "Spell", MAX_SPELLS)
    _unique(srows, "Spell", "spellId")
    for s in srows:
        person = _str(_get(s, "Spell", "personKey"), "Spell", "personKey")
        if person not in people:
            _fail("Spell references an unknown person")
        start = _date(_get(s, "Spell", "start"), "Spell", "start")
        end = _date(_get(s, "Spell", "endExclusive"), "Spell", "endExclusive", True)
        if end is not None and end <= start:
            _fail("Spell must end after it starts")
        spells[s["spellId"]] = (person, start, end)
        by_person.setdefault(person, []).append((start, end))
    for lst in by_person.values():
        lst.sort(key=lambda x: x[0])
        for a, b in zip(lst, lst[1:]):
            if a[1] is None or a[1] > b[0]:
                _fail("Spell rows overlap for one person")

    # Contracts: contiguous, starting with the spell and ending with it.
    contracts = {}
    for c in _rows(seed, "Contract", MAX_CONTRACTS):
        sid = _str(_get(c, "Contract", "spellId"), "Contract", "spellId")
        if sid not in spells:
            _fail("Contract references an unknown spell")
        if _str(_get(c, "Contract", "bandId"), "Contract", "bandId") not in bands:
            _fail("Contract references an unknown band")
        start = _date(_get(c, "Contract", "start"), "Contract", "start")
        end = _date(_get(c, "Contract", "endExclusive"), "Contract", "endExclusive", True)
        if end is not None and end <= start:
            _fail("Contract must end after it starts")
        contracts.setdefault(sid, []).append((start, end, c["bandId"]))
    for sid, (_, s_start, s_end) in spells.items():
        lst = sorted(contracts.get(sid, []), key=lambda x: x[0])
        if not lst or lst[0][0] != s_start or lst[-1][1] != s_end:
            _fail("Contract rows do not cover the spell")
        for a, b in zip(lst, lst[1:]):
            if a[1] != b[0]:
                _fail("Contract rows leave a gap or overlap inside a spell")
        contracts[sid] = (lst, [c[0] for c in lst])

    def contract_at(sid, day):
        lst, starts = contracts[sid]
        i = bisect.bisect_right(starts, day) - 1
        if i < 0 or (lst[i][1] is not None and day >= lst[i][1]):
            _fail("a day has no covering contract")
        return lst[i][2]

    # Movements: validate shape, then group by day.
    moves_by_day = {}
    seen_seq = set()
    mrows = _rows(seed, "Movement", MAX_MOVES)
    _unique(mrows, "Movement", "moveId")
    for m in mrows:
        person = _str(_get(m, "Movement", "personKey"), "Movement", "personKey")
        sid = _str(_get(m, "Movement", "spellId"), "Movement", "spellId")
        kind = _str(_get(m, "Movement", "kind"), "Movement", "kind")
        if person not in people or sid not in spells or spells[sid][0] != person:
            _fail("Movement references an unknown or mismatched person or spell")
        day = _date(_get(m, "Movement", "effective"), "Movement", "effective")
        if not base_day < day <= final_day:
            _fail("Movement falls outside the replayed days")
        seq = _int(_get(m, "Movement", "seq"), "Movement", "seq", 1)
        if (person, day, seq) in seen_seq:
            _fail("Movement repeats a person, date and sequence")
        seen_seq.add((person, day, seq))
        src, dst = _get(m, "Movement", "fromDept"), _get(m, "Movement", "toDept")
        for d in (src, dst):
            if d is not None:
                _str(d, "Movement", "deptId")
        if (src is not None and src not in depts) or (dst is not None and dst not in depts):
            _fail("Movement references an unknown department")
        ok = {"hire": src is None and dst is not None,
              "exit": src is not None and dst is None,
              "transfer": src is not None and dst is not None and src != dst}.get(kind)
        if not ok:
            _fail("Movement kind does not match its endpoints")
        moves_by_day.setdefault(day, []).append((seq, m["moveId"], person, sid, kind, src, dst))

    starts_by_day, ends_by_day, contract_starts = {}, {}, {}
    for sid, (person, start, end) in spells.items():
        if base_day < start <= final_day:
            starts_by_day.setdefault(start, []).append((sid, person))
        if end is not None and base_day < end <= final_day:
            ends_by_day.setdefault(end, []).append((sid, person))
        for c_start, _, _ in contracts[sid][0]:
            if base_day < c_start <= final_day:
                contract_starts.setdefault(c_start, []).append((sid, person))

    # Overtime: validated up front, consumed exactly once.
    ot_by_day = {}
    if overtime is not None:
        if not isinstance(overtime, dict) or len(overtime) > MAX_OVERTIME:
            _fail("overtime must be a map within the size cap")
        for key, cents in overtime.items():
            if not (isinstance(key, tuple) and len(key) == 2):
                _fail("overtime keys must be (date, personKey)")
            day = _date(key[0], "overtime", "date")
            if not base_day < day <= final_day:
                _fail("overtime falls outside the replayed days")
            if not isinstance(key[1], str) or key[1] not in people:
                _fail("overtime references an unknown person")
            _int(cents, "overtime", "cents", 0, BIGINT_MAX)
            ot_by_day.setdefault(day, {})[key[1]] = cents

    # Baseline state from Opening, which must equal the spells active at baseline.
    act = {}        # person -> [dept, ticks, base, charges, month row or None]
    spell_of = {}
    dept_of = {}

    def refresh(person, day):
        d = dept_of.get(person)
        if d is None:
            act.pop(person, None)
            return
        ticks, base, chg = bands[contract_at(spell_of[person], day)]
        act[person] = [d, ticks, base, chg, None]

    active_at_base = {}
    for sid, (person, start, end) in spells.items():
        if start <= base_day and (end is None or base_day < end):
            active_at_base[person] = sid
    opening = _rows(seed, "Opening", MAX_PEOPLE)
    _unique(opening, "Opening", "personKey")
    if {o["personKey"] for o in opening} != set(active_at_base):
        _fail("Opening must list exactly the people active at the baseline close")
    for o in opening:
        d = _str(_get(o, "Opening", "deptId"), "Opening", "deptId")
        if d not in depts:
            _fail("Opening references an unknown department")
        dept_of[o["personKey"]] = d
        spell_of[o["personKey"]] = active_at_base[o["personKey"]]
    for person in dept_of:
        refresh(person, base_day)

    snapshots = []

    def close(first, day):
        for person, e in act.items():
            snapshots.append((first.isoformat(), person, e[0], contract_at(spell_of[person], day), e[1]))

    close(months[0], base_day)

    employment = []
    one = dt.timedelta(days=1)
    for first in months[1:]:
        acc = {}
        last = _month_end(first)
        for e in act.values():
            e[4] = None
        day = first
        while True:
            touched = set()
            for _seq, _mid, person, sid, kind, src, dst in sorted(moves_by_day.get(day, ())):
                cur = dept_of.get(person)
                if kind == "hire":
                    if cur is not None or spells[sid][1] != day:
                        _fail("hire must start a spell for a person with no department")
                    spell_of[person] = sid
                else:
                    if cur != src or spell_of.get(person) != sid:
                        _fail("movement origin does not match the previous department or spell")
                    if kind == "exit":
                        if spells[sid][2] != day:
                            _fail("exit must fall on the spell end")
                        del spell_of[person]
                    else:
                        end = spells[sid][2]
                        if end is not None and day >= end:
                            _fail("transfer must fall before the spell end")
                if dst is None:
                    del dept_of[person]
                else:
                    dept_of[person] = dst
                touched.add(person)
            for sid, person in starts_by_day.get(day, ()):
                if spell_of.get(person) != sid:
                    _fail("a spell starts without a hire")
            for sid, person in ends_by_day.get(day, ()):
                if spell_of.get(person) == sid:
                    _fail("a spell ends without an exit")
            for sid, person in contract_starts.get(day, ()):
                if spell_of.get(person) == sid:
                    touched.add(person)
            for person in touched:
                refresh(person, day)

            for person, e in act.items():
                r = e[4]
                if r is None:
                    r = e[4] = acc.setdefault((person, e[0]), [0, 0, 0, 0])
                r[0] += e[1]
                r[1] += e[2]
                r[2] += e[3]
            for person, cents in ot_by_day.pop(day, {}).items():
                e = act.get(person)
                if e is None:
                    _fail("overtime falls on a day the person is not active")
                e[4][3] += cents
            if day == last:  # stepping past date.max would overflow
                break
            day += one

        m = first.isoformat()
        for (person, d), (ticks, base, chg, ot) in acc.items():
            if base + chg + ot > BIGINT_MAX:
                _fail("EmploymentMonth cost exceeds the BIGINT range")
            employment.append({"month": m, "personKey": person, "deptId": d, "fteDayTicks": ticks,
                               "baseCents": base, "chargesCents": chg, "overtimeCents": ot,
                               "costCents": base + chg + ot})
        close(first, last)

    snapshots.sort(key=lambda r: (r[0], r[1]))
    employment.sort(key=lambda r: (r["month"], r["personKey"], r["deptId"]))
    return {
        "Snapshot": [{"month": m, "personKey": p, "deptId": d, "bandId": b, "fteTicks": t}
                     for m, p, d, b, t in snapshots],
        "EmploymentMonth": employment,
    }
