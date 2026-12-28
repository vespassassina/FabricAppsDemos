"""D43 depth snapshot for experience 14, Spare Parts Assistant (all data is synthetic).

Standard library only. No files, clock, randomness or network: every value is a pure
function of its keys. Large tables are lazy. Money is stored as integer euro cents and
converted to euros once, in the decision projection. Nothing here places an order.
Reveal: the cheapest bearing matches the shaft but fails the seal class, so the proposal
is the cheapest compatible, valid offer at a pack-rounded quantity (reference: EUR 96).
"""
import functools
import zlib

P = ""  # table keys are unprefixed; scripts/depth_seed.py adds depth_v1_ to physical tables
ASOF = "2026-12-01"
PARTS = 2000
BEARINGS = 800
CONFIGS = 250
REQUESTS = 30
BLOCKED = (7, 19)
SHAFTS = (20, 25, 30, 35, 40, 45, 50, 55, 60, 65)
SEALS = ("2rs", "z", "open")
CATS = ("seal", "filter", "belt", "coupling", "gasket")
FREIGHT = (800, 600, 900, 700, 1000, 500, 1200, 650)
SUPPLIERS = ("Alder Industrial", "Birch Supply", "Cedar Parts", "Dune Trade", "Elm Components", "Fern Motion",
             "Grove Tools", "Heath Bearings")
