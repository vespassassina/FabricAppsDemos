"""
Experience 04 | Plant Live: expanded synthetic snapshot (D43).

Standalone, deterministic, standard library only. generate() returns
{table: (spark_ddl, rows)}.

Six lines, three eight-hour shifts a day and 28 days of shift history
(2026-11-23T06:00Z to 2026-12-21T06:00Z), plus a seven-day REPLAY of the
last days at ten-second intervals. The replay is stored synthetic history.
It is never live telemetry: the manifest says so, every replay table carries
"replay" in its name, and the separate live test events never share keys
with replay rows.

Reveal (shift B on 2026-12-20): line-c is stopped (the counter is flat at a
real value, zero output), while line-d lost telemetry after two hours (the
counter is missing, so its units are unknown, not zero). Different follow-ups.

Each shift has 30 minutes of scheduled break that leave planned time.
Changeover and stops stay inside planned time and count as losses.
OEE is always recomputed from summed components, never from averaged percents.
"""
from datetime import datetime, timedelta
from functools import lru_cache

_M = (1 << 64) - 1
_BASE = datetime(2026, 11, 23, 6)
_LINES = 6
_DAYS = 28
_SHIFTS = _DAYS * 3
_REPLAY_FIRST = 21 * 3  # first replay shift number (last seven days)
_TICKS = 2880  # ten-second ticks per shift
_BREAK = 30
_PLANNED = 480 - _BREAK
_TARGET_DAY, _TARGET_S = 27, 1  # 2026-12-20 shift B
_PREFIX = ""  # keys are unprefixed; scripts/depth_seed.py prepare() adds depth_v1_
_DECISION = ("ordinal long,period string,segment string,entity string,metric string,"
             "unit string,baseline double,scenario double,evidence string,sourcekey string")
_NOTE = " Telemetry comes from a stored replay, not live."


def _mix(x):
    x = (x + 0x9E3779B97F4A7C15) & _M
    x = ((x ^ (x >> 30)) * 0xBF58476D1CE4E5B9) & _M
    x = ((x ^ (x >> 27)) * 0x94D049BB133111EB) & _M
    return x ^ (x >> 31)


def _h(*keys):
    h = 0x04D43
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


def _fmt(n, minute, sec=0):
    t = _BASE + timedelta(seconds=n * 28800 + minute * 60 + sec)
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def _line(li):
    return "line-%s" % "abcdef"[li]


def _sid(li, n):
    d = _BASE + timedelta(hours=n * 8)
    return "sh-%s-%s-%s" % ("abcdef"[li], d.strftime("%Y-%m-%d"), "ABC"[n % 3])


