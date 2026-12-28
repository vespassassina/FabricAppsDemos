"""
Global Logistics depth_v1 snapshot (D43, brief 05).

Standalone standard-library module. generate() returns
{lowercase table name: (spark ddl, rows)}. No files, clocks or randomness:
every value comes from an integer hash of its key, so output is reproducible.

Story: 4,000 shipments over 90 days, 30 hubs, 1-4 legs each. Shipments S00011
and S00012 arrive late at hub H05; only the one with the thinner transfer
buffer misses its onward leg, although the other arrives later. The
`decision` rows are aggregated from the generated rows, never typed in.
"""
import math
from datetime import datetime, timezone

_M = (1 << 64) - 1
START = datetime(2026, 9, 1, tzinfo=timezone.utc)
DAYS = 90
SHIPMENTS = 4000
HUBS = 30
HOLD_MIN = 120      # scenario: onward leg may be held up to this long
REBOOK_MIN = 720    # a missed transfer leaves on the next departure
P = ""
_M0 = int(START.timestamp()) // 60
CUT = _M0 + DAYS * 1440
SEED_LATE = (10, 11)  # zero-based shipment indexes of the reveal pair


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


def _local(m, off):
    s = datetime.fromtimestamp((m + off) * 60, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")
    a = abs(off)
    return "%s%s%02d:%02d" % (s, "-" if off < 0 else "+", a // 60, a % 60)


_NAMES = ["Alderport", "Brightwater", "Cinderfall", "Dunmere", "Eastholm", "Fernhaven",
          "Glasswick", "Harrowgate", "Ironvale", "Juniper Bay", "Kestrel Point", "Lowmarsh",
          "Mistral", "Northcove", "Oakhurst", "Pinewick", "Quillhaven", "Redfern", "Saltmere",
          "Thornbury", "Umberfield", "Valewater", "Westerly", "Yarrowdale", "Zephyr Cross",
          "Ashgrove", "Bellmoor", "Crestfall", "Halcyon Bay", "Marlow Reach"]
# key, name, mode, hold cost in minor units per hour
_CARRIERS = [("C1", "Aerolane Air", "air", 24000), ("C2", "SkyBridge Cargo", "air", 22000),
             ("C3", "Northroad Haulage", "road", 6000), ("C4", "Meridian Freight", "road", 6500),
             ("C5", "Tidewater Lines", "sea", 3000), ("C6", "Blue Horizon Shipping", "sea", 3200),
             ("C7", "Ironline Rail", "rail", 4500), ("C8", "Steppe Rail", "rail", 4800)]
_RATE = {"air": 95, "road": 40, "rail": 28, "sea": 12}  # minor units per km
_SERVICE = (("express", 480), ("standard", 1440), ("economy", 4320))

_HUB_COORDS = []
for _i in range(HUBS):
    if _i == 28:
        _HUB_COORDS.append((-17.2, 178.5))
    elif _i == 29:
        _HUB_COORDS.append((-16.8, -178.6))
    else:
        _HUB_COORDS.append((float(-45 + (_i * 53) % 91), float(-165 + (_i * 37) % 331)))


def _hubkey(i):
    return "H%02d" % (i + 1)


def _offset(i):
    return int(round(_HUB_COORDS[i][1] / 15.0)) * 60


def _dist(a, b):
    la1, lo1 = map(math.radians, _HUB_COORDS[a])
    la2, lo2 = map(math.radians, _HUB_COORDS[b])
    s = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(s))


def _mode(d, salt):
    o = _h(*salt) % 2
    if d < 1500:
        return ("road", "rail")[o]
    if d < 6000:
        return ("rail", "air")[o]
    return ("air", "sea")[o]


def _duration(mode, d):
    if mode == "air":
        return int(90 + d / 750.0 * 60)
    if mode == "road":
        return int(60 + d / 55.0 * 60)
    if mode == "rail":
        return int(60 + d / 70.0 * 60)
    return int(240 + d / 30.0 * 60)


def _carrier(mode, salt):
    c = [x for x in _CARRIERS if x[2] == mode]
    return c[_h(*salt) % len(c)][0]


def _delay(i, k):
    u = _u(5, i, k)
    if u < 0.7:
        return _h(6, i, k) % 31
    if u < 0.9:
        return 30 + _h(6, i, k) % 150
    return 180 + _h(6, i, k) % 300


def _build():
    t = {k: [] for k in ("hub", "carrier", "shipment", "leg", "connection_window", "milestone",
                         "eta_revision", "promise", "freight_charge")}
    t["hub"] = [(_hubkey(i), _NAMES[i], "FX%02d" % (i // 5 + 1), _HUB_COORDS[i][0],
                 _HUB_COORDS[i][1], "UTC%+03d:00" % (_offset(i) // 60), _offset(i),
                 18 * 60 + (i % 4) * 30) for i in range(HUBS)]
    t["carrier"] = [(k, n, m, c) for k, n, m, c in _CARRIERS]
    hold = {k: c for k, _, _, c in _CARRIERS}
    for i in range(SHIPMENTS):
        sk = "S%05d" % (i + 1)
        cancelled = _u(1, i) < 0.03
        n = 1 + (_u(2, i) >= 0.4) + (_u(2, i) >= 0.7) + (_u(2, i) >= 0.9)
        day = _h(3, i) % (DAYS - 1)
        ship = _M0 + day * 1440 + _h(4, i) % 1440
        path = [_h(7, i, 0) % HUBS]
        for j in range(1, n + 1):
            c = _h(7, i, j) % HUBS
            s = 0
            while c in path:
                s += 1
                c = _h(7, i, j, s) % HUBS
            path.append(c)
        mins = [30 + _h(8, i, j) % 150 for j in range(n)]
        bufs = [15 + _h(9, i, j) % 465 for j in range(n)]
        delays = [_delay(i, j) for j in range(n)]
        if i % 400 == 7:
            path, n, cancelled = [28, 29], 1, False
            mins, bufs, delays = mins[:1], bufs[:1], delays[:1]
        if i in SEED_LATE:
            path, n, cancelled, ship = [0, 4, 8], 2, False, _M0 + 30 * 1440 + 480
            mins, bufs = [90, 90], [30 if i == SEED_LATE[0] else 600] * 2
            delays = [180 if i == SEED_LATE[0] else 300, 0]
        legs, pa, pd, aa, ad = [], [], [], [], []
        miss = []
        for j in range(n):
            a, b = path[j], path[j + 1]
            d = _dist(a, b)
            mode = _mode(d, (10, i, j))
            dur = _duration(mode, d)
            if j == 0:
                pdep = ship + 120
                adep = pdep + (_h(11, i) % 20 if i not in SEED_LATE else 0)
                m = False
            else:
                pdep = pa[-1] + mins[j] + bufs[j]
                short = aa[-1] + mins[j] - pdep
                m = short > 0
                adep = pdep + (REBOOK_MIN if m else 0)
                miss.append((j, short, m))
            pd.append(pdep)
            pa.append(pdep + dur)
            ad.append(adep)
            aa.append(adep + dur + delays[j])
            legs.append((a, b, mode, d, _carrier(mode, (12, i, j))))
        final = aa[-1]
        delivered = (not cancelled) and final <= CUT
        service, slack = _SERVICE[_h(13, i) % 3]
        promised = pa[-1] + slack
        unknown = (not cancelled) and not delivered and _u(14, i) < 0.15
        status = "cancelled" if cancelled else ("delivered" if delivered else "in_transit")
        t["shipment"].append((sk, _hubkey(path[0]), _hubkey(path[-1]), legs[0][4], legs[0][2],
                              status, _iso(ship), n,
                              1 if abs(_HUB_COORDS[path[0]][1] - _HUB_COORDS[path[-1]][1]) > 180 else 0))
        t["promise"].append((sk, service, _iso(promised), _iso(final) if delivered else None,
                             1 if delivered else 0,
                             (1 if final <= promised else 0) if delivered else None))
        ms = [("%s-M00" % sk, sk, None, _hubkey(path[0]), "created", ship, path[0])]
        eta = []
        for j, (a, b, mode, d, car) in enumerate(legs):
            lk = "%s-L%d" % (sk, j + 1)
            if cancelled:
                st = "cancelled"
            elif aa[j] <= CUT:
                st = "completed"
            elif ad[j] <= CUT:
                st = "in_transit"
            else:
                st = "planned"
            t["leg"].append((lk, sk, j + 1, _hubkey(a), _hubkey(b), car, mode, round(d, 1),
                             _iso(pd[j]), _iso(pa[j]),
                             _iso(ad[j]) if st in ("completed", "in_transit") else None,
                             _iso(aa[j]) if st == "completed" else None, st))
            t["freight_charge"].append(("%s-F%d" % (sk, j + 1), sk, lk, 5000 + int(d * _RATE[mode]),
                                        "EUR"))
            if st in ("completed", "in_transit"):
                ms.append(("%s-M%d0" % (sk, j + 1), sk, lk, _hubkey(a), "departed", ad[j], a))
            if st == "completed":
                ms.append(("%s-M%d1" % (sk, j + 1), sk, lk, _hubkey(b), "arrived", aa[j], b))
                nxt = [x for x in miss if x[0] == j + 1]
                late = bool(nxt and nxt[0][2])
                eta.append((aa[j], final if late else aa[j] + pa[-1] - pa[j],
                            "missed_connection" if late else "leg_arrived"))
        for j, short, m in miss:
            known = (not cancelled) and aa[j - 1] <= CUT
            t["connection_window"].append((
                "%s-W%d" % (sk, j), sk, _hubkey(path[j]), "%s-L%d" % (sk, j), "%s-L%d" % (sk, j + 1),
                legs[j][4], mins[j], bufs[j],
                (pd[j] - aa[j - 1]) if known else None, short if known else None,
                (1 if m else 0) if known else None))
        if delivered:
            ms.append(("%s-MZ" % sk, sk, None, _hubkey(path[-1]), "delivered", final, path[-1]))
        t["milestone"].extend((k, s, l, hk, kind, _iso(em), _local(em, _offset(hi)))
                              for k, s, l, hk, kind, em, hi in ms)
        if not cancelled:
            rows = [(ship, pa[-1], "created")] + eta
            if delivered:
                rows.append((final, final, "delivered"))
            elif unknown:
                rows.append((max(r[0] for r in rows) + 5, None, "feed_lost"))
            for r, (iss, e, why) in enumerate(rows):
                t["eta_revision"].append((sk, r, _iso(iss), _iso(e) if e is not None else None, why))
    return t, hold


_HUB_DDL = ("hubkey string,name string,region string,latitude double,longitude double,"
            "timezone string,utc_offset_min long,cutoff_local_min long")
_DDL = {
    "hub": _HUB_DDL,
    "carrier": "carrierkey string,name string,mode string,hold_cost_minor_per_hour long",
    "shipment": ("shipmentkey string,origin_hub string,dest_hub string,carrierkey string,mode string,"
                 "status string,created_utc string,leg_count long,crosses_antimeridian long"),
    "leg": ("legkey string,shipmentkey string,seq long,from_hub string,to_hub string,carrierkey string,"
            "mode string,distance_km double,planned_depart_utc string,planned_arrive_utc string,"
            "actual_depart_utc string,actual_arrive_utc string,status string"),
    "connection_window": ("windowkey string,shipmentkey string,hubkey string,incoming_legkey string,"
                          "outgoing_legkey string,carrierkey string,min_transfer_min long,"
                          "planned_buffer_min long,actual_buffer_min long,shortfall_min long,missed long"),
    "milestone": ("milestonekey string,shipmentkey string,legkey string,hubkey string,kind string,"
                  "event_utc string,local_time string"),
    "eta_revision": "shipmentkey string,revision long,issued_utc string,eta_utc string,reason string",
    "promise": ("shipmentkey string,service_level string,promised_utc string,delivered_utc string,"
                "eligible long,on_time long"),
    "freight_charge": ("chargekey string,shipmentkey string,legkey string,charge_minor long,"
                       "currency string"),
    "reference_shipment": ("referencekey string,origin_hub string,dest_hub string,promised_utc string,"
                           "eta_utc string,eta_known long"),
}

DECISION_DDL = ("ordinal long,period string,segment string,entity string,metric string,unit string,"
                "baseline double,scenario double,evidence string,sourcekey string")


def _reference():
    out = []
    for r in range(6):
        out.append(("R%d" % (r + 1), _hubkey(r), _hubkey(r + 6), _iso(_M0 + (r + 1) * 1440),
                    None if r == 3 else _iso(_M0 + (r + 1) * 1440 - 60 * (r % 3)),
                    0 if r == 3 else 1))
    return out


def _decision(t, hold):
    ship = {r[0]: r for r in t["shipment"]}
    prom = {r[0]: r for r in t["promise"]}
    hubs = {r[0]: r for r in t["hub"]}
    ev = ("Hold the onward leg up to %d min when the missed transfer was short by no more than that; "
          "later legs shift equally. Counts only connections whose incoming leg arrived by the cut." % HOLD_MIN)

    def project_cut(max_created_m, period):
        sub_ship = {k: s for k, s in ship.items() if _parse(s[6]) <= max_created_m}
        win = [r for r in t["connection_window"] if r[10] == 1 and r[1] in sub_ship]
        held = [r for r in win if r[9] <= HOLD_MIN]
        recovered = {}
        for r in held:
            recovered[r[1]] = recovered.get(r[1], 0) + REBOOK_MIN - r[9]
        cut_out = []
        per = {}
        for h in hubs:
            mine = [r for r in win if r[2] == h]
            hl = [r for r in held if r[2] == h]
            per[h] = (float(len(mine)), float(len(mine) - len(hl)),
                      sum(REBOOK_MIN - r[9] for r in hl) / 60.0,
                      sum(r[9] * hold[r[5]] // 60 for r in hl) / 100.0, len(mine), len(hl))
        order = sorted(hubs, key=lambda h: (-per[h][0], h))
        for h in order:
            p = per[h]
            cut_out.append((period, "hub transfer", hubs[h][1], "missed_connections", "shipments", p[0], p[1],
                            "%d missed here, %d recoverable. %s" % (p[4], p[5], ev), "hub:" + h))
        for h in order:
            cut_out.append((period, "hub transfer", hubs[h][1], "hours_saved", "hours", 0.0, per[h][2],
                            "Baseline books no hold. Saved = %d min rebook wait minus the hold. %s" % (REBOOK_MIN, ev),
                            "hub:" + h))
        for h in order:
            cut_out.append((period, "hub transfer", hubs[h][1], "extra_cost", "EUR", 0.0, per[h][3],
                            "Hold minutes priced at each onward carrier's hourly rate, converted from minor units once. "
                            + ev, "hub:" + h))
        elig = {}
        for k, s in sub_ship.items():
            p = prom[k]
            if p[4] == 1:
                e = elig.setdefault(s[3], [0, 0, 0])
                e[0] += 1
                e[1] += p[5]
                deliv = _parse(p[3]) - recovered.get(k, 0)
                e[2] += 1 if deliv <= _parse(p[2]) else 0
        for k, name, mode, _ in _CARRIERS:
            e = elig.get(k, [0, 0, 0])
            if e[0]:
                cut_out.append((period, mode, name, "on_time_rate", "percent", 100.0 * e[1] / e[0],
                                100.0 * e[2] / e[0],
                                "%d eligible delivered shipments by booking carrier; cancelled, in transit and "
                                "unknown ETAs are excluded. %s" % (e[0], ev), "carrier:" + k))
        for k, name, mode, _ in _CARRIERS:
            n = sum(1 for r in t["eta_revision"] if r[4] == "feed_lost" and r[0] in sub_ship and sub_ship[r[0]][3] == k)
            cut_out.append((period, mode, name, "unknown_eta", "shipments", float(n), None,
                            "Open shipments whose latest ETA is unknown; no scenario is inferred.", "carrier:" + k))
        return cut_out

    full_period = "%s/%s" % (_iso(_M0)[:10], _iso(CUT - 1440)[:10])
    mid_m = _M0 + (DAYS // 2) * 1440
    mid_period = "%s/%s" % (_iso(_M0)[:10], _iso(mid_m - 1440)[:10])
    out = project_cut(CUT, full_period) + project_cut(mid_m, mid_period)
    return [(i + 1,) + r for i, r in enumerate(out)]


def _parse(s):
    return int(datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp()) // 60


def generate():
    t, hold = _build()
    tables = {P + k: (_DDL[k], v) for k, v in t.items()}
    tables[P + "reference_shipment"] = (_DDL["reference_shipment"], _reference())
    tables[P + "decision"] = (DECISION_DDL, _decision(t, hold))
    return tables