MONTHS = tuple(f"2025-{m:02d}" for m in (12,)) + tuple(f"2026-{m:02d}" for m in range(1, 12))
SCHEMAS = {
    "suppliers": "supplierkey string,suppliername string,freightcents long,standardleaddays long",
    "stores": "storekey string,storename string",
    "equipmentconfigs": "configkey string,configname string",
    "partspecifications": "partno string,description string,category string,shaftmm long,sealclass string,"
                          "sizeclass string,packsize long",
    "equipmentrequirements": "requirementkey string,configkey string,category string,shaftmm long,sealclass string,"
                             "sizeclass string,qtyperservice long",
    "approvedsubstitutes": "partno string,substitutepartno string,status string,reason string",
    "stocklots": "lotkey string,storekey string,partno string,onhand long,receivedday string",
    "reservations": "reservationkey string,storekey string,partno string,qty long,requestref string",
    "supplierquotes": "quotekey string,supplierkey string,partno string,validfrom string,validto string,"
                      "leaddays long,currency string",
    "contracttiers": "tierkey string,quotekey string,minqty long,unitpricecents long",
    "requests": "requestkey string,configkey string,storekey string,requestedday string",
    "requestrevisions": "revisionkey string,requestkey string,revision long,configkey string,storekey string,"
                        "category string,shaftmm long,sealclass string,needqty long,state string,"
                        "idempotencykey string,confirmationcount long,createdday string",
    "receipts": "receiptkey string,supplierkey string,partno string,storekey string,receivedday string,qty long",
    "demands": "demandkey string,partno string,storekey string,month string,qty long",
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


def _pn(i):
    return f"P-{i:05d}"


def _spec(i):
    """(category, shaftmm, sealclass, sizeclass, packsize). Parts 1-3 are the reference case."""
    if i == 1:
        return "bearing", 42, "open", None, 1
    if i == 2:
        return "bearing", 42, "2rs", None, 4
    if i == 3:
        return "bearing", 42, "z", None, 10
    if i <= BEARINGS:
        seal = None if _h("u", i) % 20 == 0 else SEALS[_h("q", i) % 3]   # None = fit unknown
        return "bearing", SHAFTS[_h("s", i) % 10], seal, None, (1, 2, 4, 5, 10)[_h("k", i) % 5]
    return CATS[i % 5], None, None, f"S{_h('z', i) % 6 + 1}", (1, 5, 10, 20)[_h("k", i) % 4]


def _bearing_need(cfg):
    if cfg == 1:
        return 42, "2rs"
    return SHAFTS[_h("cs", cfg) % 10], SEALS[_h("cq", cfg) % 3]


def _quotes_of(i):
    """[(supplier 1-8, tiers [(minqty, cents)], leaddays, expired)]"""
    if i == 1:
        return [(2, [(1, 1800)], 4, False)]
    if i == 2:
        return [(1, [(1, 2200), (20, 2000)], 5, False), (4, [(1, 2000)], 3, True), (5, [(1, 2400)], 6, False)]
    if i == 3:
        return [(3, [(1, 2500), (50, 2300)], 7, False)]
    cat, shaft, _, _, _ = _spec(i)
    out = []
    for j in range(2 + _h("n", i) % 2):
        s = (_h("w", i) + j * 3) % 8 + 1
        base = 700 + (shaft or 20) * 25 + _h("p", i, s) % 900 if cat == "bearing" else 300 + _h("p", i, s) % 2000
        tiers = [(1, base)]
        if _h("t", i, s) % 2 == 0:
            tiers.append((10, base * 95 // 100))
            if _h("t2", i, s) % 2 == 0:
                tiers.append((50, base * 90 // 100))
        out.append((s, tiers, 2 + _h("l", i, s) % 20, _h("x", i, s) % 7 == 0))
    return out


def _qkey(i, s):
    return f"QT-{i:05d}-{s}"


def _suppliers():
    for s, n in enumerate(SUPPLIERS):
        yield (f"SUP-{s + 1}", n, FREIGHT[s], 3 + s % 4)


def _configs():
    for c in range(1, CONFIGS + 1):
        yield (f"EQ-{c:03d}", f"Fictional line {c:03d}")


def _parts():
    for i in range(1, PARTS + 1):
        cat, shaft, seal, size, pack = _spec(i)
        desc = (f"Ball bearing {shaft} mm, {seal or 'seal class unconfirmed'}" if cat == "bearing"
                else f"{cat.title()} size {size}")
        yield (_pn(i), desc, cat, shaft, seal, size, pack)


def _requirements():
    for c in range(1, CONFIGS + 1):
        shaft, seal = _bearing_need(c)
        yield (f"RQM-{c:03d}-1", f"EQ-{c:03d}", "bearing", shaft, seal, None, 1 + c % 2)
        yield (f"RQM-{c:03d}-2", f"EQ-{c:03d}", CATS[c % 5], None, None, f"S{_h('rz', c) % 6 + 1}", 1)


@functools.lru_cache(maxsize=None)
def _shaft_groups():
    out = {}
    for i in range(1, BEARINGS + 1):
        out.setdefault(_spec(i)[1], []).append(i)
    return out


def _subs():
    yield (_pn(2), _pn(3), "approved", "Same shaft, lower seal class accepted by engineering")
    groups = _shaft_groups()
    for i in range(4, BEARINGS + 1, 8):
        g = groups[_spec(i)[1]]
        alt = g[(g.index(i) + 1) % len(g)]
        if alt != i:
            ok = _h("sb", i) % 4 != 0
            yield (_pn(i), _pn(alt), "approved" if ok else "rejected",
                   "Interchangeable per drawing review" if ok else "Width differs, rejected by engineering")


def _lots():
    yield ("LOT-00002-1", "ST-1", _pn(2), 5, "2026-10-14")
    for i in range(4, PARTS + 1):
        for s in (1, 2, 3):
            if _h("l", i, s) % 4 == 0:
                yield (f"LOT-{i:05d}-{s}", f"ST-{s}", _pn(i), 1 + _h("o", i, s) % 8,
                       f"2026-{9 + _h('rd', i, s) % 3:02d}-{1 + _h('rx', i, s) % 27:02d}")


def _reservations():
    yield ("RSV-00002-1", "ST-1", _pn(2), 4, "WO-1043")
    for i in range(4, PARTS + 1):
        for s in (1, 2, 3):
            if _h("r", i, s) % 6 == 0:
                yield (f"RSV-{i:05d}-{s}", f"ST-{s}", _pn(i), 1 + _h("rq", i, s) % 4, f"WO-{2000 + _h('rw', i, s) % 900}")


def _quote_rows():
    for i in range(1, PARTS + 1):
        for s, tiers, lead, expired in _quotes_of(i):
            yield (_qkey(i, s), f"SUP-{s}", _pn(i), "2026-01-01", "2026-09-30" if expired else "2026-12-31", lead, "EUR")


def _tier_rows():
    for i in range(1, PARTS + 1):
        for s, tiers, lead, expired in _quotes_of(i):
            for n, (mq, c) in enumerate(tiers):
                yield (f"TIR-{i:05d}-{s}-{n + 1}", _qkey(i, s), mq, c)


def _request(k):
    cfg = 1 if k == 1 else (k * 7) % 250 + 1
    return dict(cfg=cfg, store=(k - 1) % 3 + 1, need=4 if k == 1 else 10 + _h("n", k) % 31)


def _revisions_of(k):
    r = _request(k)
    shaft, seal = _bearing_need(r["cfg"])
    if k == 1:
        plan = [(1, "draft", None, 0), (2, "proposed", seal, 0), (3, "handoff-unconfirmed", seal, 3)]
    elif k in BLOCKED:
        plan = [(1, "draft", None, 0)]
    else:
        final = ("proposed", 0) if k % 2 else ("handoff-unconfirmed", 1 + k % 2)
        plan = [(2, final[0], seal, final[1])]
        if _h("v", k) % 3 == 0:
            plan.insert(0, (1, "draft", None, 0))
        else:
            plan = [(1, final[0], seal, final[1])]
    for rev, state, sc, cnt in plan:
        yield (f"RRV-{k:03d}-{rev}", f"REQ-{k:03d}", rev, f"EQ-{r['cfg']:03d}", f"ST-{r['store']}", "bearing", shaft,
               sc, r["need"], state, f"IDEM-{k:03d}-{rev}", cnt, f"2026-11-{10 + rev + k % 10:02d}")


def _request_rows():
    for k in range(1, REQUESTS + 1):
        r = _request(k)
        yield (f"REQ-{k:03d}", f"EQ-{r['cfg']:03d}", f"ST-{r['store']}", f"2026-11-{10 + k % 10:02d}")


def _revision_rows():
    for k in range(1, REQUESTS + 1):
        yield from _revisions_of(k)


def _receipt_rows():
    for i in range(1, PARTS + 1):
        if _h("rc", i) % 3 == 0:
            pack = _spec(i)[4]
            for m, month in enumerate(MONTHS):
                if _h("rm", i, m) % 4 == 0:
                    yield (f"RCP-{i:05d}-{m + 1:02d}", f"SUP-{_h('rs', i, m) % 8 + 1}", _pn(i),
                           f"ST-{_h('rt', i, m) % 3 + 1}", f"{month}-{1 + _h('rd', i, m) % 27:02d}",
                           pack * (1 + _h("rq", i, m) % 3))


def _demand_rows():
    for i in range(1, PARTS + 1):
        for s in (1, 2, 3):
            if _h("d", i, s) % 3 == 0:
                for m, month in enumerate(MONTHS):
                    yield (f"DMD-{i:05d}-{s}-{m + 1:02d}", _pn(i), f"ST-{s}", month, _h("dq", i, s, m) % 9)


@functools.lru_cache(maxsize=None)
def _ix(asof=ASOF):
    lots, resv, subs = {}, {}, {}
    for _, st, pn, q, _d in _lots():
        lots[(st, pn)] = lots.get((st, pn), 0) + q
    for _, st, pn, q, _r in _reservations():
        resv[(st, pn)] = resv.get((st, pn), 0) + q
    for pn, alt, status, _r in _subs():
        if status == "approved":
            subs.setdefault(pn, set()).add(alt)
    exact = {}
    for i in range(1, BEARINGS + 1):
        _, shaft, seal, _, _ = _spec(i)
        if seal is not None:
            exact.setdefault((shaft, seal), []).append(_pn(i))
    quotes = {}
    for i in range(1, PARTS + 1):
        quotes[_pn(i)] = [(s, t, lead) for s, t, lead, exp in _quotes_of(i)
                          if "2026-01-01" <= asof <= ("2026-09-30" if exp else "2026-12-31")]
    return lots, resv, subs, exact, quotes


def _offer(pn, need, store, asof=ASOF):
    """Best valid offer for one part: (landed cents, quotekey, qty, leaddays, shortfall, onhand, available)."""
    lots, resv, _, _, quotes = _ix(asof)
    onhand = lots.get((store, pn), 0)
    avail = max(0, onhand - resv.get((store, pn), 0))
    short = max(0, need - avail)
    pack = _spec(int(pn[2:]))[4]
    qty = -(-short // pack) * pack
    best = None
    for s, tiers, lead in quotes[pn]:
        price = max((t for t in tiers if t[0] <= max(qty, 1)), key=lambda t: t[0])[1]
        cand = (qty * price + FREIGHT[s - 1], _qkey(int(pn[2:]), s), qty, lead)
        if best is None or cand[:2] < best[:2]:
            best = cand
    return None if best is None else best + (short, onhand, avail)


def _solve(rev, asof=ASOF):
    """Winner and the cheapest-list-price option on the same shaft, or None when blocked."""
    k, shaft, seal, need, store = rev
    if shaft is None or seal is None:
        return None
    _, _, subs, exact, quotes = _ix(asof)
    cands = set(exact.get((shaft, seal), ()))
    for p in list(cands):
        cands |= subs.get(p, set())
    offers = [(o[0], pn, o) for pn in sorted(cands) for o in [_offer(pn, need, store, asof)] if o]
    if not offers:
        return None
    win = min(offers, key=lambda x: (x[0], x[1]))
    lp = None
    for i in _shaft_groups().get(shaft, ()):
        for s, tiers, lead in quotes[_pn(i)]:
            key = (min(tiers)[1], _qkey(i, s))
            if lp is None or key < lp[0]:
                lp = (key, _pn(i))
    cheap = _offer(lp[1], need, store, asof) if lp else None
    return win[1], win[2], cheap


def _current(k):
    return list(_revisions_of(k))[-1]


def _decision():
    units = {"landed cost": "EUR", "order quantity": "units", "lead time": "days", "stock available": "units"}

    def project_asof(asof):
        rows = {"landed cost": [], "order quantity": [], "lead time": [], "stock available": []}
        for k in range(1, REQUESTS + 1):
            rev = _current(k)
            store = rev[4]
            res = _solve((k, rev[6], rev[7], rev[8], store), asof)
            if rev[7] is None:
                ev = ("Specification incomplete: the seal class is missing, so fit is unknown and no part is approved. "
                      "Enter the specification to continue.")
                vals = {m: (None, None, ev, rev[0]) for m in rows}
            elif res is None:
                ev = "No approved compatible part has a valid quote on the reporting date."
                vals = {m: (None, None, ev, rev[0]) for m in rows}
            else:
                pn, w, cheap = res
                ws = f"{pn} from {w[1]}"
                base = "Cheapest list-price quote on the same shaft, ignoring seal fit"
                common = (f"Need {rev[8]} at {store}; offer {ws}. Expired quotes and unknown fit are excluded; "
                          "quantity is rounded up to the pack size; no order is placed. ")
                vals = {
                    "landed cost": (None if cheap is None else cheap[0] / 100, w[0] / 100,
                                    common + base + ": baseline is its landed cost (goods plus freight)."
                                    if cheap else common, w[1]),
                    "order quantity": (float(w[4]), float(w[2]),
                                       common + "Baseline is the shortfall after reservations; scenario is pack-rounded.",
                                       w[1]),
                    "lead time": (None if cheap is None else float(cheap[3]), float(w[3]),
                                  common + "Supplier lead time in days from the chosen and the cheapest quote.", w[1]),
                    "stock available": (float(w[5]), float(w[6]),
                                        common + "On-hand versus net of reservations at the store.", w[1]),
                }
            for m, (b, s, ev, src) in vals.items():
                rows[m].append((store, f"REQ-{k:03d}", b, s, ev, src))
        asof_out = []
        for m in rows:
            for seg, ent, b, s, ev, src in sorted(rows[m], key=lambda r: (r[0], r[1])):
                asof_out.append((asof, seg, ent, m, units[m], b, s, ev, src))
        return asof_out

    out = project_asof(ASOF) + project_asof("2026-09-15")
    return [(i + 1,) + r for i, r in enumerate(out)]


def generate():
    sources = {
        "suppliers": _suppliers, "stores": lambda: ((f"ST-{s}", f"Store {s}") for s in (1, 2, 3)),
        "equipmentconfigs": _configs, "partspecifications": _parts, "equipmentrequirements": _requirements,
        "approvedsubstitutes": _subs, "stocklots": _lots, "reservations": _reservations,
        "supplierquotes": _quote_rows, "contracttiers": _tier_rows, "requestrevisions": _revision_rows,
        "requests": _request_rows,
        "receipts": _receipt_rows, "demands": _demand_rows,
    }
    out = {P + k: (SCHEMAS[k], _Lazy(f)) for k, f in sources.items()}
    out[P + "decision"] = (SCHEMAS["decision"], _Lazy(_decision))
    return out
