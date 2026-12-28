"""
Connected Car Fleet depth_v1 snapshot (D43, brief 08).

Standalone standard-library module. generate() returns
{lowercase table name: (spark ddl, rows)}. No files, clocks or randomness:
every value comes from an integer hash of its key.

Story: 180 cars, six depots, 40 chargers, 14 days of minute heartbeats.
Depot D3 loses its chargers the evening before the cut, so it holds enough
parked cars for the next morning's reservations but not enough ready ones.
`heartbeat` (up to 3,628,800 rows) is a lazy generator; every other table is
a list. Readiness and `decision` rows are derived from the same timelines.
"""
from datetime import datetime, timezone

_M = (1 << 64) - 1
P = ""
T0 = int(datetime(2026, 12, 1, tzinfo=timezone.utc).timestamp()) // 60
DAYS = 14
N = DAYS * 1440           # scheduled minutes per car
CUT = T0 + N
VEHICLES, DEPOTS, CHARGERS = 180, 6, 40
THRESHOLD, SCENARIO_THRESHOLD = 50.0, 35.0
STALE_MIN = 30
OFFSETS = [0, 60, 60, 60, 120, 60]
NAMES = ["Harbour Road", "Airport North", "Central Station", "Lakeside", "Eastgate", "Old Mill"]
RESERVED = [9, 10, 25, 9, 8, 10]   # next-morning pickups per depot
OUTAGE_DEPOT = 2
INF = 1 << 40


def _h(*xs):
    x = 0x9E3779B97F4A7C15
    for v in xs:
        x = ((x ^ v) * 0xBF58476D1CE4E5B9) & _M
        x ^= x >> 31
        x = (x * 0x94D049BB133111EB) & _M
        x ^= x >> 29
    return x


def _u(*xs):
    return (_h(*xs) >> 11) / float(1 << 53)


