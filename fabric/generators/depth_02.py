"""Expanded synthetic HR snapshot for experience 02 (D43).

Standard library only, no files, clock, randomness or network. Every choice is a
function of the month, department and worker order, so each run is identical.
3,000 invented workers are simulated in memory and only monthly aggregates are
returned. Cells below the disclosure floor are left out and listed in
hr_withheld_cell, with complementary cells withheld so a lone omission cannot be
recovered by subtraction. Tables are published without the depth_v1_ prefix.
"""
import functools
import zlib

DEPT_SIZES = [136] * 10 + [135] * 12 + [8, 12]
MONTHS = [f"{2025 + i // 12}-{i % 12 + 1:02d}" for i in range(24)]
REORG_MONTH = 12
MIN_STOCK = 10
MIN_FLOW = 2
BANDS = (("H40", 40), ("H30", 30), ("H20", 20))
STRESSED = (2, 6, 10, 14, 18)
LOW_PART_TIME = (10, 11, 12)
TRANSFERS = ((0, 4), (5, 9), (13, 1), (8, 17), (20, 2), (6, 12))
FLOW_TYPES = ("hire", "rehire", "exit")
REHIRE_MONTH = 13
REHIRE_DEPTS = (6, 7)
VACANCY_HOURS = 80


def _h(*parts):
    return zlib.crc32("|".join(map(str, parts)).encode())


def _division(dept, month):
    if month >= REORG_MONTH:
        if dept in (4, 5):
            return 0
        if dept == 8:
            return 3
    return dept // 4


def _band_for(dept, j):
    if dept in LOW_PART_TIME:
        r = j % 20
        return 20 if r == 0 else (30 if r < 6 else 40)
    r = j % 10
    return 40 if r < 7 else (30 if r < 9 else 20)


def _new_hire_band(dept, month, n):
    r = _h("band", dept, month, n) % 100
    if month < 6:
        return 40 if r < 70 else (30 if r < 90 else 20)
    return 20 if r < 50 else (30 if r < 90 else 40)


def _pick(band, pool, month, tag, prefer=None):
    if prefer is not None:
        pool = [w for w in pool if band[w] == prefer] or pool
    return min(pool, key=lambda w: (_h(tag, w, month), w))


@functools.lru_cache(maxsize=1)
def _simulate():
    band, exited = [], []
    active = [[] for _ in DEPT_SIZES]
    for d, size in enumerate(DEPT_SIZES):
        for j in range(size):
            active[d].append(len(band))
            band.append(_band_for(d, j))
            exited.append(None)
    target = [len(a) for a in active]
    months = []
    for m in range(24):
        opening = [len(a) for a in active]
        exits, hires, rehires, matrix = [0] * 24, [0] * 24, [0] * 24, {}
        for d in range(22):
            r = _h("x", d, m) % 100
            for n in range(2 if r < 50 else (1 if r < 90 else 0)):
                w = _pick(band, active[d], m, f"exit{n}", 40 if m >= 6 else None)
                active[d].remove(w)
                exited[w] = (m, d)
                exits[d] += 1
        if m:
            for i, (a, b) in enumerate(TRANSFERS):
                if (m + i) % 3:
                    continue
                moves = 3 + _h("t", i, m) % 4
                for n in range(moves):
                    w = _pick(band, active[a], m, f"mv{n}")
                    active[a].remove(w)
                    active[b].append(w)
                key = (_division(a, m), _division(b, m))
                matrix[key] = matrix.get(key, 0) + moves
        for d in range(22):
            r = _h("h", d, m) % 100
            for n in range(2 if r < 48 else (1 if r < 88 else 0)):
                active[d].append(len(band))
                band.append(_new_hire_band(d, m, n))
                exited.append(None)
                hires[d] += 1
        if m == REHIRE_MONTH:
            pool = [w for w, e in enumerate(exited) if e and e[1] in REHIRE_DEPTS and e[0] <= m - 3]
            for w in sorted(pool, key=lambda w: (_h("re", w), w))[:6]:
                d = exited[w][1]
                exited[w] = None
                active[d].append(w)
                rehires[d] += 1
        months.append({
            "opening": opening, "closing": [len(a) for a in active],
            "hires": hires, "exits": exits, "rehires": rehires, "matrix": matrix,
            "weekly": [sum(band[w] for w in a) for a in active],
            "bands": [{b: sum(1 for w in a if band[w] == h) for b, h in BANDS} for a in active],
        })
    return months, target


def _label(d):
    return f"D{d + 1:02d}"


