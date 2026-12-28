"""
Building Digital Twin depth_v1 snapshot (D43, brief 09).

Standalone standard-library module. generate() returns
{lowercase table name: (spark ddl, rows)}. No files, clocks or randomness:
every value comes from an integer hash of its key.

Story: two buildings, ten floors, 120 rooms, 30 days of 15-minute intervals
(345,600 room intervals, lazy). Floor 4 of building B1 is quiet, but its air
handler AHU-B1-2 also serves zone B1-F05-B, which works late. The decision
rows claim savings only for the share attributable to zones confirmed vacant
after hours; the unallocated share and zones with occupancy or poor sensor
coverage are never claimed.
"""
from datetime import datetime, timezone

_M = (1 << 64) - 1
P = ""
_M0 = int(datetime(2026, 11, 15, tzinfo=timezone.utc).timestamp()) // 60
DAYS = 30
PER_DAY = 96
N = DAYS * PER_DAY
OFFSETS = {1: 60, 2: 0}
REMAP_N = 15 * PER_DAY
REMAP_ROOM = (1, 2, 5)
UNKNOWN_LIMIT = 0.10
# baseline and proposed run windows (start, end) in local minutes; (0, 0) is off
BASE = {"weekday": (300, 1320), "saturday": (360, 840), "sunday": (0, 0)}
PROPOSED = {"weekday": (390, 1170), "saturday": (0, 0), "sunday": (0, 0)}
STANDBY = 0.8
PEAK = (420, 1260)
PRICE = {"peak": 31000, "offpeak": 19000}   # minor units per MWh
# air handler -> zones as (building, floor, side); the last handler shares floors
_AHU = {1: [(1, "A"), (1, "B"), (2, "A"), (2, "B"), (3, "A"), (5, "A")],
        2: [(3, "B"), (4, "A"), (4, "B"), (5, "B")]}


def _h(*xs):
    x = 0x9E3779B97F4A7C15
    for v in xs:
        x = ((x ^ v) * 0xBF58476D1CE4E5B9) & _M
        x ^= x >> 31
        x = (x * 0x94D049BB133111EB) & _M
        x ^= x >> 29
    return x


