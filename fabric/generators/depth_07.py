"""D43 depth snapshot for experience 07, ML Model Fleet Manager (all data is synthetic).

Standard library only. No files, clock, randomness or network: every value is a pure
function of its keys, so repeated calls return identical rows. Large tables are lazy.
Reveal: fleet error worsens because traffic shifts to harder grades while each grade's
error stays flat; the challenger looks worse overall yet is better within every grade.
"""
import datetime as dt
import math
import zlib

P = ""  # table keys are unprefixed; scripts/depth_seed.py adds depth_v1_ to physical tables
START = dt.date(2026, 9, 2)
DAYS = 90
EARLY_END = 45
CHALLENGER_START = 31
CUTOFF = 7
LAGS = (3, 7, 14)
GRADES = ("A", "B", "C")
MODELS = 15
SLOTS = 2
SITES = ("North Hub", "Harbour Hub", "Valley Hub", "Ridge Hub", "Lake Hub", "Mill Hub", "Dune Hub", "Orchard Hub")
# task, decision metric, unit, base error per grade, error value scale (1 = count, 1000 = milli-units)
TASKS = (
    ("return risk", "error rate", "ratio", (0.04, 0.09, 0.20), 1),
    ("demand forecast", "mean absolute error", "units", (0.8, 1.8, 4.0), 1000),
    ("delivery estimate", "mean absolute error", "minutes", (3.0, 7.0, 15.0), 1000),
)
NAMES = (
    ("Store pickup return risk", "Parcel locker return risk", "Home delivery return risk", "Gift order return risk",
     "Bundle return risk"),
    ("Linen demand forecast", "Snack demand forecast", "Garden demand forecast", "Stationery demand forecast",
     "Kitchen demand forecast"),
    ("Courier delivery estimate", "Locker delivery estimate", "Van delivery estimate", "Bike delivery estimate",
     "Depot delivery estimate"),
)
FEATURES = ("order_value", "distance_band", "item_count")
BINS = 6
MISSING_REF = (3, 8, 12)   # challenger versions with no reference profile
DRIFTERS = (0, 1, 4, 6, 9, 11, 13)
ALLOC = {
    ("champion", "early"): (6000, 3000, 1000),
    ("champion", "late"): (3000, 3000, 4000),
    ("challenger", "early"): (1500, 2500, 6000),
    ("challenger", "late"): (1500, 2500, 6000),
}
LAGFRAC = {3: 0.55, 7: 0.80, 14: 0.96}
LAGBIAS = {3: 0.85, 7: 0.95, 14: 1.0}
BASE_SHAPE = ((1500, 2500, 2500, 1800, 1000, 700), (800, 1700, 2500, 2500, 1500, 1000),
              (2200, 2600, 2000, 1500, 1000, 700))