def _div(k):
    return f"DV{k + 1}"


def _complement(counts, small):
    """Withhold the smallest other cell when exactly one cell is withheld."""
    hidden = set(small)
    if len(hidden) == 1:
        rest = [k for k in counts if k not in hidden]
        if rest:
            hidden.add(min(rest, key=lambda k: (counts[k], k)))
    return hidden


@functools.lru_cache(maxsize=1)
def _build():
    months, target = _simulate()
    t = {k: [] for k in ("dept", "cohort", "withheld", "stock", "flow", "matrix", "ent")}
    for m, st in enumerate(months):
        month = MONTHS[m]
        version = 2 if m >= REORG_MONTH else 1
        small = [d for d in range(24) if st["closing"][d] < MIN_STOCK]
        hidden_depts = _complement({d: st["closing"][d] for d in range(24)}, small)
        for d in sorted(hidden_depts):
            t["withheld"].append((f"department:{_label(d)}:{month}", month, "department",
                                  "ALL", _label(d), "protected small cell"))
        total_weekly = total_ot = total_abs = 0
        for d in range(24):
            head, weekly = st["closing"][d], st["weekly"][d]
            absence = weekly * 13 // 3 * (3 + _h("a", d, m) % 4) // 100
            rate = 20 + _h("o", d) % 10 + (2 * m if d in STRESSED else 0)
            overtime = weekly * rate // 400
            total_weekly += weekly
            total_ot += overtime
            total_abs += absence
            if d in hidden_depts:
                continue
            t["dept"].append((
                f"{_label(d)}:{month}", month, _label(d), _div(_division(d, m)), version, head, weekly,
                weekly / 40.0, absence, overtime, weekly * 8000 * (100 + d % 7) // 100, overtime * 3600,
                head * (2500 + 100 * (d % 5)), max(0, target[d] - head)))
            counts = st["bands"][d]
            small_b = [b for b, c in counts.items() if c < MIN_STOCK]
            hide_b = _complement(counts, small_b)
            for b, hours in BANDS:
                if b in hide_b:
                    t["withheld"].append((f"cohort:{_label(d)}|{b}:{month}", month, "cohort", _label(d),
                                          f"{_label(d)}|{b}", "protected small cell"))
                else:
                    c = counts[b]
                    t["cohort"].append((f"{_label(d)}:{b}:{month}", month, _label(d), b, c,
                                        c * hours, c * hours / 40.0))
        any_hidden = False
        for k in range(6):
            ds = [d for d in range(24) if _division(d, m) == k]
            t["stock"].append((f"{_div(k)}:{month}", month, _div(k),
                               sum(st["opening"][d] for d in ds), sum(st["closing"][d] for d in ds)))
            counts = {"hire": sum(st["hires"][d] for d in ds), "rehire": sum(st["rehires"][d] for d in ds),
                      "exit": sum(st["exits"][d] for d in ds)}
            hide = _complement(counts, [f for f, c in counts.items() if 0 < c < MIN_FLOW])
            for f in FLOW_TYPES:
                if f in hide:
                    any_hidden = True
                    t["withheld"].append((f"flow:{_div(k)}|{f}:{month}", month, "flow", _div(k),
                                          f"{_div(k)}|{f}", "protected small cell"))
                else:
                    t["flow"].append((f"{_div(k)}:{f}:{month}", month, "division", _div(k), f, counts[f]))
        totals = {"hire": sum(st["hires"]), "rehire": sum(st["rehires"]), "exit": sum(st["exits"])}
        for f in FLOW_TYPES:
            if any_hidden:
                t["withheld"].append((f"flow:ENT|{f}:{month}", month, "flow", "ENT", f"ENT|{f}",
                                      "protected small cell"))
            else:
                t["flow"].append((f"ENT:{f}:{month}", month, "enterprise", "ENT", f, totals[f]))
        for (a, b), n in sorted(st["matrix"].items()):
            t["matrix"].append((f"{_div(a)}:{_div(b)}:{month}", month, _div(a), _div(b), n))
        t["ent"].append((month, month, sum(st["opening"]), sum(st["closing"]), total_weekly,
                         total_weekly / 40.0, total_abs, total_ot))
    return t


