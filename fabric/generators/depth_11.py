"""D43 depth snapshot for experience 11, Defence Sustainment (all data is synthetic).

Standard library only. No files, clock, randomness or network: every value is a pure
function of its keys. Large tables are lazy. Fictional service depots and everyday linens
and consumables only; no operational locations, readiness or real-world logistics.
Reveal: a delivery has arrived yet the service desk still cannot book laundry carts, because
stock waiting for acceptance, reservations and unserviceable units are not available.
"""
import datetime as dt
import functools
import zlib

P = ""  # table keys are unprefixed; scripts/depth_seed.py adds depth_v1_ to physical tables
FIRST = dt.date(2026, 10, 2)
FUTURE0 = dt.date(2026, 12, 1)
HIST_DAYS = 60
HORIZON = 14
DEPOTS = ("Alder Court", "Birch Court", "Cedar Court", "Dune Court", "Elm Court", "Fern Court")
ITEMS = (
    ("Bed sheet set", "linen"), ("Laundry cart", "laundry equipment"), ("Pillowcase", "linen"),
    ("Bath towel", "linen"), ("Hand towel", "linen"), ("Face cloth", "linen"), ("Blanket", "linen"),
    ("Mattress protector", "linen"), ("Duvet cover", "linen"), ("Table cloth", "linen"),
    ("Kitchen apron", "linen"), ("Tea towel", "linen"), ("Shower curtain", "linen"), ("Bath mat", "linen"),
    ("Laundry bag", "laundry equipment"), ("Ironing board cover", "laundry equipment"),
    ("Clothes hanger", "laundry equipment"), ("Linen trolley liner", "laundry equipment"),
    ("Laundry detergent", "cleaning"), ("Fabric softener", "cleaning"), ("Floor cleaner", "cleaning"),
    ("Glass cleaner", "cleaning"), ("Mop head", "cleaning"), ("Microfibre cloth", "cleaning"),
    ("Sponge pack", "cleaning"), ("Bin liner", "cleaning"), ("Dish soap", "kitchen"),
    ("Paper towel roll", "kitchen"), ("Food storage box", "kitchen"), ("Oven glove", "kitchen"),
    ("Washing up brush", "kitchen"), ("Coffee filter pack", "kitchen"), ("Tea bag box", "kitchen"),
    ("Hand soap refill", "hygiene"), ("Toilet roll pack", "hygiene"), ("Tissue box", "hygiene"),
    ("Disposable glove box", "hygiene"), ("Hand sanitiser refill", "hygiene"), ("Shower gel refill", "hygiene"),
    ("Cotton pad pack", "hygiene"),
)
REF = (1, 1)
CART = (3, 2)
BLOCKED = ((2, 5), (4, 9), (6, 13))
SCHEMAS = {
    "depots": "depotkey string,depotname string",
    "items": "itemkey string,itemname string,category string,uom string",
    "packsizes": "itemkey string,packname string,unitsperpack long",
    "openingbalances": "depotkey string,itemkey string,asofdate string,onhand long",
    "receipttranches": "tranchekey string,depotkey string,itemkey string,expectedday string,qty long,status string",
    "acceptances": "tranchekey string,acceptedqty long,rejectedqty long,acceptanceday string,state string",
    "reservations": "reservationkey string,depotkey string,itemkey string,qty long,neededday string,purpose string",
    "serviceability": "depotkey string,itemkey string,asofdate string,unserviceableqty long,reason string",
    "dailyrequirements": "depotkey string,itemkey string,day string,qty long,kind string",
    "decision": "ordinal long,period string,segment string,entity string,metric string,unit string,"
                "baseline double,scenario double,evidence string,sourcekey string",
}


class _Lazy:
    """Re-iterable rows built on demand."""

    def __init__(self, factory):
        self._factory = factory

    def __iter__(self):
        return iter(self._factory())


def _h(*parts):
    return zlib.crc32("|".join(str(p) for p in parts).encode())


def _dk(d):
    return f"DPT-{d}"


def _ik(i):
    return f"ITM-{i:03d}"


def _pairs():
    return [(d, i) for d in range(1, 7) for i in range(1, 41)]


def _pack(i):
    return 1 if i in (1, 2) else (1, 2, 6, 12, 24)[_h("pk", i) % 5]


def _day(base, n):
    return (base + dt.timedelta(days=n)).isoformat()


SCALE = 100


def _onhand(p):
    return (40 if p == REF else 8 if p == CART else 20 + _h("oh", p) % 60) * SCALE


