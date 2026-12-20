"""Protected HR capacity and cost projection for E02 (designs 02.md, seed steps 4 and 5).

Pure standard library. project() replays the seed with optional overtime, takes the
reviewed headcount projection from hr_publish unchanged (Open, Hire, Exit, In, Out, Close
for band ALL, SafePath and Pair), and adds ClosingTicks, DayTicks, Days, Base, Charges,
Overtime and Cost for ALL plus Close per band. Rules fail closed:

* a nonempty result with fewer than five distinct people is hidden, and so is every
  ancestor path, because an ancestor minus its other children would reveal it;
* a small band hides all bands, ticks, base, charges and cost at that path and its ancestors;
* a path whose headcount is blocked hides ticks, base, charges and cost at that path and its
  ancestors, because ticks scale with people;
* small positive overtime hides overtime and the cost that would reveal it, up the chain;
* a period whose payrollThrough is before its last day has incomplete pay, never zero pay.
  People, ticks and days stay published;
* an observed zero is available as 0.

Output carries counts, labels and stable IDs only. A previous edition must equal this
projection exactly, or ValueError is raised. Errors name tables and fields, never keys.
"""
import hr_close
import hr_publish
from hr_close import _date, _fail, _get, _rows

THRESHOLD = hr_publish.THRESHOLD
HEAD = ("Open", "Close", "Hire", "Exit", "In", "Out")
PAY = ("Base", "Charges", "Overtime", "Cost")
ALL_METRICS = HEAD + ("ClosingTicks", "DayTicks", "Days") + PAY
MAX_CELLS = hr_publish.MAX_SCOPES * (len(ALL_METRICS) + hr_close.MAX_BANDS)


def _small(count):
    return 0 < count < THRESHOLD


def demo_overtime(seed):
    """Illustrative overtime: every closing person of each department on the final day of
    each month, rising by month. Departments with fewer than five closing people get none."""
    rep = hr_close.replay(seed)
    months = [m.isoformat() for m in hr_close._months(seed)][1:]
    staff = {}
    for r in rep["Snapshot"]:
        staff.setdefault((r["month"], r["deptId"]), []).append(r["personKey"])
    demo = {}
    for i, month in enumerate(months, 1):
        last = hr_close._month_end(_date(month, "Period", "month")).isoformat()
        for (m, _dept), people in sorted(staff.items()):
            if m == month and len(people) >= THRESHOLD:
                for n, person in enumerate(sorted(people)):
                    if len(demo) >= hr_close.MAX_OVERTIME:
                        _fail("demo overtime would exceed the cap of %d entries" % hr_close.MAX_OVERTIME)
                    demo[(last, person)] = 1000 + 50 * i + 10 * (n % 5)
    return demo


def _chains(info):
    """Department -> leaf path followed by its ancestors, for one month."""
    leaf = {dept: pid for pid, (_p, _l, _n, dept) in info.items() if dept is not None}
    return {dept: [pid] + hr_publish._ancestors(info, pid) for dept, pid in leaf.items()}


def _check_amount(value):
    if value > hr_close.BIGINT_MAX:
        _fail("an aggregate exceeds the BIGINT range")
    return value


def _check_metadata(seed):
    """Reject any released label or identifier that embeds an actual person key. Metadata is
    capped at 80 characters, so each string is windowed only at the distinct key lengths."""
    keys = {p["personKey"] for p in _rows(seed, "Person", hr_close.MAX_PEOPLE)}
    lengths = sorted({len(k) for k in keys})
    fields = (("Path", ("pathId", "parentId", "label", "deptId")), ("Department", ("deptId", "label")),
              ("Band", ("bandId",)))
    for table, names in fields:
        for row in _rows(seed, table, hr_publish.MAX_SCOPES):
            for name in names:
                v = row.get(name)
                if not isinstance(v, str):
                    continue
                if len(v) > 80:
                    _fail("%s.%s is too long to release" % (table, name))
                for n in lengths:
                    if any(v[i:i + n] in keys for i in range(len(v) - n + 1)):
                        _fail("%s.%s embeds a person key and cannot be released" % (table, name))