def _product(li, n):
    return _h(li, n // 2) % 3


@lru_cache(maxsize=None)
def _shift(li, n):
    """Everything about one line-shift, derived from fixed keys."""
    p = _product(li, n)
    prev = _product(li, n - 1) if n else p
    change = 15 + _h(li, n, 1) % 21 if p != prev else 0
    events = []
    if _h(li, n, 2) % 100 < 45:
        events.append((40 + _h(li, n, 3) % 30, 5 + _h(li, n, 4) % 25,
                       ("breakdown", "material_wait", "minor_stop")[_h(li, n, 5) % 3]))
    if _h(li, n, 6) % 100 < 35:
        events.append((300 + _h(li, n, 7) % 60, 5 + _h(li, n, 8) % 30,
                       ("breakdown", "material_wait", "minor_stop")[_h(li, n, 9) % 3]))
    target = n == _TARGET_DAY * 3 + _TARGET_S
    lost_from = None
    if target and li == 2:  # line-c: stopped for most of the shift
        events = [(60, 170, "breakdown"), (270, 150, "breakdown")]
    if target and li == 3:  # line-d: telemetry lost after two hours
        lost_from = 120
    ops = [1] * 480
    for m in range(0, change):
        ops[m] = 0
    for m in range(240, 240 + _BREAK):
        ops[m] = 0
    for start, dur, _ in events:
        for m in range(start, start + dur):
            ops[m] = 0
    stop_min = sum(d for _, d, _ in events)
    op_min = sum(ops)
    ideal_ds = 120 + 15 * li + 20 * p
    perf = 820 + _h(li, n, 10) % 161
    rej_pm = 5 + _h(li, n, 11) % 41
    total = op_min * 60 * 10 * perf // (ideal_ds * 1000)
    rej = total * rej_pm // 1000
    return {"p": p, "change": change, "events": events, "ops": tuple(ops), "stop": stop_min,
            "op": op_min, "ideal_ds": ideal_ds, "perf": perf, "total": total, "rej": rej,
            "lost_from": lost_from, "target": target}


def _calendar_rows():
    rows = []
    for n in range(_SHIFTS):
        for li in range(_LINES):
            rows.append((_sid(li, n), _line(li), _fmt(n, 0)[:10], "ABC"[n % 3], _fmt(n, 0), _fmt(n + 1, 0), _BREAK))
    return rows


def _ideal_rows():
    return [("ic-%s-%d" % ("abcdef"[li], p + 1), _line(li), "prod-%d" % (p + 1), (120 + 15 * li + 20 * p) / 10.0)
            for li in range(_LINES) for p in range(3)]


def _run_rows():
    return [("run-" + _sid(li, n)[3:], _sid(li, n), _line(li), "prod-%d" % (_shift(li, n)["p"] + 1),
             _fmt(n, 0), _fmt(n + 1, 0), _shift(li, n)["change"])
            for n in range(_SHIFTS) for li in range(_LINES)]


def _downtime_rows():
    rows = []
    for n in range(_SHIFTS):
        for li in range(_LINES):
            s = _shift(li, n)
            if s["lost_from"] is not None:
                continue  # operator reasons for a lost-telemetry shift are unknown
            for i, (start, dur, reason) in enumerate(s["events"]):
                rows.append(("dt-%s-%d" % (_sid(li, n)[3:], i + 1), _sid(li, n), _line(li),
                             _fmt(n, start), dur, reason, "availability"))
    return rows


def _quality_rows():
    rows = []
    for n in range(_SHIFTS):
        for li in range(_LINES):
            s = _shift(li, n)
            unknown = s["lost_from"] is not None
            part = s["rej"] // 4
            for i in range(4):
                rej = None if unknown else (part if i < 3 else s["rej"] - 3 * part)
                rows.append(("qc-%s-%d" % (_sid(li, n)[3:], i + 1), _sid(li, n), _line(li),
                             _fmt(n, 60 + 120 * i), 50, rej))
    return rows


def _result_rows():
    rows = []
    for n in range(_SHIFTS):
        for li in range(_LINES):
            s = _shift(li, n)
            ideal = s["ideal_ds"] / 10.0
            unknown = s["lost_from"] is not None
            rows.append((
                _sid(li, n), _line(li), _fmt(n, 0)[:10], "ABC"[n % 3], "prod-%d" % (s["p"] + 1),
                _PLANNED, _BREAK, s["change"],
                None if unknown else s["stop"], None if unknown else s["op"], ideal,
                None if unknown else s["total"], None if unknown else s["rej"],
                None if unknown else s["total"] - s["rej"],
                _PLANNED * 60 / ideal, "lost" if unknown else "ok"))
    return rows


def _counter_rows():
    index = 0
    for n in range(_REPLAY_FIRST, _SHIFTS):
        minute_text = [_fmt(n, m)[:-3] for m in range(480)]
        for li in range(_LINES):
            s = _shift(li, n)
            sid, line = _sid(li, n), _line(li)
            ops, mult = s["ops"], 100 * s["perf"]
            den = s["ideal_ds"] * 1000
            lost_tick = None if s["lost_from"] is None else s["lost_from"] * 6
            cum = 0
            for k in range(_TICKS):
                m = k // 6
                cum += ops[m]
                value = None if lost_tick is not None and k >= lost_tick else cum * mult // den
                key = "%d-%d" % (li, n * _TICKS + k)
                row = ("cr-%07d" % index, key, "replay-v1", line, sid,
                       "%s%02dZ" % (minute_text[m], (k % 6) * 10), value)
                yield row
                if index % 997 == 0:  # a repeated delivery of the same event
                    yield ("cr-%07dr" % index,) + row[1:]
                index += 1


def _heartbeat_rows():
    for n in range(_REPLAY_FIRST, _SHIFTS):
        for li in range(_LINES):
            s = _shift(li, n)
            sid, line = _sid(li, n), _line(li)
            limit = 480 if s["lost_from"] is None else s["lost_from"]
            for m in range(limit):
                yield ("hb-%s-%d" % (sid[3:], m), line, sid, "plc-%s" % "abcdef"[li], _fmt(n, m), "ok")


def _live_test_rows():
    return [("te-%d" % (li + 1), _line(li), "2026-12-21T06:00:00Z", "heartbeat_test", "test",
             "Synthetic test event. Not replay data and not production.") for li in range(_LINES)]


def _manifest_rows():
    return [("replay-v1", "replay", 0, 10, _fmt(_REPLAY_FIRST, 0), _fmt(_SHIFTS, 0),
             "Stored synthetic history replayed at ten-second intervals. Not live.")]


def _decision(results, heartbeats):
    """Project the target shift, prior-day Shift B, and their same-shift history."""
    tn = _TARGET_DAY * 3 + _TARGET_S
    tdate = _fmt(tn, 0)[:10]
    pdate = _fmt((_TARGET_DAY - 1) * 3 + _TARGET_S, 0)[:10]
    by = {}
    for r in results:
        by.setdefault(r[1], []).append(r)
    beats = {}
    first_beat = {}
    for h in heartbeats:
        beats[h[2]] = beats.get(h[2], 0) + 1
        first_beat.setdefault(h[2], h[0])

    def project_shift(sdate, scode="B"):
        seg = "Shift " + scode
        rows = []
        for li in range(_LINES):
            line = _line(li)
            tgt = [r for r in by[line] if r[2] == sdate and r[3] == scode][0]
            prior = [r for r in by[line] if r[3] == scode and r[2] != sdate and r[11] is not None]
            ideal = tgt[10]
            unknown = tgt[11] is None
            good = None if unknown else float(tgt[13])
            order = {2: 0, 3: 1}.get(li, 2 + li)
            rows.append((order, 0, sdate, seg, line, "Good units", "units", tgt[14], good,
                         ("Plan is planned time over the ideal cycle. " + (
                             "Telemetry was lost, so output is unknown, not zero." if unknown else
                             "The line produced %d good units." % tgt[13])) + _NOTE, "shift_result", tgt[0]))

            def loss(r):
                ci = r[10]
                return ((r[7] + r[8]) * 60.0 / ci, r[9] * 60.0 / ci - r[11], float(r[12]))
            base = [sum(loss(r)[j] for r in prior) / len(prior) for j in range(3)]
            for j, name in enumerate(("Availability loss", "Speed loss", "Quality loss")):
                rows.append((order, 1 + j, sdate, seg, line, name, "units", base[j], None if unknown else loss(tgt)[j],
                             "Lost good units from %s. Baseline is the mean of %d earlier %s shifts with "
                             "telemetry; scenario is the selected shift.%s" % (
                                 name.split()[0].lower(), len(prior), scode,
                                 " Unknown while telemetry is missing." if unknown else "") + _NOTE,
                             "shift_result", tgt[0]))
            comp = sum(r[13] * r[10] for r in prior) / sum(r[5] * 60.0 for r in prior) * 100.0
            rows.append((order, 4, sdate, seg, line, "OEE", "percent", comp,
                         None if unknown else tgt[13] * ideal / (tgt[5] * 60.0) * 100.0,
                         "Recomputed from summed good units, ideal cycle and planned time, not by "
                         "averaging shift percentages." + _NOTE, "shift_result", tgt[0]))
            sid = tgt[0]
            full = [r[0] for r in by[line] if r[3] == scode and r[2] != sdate and r[0] in beats]
            cover = sum(beats[s] for s in full) / (480.0 * len(full)) * 100.0
            rows.append((order, 5, sdate, seg, line, "Heartbeat coverage", "percent", cover,
                         beats.get(sid, 0) / 480.0 * 100.0,
                         "Share of expected one-minute heartbeats received. Missing heartbeats mean the "
                         "signal is absent, not that the line stopped." + _NOTE,
                         "replay_device_heartbeat", first_beat[sid]))
        rows.sort(key=lambda r: (r[1], r[0]))
        return rows

    combined = project_shift(tdate, "B") + project_shift(pdate, "A")
    return [(i + 1,) + r[2:10] + ("%s%s:%s" % (_PREFIX, r[10], r[11]),) for i, r in enumerate(combined)]


def generate():
    results = _result_rows()
    heartbeats = _Rows(_heartbeat_rows, _LINES * 7 * 1440 - 360)
    n_ticks = _LINES * 21 * _TICKS
    counters = _Rows(_counter_rows, n_ticks + (n_ticks - 1) // 997 + 1)
    return {
        _PREFIX + "shift_calendar": (
            "shift_id string,line_id string,shift_date string,shift_code string,start_ts string,"
            "end_ts string,break_minutes long", _calendar_rows()),
        _PREFIX + "ideal_cycle": ("ideal_cycle_id string,line_id string,product_code string,ideal_seconds double",
                                  _ideal_rows()),
        _PREFIX + "product_run": (
            "run_id string,shift_id string,line_id string,product_code string,run_start_ts string,"
            "run_end_ts string,changeover_minutes long", _run_rows()),
        _PREFIX + "downtime_reason": (
            "downtime_id string,shift_id string,line_id string,start_ts string,minutes long,"
            "reason_code string,loss_category string", _downtime_rows()),
        _PREFIX + "quality_check": (
            "check_id string,shift_id string,line_id string,checked_ts string,sample_size long,"
            "rejected_units long", _quality_rows()),
        _PREFIX + "shift_result": (
            "shift_id string,line_id string,shift_date string,shift_code string,product_code string,"
            "planned_minutes long,break_minutes long,changeover_minutes long,stop_minutes long,"
            "operating_minutes long,ideal_seconds double,total_units long,rejected_units long,"
            "good_units long,plan_units double,telemetry_status string", results),
        _PREFIX + "replay_manifest": (
            "replay_id string,mode string,is_live long,interval_seconds long,window_start_ts string,"
            "window_end_ts string,note string", _manifest_rows()),
        _PREFIX + "replay_counter_reading": (
            "reading_id string,event_key string,replay_id string,line_id string,shift_id string,"
            "event_ts string,counter_total long", counters),
        _PREFIX + "replay_device_heartbeat": (
            "heartbeat_id string,line_id string,shift_id string,device_id string,event_ts string,"
            "status string", heartbeats),
        _PREFIX + "live_test_event": (
            "test_event_id string,line_id string,event_ts string,kind string,channel string,note string",
            _live_test_rows()),
        _PREFIX + "decision": (_DECISION, _decision(results, heartbeats)),
    }