def _iso(m):
    return datetime.fromtimestamp(m * 60, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _room(b, f, r):
    return "B%d-F%02d-R%02d" % (b, f, r)


def _zone(b, f, side):
    return "B%d-F%02d-%s" % (b, f, side)


def _rooms():
    return [(b, f, r) for b in (1, 2) for f in range(1, 6) for r in range(1, 13)]


def _side(r):
    return "A" if r <= 6 else "B"


def _clock(n, off):
    um = _M0 + n * 15 + off
    return (um // 1440 + 3) % 7, um % 1440     # Monday is 0


def _after(n, off):
    dow, lm = _clock(n, off)
    return dow >= 5 or not (420 <= lm < 1140)


def _daytype(dow):
    return "weekday" if dow < 5 else ("saturday" if dow == 5 else "sunday")


def _true(b, f, r, n):
    """Hidden truth: 1 if the room is occupied in interval n."""
    dow, lm = _clock(n, OFFSETS[b])
    idx = (b * 60 + (f - 1) * 12 + r)
    if b == 1 and f == 5 and r > 6:                 # works late and on Saturdays
        p = 0.7 if (dow < 5 and 480 <= lm < 1260) else (0.3 if dow == 5 and 480 <= lm < 960 else 0.0)
    elif b == 1 and f == 4:                         # the quiet floor
        p = 0.04 if (dow < 5 and 480 <= lm < 1080) else 0.0
    else:
        p = 0.55 if (dow < 5 and 480 <= lm < 1080) else 0.0
    return 1 if (_h(20, idx, n // 4) >> 11) / float(1 << 53) < p else 0


def _read(b, f, r, n):
    """Sensor reading: occupied, vacant or unknown (None)."""
    idx = (b * 60 + (f - 1) * 12 + r)
    block = (_h(21, idx, n // 48) >> 11) / float(1 << 53)
    if block < 0.05:
        return None
    if (b, f, _side(r)) == (2, 3, "A") and _after(n, OFFSETS[b]) and block < 0.5:
        return None                                # weak sensor coverage zone
    if (b, f, r) == REMAP_ROOM and REMAP_N <= n < REMAP_N + 8:
        return None
    return _true(b, f, r, n)


def _meters():
    ms = [("MF-B%d-F%02d" % (b, f), "floor", b, f, None) for b in (1, 2) for f in range(1, 6)]
    ms += [("MA-B%d-%d" % (b, a), "ahu", b, None, "AHU-B%d-%d" % (b, a)) for b in (1, 2) for a in (1, 2)]
    return ms


_RESETS = {"MA-B1-2": [9 * PER_DAY + 40], "MF-B2-F03": [20 * PER_DAY + 10, 24 * PER_DAY + 70]}


def _kwh(meter, scope, b, f, n):
    j = _h(30, hash_key(meter), n)
    if scope == "floor":
        cnt = sum(_true(b, f, r, n) for r in range(1, 13))
        return round(1.6 + 0.55 * cnt + (j % 400) / 1000.0, 3)
    dow, lm = _clock(n, OFFSETS[b])
    s, e = BASE[_daytype(dow)]
    if s <= lm < e:
        return round(11.0 + (j % 2500) / 1000.0, 3)
    return round(STANDBY + (j % 100) / 1000.0, 3)


def hash_key(s):
    v = 7
    for ch in s:
        v = (v * 131 + ord(ch)) & 0xFFFFFFFF
    return v


def _missing(meter, n):
    return _h(31, hash_key(meter), n) % 1000 < 3


def _readings():
    stamps = [_iso(_M0 + n * 15) for n in range(N)]
    for b, f, r in _rooms():
        key = _room(b, f, r)
        sensor = "SN-%03d" % ((b - 1) * 60 + (f - 1) * 12 + r)
        for n in range(N):
            s = "SN-121" if (b, f, r) == REMAP_ROOM and n >= REMAP_N else sensor
            yield (key, stamps[n], s, _read(b, f, r, n))


def _intervals():
    stamps = [_iso(_M0 + n * 15) for n in range(N)]
    for k, (meter, scope, b, f, _) in enumerate(_meters()):
        reg = 10000.0 + 731.0 * k
        resets = _RESETS.get(meter, [])
        for n in range(N):
            v = _kwh(meter, scope, b, f, n)
            reset = 1 if n in resets else 0
            reg = round(v if reset else reg + v, 3)
            yield (meter, stamps[n], reg, None if _missing(meter, n) else v, reset)


_DDL = {
    "building": "buildingkey string,name string,floors long,utc_offset_min long",
    "space_version": "roomkey string,version long,buildingkey string,floor long,zonekey string,"
                     "area_m2 double,valid_from_utc string,valid_to_utc string",
    "sensor_assignment": "sensorkey string,roomkey string,valid_from_utc string,valid_to_utc string",
    "meter": "meterkey string,scope string,buildingkey string,floor long,equipkey string",
    "equipment": "equipkey string,buildingkey string,kind string,meterkey string,standby_kwh double",
    "serves_zone": "equipkey string,zonekey string,allocation_pct long",
    "schedule": "schedulekey string,equipkey string,version string,daytype string,"
                "start_min long,end_min long",
    "tariff": "tariffkey string,band string,start_min long,end_min long,price_minor_per_mwh long",
    "occupancy_reading": "roomkey string,interval_utc string,sensorkey string,occupied long",
    "meter_interval": "meterkey string,interval_utc string,register_kwh double,interval_kwh double,"
                      "reset long",
}
DECISION_DDL = ("ordinal long,period string,segment string,entity string,metric string,unit string,"
                "baseline double,scenario double,evidence string,sourcekey string")


def _alloc(zones):
    share = 90 // len(zones)
    out = [share] * len(zones)
    for k in range(90 - share * len(zones)):
        out[k] += 1
    return out


def _tables():
    t = {}
    t["building"] = [("B1", "North Block", 5, 60), ("B2", "South Block", 5, 0)]
    sv, sa = [], []
    for b, f, r in _rooms():
        key = _room(b, f, r)
        area = 18.0 + (_h(40, b, f, r) % 300) / 10.0
        if (b, f, r) == REMAP_ROOM:
            sv.append((key, 1, "B%d" % b, f, _zone(b, f, "A"), area, _iso(_M0), _iso(_M0 + REMAP_N * 15)))
            sv.append((key, 2, "B%d" % b, f, _zone(b, f, "B"), area, _iso(_M0 + REMAP_N * 15), None))
        else:
            sv.append((key, 1, "B%d" % b, f, _zone(b, f, _side(r)), area, _iso(_M0), None))
        sensor = "SN-%03d" % ((b - 1) * 60 + (f - 1) * 12 + r)
        if (b, f, r) == REMAP_ROOM:
            sa.append((sensor, key, _iso(_M0), _iso(_M0 + REMAP_N * 15)))
            sa.append(("SN-121", key, _iso(_M0 + REMAP_N * 15), None))
        else:
            sa.append((sensor, key, _iso(_M0), None))
    t["space_version"], t["sensor_assignment"] = sv, sa
    t["meter"] = [(m, s, "B%d" % b, f, e) for m, s, b, f, e in _meters()]
    t["equipment"] = [("AHU-B%d-%d" % (b, a), "B%d" % b, "air handler", "MA-B%d-%d" % (b, a), STANDBY)
                      for b in (1, 2) for a in (1, 2)]
    sz, sch = [], []
    for b in (1, 2):
        for a in (1, 2):
            zones = [_zone(b, f, s) for f, s in _AHU[a]]
            for z, p in zip(zones, _alloc(zones)):
                sz.append(("AHU-B%d-%d" % (b, a), z, p))
            sz.append(("AHU-B%d-%d" % (b, a), "UNALLOCATED", 10))
            for ver, table in (("baseline", BASE), ("proposed", PROPOSED)):
                for dt, (s, e) in table.items():
                    sch.append(("AHU-B%d-%d-%s-%s" % (b, a, ver, dt), "AHU-B%d-%d" % (b, a), ver, dt, s, e))
    t["serves_zone"], t["schedule"] = sz, sch
    t["tariff"] = [("T1", "peak", PEAK[0], PEAK[1], PRICE["peak"]),
                   ("T2", "offpeak", PEAK[1], PEAK[0], PRICE["offpeak"])]
    return t


def _price(n, off):
    dow, lm = _clock(n, off)
    return PRICE["peak"] if dow < 5 and PEAK[0] <= lm < PEAK[1] else PRICE["offpeak"]


def _decision(t):
    zone_of = {}
    for r in t["space_version"]:
        if r[7] is None:
            zone_of[r[0]] = r[4]
    alloc = {}
    for e, z, p in t["serves_zone"]:
        alloc.setdefault(e, []).append((z, p))

    def project_window(limit_n, period_label):
        stats = {}
        for b, f, r in _rooms():
            off = OFFSETS[b]
            tot = unk = occ = 0
            for n in range(limit_n):
                if _after(n, off):
                    tot += 1
                    v = _read(b, f, r, n)
                    if v is None:
                        unk += 1
                    elif v:
                        occ += 1
            stats[_room(b, f, r)] = (tot, unk, occ)
        zones = {}
        for room, z in zone_of.items():
            a = zones.setdefault(z, [0, 0, 0])
            for i, v in enumerate(stats[room]):
                a[i] += v
        vacant = dict((z, a[2] == 0 and a[1] < UNKNOWN_LIMIT * a[0]) for z, a in zones.items())
        rows = []
        for meter, scope, b, f, equip in _meters():
            off = OFFSETS[b]
            kwh = cost = save_kwh = save_cost = 0.0
            for n in range(limit_n):
                if not _after(n, off) or _missing(meter, n):
                    continue
                v = _kwh(meter, scope, b, f, n)
                pr = _price(n, off)
                kwh += v
                cost += v * pr / 1000.0
                if scope == "ahu":
                    dow, lm = _clock(n, off)
                    s, e = PROPOSED[_daytype(dow)]
                    if not (s <= lm < e):
                        save_kwh += max(0.0, v - STANDBY)
                        save_cost += max(0.0, v - STANDBY) * pr / 1000.0
            if scope == "ahu":
                zs = alloc[equip]
                att = sum(p for z, p in zs if z != "UNALLOCATED" and vacant[z])
                unal = sum(p for z, p in zs if z == "UNALLOCATED")
                names = [z for z, _ in zs if z != "UNALLOCATED"]
                share = att / 100.0
                rooms = [r for r, z in zone_of.items() if z in names]
                note = ("Shared air handler serving %d zones. By-area allocation attributes %d%% to zones "
                        "confirmed vacant after hours (no occupied reading, under %d%% unknown); %d%% is "
                        "unallocated and never claimed; zones with occupancy or weak coverage need more "
                        "evidence. Scenario: proposed schedule runs 06:30-19:30 on weekdays, off at weekends."
                        % (len(names), att, int(UNKNOWN_LIMIT * 100), unal))
                t_, u_ = (sum(stats[r][0] for r in rooms), sum(stats[r][1] for r in rooms))
                rows.append(("air handler", equip, kwh, kwh - save_kwh * share, cost / 100.0,
                             (cost - save_cost * share) / 100.0, note, 100.0 * u_ / t_, "meter:" + meter))
            else:
                rooms = [_room(b, f, r) for r in range(1, 13)]
                t_, u_ = (sum(stats[r][0] for r in rooms), sum(stats[r][1] for r in rooms))
                rows.append(("floor meter", "B%d floor %d" % (b, f), kwh, kwh, cost / 100.0, cost / 100.0,
                             "Floor meter after hours; the schedule change does not touch it, so the scenario "
                             "equals the baseline.", 100.0 * u_ / t_, "meter:" + meter))
        window_out = []
        for metric, unit, bi, si in (("afterhours_kwh", "kWh", 2, 3), ("afterhours_cost", "EUR", 4, 5),
                                     ("unknown_occupancy_share", "percent", 7, 7)):
            for seg in ("air handler", "floor meter"):
                for r in sorted((x for x in rows if x[0] == seg), key=lambda x: (-x[bi], x[1])):
                    if metric == "afterhours_cost":
                        note = ("Measured kWh priced per interval from the tariff bands; money is held as "
                                "minor units per MWh and converted once. " + r[6])
                    elif metric == "unknown_occupancy_share":
                        note = ("Share of after-hours room intervals with no usable occupancy reading; "
                                "unknown is never treated as vacant.")
                    else:
                        note = ("After hours = weekdays outside 07:00-19:00 local and all weekend; measured "
                                "meter intervals counted once, missing intervals skipped. " + r[6])
                    window_out.append((period_label, seg, r[1], metric, unit, float(r[bi]),
                                       float(r[si]), note[:500], r[8]))
        return window_out

    out = project_window(N, "2026-11-15/2026-12-14") + project_window(N // 2, "2026-11-15/2026-11-29")
    return [(k + 1,) + r for k, r in enumerate(out)]


def generate():
    t = _tables()
    tables = {k: (_DDL[k], v) for k, v in t.items()}
    tables["occupancy_reading"] = (_DDL["occupancy_reading"], _readings())
    tables["meter_interval"] = (_DDL["meter_interval"], _intervals())
    tables["decision"] = (DECISION_DDL, _decision(t))
    return tables