def _unserv(p):
    return (5 if p == REF else 2 if p == CART else _h("us", p) % 7) * SCALE


def _resv(p):
    return (12 if p == REF else 6 if p == CART else _h("rv", p) % 9) * SCALE


def _hist(p, k):
    return (2 if p == REF else 1 + _h("ra", p) % 3 + _h("rk", p, k) % 2) * SCALE


def _plan(p, k):
    """Planned requirement for horizon day k (0-13); None where the demand plan has a gap."""
    if p in BLOCKED and 5 <= k <= 7:
        return None
    return (2 if p == REF else 1 + _h("rf", p) % 4 + _h("rp", p, k) % 2) * SCALE


@functools.lru_cache(maxsize=None)
def _tranches():
    """[(key, pair, expectedday, qty, status, acceptedqty, rejectedqty, acceptanceday, state)]"""
    out = [("TRN-REF", REF, "2026-12-06", 7 * SCALE, "in_transit", 0, 0, None, "not_received"),
           ("TRN-CART", CART, "2026-11-29", 6 * SCALE, "arrived", 0, 0, None, "pending")]
    for n, p in enumerate(BLOCKED):
        out.append((f"TRN-BLK-{n + 1}", p, "2026-12-05", 2 * _pack(p[1]) * SCALE, "in_transit", 0, 0, None, "not_received"))
    for p in _pairs():
        if p in (REF, CART) or p in BLOCKED:
            continue
        d, i = p
        pack = _pack(i)
        if _h("ft", p) % 5 == 0:
            out.append((f"TRN-F-{d}-{i:03d}", p, _day(FUTURE0, 1 + _h("fd", p) % 10), pack * (1 + _h("fq", p) % 6) * SCALE,
                        "in_transit" if _h("fs", p) % 2 else "planned", 0, 0, None, "not_received"))
        if _h("ar", p) % 23 == 0:
            out.append((f"TRN-A-{d}-{i:03d}", p, "2026-11-30", pack * (1 + _h("aq", p) % 3) * SCALE, "arrived", 0, 0, None,
                        "pending"))
        if _h("hs", p) % 3 == 0:
            qty = pack * (1 + _h("hq", p) % 4) * SCALE
            rej = SCALE if qty >= 2 * SCALE and _h("pr", p) % 5 == 0 else 0
            day = _day(FIRST, 3 + _h("hd", p) % 52)
            out.append((f"TRN-H-{d}-{i:03d}", p, day, qty, "accepted", qty - rej, rej, day,
                        "partial" if rej else "accepted"))
    return tuple(out)


@functools.lru_cache(maxsize=None)
def _state():
    """pair -> dict of the quantities the projection needs."""
    acc, inbound, pending = {}, {}, {}
    for key, p, exp, qty, status, aq, rq, aday, st in _tranches():
        if status == "accepted":
            acc[p] = acc.get(p, 0) + aq
        elif status == "arrived":
            pending[p] = pending.get(p, 0) + qty
        else:
            inbound.setdefault(p, []).append((exp, qty, key))
    out = {}
    for p in _pairs():
        hist = sum(_hist(p, k) for k in range(HIST_DAYS))
        onhand = _onhand(p)
        opening = onhand + hist - acc.get(p, 0)
        avail = onhand - _unserv(p) - _resv(p)
        plan = [_plan(p, k) for k in range(HORIZON)]
        out[p] = dict(opening=opening, onhand=onhand, avail=avail, plan=plan, inbound=inbound.get(p, []),
                      pending=pending.get(p, 0))
    return out


def _depots():
    for d, n in enumerate(DEPOTS, 1):
        yield (_dk(d), n)


def _items():
    for i, (n, c) in enumerate(ITEMS, 1):
        yield (_ik(i), n, c, "each")


def _packs():
    for i in range(1, 41):
        n = _pack(i)
        yield (_ik(i), "each" if n == 1 else f"pack of {n}", n)


def _openings():
    st = _state()
    for p in _pairs():
        yield (_dk(p[0]), _ik(p[1]), FIRST.isoformat(), st[p]["opening"])


def _tranche_rows():
    for key, p, exp, qty, status, *_ in _tranches():
        yield (key, _dk(p[0]), _ik(p[1]), exp, qty, status)


def _acceptance_rows():
    for key, p, exp, qty, status, aq, rq, aday, state in _tranches():
        yield (key, aq, rq, aday, state)


