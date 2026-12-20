"""Protected HR bridge reconciliation for E02 (designs 02.md, seed step 3).

Pure standard library. reconcile() returns one row per nonbaseline month and
hierarchy path: Open, Hire, Exit, In, Out, Close plus contributors, the count of
distinct people behind each measure. Each month's own hierarchy regroups both the
prior close (by stable department) and the movements, so a reorganisation restates
openings and never manufactures transfers. Membership is proven by replaying the
ordered movements over the prior close and comparing the result with the current
close, not by comparing counts. A missing prior close nulls Open only. Output
rows carry counts, never person keys. Errors name tables and fields, never keys.
"""
import hr_close
from hr_close import _date, _fail, _get, _int, _rows, _str, _unique

MAX_PATHS = 200            # per month, sized from 34 paths in the v1 seed
MAX_SNAPSHOTS = hr_close.MAX_PEOPLE * hr_close.MAX_MONTHS
LEVELS = ("enterprise", "region", "division", "department")
MEASURES = ("Open", "Hire", "Exit", "In", "Out", "Close")


def _month_key(value, table, months):
    key = _date(value, table, "month").isoformat()
    if key not in months:
        _fail("%s.month is not a Period month" % table)
    return key


def _hierarchies(seed, months, depts):
    """Per month: ordered path ids and, per department, its set of ancestor paths."""
    paths = _rows(seed, "Path", MAX_PATHS * hr_close.MAX_MONTHS)
    by_month = {}
    for p in paths:
        key = _month_key(_get(p, "Path", "month"), "Path", months)
        by_month.setdefault(key, []).append(p)
    result = {}
    for key, rows in by_month.items():
        if len(rows) > MAX_PATHS:
            _fail("Path has too many rows in one month")
        ids = {}
        for p in rows:
            pid = _str(_get(p, "Path", "pathId"), "Path", "pathId")
            if pid in ids:
                _fail("Path.pathId has a duplicate in one month")
            if _get(p, "Path", "level") not in LEVELS:
                _fail("Path.level is not a known hierarchy level")
            ids[pid] = p
        enterprise = 0
        leaf = {}
        for pid, p in ids.items():
            level = p["level"]
            parent = _get(p, "Path", "parentId")
            dept = _get(p, "Path", "deptId")
            if level == "enterprise":
                enterprise += 1
                if parent is not None:
                    _fail("an enterprise path must have no parent")
            else:
                want = LEVELS[LEVELS.index(level) - 1]
                if not isinstance(parent, str) or parent not in ids or ids[parent]["level"] != want:
                    _fail("a path parent must be the next level up in the same month")
            if level == "department":
                if not isinstance(dept, str) or dept not in depts:
                    _fail("a department path must name a known department")
                if dept in leaf:
                    _fail("a department has two leaf paths in one month")
                leaf[dept] = pid
            elif dept is not None:
                _fail("only a department path may name a department")
        if enterprise != 1:
            _fail("each month needs exactly one enterprise path")
        if set(leaf) != depts:
            _fail("each month's hierarchy must place every department")
        chain = {}
        for dept, pid in leaf.items():
            up = []
            while pid is not None:  # parents were checked one level up, so this ends
                up.append(pid)
                pid = ids[pid]["parentId"]
            chain[dept] = frozenset(up)
        result[key] = ([p["pathId"] for p in rows], chain)
    return result


def _snapshots(snapshots, months, depts):
    rows = _rows({"Snapshot": snapshots}, "Snapshot", MAX_SNAPSHOTS)
    closes = {}
    for s in rows:
        key = _month_key(_get(s, "Snapshot", "month"), "Snapshot", months)
        person = _str(_get(s, "Snapshot", "personKey"), "Snapshot", "personKey")
        dept = _str(_get(s, "Snapshot", "deptId"), "Snapshot", "deptId")
        if dept not in depts:
            _fail("Snapshot references an unknown department")
        month = closes.setdefault(key, {})
        if person in month:
            _fail("Snapshot lists a person twice in one month")
        month[person] = dept
    return closes


