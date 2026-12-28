"""
Experience 03 | Root Cause Investigator: expanded synthetic snapshot (D43).

Standalone, deterministic, standard library only. generate() returns
{table: (spark_ddl, rows)}. 90 days, four lines, 80 assets, 1,080 production
runs, 120 stop incidents and about 60,000 events. Every varying value
comes from an integer hash of fixed keys, so reruns are identical.

Story: a bearing seizure recurs on one asset. Temperature spikes before each
stop, but also in four healthy runs. Vibration only rises before the stops.
Stops overlap on a line (count once), some inspections become known late,
and one case is still open. Correlation never becomes "confirmed" without an
explicit assessment row.

Money is stored as integer minor units and converted to EUR once, in the
decision projection.
"""
from datetime import datetime, timedelta
from functools import lru_cache

_M = (1 << 64) - 1
_BASE = datetime(2026, 9, 1)
_LINES = 4
_RUNS = _LINES * 90 * 3
_RUN_MIN = 480
_READS = 27  # readings per signal per run, every 18 minutes
_BEARING_ASSET = "a-028"
_OTHER_CAUSES = ("jam", "sensor_fault", "changeover_fault", "material_starve", "guard_open", "software_reset")
_HYPOTHESES = ("H1 drive overheating", "H2 bearing wear", "H3 bad material lot")
_PERIOD = "2026-09-01/2026-11-29"
_PREFIX = ""  # keys are unprefixed; scripts/depth_seed.py prepare() adds depth_v1_
_DECISION = ("ordinal long,period string,segment string,entity string,metric string,"
             "unit string,baseline double,scenario double,evidence string,sourcekey string")


def _mix(x):
    x = (x + 0x9E3779B97F4A7C15) & _M
    x = ((x ^ (x >> 30)) * 0xBF58476D1CE4E5B9) & _M
    x = ((x ^ (x >> 27)) * 0x94D049BB133111EB) & _M
    return x ^ (x >> 31)


def _h(*keys):
    h = 0x03D43
    for k in keys:
        h = _mix(h ^ k)
    return h


class _Rows:
    """Re-iterable lazy table: rows are rebuilt on each pass, never stored."""

    def __init__(self, make, count=None):
        self._make = make
        self._count = count

    def __iter__(self):
        return iter(self._make())

    def __len__(self):
        if self._count is None:
            self._count = sum(1 for _ in self._make())
        return self._count


def _ts(sec):
    return (_BASE + timedelta(seconds=sec)).strftime("%Y-%m-%dT%H:%M:%SZ")


def _secs(text):
    return int((datetime.strptime(text, "%Y-%m-%dT%H:%M:%SZ") - _BASE).total_seconds())


