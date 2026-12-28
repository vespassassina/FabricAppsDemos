"""Expanded synthetic hospital capacity snapshot for experience 10 (D43).

Standard library only, no files, clock, randomness or network. Two invented campuses,
18 wards and 28 days of hourly aggregate census counts (12,096 ward-hours). No
patient-level data exists. Two small wards are protected: none of their counts,
capacity, blocks or turnarounds are published, and they sit on one campus so the
pair cannot be separated by subtraction. Tables are published without the
depth_v1_ prefix.
"""
import datetime as dt
import functools
import zlib

HOURS = 28 * 24
START = dt.date(2026, 3, 2)
BEDS = (28, 24, 30, 22, 26, 20, 18, 6, 8, 28, 24, 26, 22, 30, 20, 18, 24, 16)
PROTECTED = (7, 8)
CAMPUS = {0: ("CA", "North Campus"), 1: ("CB", "South Campus")}
PROFILE = [600] * 7 + [900] * 3 + [1500] * 6 + [1400] * 4 + [900] * 2 + [700] * 2
CUT_A, CUT_B = 180, 468
KNOWN_A, KNOWN_B = 182, 470
BLOCKS = (("W11", 100, 140, 2, "maintenance"), ("W17", 50, 90, 2, "isolation"),
          ("W15", 400, 430, 3, "staffing"), ("W03", 336, 600, 6, "refurbishment"),
          ("W14", 440, 500, 3, "maintenance"), ("W12", 440, 500, 2, "isolation"),
          ("W06", 460, 520, 2, "maintenance"))
PLANTED_REVISED = ("W03", CUT_B)
PLANTED_LATE = ("W06", CUT_B)
PLANTED_UNKNOWN = ("W17", CUT_B)
QUIET_HOURS = (CUT_A, CUT_B)
BUCKETS = ("lt30", "30to60", "60to120", "120to240", "gt240")
EQUIPMENT = (("pump", 40), ("monitor", 30), ("trolley", 12))


class _Lazy:
    """Re-iterable table: rows are produced on each pass."""

    def __init__(self, make):
        self._make = make

    def __iter__(self):
        return iter(self._make())


def _h(*parts):
    return zlib.crc32("|".join(map(str, parts)).encode())


def _key(w):
    return f"W{w + 1:02d}"


def _campus(w):
    return 0 if w < 9 else 1