def _decision(t):
    withheld_depts = {w[4] for w in t["withheld"] if w[2] == "department"}

    def project_month(target):
        items = []
        for r in t["dept"]:
            if r[1] != target or r[2] in withheld_depts:
                continue
            key, dept, division, vacancy, ot = r[0], r[2], r[3], r[13], r[9]
            if vacancy and ot:
                items.append({"key": key, "dept": dept, "segment": f"Division {int(division[2:])}",
                              "fte": r[7], "ot": ot, "vac": vacancy, "extra": vacancy * VACANCY_HOURS,
                              "cost": r[10] + r[11] + r[12], "rate": r[11] // ot})
        if not items:
            return []
        note = (f"Assumption: each open post stays vacant one more month and its workload is absorbed as "
                f"{VACANCY_HOURS} overtime hours. Inputs: fte, overtime hours, vacancies and pay components. "
                f"Caveat: published departments only, withheld cells excluded.")
        # Money stays in minor units until here and is converted to EUR once.
        total = {k: sum(i[k] for i in items) for k in ("ot", "fte", "extra", "cost")}
        total["extra_cost"] = sum(i["extra"] * i["rate"] for i in items)
        for i in items:
            i["extra_cost"] = i["extra"] * i["rate"]

        def figures(metric, i):
            if metric == "overtime_hours_per_fte":
                return i["ot"] / i["fte"], (i["ot"] + i["extra"]) / i["fte"]
            if metric == "overtime_hours":
                return float(i["ot"]), float(i["ot"] + i["extra"])
            return i["cost"] / 100.0, (i["cost"] + i["extra_cost"]) / 100.0

        rows = []
        for metric, unit in (("overtime_hours_per_fte", "hours per fte"), ("overtime_hours", "hours"),
                             ("staffing_cost", "EUR")):
            b, s = figures(metric, total)
            rows.append((target, "All divisions", "Published departments", metric, unit, b, s,
                         f"Sum of {len(items)} published departments in {target}; ratios recomputed from "
                         f"components. {note}", f"hr_enterprise_month:{target}"))
            for i in sorted(items, key=lambda i: (-(figures(metric, i)[1] - figures(metric, i)[0]), i["dept"])):
                b, s = figures(metric, i)
                rows.append((target, i["segment"], f"Department {i['dept'][1:]}", metric, unit, b, s,
                             f"{metric.replace('_', ' ')} for {i['dept']} in {target} with {i['vac']} open posts. {note}",
                             f"hr_dept_month:{i['key']}"))
        return rows

    out = project_month(MONTHS[-1]) + project_month(MONTHS[-2])
    return [(n + 1, o[0], o[1], o[2], o[3], o[4], float(o[5]), float(o[6]), o[7], o[8])
            for n, o in enumerate(out)]


def generate():
    t = _build()
    depts = [(_label(d), f"Department {d + 1:02d}", _div(_division(d, 0)), _div(_division(d, REORG_MONTH)))
             for d in range(24)]
    versions = [(f"{_label(d)}:{v}", _label(d), v, _div(_division(d, 0 if v == 1 else REORG_MONTH)),
                 MONTHS[0] if v == 1 else MONTHS[REORG_MONTH]) for d in range(24) for v in (1, 2)]
    return {
        "hr_department": ("dept_key string,dept_name string,division_v1 string,division_v2 string", depts),
        "hr_hierarchy_version": ("rowkey string,dept_key string,version long,division_key string,"
                                 "effective_month string", versions),
        "hr_dept_month": ("rowkey string,month string,dept_key string,division_key string,"
                          "hierarchy_version long,headcount long,weekly_hours long,fte double,"
                          "absence_hours long,overtime_hours long,base_pay_minor long,"
                          "overtime_pay_minor long,allowance_minor long,vacancy_open long", t["dept"]),
        "hr_cohort_month": ("rowkey string,month string,dept_key string,band_key string,headcount long,"
                            "weekly_hours long,fte double", t["cohort"]),
        "hr_division_stock": ("rowkey string,month string,division_key string,headcount_open long,"
                              "headcount_close long", t["stock"]),
        "hr_flow_cell": ("rowkey string,month string,scope string,scope_key string,flow_type string,"
                         "movements long", t["flow"]),
        "hr_transfer_matrix": ("rowkey string,month string,from_division string,to_division string,"
                               "transfers long", t["matrix"]),
        "hr_enterprise_month": ("rowkey string,month string,headcount_open long,headcount_close long,"
                                "weekly_hours long,fte double,absence_hours long,overtime_hours long",
                                t["ent"]),
        "hr_withheld_cell": ("rowkey string,month string,domain string,group_key string,"
                             "scope_key string,reason string", t["withheld"]),
        "decision": ("ordinal long,period string,segment string,entity string,metric string,unit string,"
                     "baseline double,scenario double,evidence string,sourcekey string", _decision(t)),
    }