def _run_start(n):
    return (n // 12) * 86400 + (n % 3) * 8 * 3600


@lru_cache(maxsize=None)
def _bearing_runs():
    return tuple(((3 + 7 * k) * _LINES + 1) * 3 + 1 for k in range(12))


@lru_cache(maxsize=None)
def _decoy_runs():
    return tuple(((6 + 14 * j) * _LINES + 1) * 3 + 1 for j in range(4))


def _kind(n):
    if n in _bearing_runs():
        return "bearing"
    if n in _decoy_runs():
        return "decoy"
    return "normal"


def _asset_id(i):
    return "a-%03d" % (i + 1)


def _run_asset(n):
    if _kind(n) != "normal":
        return _BEARING_ASSET
    return _asset_id(((n // 3) % _LINES) * 20 + _h(n, 1) % 20)


def _run_id(n):
    return "run-%04d" % (n + 1)


@lru_cache(maxsize=None)
def _stops():
    """120 incidents as tuples in stop id order."""
    used = set(_bearing_runs()) | set(_decoy_runs())
    spec = []
    for i, n in enumerate(_bearing_runs()):
        spec.append((i, n, _BEARING_ASSET, _run_start(n) + 140 * 60, (35 + _h(i) % 20) * 60, "bearing_seizure"))
    for i in range(12, 112):
        n = (i * 37 + 11) % _RUNS
        while n in used:
            n = (n + 1) % _RUNS
        used.add(n)
        asset = _asset_id(((n // 3) % _LINES) * 20 + _h(i, 2) % 20)
        start = _run_start(n) + (30 + _h(i, 3) % 300) * 60
        spec.append((i, n, asset, start, (10 + _h(i, 4) % 80) * 60, _OTHER_CAUSES[_h(i, 5) % 6]))
    for j in range(8):  # cascade trips start inside the stop that caused them
        base = spec[12 + j]
        line = (base[1] // 3) % _LINES
        idx = (int(base[2][2:]) - 1 - line * 20 + 1) % 20
        spec.append((112 + j, base[1], _asset_id(line * 20 + idx), base[3] + 5 * 60, 30 * 60, "cascade_trip"))
    out = []
    for i, n, asset, start, dur, cause in spec:
        line = (n // 3) % _LINES
        minutes = dur // 60
        out.append((
            "stop-%03d" % (i + 1), "tkt-%04d" % (7000 + i * 3), "line-%d" % (line + 1), asset,
            _run_id(n), start, start + dur, minutes, cause,
            "open" if i == 10 else "closed", start + dur + 86400,
            minutes * (1200 + 100 * line)))
    return tuple(out)


def _asset_rows():
    kinds = ("Conveyor", "Pump", "Press", "Mixer", "Sealer")
    return [(_asset_id(i), "line-%d" % (i // 20 + 1), "%s %d" % (kinds[i % 5], i + 1),
             kinds[i % 5].lower(), 1 + _h(i, 6) % 3) for i in range(80)]


def _lot_rows():
    return [("lot-%04d" % (g + 1), "MAT-%s" % "ABCDE"[_h(g, 7) % 5],
             "Supplier %d" % (1 + _h(g, 8) % 5), _ts(_run_start(g * 4) - 6 * 3600))
            for g in range(_RUNS // 4)]


def _run_rows():
    rows = []
    for n in range(_RUNS):
        s = _run_start(n)
        rows.append((_run_id(n), "line-%d" % ((n // 3) % _LINES + 1), "P-%d" % (1 + _h((n // 3) % _LINES, n // 12) % 5),
                     "lot-%04d" % (n // 4 + 1), _run_asset(n), _ts(s), _ts(s + _RUN_MIN * 60), _RUN_MIN))
    return rows


def _signal(n, sig, k):
    kind = _kind(n)
    h = _h(n, sig, k)
    spike = kind != "normal" and k in (6, 7)
    stopped = kind == "bearing" and k >= 8
    if sig == 0:
        v = 55.0 if stopped else 70.0 + ((h % 41) - 20) / 10.0 + (18.0 if spike else 0.0)
    else:
        v = 0.0 if stopped else 2.0 + ((h % 31) - 15) / 50.0 + (4.5 if spike and kind == "bearing" else 0.0)
    return round(v, 3), h


def _signal_rows():
    seq = 0
    for n in range(_RUNS):
        start = _run_start(n)
        run, asset = _run_id(n), _run_asset(n)
        for sig, name in enumerate(("temperature", "vibration")):
            for k in range(_READS):
                seq += 1
                v, h = _signal(n, sig, k)
                at = start + k * 18 * 60
                late = 21600 if h % 97 == 0 else 60
                yield ("rd-%06d" % seq, run, asset, name, k * 18, _ts(at), _ts(at + late), float(v))


def _alarm_rows():
    raw = []
    for n in range(_RUNS):
        s, kind = _run_start(n), _kind(n)
        if (n * 7) % 10 != 0:
            raw.append((s + (20 + _h(n, 9) % 400) * 60, 0, _run_id(n), _run_asset(n), "COMMS_RETRY", 1))
        if kind != "normal":
            raw.append((s + 108 * 60, 1, _run_id(n), _BEARING_ASSET, "TEMP_HIGH", 3))
        if kind == "bearing":
            raw.append((s + 126 * 60, 2, _run_id(n), _BEARING_ASSET, "VIB_HIGH", 3))
    for st in _stops():
        raw.append((st[5], 3, st[4], st[3], "STOP_TRIP", 4))
    raw.sort()
    return [("al-%05d" % (i + 1), r[2], r[3], r[4], r[5], _ts(r[0]), _ts(r[0] + 30))
            for i, r in enumerate(raw)]


def _stop_rows():
    return [(s[0], s[1], s[2], s[3], s[4], _ts(s[5]), _ts(s[6]), s[7], s[8], s[9], _ts(s[10]), s[11])
            for s in _stops()]


def _inspection_rows():
    rows = []
    for i, s in enumerate(_stops()):
        if s[9] == "open":
            continue  # the unresolved case has not been inspected
        inspected = s[6] + 2 * 3600
        known = s[10] + 3 * 86400 if i % 8 == 3 else inspected + 1800
        finding = ("bearing wear visible" if s[8] == "bearing_seizure"
                   else ("no defect found", "loose guard", "dirty sensor")[_h(i, 10) % 3])
        rows.append(("insp-%03d" % (i + 1), s[0], s[3], _ts(inspected), _ts(known), finding))
    return rows


def _evidence_rows():
    rows = []
    decoys = _decoy_runs()
    for i, n in enumerate(_bearing_runs()):
        st = _stops()[i]
        s = _run_start(n)
        confirmed = i < 8
        base = "ev-%02d-" % (i + 1)
        rows.append((base + "1", st[0], _HYPOTHESES[0], "supports", "signal", _run_id(n),
                     _ts(s + 108 * 60), _ts(s + 109 * 60), "unassessed", None))
        # the matching healthy run is only compared after the cutoff
        rows.append((base + "2", st[0], _HYPOTHESES[0], "contradicts", "run_comparison",
                     _run_id(decoys[i % 4]), _ts(st[6]), _ts(st[10] + 3 * 86400), "unassessed", None))
        rows.append((base + "3", st[0], _HYPOTHESES[1], "supports", "signal", _run_id(n),
                     _ts(s + 108 * 60), _ts(s + 109 * 60),
                     "confirmed" if confirmed else "unassessed",
                     "reliability engineer" if confirmed else None))
        rows.append((base + "4", st[0], _HYPOTHESES[2], "contradicts", "lot_certificate", _run_id(n),
                     _ts(s), _ts(s + 3600), "unassessed", None))
    return rows


def _decision(stops, signals, inspections, ev):
    """Derive the bounded projection from the linked tables."""
    rows = []

    def add(period, segment, entity, metric, unit, base, scen, evidence, table, key):
        rows.append((period, segment, entity, metric, unit, base, scen, evidence, "%s%s:%s" % (_PREFIX, table, key)))

    # Signal separation: the second signal answers the temperature spike.
    bearing = sorted({s[4] for s in stops if s[8] == "bearing_seizure"})
    stopped = {s[4] for s in stops}
    peak, first = {}, {}
    for r in signals:
        if r[2] == _BEARING_ASSET:
            k = (r[1], r[3])
            first.setdefault(k, r[0])
            peak[k] = max(peak.get(k, -1e9), r[7])
    hot = sorted(run for (run, sig), v in peak.items() if sig == "temperature" and v > 85 and run not in stopped)
    for sig, metric, unit in (("vibration", "Peak vibration before stop", "mm/s"),
                              ("temperature", "Peak temperature before stop", "degC")):
        add(_PERIOD, "Bearing seizure runs vs healthy runs with a temperature spike",
            "line-2 / %s" % _BEARING_ASSET, metric, unit,
            sum(peak[(r, sig)] for r in hot) / len(hot), sum(peak[(r, sig)] for r in bearing) / len(bearing),
            "Baseline: mean peak of %d healthy runs that also spiked in temperature. Scenario: mean peak of "
            "%d runs that ended in a bearing seizure. Temperature does not separate the groups; vibration "
            "does. Correlation only, no cause is confirmed here." % (len(hot), len(bearing)),
            "signal_reading", first[(bearing[0], sig)])

    # Downtime counted once per line versus once per ticket.
    groups = {}
    for s in stops:
        groups.setdefault((s[2], s[5][:7]), []).append(s)
    for (line, month), sel in sorted(groups.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        union, end = 0, None
        for a, b in sorted((_secs(s[5]), _secs(s[6])) for s in sel):
            if end is None or a > end:
                union += b - a
                end = b
            elif b > end:
                union += b - end
                end = b
        naive = sum(s[7] for s in sel) * 60
        add(month, "All causes", line, "Downtime minutes", "minutes", union / 60.0, naive / 60.0,
            "Baseline counts overlapping tickets once per line. Scenario adds every ticket separately "
            "(%d tickets, %d minutes double counted)." % (len(sel), (naive - union) // 60),
            "stop_interval", sel[0][0])

    # Money: integer minor units converted to EUR once.
    by_line = sorted({s[2] for s in stops})
    for line in by_line:
        sel = [s for s in stops if s[2] == line]
        add(_PERIOD, "All causes", line, "Stop cost", "EUR",
            sum(s[11] for s in sel if s[9] == "closed") / 100.0, sum(s[11] for s in sel) / 100.0,
            "Baseline: closed cases only. Scenario adds open cases. Synthetic cost per stop minute, "
            "integer cents converted once.", "stop_interval", sel[0][0])

    # Late inspections are absent at the original cutoff.
    cutoff = {s[0]: s[10] for s in stops}
    line_of = {s[0]: s[2] for s in stops}
    for line in by_line:
        mine = [r for r in inspections if line_of[r[1]] == line]
        known = [r for r in mine if _secs(r[4]) <= _secs(cutoff[r[1]])]
        add(_PERIOD, "All causes", line, "Inspections available", "inspections", float(len(known)), float(len(mine)),
            "Baseline: inspections known at each stop's original cutoff. Scenario: known now, including "
            "%d late inspections." % (len(mine) - len(known)), "inspection", mine[0][0])

    # Evidence by hypothesis, as known at the cutoff and now.
    for metric, direction in (("Contradicting evidence known", "contradicts"), ("Supporting evidence known", "supports")):
        for h in _HYPOTHESES:
            mine = [e for e in ev if e[2] == h and e[3] == direction]
            if mine:
                known = [e for e in mine if _secs(e[7]) <= _secs(cutoff[e[1]])]
                add(_PERIOD, "Bearing seizure cases", h, metric, "evidence items", float(len(known)), float(len(mine)),
                    "Baseline: items first known by the original cutoff. Scenario: items known now. Items are "
                    "correlations until an explicit assessment says otherwise.", "hypothesis_evidence", mine[0][0])
    for h in _HYPOTHESES:
        mine = [e for e in ev if e[2] == h]
        add(_PERIOD, "Bearing seizure cases", h, "Explicitly assessed as confirmed", "evidence items", 0.0,
            float(sum(1 for e in mine if e[8] == "confirmed")),
            "Baseline is zero: signal correlation alone confirms nothing. Scenario counts rows an engineer "
            "explicitly assessed as confirmed.", "hypothesis_evidence", mine[0][0])
    return [(i + 1,) + r for i, r in enumerate(rows)]


def generate():
    stops = _stop_rows()
    inspections = _inspection_rows()
    evidence = _evidence_rows()
    signals = _Rows(_signal_rows, _RUNS * 2 * _READS)
    return {
        _PREFIX + "asset": ("asset_id string,line_id string,asset_name string,asset_type string,criticality long",
                            _asset_rows()),
        _PREFIX + "production_run": (
            "run_id string,line_id string,product_code string,lot_id string,monitored_asset_id string,"
            "start_ts string,end_ts string,planned_minutes long", _run_rows()),
        _PREFIX + "material_lot": ("lot_id string,material_code string,supplier string,received_ts string",
                                   _lot_rows()),
        _PREFIX + "signal_reading": (
            "reading_id string,run_id string,asset_id string,signal_name string,minute_offset long,"
            "event_ts string,first_known_ts string,value double", signals),
        _PREFIX + "alarm": (
            "alarm_id string,run_id string,asset_id string,alarm_code string,severity long,"
            "raised_ts string,first_known_ts string", _alarm_rows()),
        _PREFIX + "stop_interval": (
            "stop_id string,ticket_id string,line_id string,asset_id string,run_id string,start_ts string,"
            "end_ts string,minutes long,cause_code string,case_status string,original_cutoff_ts string,"
            "cost_minor long", stops),
        _PREFIX + "inspection": (
            "inspection_id string,stop_id string,asset_id string,inspected_ts string,first_known_ts string,"
            "finding string", inspections),
        _PREFIX + "hypothesis_evidence": (
            "evidence_id string,stop_id string,hypothesis string,direction string,source_type string,"
            "source_ref string,event_ts string,first_known_ts string,assessment string,assessed_by string",
            evidence),
        _PREFIX + "decision": (_DECISION, _decision(stops, signals, inspections, evidence)),
    }