SCHEMAS = {
    "models": "modelkey string,modelname string,task string,errorunit string,ownerteam string",
    "modelversions": "versionkey string,modelkey string,versionlabel string,stage string,releaseday string",
    "sites": "sitekey string,sitename string",
    "deployments": "deploymentkey string,versionkey string,modelkey string,sitekey string,role string",
    "deploymentintervals": "intervalkey string,deploymentkey string,startday string,endday string",
    "trafficallocations": "allocationkey string,deploymentkey string,phase string,grade string,sharebp long",
    "predictionbatches": "batchkey string,deploymentkey string,day string,grade string,requests long,failed long,"
                         "predictions long,p50ms long,p95ms long,p99ms long",
    "labelarrivals": "arrivalkey string,batchkey string,lagdays long,labelled long,errorvalue long",
    "referenceprofiles": "profilekey string,versionkey string,feature string,bin long,sharebp long",
    "featurehistograms": "histogramkey string,deploymentkey string,weekidx long,feature string,bin long,count long",
    "runtimefailures": "failurekey string,batchkey string,kind string,failedcount long",
    "incidents": "incidentkey string,deploymentkey string,openedday string,closedday string,severity string,"
                 "summary string",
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


def _j(*parts):
    """Deterministic jitter in [-1, 1]."""
    return (_h(*parts) % 2001 - 1000) / 1000


def _day(d):
    return (START + dt.timedelta(days=d - 1)).isoformat()


def _depkey(m, slot, role):
    return f"DEP-{m * 4 + slot * 2 + role + 1:03d}"


def _modelkey(m):
    return f"MDL-{m + 1:02d}"


def _task(m):
    return TASKS[m % 3]


def _versionkey(m, v):
    return f"VER-{m + 1:02d}-{v}"


def _mfac(m):
    return 0.85 + 0.03 * (m % 11)


def _sites(m):
    return (m % 8, (m + 3) % 8)


def _start(role):
    return 1 if role == 0 else CHALLENGER_START


def _incidents():
    return [(k, k % MODELS, k % 2, 12 + 6 * k, 14 + 6 * k) for k in range(12)]


def _spike(m, slot, role, d):
    return role == 0 and any(i[1] == m and i[2] == slot and i[3] <= d <= i[4] for i in _incidents())


def _batches():
    for m in range(MODELS):
        for slot in range(SLOTS):
            for role in (0, 1):
                dep = _depkey(m, slot, role)
                shares_by_phase = {p: ALLOC[("challenger" if role else "champion", p)] for p in ("early", "late")}
                for d in range(_start(role), DAYS + 1):
                    shares = shares_by_phase["early" if d <= EARLY_END else "late"]
                    vol = 300 + _h(m, slot, d) % 200
                    if role:
                        vol = vol * 6 // 10
                    for gi, g in enumerate(GRADES):
                        req = max(10, vol * shares[gi] // 10000)
                        fbp = 100 + _h(dep, d, g) % 100
                        if _spike(m, slot, role, d):
                            fbp *= 5
                        yield m, slot, role, d, gi, dep, req, req * fbp // 10000


def _batchkey(dep, d, g):
    return f"BAT-{dep[4:]}-{d:02d}-{g}"


def _labels(m, role, d, gi, key, pred):
    """[(lag, labelled, errorvalue)] for lags that have arrived by the last day."""
    task = _task(m)
    out, prev = [], (0, 0)
    for lag in LAGS:
        if d + lag > DAYS:
            break
        lab = max(prev[0], int(pred * (LAGFRAC[lag] + 0.02 * _j(key, lag))))
        rate = task[3][gi] * _mfac(m) * (0.92 if role else 1.0) * LAGBIAS[lag] * (1 + 0.03 * _j(key, "e", lag))
        ev = max(prev[1], int(lab * rate * task[4] + (_h(key, "d", lag) % 1000) / 1000))
        if task[4] == 1:
            ev = min(ev, lab)
        out.append((lag, lab, ev))
        prev = (lab, ev)
    return out


def _models():
    for m in range(MODELS):
        t = _task(m)
        yield (_modelkey(m), NAMES[m % 3][m // 3], t[0], t[2], f"Team {chr(65 + m % 5)}")


def _versions():
    for m in range(MODELS):
        for v, stage in ((1, "retired"), (2, "champion"), (3, "challenger")):
            yield (_versionkey(m, v), _modelkey(m), f"v{v}", stage, _day(25) if v == 3 else _day(1 + (v - 1) * 12))


def _deployments():
    for m in range(MODELS):
        for slot, s in enumerate(_sites(m)):
            for role in (0, 1):
                yield (_depkey(m, slot, role), _versionkey(m, 3 if role else 2), _modelkey(m), f"SITE-{s + 1}",
                       "challenger" if role else "champion")


def _intervals():
    for m in range(MODELS):
        for slot in range(SLOTS):
            for role in (0, 1):
                dep = _depkey(m, slot, role)
                yield (f"INT-{dep[4:]}", dep, _day(_start(role)), None)


def _allocs():
    for m in range(MODELS):
        for slot in range(SLOTS):
            for role in (0, 1):
                dep = _depkey(m, slot, role)
                for phase in ("early", "late"):
                    for gi, g in enumerate(GRADES):
                        yield (f"ALC-{dep[4:]}-{phase}-{g}", dep, phase, g,
                               ALLOC[("challenger" if role else "champion", phase)][gi])


def _prediction_rows():
    for m, slot, role, d, gi, dep, req, failed in _batches():
        k = _batchkey(dep, d, GRADES[gi])
        p50 = 40 + _h(k, "l") % 30 + gi * 8
        p95 = p50 * 3 + _h(k, "m") % 20
        yield (k, dep, _day(d), GRADES[gi], req, failed, req - failed, p50, p95, p95 + p95 // 2 + 1 + _h(k, "n") % 15)


def _label_rows():
    for m, slot, role, d, gi, dep, req, failed in _batches():
        k = _batchkey(dep, d, GRADES[gi])
        for lag, lab, ev in _labels(m, role, d, gi, k, req - failed):
            yield (f"LBL-{k[4:]}-{lag}", k, lag, lab, ev)


def _failure_rows():
    for m, slot, role, d, gi, dep, req, failed in _batches():
        if failed:
            k = _batchkey(dep, d, GRADES[gi])
            a, b = failed // 2, failed // 3
            for kind, n in (("timeout", a), ("out_of_memory", b), ("schema_mismatch", failed - a - b)):
                if n:
                    yield (f"FAL-{k[4:]}-{kind}", k, kind, n)


def _shares(m, version, f):
    base = list(BASE_SHAPE[f])
    s = 10 * (_h(m, version, f) % 8)
    base[0] += s
    base[-1] -= s
    return base


def _observed(m, role, slot, week, f):
    """Sampled counts (1000 rows) per bin for one deployment, week and feature."""
    shares = _shares(m, 3 if role else 2, f)
    if role and m in DRIFTERS and week >= 8:
        s = 250 * (week - 7)
        shares[2] -= s
        shares[-1] += s
    n = 10 * (_h(m, slot, role, week, f) % 5)
    shares[1] += n
    shares[3] -= n
    return [x // 10 for x in shares]


def _ref_rows():
    for m in range(MODELS):
        for v in (1, 2, 3):
            if v == 3 and m in MISSING_REF:
                continue
            for fi, f in enumerate(FEATURES):
                for b, s in enumerate(_shares(m, v, fi)):
                    yield (f"REF-{m + 1:02d}-{v}-{f}-{b}", _versionkey(m, v), f, b, s)


def _hist_rows():
    for m in range(MODELS):
        for slot in range(SLOTS):
            for role in (0, 1):
                dep = _depkey(m, slot, role)
                for w in range(5 if role else 1, 14):
                    for fi, f in enumerate(FEATURES):
                        for b, c in enumerate(_observed(m, role, slot, w, fi)):
                            yield (f"HST-{dep[4:]}-{w:02d}-{f}-{b}", dep, w, f, b, c)


def _incident_rows():
    for k, m, slot, o, c in _incidents():
        yield (f"INC-{k + 1:03d}", _depkey(m, slot, 0), _day(o), _day(c), "high" if k % 3 == 0 else "medium",
               "Request failures rose after a gateway change; traffic held on the champion")


def _agg(lag, lo, hi):
    out = {}
    for m, slot, role, d, gi, dep, req, failed in _batches():
        if lo <= d <= hi and d + lag <= DAYS:
            for lg, lab, ev in _labels(m, role, d, gi, _batchkey(dep, d, GRADES[gi]), req - failed):
                if lg == lag:
                    c = out.setdefault((m, role, gi), [0, 0])
                    c[0] += lab
                    c[1] += ev
    return out


def _psi(m, weeks):
    """Mean PSI over the features for the first-site challenger; None without a reference profile."""
    if m in MISSING_REF:
        return None
    vals = []
    for fi in range(len(FEATURES)):
        obs = [0] * BINS
        for w in weeks:
            for b, c in enumerate(_observed(m, 1, 0, w, fi)):
                obs[b] += c
        tot = sum(obs)
        s = 0.0
        for b, ref in enumerate(_shares(m, 3, fi)):
            o, e = max(obs[b] / tot, 1e-4), max(ref / 10000, 1e-4)
            s += (o - e) * math.log(o / e)
        vals.append(s)
    return sum(vals) / len(vals)


def _decision():
    late = _agg(CUTOFF, EARLY_END + 1, DAYS - CUTOFF)
    l14, l3 = _agg(14, 46, 76), _agg(3, 46, 76)
    rows = []
    period = "days 46-83"
    order = sorted(range(MODELS), key=lambda m: (m % 3, m))

    def rate(cell, m):
        return cell[1] / cell[0] / _task(m)[4]

    def tot(cells, m, role):
        return [sum(cells[(m, role, g)][i] for g in range(3)) for i in (0, 1)]

    def add(per, seg, m, base, scen, ev, role=1):
        t = _task(m)
        rows.append((per, seg, NAMES[m % 3][m // 3], t[1], t[2], base, scen, ev, _depkey(m, 0, role)))

    for m in order:
        add(period, "all grades", m, rate(tot(late, m, 0), m), rate(tot(late, m, 1), m),
            "Weighted over all grades with a 7-day label cutoff. The challenger carries a harder grade mix "
            "(more grade C), so it looks worse here. Pending labels are excluded; failed requests are never scored.")
    for gi, g in enumerate(GRADES):
        for m in order:
            add(period, f"grade {g}", m, rate(late[(m, 0, gi)], m), rate(late[(m, 1, gi)], m),
                f"Like for like within grade {g} (same site pair, 7-day label cutoff). Matching by grade removes "
                "the traffic-mix effect; champion is the baseline, challenger the scenario.")
    for m in order:
        total = [late[(m, 0, g)][0] + late[(m, 1, g)][0] for g in range(3)]
        errs = sum(late[(m, r, g)][1] for r in (0, 1) for g in range(3))
        lab = sum(total)
        exp = sum(total[g] * late[(m, 0, g)][1] / late[(m, 0, g)][0] for g in range(3)) / lab
        sc = _task(m)[4]
        add(period, "all grades, rollback", m, errs / lab / sc, exp / sc,
            "Rehearsal only, nothing is changed in production. Baseline is today's blended traffic; scenario "
            "applies champion per-grade rates to the same traffic. Rolling back gives up the challenger's "
            "like-for-like gain.", 0)
    for m in order:
        add("days 46-76", "all grades, 3-day vs 14-day labels", m, rate(tot(l14, m, 0), m), rate(tot(l3, m, 0), m),
            "Champion error with labels matured to 14 days (baseline) versus the 3-day cutoff (scenario). "
            "Early labels arrive for easier cases, so a short cutoff flatters the model.", 0)
    for m in order:
        b, s = _psi(m, (5, 6, 7, 8)), _psi(m, (10, 11, 12, 13))
        ev = ("Mean population stability index over three features, challenger on its first site, against the "
              "version reference profile. Weeks 5-8 versus 10-13; sampled 1000 rows per feature per week.")
        if b is None:
            ev = "No reference profile exists for this challenger version, so drift cannot be scored."
        rows.append(("weeks 5-8 vs 10-13", "challenger", NAMES[m % 3][m // 3], "feature drift", "psi", b, s, ev,
                     _depkey(m, 0, 1)))
    return [(i + 1,) + r for i, r in enumerate(rows)]


def generate():
    sources = {
        "models": _models, "modelversions": _versions, "deployments": _deployments,
        "deploymentintervals": _intervals, "trafficallocations": _allocs, "predictionbatches": _prediction_rows,
        "labelarrivals": _label_rows, "referenceprofiles": _ref_rows, "featurehistograms": _hist_rows,
        "runtimefailures": _failure_rows, "incidents": _incident_rows,
        "sites": lambda: ((f"SITE-{i + 1}", n) for i, n in enumerate(SITES)),
    }
    out = {P + k: (SCHEMAS[k], _Lazy(f)) for k, f in sources.items()}
    out[P + "decision"] = (SCHEMAS["decision"], _Lazy(_decision))
    return out