@functools.lru_cache(maxsize=1)
def _simulate():
    n = len(BEDS)
    occ = [b * 3 // 4 for b in BEDS]
    los = [72 + (w * 7) % 49 for w in range(n)]
    dep_acc, arr_acc = [0] * n, [0] * n
    partner = {}
    for c in (0, 1):
        ws = [w for w in range(n) if _campus(w) == c and w not in PROTECTED]
        for i, w in enumerate(ws):
            partner[w] = ws[(i + 1) % len(ws)]
    census, moves = {}, {}
    for h in range(HOURS):
        step = {}
        for w in range(n):
            dep_acc[w] += occ[w] * 1000 // los[w]
            dep = min(occ[w], dep_acc[w] // 1000)
            dep_acc[w] %= 1000
            occ[w] -= dep
            arr_acc[w] += BEDS[w] * 780 // los[w] * PROFILE[h % 24] * (900 + _h("a", w, h) % 200) // 1000000
            arr = min(arr_acc[w] // 1000, BEDS[w] - occ[w])
            arr_acc[w] %= 1000
            occ[w] += arr
            step[w] = [arr, dep, 0, 0]
        for w, p in partner.items():
            if _h("t", w, h) % 61 == 0 and occ[w] >= 2 and occ[p] < BEDS[p]:
                occ[w] -= 1
                occ[p] += 1
                step[w][3] += 1
                step[p][2] += 1
        for w in range(n):
            census[(w, h)] = occ[w]
            moves[(w, h)] = tuple(step[w])
    return census, moves


def _day_label(day, hour):
    return f"{(START + dt.timedelta(days=day)).isoformat()} {hour:02d}:00"


@functools.lru_cache(maxsize=1)
def _reports():
    census, _ = _simulate()
    revisions, missing = [], []
    planted = {PLANTED_REVISED, PLANTED_LATE, PLANTED_UNKNOWN}
    for w in range(len(BEDS)):
        if w in PROTECTED:
            continue
        k = _key(w)
        for h in range(HOURS):
            true = census[(w, h)]
            rk = f"{k}:{h:05d}"
            tag = (k, h)
            quiet = h in QUIET_HOURS and tag not in planted
            miss = tag in (PLANTED_LATE, PLANTED_UNKNOWN) or (
                not quiet and tag not in planted and _h("ms", w, h) % 97 == 0)
            if miss:
                missing.append((rk, k, h, "not reported"))
                if tag != PLANTED_UNKNOWN and (tag == PLANTED_LATE or _h("lt", w, h) % 5):
                    recorded = 480 if tag == PLANTED_LATE else h + 10 + _h("lr", w, h) % 20
                    revisions.append((f"{rk}:1", k, h, 1, recorded, true, "late"))
                continue
            wrong = tag == PLANTED_REVISED or (not quiet and tag not in planted and _h("rv", w, h) % 47 == 0)
            if wrong:
                delta = 1 if (true == 0 or _h("rd", w, h) % 2) else -1
                if true + delta > BEDS[w]:
                    delta = -1
                revisions.append((f"{rk}:0", k, h, 0, h, true + delta, "submitted"))
                recorded = 480 if tag == PLANTED_REVISED else h + 6 + _h("rr", w, h) % 30
                revisions.append((f"{rk}:1", k, h, 1, recorded, true, "revised"))
            else:
                revisions.append((f"{rk}:0", k, h, 0, h, true, "submitted"))
    revisions.sort(key=lambda r: (r[1], r[2], r[3]))
    return revisions, missing


def _wards():
    return [(_key(w), f"Ward {w + 1:02d}", CAMPUS[_campus(w)][0], BEDS[w], 1 if w in PROTECTED else 0)
            for w in range(len(BEDS))]


def _staffed(w, day):
    return BEDS[w] - (1 if (day + w) % 11 == 0 else 0)


def _movement_rows():
    _, moves = _simulate()
    return [(f"{_key(w)}:{h:05d}", _key(w), h) + moves[(w, h)]
            for w in range(len(BEDS)) if w not in PROTECTED for h in range(HOURS)]


def _turnaround_rows():
    _, moves = _simulate()
    rows = []
    for w in range(len(BEDS)):
        if w in PROTECTED:
            continue
        for day in range(28):
            total = sum(moves[(w, day * 24 + i)][1] for i in range(24))
            counts = [0] * 5
            for i in range(total):
                r = _h("tb", w, day, i) % 100
                counts[0 if r < 10 else 1 if r < 40 else 2 if r < 75 else 3 if r < 95 else 4] += 1
            for b, c in zip(BUCKETS, counts):
                rows.append((f"{_key(w)}:{day:02d}:{b}", _key(w), day, b, c))
    return rows


def _decision(revisions):
    known = {}
    for r in revisions:
        known.setdefault((r[1], r[2]), []).append(r)

    def seen(w, hour, at):
        """Latest revision recorded at or before the knowledge cut, else None (unknown)."""
        best = None
        for r in known.get((_key(w), hour), ()):
            if r[4] <= at and (best is None or r[3] > best[3]):
                best = r
        return best

    def blocked(w, hour):
        return sum(b[3] for b in BLOCKS if b[0] == _key(w) and b[1] <= hour < b[2])

    metrics = (
        ("occupancy_change_pts_vs_cut_a", "percentage points",
         lambda i: (i["ob"] / i["ub"] - i["oa"] / i["ua"]) * 100.0,
         lambda i: (i["ob"] / i["sb"] - i["oa"] / i["ua"]) * 100.0),
        ("occupancy_usable_pct", "percent", lambda i: i["ob"] / i["ub"] * 100.0,
         lambda i: i["ob"] / i["sb"] * 100.0),
        ("headroom_beds", "beds", lambda i: float(i["ub"] - i["ob"]), lambda i: float(i["sb"] - i["ob"])))

    def project_cut(cut_b, known_b):
        items = []
        for w in range(len(BEDS)):
            if w in PROTECTED:
                continue
            a, b = seen(w, CUT_A, KNOWN_A), seen(w, cut_b, known_b)
            if not a or not b or not blocked(w, cut_b) or b[5] <= 0:
                continue
            usable_a = _staffed(w, CUT_A // 24) - blocked(w, CUT_A)
            usable_b = _staffed(w, cut_b // 24) - blocked(w, cut_b)
            if usable_a <= 0 or usable_b <= 0:  # a zero denominator is unavailable, not zero
                continue
            items.append({"w": w, "oa": a[5], "ob": b[5], "ua": usable_a, "ub": usable_b,
                          "sb": _staffed(w, cut_b // 24), "key": b[0], "blocked": blocked(w, cut_b)})
        period = _day_label(cut_b // 24, cut_b % 24)
        start = _day_label(CUT_A // 24, CUT_A % 24)
        cut_out = []
        for metric, unit, base, scen in metrics:
            for i in sorted(items, key=lambda i: (-abs(scen(i) - base(i)), i["w"])):
                movement = (i["ob"] - i["oa"]) / i["ua"] * 100.0
                capacity = (i["ob"] / i["ub"] - i["ob"] / i["ua"]) * 100.0
                evidence = (f"Occupied counts of staffed beds at {period} against {start}: movement effect "
                            f"{movement:+.1f} pts, capacity effect {capacity:+.1f} pts. Scenario resolves "
                            f"{i['blocked']} temporarily blocked beds, so usable equals staffed. Uses the "
                            f"census revision known at the cut; equipment counts never add beds. "
                            f"Caveat: aggregate counts, protected wards excluded.")
                cut_out.append((period, CAMPUS[_campus(i["w"])][1], f"Ward {i['w'] + 1:02d}", metric, unit,
                                float(base(i)), float(scen(i)), evidence, f"hospital_census_revision:{i['key']}"))
        return cut_out

    out = project_cut(CUT_B, KNOWN_B) + project_cut(456, 458) + project_cut(420, 422)
    return [(n + 1,) + o for n, o in enumerate(out)]


def generate():
    revisions, missing = _reports()
    block_rows = [(f"BLK{i + 1:02d}",) + b for i, b in enumerate(BLOCKS)]
    staffed = [(f"{_key(w)}:{d:02d}", _key(w), d, _staffed(w, d))
               for w in range(len(BEDS)) if w not in PROTECTED for d in range(28)]
    pools = [(f"{c}:{t}", c, t, n) for c in ("CA", "CB") for t, n in EQUIPMENT]
    pool_days = [(f"{c}:{t}:{d:02d}", c, t, d, _h("eq", c, t, d) % (n + 1))
                 for c in ("CA", "CB") for t, n in EQUIPMENT for d in range(28)]
    return {
        "hospital_ward": ("ward_key string,ward_name string,campus_key string,physical_beds long,"
                          "protected long", _wards()),
        "hospital_withheld_ward": ("ward_key string,reason string",
                                   [(_key(w), "protected small ward") for w in PROTECTED]),
        "hospital_staffed_capacity": ("rowkey string,ward_key string,day long,staffed_beds long", staffed),
        "hospital_capacity_block": ("rowkey string,ward_key string,start_hour long,end_hour long,"
                                    "blocked_beds long,reason string", block_rows),
        "hospital_census_revision": ("rowkey string,ward_key string,hour long,revision_no long,"
                                     "recorded_hour long,occupied long,status string",
                                     _Lazy(lambda: _reports()[0])),
        "hospital_census_missing": ("rowkey string,ward_key string,hour long,status string", missing),
        "hospital_movement": ("rowkey string,ward_key string,hour long,arrivals long,departures long,"
                              "transfers_in long,transfers_out long", _Lazy(_movement_rows)),
        "hospital_turnaround": ("rowkey string,ward_key string,day long,bucket string,turnarounds long",
                                _Lazy(_turnaround_rows)),
        "hospital_equipment_pool": ("rowkey string,campus_key string,equipment_type string,units_total long",
                                    pools),
        "hospital_equipment_day": ("rowkey string,campus_key string,equipment_type string,day long,"
                                   "units_in_use long", pool_days),
        "decision": ("ordinal long,period string,segment string,entity string,metric string,unit string,"
                     "baseline double,scenario double,evidence string,sourcekey string",
                     _decision(revisions)),
    }