def _iso(m):
    return datetime.fromtimestamp(m * 60, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _vk(i):
    return "V%03d" % (i + 1)


def _dk(d):
    return "D%d" % (d + 1)


def _batt(i):
    return (55.0, 64.0, 77.0)[_h(1, i) % 3]


def _gaps(i):
    out = []
    for g in range(1 + _h(2, i) % 3):
        s = _h(3, i, g) % (N - 600)
        out.append((s, s + 20 + _h(4, i, g) % 220))
    if i % 30 == 7:  # telemetry lost shortly before the cut: stays unknown
        out.append((N - 300 - (i % 5) * 20, N))
    return out


def _plan():
    """Holds, transfers and bookings per car, then charging in time order."""
    cars = {}
    holds, transfers = [], []
    for i in range(VEHICLES):
        busy, depot_at, home = [], [(-INF, i % DEPOTS)], i % DEPOTS
        if i % 30 == 11:
            holds.append((i, CUT - 1440, CUT + 2880))
            busy.append((CUT - 1440, CUT + 2880))
        elif i % 13 == 5:
            s = T0 + (4 + _h(5, i) % 8) * 1440 + 480
            e = min(s + (1 + _h(6, i) % 3) * 1440, CUT - 120)
            holds.append((i, s, e))
            busy.append((s, e))
        moves = []
        if i % 60 == 9:
            to = (home + 1 + _h(7, i) % 5) % DEPOTS
            moves.append(("transfer", CUT - 120, CUT + 60, home, to, 40))
            busy.append((CUT - 120, CUT + 60))
        elif i % 7 == 3:
            s = T0 + (2 + _h(7, i) % 11) * 1440 + 780
            to = (home + 1 + _h(8, i) % 5) % DEPOTS
            if all(s + 180 + 60 <= a or s - 60 >= b for a, b in busy):
                moves.append(("transfer", s, s + 180, home, to, 40))
                busy.append((s, s + 180))
                depot_at.append((s + 180, to))
        for d in range(DAYS):
            if _u(9, i, d) >= 0.62:
                continue
            depot = [x for t, x in depot_at if t <= T0 + d * 1440 + 420][-1]
            pu = T0 + d * 1440 + 420 + 30 * (_h(10, i, d) % 22) - OFFSETS[depot]
            ret = pu + 180 + 30 * (_h(11, i, d) % 17)
            if ret > CUT - 120:
                continue
            if any(pu - 90 < b and ret + 90 > a for a, b in busy):
                continue
            busy.append((pu, ret))
            moves.append(("trip", pu, ret, depot, depot, 25 + _h(12, i, d) % 260))
        cars[i] = sorted(moves, key=lambda m: m[1])
    return cars, holds


def _build():
    cars, holds = _plan()
    batt = [_batt(i) for i in range(VEHICLES)]
    kw = [(7.4, 11.0, 22.0)[_h(13, c) % 3] for c in range(CHARGERS)]
    by_depot = [[c for c in range(CHARGERS) if c % DEPOTS == d] for d in range(DEPOTS)]
    os_, oe_ = CUT - 900, CUT + 480
    soc = [55.0 + _h(14, i) % 40 for i in range(VEHICLES)]
    order = sorted(((m[2], i, k) for i, ms in cars.items() for k, m in enumerate(ms)))
    free = [-INF] * CHARGERS
    segs = {i: [] for i in range(VEHICLES)}
    trips, sessions, transfers = [], [], []
    booking_rows = []
    for _, i, k in order:
        kind, s, e, a, b, km = cars[i][k]
        soc0 = soc[i]
        end_soc = max(3.0, soc0 - km * 0.18 / batt[i] * 100.0)
        if e > CUT:
            frac = (CUT - s) / float(e - s)
            segs[i].append((s - T0, N, "transfer", soc0, soc0 + (end_soc - soc0) * frac, 0, 0.0))
        else:
            segs[i].append((s - T0, e - T0, "driving" if kind == "trip" else "transfer", soc0,
                            end_soc, 0, 0.0))
        soc[i] = end_soc
        if kind == "trip":
            booking_rows.append((s, i, b, e, km, soc0, end_soc))
        else:
            transfers.append((i, a, b, s, e))
        if e > CUT or end_soc >= 85.0:
            continue
        nxt = cars[i][k + 1][1] if k + 1 < len(cars[i]) else INF
        st = e + 15
        cand = [c for c in by_depot[b] if free[c] <= st
                and not (b == OUTAGE_DEPOT and os_ <= st < oe_)]
        if not cand or st >= min(nxt, CUT) - 20:
            continue
        c = cand[0]
        stalled = _u(15, i, k) < 0.07
        cap = min(nxt, CUT)
        if b == OUTAGE_DEPOT and st < os_:
            cap = min(cap, os_)
        eff = kw[c] * 0.92
        if stalled:
            end = cap
        else:
            end = min(cap, st + int((90.0 - end_soc) / 100.0 * batt[i] / eff * 60.0) + 1)
        is_open = end >= CUT and nxt >= CUT
        seg_end = min(end, CUT)
        got = 0.0 if stalled else eff * (seg_end - st) / 60.0
        soc1 = min(90.0, end_soc + got / batt[i] * 100.0)
        segs[i].append((st - T0, seg_end - T0, "plugged_idle" if stalled else "charging", end_soc,
                        soc1, 1, 0.0 if stalled else round(eff, 2)))
        sessions.append((st, i, c, end, is_open, end_soc, soc1, got, 0 if stalled else 1))
        free[c] = INF if is_open else end
        soc[i] = soc1
    return cars, holds, kw, segs, booking_rows, sessions, transfers, soc


def _fill(segs, i, init):
    """Add parked segments so every minute of the window has a state."""
    out, cur, last = [], 0, init
    for s in sorted(segs[i]):
        if s[0] > cur:
            out.append((cur, s[0], "parked", last, last, 0, 0.0))
        out.append(s)
        cur, last = s[1], s[4]
    if cur < N:
        out.append((cur, N, "parked", last, last, 0, 0.0))
    return out


def _val(seg, m):
    s, e, _, s0, s1, _, _ = seg
    step = (s1 - s0) / float(e - s)
    return round(s0 + step * (m - s), 1)


def _present(i):
    ok = bytearray(b"\x01") * N
    for s, e in _gaps(i):
        for m in range(s, min(e, N)):
            ok[m] = 0
    return ok


_DDL = {
    "depot": "depotkey string,name string,latitude double,longitude double,utc_offset_min long,"
             "ready_threshold_pct double",
    "vehicle": "vehiclekey string,home_depot string,model string,battery_kwh double",
    "charger": "chargerkey string,depotkey string,power_kw double,outage_start_utc string,"
               "outage_end_utc string",
    "booking": "bookingkey string,vehiclekey string,depotkey string,pickup_utc string,"
               "return_utc string,status string",
    "trip": "tripkey string,bookingkey string,vehiclekey string,start_utc string,end_utc string,"
            "distance_km double,start_soc_pct double,end_soc_pct double",
    "charge_session": "sessionkey string,vehiclekey string,chargerkey string,start_utc string,"
                      "end_utc string,start_soc_pct double,end_soc_pct double,energy_kwh double,"
                      "drawing long",
    "maintenance_hold": "holdkey string,vehiclekey string,start_utc string,end_utc string,"
                        "reason string",
    "transfer": "transferkey string,vehiclekey string,from_depot string,to_depot string,"
                "depart_utc string,arrive_utc string",
    "heartbeat": "vehiclekey string,observed_utc string,soc_pct double,plugged long,"
                 "charge_kw double,state string",
    "readiness": "vehiclekey string,depotkey string,as_of_utc string,soc_pct double,"
                 "last_seen_utc string,eligible long,reason string",
}
DECISION_DDL = ("ordinal long,period string,segment string,entity string,metric string,unit string,"
                "baseline double,scenario double,evidence string,sourcekey string")


def _heartbeats(i, parts, stamps):
    ok = _present(i)
    vk = _vk(i)
    for seg in parts:
        s, e, state, a, b, plugged, kw = seg
        step = (b - a) / float(e - s)
        for m in range(s, e):
            if ok[m]:
                yield (vk, stamps[m], round(a + step * (m - s), 1), plugged, kw, state)


def _all_heartbeats(timeline):
    stamps = [_iso(T0 + m) for m in range(N)]
    for i in range(VEHICLES):
        yield from _heartbeats(i, timeline[i], stamps)


def generate():
    cars, holds, kw, segs, brows, sessions, transfers, soc = _build()
    init = [None] * VEHICLES
    # initial soc is recovered from the first segment start by construction
    for i in range(VEHICLES):
        init[i] = 55.0 + _h(14, i) % 40
    timeline = {i: _fill(segs, i, init[i]) for i in range(VEHICLES)}
    t = {}
    t["depot"] = [(_dk(d), NAMES[d], 40.0 + d * 1.7, -3.0 + d * 2.9, OFFSETS[d], THRESHOLD)
                  for d in range(DEPOTS)]
    t["vehicle"] = [(_vk(i), _dk(i % DEPOTS), ("City 55", "Comfort 64", "Tourer 77")[_h(1, i) % 3],
                     _batt(i)) for i in range(VEHICLES)]
    t["charger"] = [("CH%02d" % (c + 1), _dk(c % DEPOTS), kw[c],
                     _iso(CUT - 900) if c % DEPOTS == OUTAGE_DEPOT else None,
                     _iso(CUT + 480) if c % DEPOTS == OUTAGE_DEPOT else None)
                    for c in range(CHARGERS)]
    brows.sort()
    bookings, trips = [], []
    for n, (pu, i, d, ret, km, s0, s1) in enumerate(brows):
        bk = "B%05d" % (n + 1)
        bookings.append((bk, _vk(i), _dk(d), _iso(pu), _iso(ret), "completed"))
        trips.append(("T%05d" % (n + 1), bk, _vk(i), _iso(pu + 10), _iso(ret - 10), float(km),
                      round(s0, 1), round(s1, 1)))
    n = len(bookings)
    for d in range(DEPOTS):
        for k in range(RESERVED[d]):
            slot = _h(16, d, k) % 12
            pu = CUT + 420 + slot * 30 - OFFSETS[d]
            n += 1
            bookings.append(("B%05d" % n, None, _dk(d), _iso(pu), _iso(pu + 240), "reserved"))
    t["booking"], t["trip"] = bookings, trips
    sessions.sort()
    t["charge_session"] = [
        ("S%05d" % (k + 1), _vk(i), "CH%02d" % (c + 1), _iso(st), None if op else _iso(en),
         round(s0, 1), None if op else round(s1, 1), None if op else round(g, 2), dr)
        for k, (st, i, c, en, op, s0, s1, g, dr) in enumerate(sessions)]
    t["maintenance_hold"] = [("M%03d" % (k + 1), _vk(i), _iso(s), _iso(e), "scheduled service")
                             for k, (i, s, e) in enumerate(sorted(holds, key=lambda h: (h[1], h[0])))]
    t["transfer"] = [("X%03d" % (k + 1), _vk(i), _dk(a), _dk(b), _iso(s), _iso(e))
                     for k, (i, a, b, s, e) in enumerate(sorted(transfers, key=lambda x: (x[3], x[0])))]
    # readiness at the cut, from the same timelines the heartbeats use
    open_cars = set(s[1] for s in sessions if s[4])
    held = set(h[0] for h in holds if h[2] > CUT)
    moving = {}
    ready = []
    for i in range(VEHICLES):
        depot = i % DEPOTS
        for kind, s, e, a, b, km in cars[i]:
            if kind == "transfer" and s < CUT + 1440:
                depot = b
                if e > CUT:
                    moving[i] = True
        ok = _present(i)
        last = max(m for m in range(N) if ok[m])
        seg = [x for x in timeline[i] if x[0] <= last < x[1]][0]
        sc = _val(seg, last)
        if N - last > STALE_MIN:
            why = "stale_telemetry"
        elif i in moving:
            why = "in_transfer"
        elif i in held:
            why = "maintenance_hold"
        elif i in open_cars:
            why = "open_session"
        elif sc < THRESHOLD:
            why = "low_battery"
        else:
            why = "ready"
        ready.append((_vk(i), _dk(depot), _iso(CUT), sc, _iso(T0 + last), 1 if why == "ready" else 0, why))
    t["readiness"] = ready
    tables = {P + k: (_DDL[k], v) for k, v in t.items()}
    tables[P + "heartbeat"] = (_DDL["heartbeat"], _all_heartbeats(timeline))
    tables[P + "decision"] = (DECISION_DDL, _decision(t))
    return tables


def _decision(t):
    day = _iso(CUT)[:10]
    due = [0] * DEPOTS
    slots = [[0] * 12 for _ in range(DEPOTS)]
    for b in t["booking"]:
        if b[5] == "reserved":
            d = int(b[2][1:]) - 1
            local = (int(b[3][11:13]) * 60 + int(b[3][14:16]) + OFFSETS[d] - 420) // 30
            due[d] += 1
            slots[d][local] += 1
    base, scen, parked = [0] * DEPOTS, [0] * DEPOTS, [0] * DEPOTS
    for r in t["readiness"]:
        d = int(r[1][1:]) - 1
        if r[6] != "in_transfer":
            parked[d] += 1
        base[d] += r[5]
        scen[d] += 1 if r[5] == 1 or (r[6] == "low_battery" and r[3] >= SCENARIO_THRESHOLD) else 0
    ev = ("Baseline needs %d%% charge, scenario %d%%. Counts cars at the depot at the cut that "
          "have fresh telemetry, no open charging session, no hold and are not in transfer. "
          % (THRESHOLD, SCENARIO_THRESHOLD))
    out = []
    short = []
    for s in range(12):
        label = "%sT%02d:%02d local" % (day, 7 + s // 2, (s % 2) * 30)
        for d in range(DEPOTS):
            cum = sum(slots[d][:s + 1])
            short.append((max(0, cum - base[d]), s, d, label, cum))
    worst = {}
    for v, s, d, label, cum in short:
        worst[s] = max(worst.get(s, 0), v)
    for v, s, d, label, cum in sorted(short, key=lambda x: (-worst[x[1]], x[1], -x[0], x[2])):
        out.append((label, "morning pickups", NAMES[d], "shortfall", "cars", float(v),
                    float(max(0, cum - scen[d])),
                    ev + "Cumulative pickups due through this slot: %d; each pickup counted once." % cum,
                    "depot:" + _dk(d)))
    for metric, unit, b, sc, note in (
            ("pickups_due", "cars", due, due, "Reserved pickups 07:00-13:00 local; unchanged by the scenario."),
            ("parked_cars", "cars", parked, parked, "Cars physically at the depot, ready or not."),
            ("eligible_cars", "cars", base, scen, ev)):
        for d in sorted(range(DEPOTS), key=lambda x: (-b[x], x)):
            out.append((day, "morning pickups", NAMES[d], metric, unit, float(b[d]), float(sc[d]),
                        note, "depot:" + _dk(d)))
    return [(k + 1,) + r for k, r in enumerate(out)]