def project(seed, overtime=None, previous=None):
    rep = hr_close.replay(seed, overtime)  # validates the seed and every overtime entry
    _check_metadata(seed)
    head = hr_publish.project_headcount(seed, rep["Snapshot"])
    months = [m.isoformat() for m in hr_close._months(seed)][1:]
    tree = hr_publish._paths(seed)
    bands = sorted(hr_publish._safe(b["bandId"], hr_publish.SAFE_ID, "Band.bandId") for b in seed["Band"])
    if "ALL" in bands:
        _fail("Band.bandId must not be the reserved value ALL")
    period = {}
    for p in _rows(seed, "Period", hr_close.MAX_MONTHS):
        first = _date(p["month"], "Period", "month")
        through = _date(_get(p, "Period", "payrollThrough"), "Period", "payrollThrough", True)
        # A null payroll date means pay is unavailable: incomplete, never zero.
        period[first.isoformat()] = (p["days"], through is None or through < hr_close._month_end(first))

    chains = {m: _chains(tree[m][1]) for m in months}
    pay, ots, closing = {}, {}, {}
    for r in rep["EmploymentMonth"]:
        for pid in chains[r["month"]][r["deptId"]]:
            a = pay.setdefault((r["month"], pid), [set(), 0, 0, 0, 0, 0])
            a[0].add(r["personKey"])
            for i, k in enumerate(("fteDayTicks", "baseCents", "chargesCents", "overtimeCents", "costCents"), 1):
                a[i] += r[k]
            if r["overtimeCents"] > 0:
                ots.setdefault((r["month"], pid), set()).add(r["personKey"])
    for r in rep["Snapshot"]:
        if r["month"] not in chains:
            continue
        for pid in chains[r["month"]][r["deptId"]]:
            a = closing.setdefault((r["month"], pid), {"ticks": 0, "band": {}})
            a["ticks"] += r["fteTicks"]
            a["band"][r["bandId"]] = a["band"].get(r["bandId"], 0) + 1

    state = {(c["scopeKey"], c["metric"]): c for c in head["Cell"]}
    scopes = {}
    for s in head["SafePath"]:
        scopes.setdefault(s["month"], []).append(s)

    empty_close, empty_pay = {"ticks": 0, "band": {}}, [set(), 0, 0, 0, 0, 0]
    # A small band can be differenced across adjacent months and against sibling cuts, so one
    # small band anywhere withholds every band cell, and its path chain's ticks and pay, in all
    # months. Conservative on purpose.
    band_any = False
    series_group = set()
    series_depts = set()  # stable departments behind a small band, whatever their path in any month
    for month in months:
        info = tree[month][1]
        for s in scopes[month]:
            pid = s["pathId"]
            c = closing.get((month, pid), empty_close)
            if any(_small(n) for n in c["band"].values()):
                band_any = True
                series_group.update([pid] + hr_publish._ancestors(info, pid))
                series_depts.update(d for d, chain in chains[month].items() if pid in chain)

    cells = []
    for month in months:
        info = tree[month][1]
        days, stale = period[month]
        group, band_hide, ot_hide = set(series_group), set(), set()  # path ids hidden in this month
        for d in series_depts:  # renamed or reparented leaves keep their deptId, so recompute the chain
            group.update(chains[month][d])
        for s in scopes[month]:
            pid = s["pathId"]
            up = [pid] + hr_publish._ancestors(info, pid)
            blocked = any(state[(s["scopeKey"], k)]["state"] == "suppressed" for k in HEAD)
            p = pay.get((month, pid), empty_pay)
            if blocked:
                ot_hide.update(up)  # demo overtime is a function of closing staff, so it would leak
            if blocked or _small(len(p[0])):
                group.update(up)
            if state[(s["scopeKey"], "Close")]["state"] != "available":
                band_hide.add(pid)
            if _small(len(ots.get((month, pid), ()))):
                ot_hide.update(up)

        for s in scopes[month]:
            pid, key = s["pathId"], s["scopeKey"]
            c = closing.get((month, pid), empty_close)
            p = pay.get((month, pid), empty_pay)
            hidden = pid in group

            def cell(metric, amount, st, band="ALL"):
                cells.append({"scopeKey": key, "metric": metric, "bandOrAll": band,
                              "amount": amount if st == "available" else None, "state": st})

            def pay_cell(metric, amount, hide):
                cell(metric, _check_amount(amount),
                     "incomplete" if stale else "suppressed" if hide else "available")

            for k in HEAD:
                cells.append(state[(key, k)])
            cell("ClosingTicks", _check_amount(c["ticks"]), "suppressed" if hidden else "available")
            cell("DayTicks", _check_amount(p[1]), "suppressed" if hidden else "available")
            cell("Days", days, "available")
            pay_cell("Base", p[2], hidden)
            pay_cell("Charges", p[3], hidden)
            pay_cell("Overtime", p[4], pid in ot_hide)
            pay_cell("Cost", p[5], hidden or pid in ot_hide)
            closed = state[(key, "Close")]["state"] == "available"
            for b in bands:
                cell("Close", c["band"].get(b, 0),
                     "available" if closed and not band_any and pid not in band_hide else "suppressed", b)

    result = {"SafePath": head["SafePath"], "Cell": cells, "Pair": head["Pair"]}
    if previous is not None:
        _check_previous(previous, result)
    return result


def _check_previous(previous, result):
    caps = {"SafePath": hr_publish.MAX_SCOPES, "Cell": MAX_CELLS, "Pair": hr_publish.MAX_PAIRS}
    if type(previous) is not dict or len(previous) != len(caps):
        _fail("previous must hold exactly SafePath, Cell and Pair")
    for table, cap in caps.items():
        rows = previous.get(table)
        if type(rows) is not list or len(rows) > cap:
            _fail("previous %s must be a list within the cap of %d rows" % (table, cap))
    if not hr_publish._same(previous, result):
        _fail("previous edition differs from this projection, so it is rejected")