def _movements(seed, months, depts):
    """Validated movements grouped by month in (date, sequence, id) order."""
    rows = _rows(seed, "Movement", hr_close.MAX_MOVES)
    _unique(rows, "Movement", "moveId")
    seen = set()
    grouped = {}
    for m in rows:
        person = _str(_get(m, "Movement", "personKey"), "Movement", "personKey")
        day = _date(_get(m, "Movement", "effective"), "Movement", "effective")
        key = day.replace(day=1).isoformat()
        if key not in months or key == months[0]:
            _fail("Movement falls outside the nonbaseline months")
        seq = _int(_get(m, "Movement", "seq"), "Movement", "seq", 1)
        if (person, day, seq) in seen:
            _fail("Movement repeats a person, date and sequence")
        seen.add((person, day, seq))
        kind = _str(_get(m, "Movement", "kind"), "Movement", "kind")
        src, dst = _get(m, "Movement", "fromDept"), _get(m, "Movement", "toDept")
        for d in (src, dst):
            if d is not None and (not isinstance(d, str) or d not in depts):
                _fail("Movement references an unknown department")
        ok = {"hire": src is None and dst is not None,
              "exit": src is not None and dst is None,
              "transfer": src is not None and dst is not None and src != dst}.get(kind)
        if not ok:
            _fail("Movement kind does not match its endpoints")
        grouped.setdefault(key, []).append((day, seq, m["moveId"], person, kind, src, dst))
    for lst in grouped.values():
        lst.sort()
    return grouped


def _prove_membership(prior, moves, close):
    """The ordered movements must turn the prior close into exactly the current close."""
    if prior is None:
        # No prior evidence: undo the moves from the close, checking each destination
        # before restoring its origin, so the whole chain must be self-consistent.
        state = dict(close)
        for _d, _s, _id, person, _kind, src, dst in reversed(moves):
            if state.get(person) != dst:
                _fail("the close disagrees with the movement chain of a person")
            if src is None:
                del state[person]
            else:
                state[person] = src
        return
    state = dict(prior)
    for _d, _s, _id, person, kind, src, dst in moves:
        if kind == "hire":
            if person in state:
                _fail("a hire names a person already active")
        elif state.get(person) != src:
            _fail("a movement origin does not match the previous department")
        if dst is None:
            del state[person]
        else:
            state[person] = dst
    if state != close:
        _fail("the close membership is not explained by the prior close and movements")


def reconcile(seed, snapshots):
    if not isinstance(seed, dict):
        _fail("seed must be an object")
    months = [m.isoformat() for m in hr_close._months(seed)]
    depts = _unique(_rows(seed, "Department", hr_close.MAX_DEPTS), "Department", "deptId")
    hier = _hierarchies(seed, set(months), depts)
    closes = _snapshots(snapshots, set(months), depts)
    moves = _movements(seed, months, depts)

    out = []
    for i in range(1, len(months)):
        month = months[i]
        close = closes.get(month)
        if not close:
            _fail("Snapshot has no close for a nonbaseline month")
        if month not in hier:
            _fail("Path has no hierarchy for a nonbaseline month")
        prior = closes.get(months[i - 1]) or None
        if prior is None and i > 1:
            _fail("Snapshot has no prior close after the baseline")
        month_moves = moves.get(month, [])
        _prove_membership(prior, month_moves, close)

        order, chain = hier[month]
        count = {pid: dict.fromkeys(MEASURES, 0) for pid in order}
        who = {pid: {k: set() for k in MEASURES} for pid in order}

        def add(pid, measure, person):
            count[pid][measure] += 1
            who[pid][measure].add(person)

        for leg, snap in (("Open", prior), ("Close", close)):
            for person, dept in (snap or {}).items():
                for pid in chain[dept]:
                    add(pid, leg, person)
        for _d, _s, _id, person, kind, src, dst in month_moves:
            if kind == "hire":
                for pid in chain[dst]:
                    add(pid, "Hire", person)
            elif kind == "exit":
                for pid in chain[src]:
                    add(pid, "Exit", person)
            else:
                for pid in chain[dst] - chain[src]:
                    add(pid, "In", person)
                for pid in chain[src] - chain[dst]:
                    add(pid, "Out", person)

        for pid in order:
            contrib = {}
            row = {"month": month, "pathId": pid, "contributors": contrib}
            for k in MEASURES:
                if k == "Open" and prior is None:
                    row[k] = contrib[k] = None
                else:
                    row[k] = count[pid][k]
                    contrib[k] = len(who[pid][k])
            out.append(row)
    return out