def _reservation_rows():
    for p in _pairs():
        n = _resv(p)
        if n:
            parts = [8 * SCALE, 4 * SCALE] if p == REF else [n]
            for j, q in enumerate(parts):
                yield (f"RSV-{p[0]}-{p[1]:03d}-{j + 1}", _dk(p[0]), _ik(p[1]), q,
                       _day(FUTURE0, _h("rn", p, j) % 5), "Booked for housekeeping rounds")


def _service_rows():
    for p in _pairs():
        n = _unserv(p)
        if n:
            yield (_dk(p[0]), _ik(p[1]), FUTURE0.isoformat(), n, "Awaiting inspection or repair")


def _requirement_rows():
    for p in _pairs():
        for k in range(HIST_DAYS):
            yield (_dk(p[0]), _ik(p[1]), _day(FIRST, k), _hist(p, k), "actual")
        for k in range(HORIZON):
            q = _plan(p, k)
            if q is not None:
                yield (_dk(p[0]), _ik(p[1]), _day(FUTURE0, k), q, "planned")


def _balance(s, with_receipts, days=HORIZON):
    if any(q is None for q in s["plan"][:days]):
        return None
    run, out = s["avail"], []
    for k, q in enumerate(s["plan"][:days]):
        run -= q
        if with_receipts:
            run += sum(x[1] for x in s["inbound"] if x[0] == _day(FUTURE0, k))
        out.append(run)
    return out


def _first_short(bal):
    return next((k + 1 for k, b in enumerate(bal) if b < 0), None)


def _decision():
    st = _state()
    names = {p: f"{_dk(p[0])} / {ITEMS[p[1] - 1][0]}" for p in _pairs()}
    supply = [p for p in _pairs() if st[p]["inbound"] or st[p]["pending"]]
    inbound = [p for p in supply if st[p]["inbound"]]

    def src(p):
        return st[p]["inbound"][0][2] if st[p]["inbound"] else next(
            t[0] for t in _tranches() if t[1] == p and t[4] == "arrived")

    def project_horizon(days, period, close_metric):
        rows = []
        for p in inbound:
            s = st[p]
            w, wo = _balance(s, True, days), _balance(s, False, days)
            if w is None:
                rows.append((close_metric, "units", p, None, None,
                             "Demand is missing for some planned days, so a complete projection is blocked. "
                             "Restore the demand plan before relying on a balance."))
            else:
                rows.append((close_metric, "units", p, float(w[-1]), float(wo[-1]),
                             f"Available {s['avail']} now, minus {days} days of planned demand. Baseline includes the "
                             "expected receipt; scenario excludes it, so nothing is counted as both stock and supply."))
        for p in inbound:
            s = st[p]
            wo = _balance(s, False, days)
            if wo is None or _first_short(wo) is None:
                continue
            w = _first_short(_balance(s, True, days))
            rows.append(("first shortage day", "day of horizon", p, None if w is None else float(w),
                         float(_first_short(wo)),
                         f"Day 1 is 2026-12-01. Baseline includes the expected receipt, scenario excludes it."
                         + (f" No shortage appears within {days} days with the receipt." if w is None else "")))
        for p in supply:
            s = st[p]
            rows.append(("bookable units", "units", p, float(s["onhand"]), float(s["avail"]),
                         f"On hand {s['onhand']} less {_unserv(p)} unserviceable and {_resv(p)} reserved. "
                         f"{s['pending']} units awaiting acceptance at the dock are not bookable until accepted."))
        horizon_out, order, seen = [], {}, []
        for m, u, p, b, sc, ev in rows:
            if m not in order:
                order[m] = []
                seen.append(m)
            order[m].append((p, u, b, sc, ev))
        for m in seen:
            for p, u, b, sc, ev in sorted(order[m]):
                horizon_out.append((period, _dk(p[0]), names[p], m, u, b, sc, ev, src(p)))
        return horizon_out

    out = (project_horizon(14, "2026-12-01 to 2026-12-14", "closing balance, day 14")
           + project_horizon(7, "2026-12-01 to 2026-12-07", "closing balance, day 7"))
    return [(i + 1,) + r for i, r in enumerate(out)]


def generate():
    sources = {
        "depots": _depots, "items": _items, "packsizes": _packs, "openingbalances": _openings,
        "receipttranches": _tranche_rows, "acceptances": _acceptance_rows, "reservations": _reservation_rows,
        "serviceability": _service_rows, "dailyrequirements": _requirement_rows,
    }
    out = {P + k: (SCHEMAS[k], _Lazy(f)) for k, f in sources.items()}
    out[P + "decision"] = (SCHEMAS["decision"], _Lazy(_decision))
    return out
