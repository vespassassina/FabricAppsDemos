"""
Experience 15 | Manufacturing Kanban: expanded synthetic snapshot (D43).

Standalone, deterministic, standard library only. generate() returns
{table: (spark_ddl, rows)}. Four lines, three eight-hour shifts a day for
12 weeks (2026-09-28T06:00Z to 2026-12-21T06:00Z), eight hourly buckets per
shift: 8,064 line-hours. The night shift crosses midnight; late count
corrections arrive as a second revision of an hourly count.

Reference shift: line-1, shift B, 2026-12-20. Plan 480, good 452, net
shortfall 28 although the later hour 7 beats its target, and gross missed
units (35) differ from the net shortfall (28). Card K-104 is that shift's
open material-shortage action. Action cards and their status events never
carry production counts: moving a card cannot change a count.

Money is stored as integer minor units (unit cost) and converted to EUR once,
in the decision projection.
"""
from datetime import datetime, timedelta
from functools import lru_cache

_M = (1 << 64) - 1
_BASE = datetime(2026, 9, 28, 6)
_LINES = 4
_SHIFTS = 84 * 3
_TN = 83 * 3 + 1  # 2026-12-20 shift B
_PLAN = (60, 54, 48, 66)
_REASONS = ("breakdown", "minor_stop", "material_shortage", "changeover", "quality_scrap")
_GROUP = {"breakdown": "equipment", "minor_stop": "equipment", "material_shortage": "supply",
          "changeover": "planning", "quality_scrap": "quality"}
_T_PROD = (60, 56, 40, 62, 57, 60, 66, 55)
_T_SCRAP = (2, 1, 0, 1, 0, 0, 0, 0)
_T_REASON = ("quality_scrap", "minor_stop", "material_shortage", None, "minor_stop", None, None, "breakdown")
_PREFIX = ""  # keys are unprefixed; scripts/depth_seed.py prepare() adds depth_v1_
_DECISION = ("ordinal long,period string,segment string,entity string,metric string,"
             "unit string,baseline double,scenario double,evidence string,sourcekey string")


def _mix(x):
    x = (x + 0x9E3779B97F4A7C15) & _M
    x = ((x ^ (x >> 30)) * 0xBF58476D1CE4E5B9) & _M
    x = ((x ^ (x >> 27)) * 0x94D049BB133111EB) & _M
    return x ^ (x >> 31)


def _h(*keys):
    h = 0x15D43
    for k in keys:
        h = _mix(h ^ k)
    return h


def _ts(n, hour=0, extra=0):
    t = _BASE + timedelta(seconds=n * 28800 + hour * 3600 + extra)
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def _date(n):
    return _ts(n)[:10]


def _line(li):
    return "line-%d" % (li + 1)


def _wo(li, n):
    return "wo-%d-%04d" % (li + 1, n)


@lru_cache(maxsize=None)
def _shift(li, n):
    """(plan_v1, plan_latest, capacity, hours) with hours of (produced, scrap, first_revision, reason)."""
    base = _PLAN[li]
    cap = base * 6 // 5
    target = li == 0 and n == _TN
    plan = base - 4 if (not target and _h(li, n, 1) % 25 == 0) else base
    hours = []
    for h in range(8):
        if target:
            produced, scrap, rev1, reason = _T_PROD[h], _T_SCRAP[h], None, _T_REASON[h]
        else:
            r = _h(li, n, h, 0) % 100
            if r < 55:
                good = plan - (1 + _h(li, n, h, 2) % (plan // 5))
            elif r >= 90:
                good = plan + 1 + _h(li, n, h, 2) % 6
            else:
                good = plan
            scrap = _h(li, n, h, 3) % 4 if _h(li, n, h, 5) % 3 == 0 else 0
            produced = min(good + scrap, cap)
            rev1 = None
            if _h(li, n, h, 4) % 33 == 0:  # a late correction replaces this first count
                k = 1 + _h(li, n, h, 6) % 4
                rev1 = produced + k if produced + k <= cap else produced - k
            reason = _REASONS[_h(li, n, h, 7) % 5] if plan > produced - scrap else None
        hours.append((produced, scrap, rev1, reason))
    return base, plan, cap, tuple(hours)


def _plan_rows():
    rows = []
    for n in range(_SHIFTS):
        for li in range(_LINES):
            base, plan, cap, _ = _shift(li, n)
            for h in range(8):
                rows.append(("pv-%d-%04d-%d-1" % (li + 1, n, h), _line(li), _date(n), "ABC"[n % 3], h, 1,
                             base, cap, _ts(n, 0, -43200)))
                if plan != base:
                    rows.append(("pv-%d-%04d-%d-2" % (li + 1, n, h), _line(li), _date(n), "ABC"[n % 3], h, 2,
                                 plan, cap, _ts(n, 0, -43200)))
    return rows


def _count_rows():
    rows = []
    for n in range(_SHIFTS):
        for li in range(_LINES):
            for h, (produced, scrap, rev1, _) in enumerate(_shift(li, n)[3]):
                key = "hc-%d-%04d-%d-r" % (li + 1, n, h)
                head = (_line(li), _date(n), "ABC"[n % 3], h, _ts(n, h))
                first = produced if rev1 is None else rev1
                rows.append((key + "1",) + head + (1, first, _wo(li, n), _ts(n, h + 1, 300), _ts(n, h + 1, 300)))
                if rev1 is not None:
                    rows.append((key + "2",) + head + (2, produced, _wo(li, n), _ts(n, 8, 43200),
                                                       _ts(n, 8, 43200)))
    return rows


def _quality_rows():
    rows = []
    for n in range(_SHIFTS):
        for li in range(_LINES):
            for h, (produced, scrap, _, _) in enumerate(_shift(li, n)[3]):
                if scrap:
                    rows.append(("qd-%d-%04d-%d" % (li + 1, n, h), _line(li), _date(n), "ABC"[n % 3], h,
                                 "scrap", scrap, "DEF-%d" % (1 + _h(li, n, h, 8) % 6)))
    return rows


def _loss_rows():
    rows = []
    for n in range(_SHIFTS):
        for li in range(_LINES):
            _, plan, _, hours = _shift(li, n)
            for h, (produced, scrap, _, reason) in enumerate(hours):
                lost = plan - (produced - scrap)
                if lost > 0:
                    rows.append(("lr-%d-%04d-%d" % (li + 1, n, h), _line(li), _date(n), "ABC"[n % 3], h,
                                 reason, _GROUP[reason], lost, _wo(li, n)))
    return rows


def _wo_rows():
    rows = []
    for n in range(_SHIFTS):
        for li in range(_LINES):
            rows.append((_wo(li, n), _line(li), _date(n), "ABC"[n % 3], "SKU-%d" % (1 + _h(li, n // 3) % 4),
                         _shift(li, n)[0] * 8, 900 + 150 * li, "complete"))
    return rows


def _cards():
    """(card_id, li, n, hour, loss_id, title, status, created, events)"""
    cards, seq = [], 201
    for n in range(_SHIFTS):
        for li in range(_LINES):
            _, plan, _, hours = _shift(li, n)
            for h, (produced, scrap, _, reason) in enumerate(hours):
                lost = plan - (produced - scrap)
                target = li == 0 and n == _TN
                if lost < 10 or (target and h != 2):
                    continue
                if target:
                    cid, status = "K-104", "open"
                else:
                    cid = "K-%d" % seq
                    seq += 1
                    r = _h(li, n, h, 9)
                    status = ("open" if r % 2 else "doing") if n >= 81 * 3 else ("done" if r % 10 < 9 else "doing")
                created = _ts(n, h + 1, 600)
                events = {"open": [], "doing": [("open", "doing", _ts(n, h + 2, 600))],
                          "done": [("open", "doing", _ts(n, h + 2, 600)), ("doing", "done", _ts(n, h + 6, 600))]}[status]
                cards.append((cid, li, n, h, "lr-%d-%04d-%d" % (li + 1, n, h),
                              "Resolve %s on %s" % (reason.replace("_", " "), _line(li)), status, created, events))
    return cards


def _card_rows(cards):
    return [(c[0], _line(c[1]), _date(c[2]), "ABC"[c[2] % 3], c[3], c[4], c[5], c[6], c[7],
             "shift lead") for c in cards]


def _event_rows(cards):
    rows = []
    for c in cards:
        for i, (frm, to, at) in enumerate(c[8]):
            rows.append(("se-%s-%d" % (c[0], i + 1), c[0], at, frm, to, "shift lead"))
    return rows


def _handover_rows(cards):
    open_cards = {}
    for c in cards:
        if c[6] != "done":
            open_cards[(c[1], c[2])] = open_cards.get((c[1], c[2]), 0) + 1
    rows = []
    for n in range(_SHIFTS):
        for li in range(_LINES):
            _, plan, _, hours = _shift(li, n)
            good = [p - s for p, s, _, _ in hours]
            gross = sum(max(0, plan - g) for g in good)
            net = plan * 8 - sum(good)
            rows.append(("ho-%d-%04d" % (li + 1, n), _line(li), _date(n), "ABC"[n % 3], "ABC"[(n + 1) % 3],
                         open_cards.get((li, n), 0), net, gross,
                         "Net shortfall is plan minus good units; gross adds every short hour."))
    return rows


def _decision(plans, counts, quality, work_orders, losses_rows):
    """Project the reference shift, its loss reasons and weekly corrections from the tables."""
    latest, first = {}, {}
    for r in counts:
        k = (r[1], r[2], r[3], r[4])
        if k not in latest or r[6] > latest[k][6]:
            latest[k] = r
        if r[6] == 1:
            first[k] = r
    plan = {}
    cap = {}
    for r in plans:
        k = (r[1], r[2], r[3], r[4])
        if k not in plan or r[5] > plan[k][0]:
            plan[k] = (r[5], r[6])
        cap[k] = r[7]
    scrap = {}
    for r in quality:
        k = (r[1], r[2], r[3], r[4])
        scrap[k] = scrap.get(k, 0) + r[6]
    cost = {(r[1], r[2], r[3]): (r[0], r[6]) for r in work_orders}
    tdate, tcode = _date(_TN), "B"
    rows = []

    def shift_hours(line, date, code):
        out = []
        for h in range(8):
            k = (line, date, code, h)
            out.append((plan[k][1], latest[k][7] - scrap.get(k, 0), cap[k]))
        return out

    seg = "Shift B"
    for li in range(_LINES):
        line = _line(li)
        hrs = shift_hours(line, tdate, tcode)
        planned = sum(p for p, _, _ in hrs)
        good = sum(g for _, g, _ in hrs)
        losses = [max(0, p - g) for p, g, _ in hrs]
        worst = losses.index(max(losses)) if max(losses) > 0 else None
        pace = min(hrs[0][2], hrs[0][0] + 4)
        scen_good = good if worst is None else sum(g for _, g, _ in hrs[:worst + 1]) + pace * (7 - worst)
        scen_gross = sum(losses) if worst is None else sum(losses[:worst + 1])
        wo, unit_cost = cost[(line, tdate, tcode)]
        text = ("Baseline is the recorded shift. Scenario keeps hours up to the worst loss hour as recorded, then "
                "recovers at %d units per hour (plan plus 4, within the capacity of %d)." % (pace, hrs[0][2]))
        rows.append((0, li, tdate, seg, line, "Net shift shortfall", "units", float(planned - good),
                     float(planned - scen_good), text, "handover", "ho-%d-%04d" % (li + 1, _TN)))
        rows.append((1, li, tdate, seg, line, "Gross missed units", "units", float(sum(losses)), float(scen_gross),
                     "Gross adds every short hour; later hours above plan do not cancel it. " + text,
                     "handover", "ho-%d-%04d" % (li + 1, _TN)))
        rows.append((2, li, tdate, seg, line, "Net shortfall value", "EUR", (planned - good) * unit_cost / 100.0,
                     (planned - scen_good) * unit_cost / 100.0,
                     "Net shortfall times the work order unit cost, integer cents converted once. " + text,
                     "work_order", wo))

    # The largest hourly loss and the remaining net gap are different decisions.
    losses_by, loss_key = {}, {}
    for r in losses_rows:
        d = losses_by.setdefault((r[1], r[2], r[3]), {})
        d[r[5]] = d.get(r[5], 0) + r[7]
        loss_key.setdefault((r[1], r[2], r[3], r[5]), r[0])
    tkey = ("line-1", tdate, tcode)
    prior = [v for k, v in losses_by.items() if k[0] == "line-1" and k[2] == tcode and k[1] != tdate]
    nshifts = len([1 for n in range(_SHIFTS) if n % 3 == 1 and _date(n) != tdate])
    for reason in _REASONS:
        if reason not in losses_by[tkey]:
            continue
        base = sum(v.get(reason, 0) for v in prior) / float(nshifts)
        rows.append((3, 0, tdate, seg, "line-1 / " + reason, "Lost units by reason", "units", base,
                     float(losses_by[tkey][reason]),
                     "Baseline is the mean per B shift over the earlier 83 days. Scenario is the reference shift. "
                     "Loss rows add to the gross missed units.", "loss_reason", loss_key[tkey + (reason,)]))

    # Weekly: as recorded at shift end versus after late corrections.
    for w in range(12):
        for li in range(_LINES):
            line = _line(li)
            a = b = 0
            for n in range(w * 21, w * 21 + 21):
                for h in range(8):
                    k = (line, _date(n), "ABC"[n % 3], h)
                    a += plan[k][1] - (first[k][7] - scrap.get(k, 0))
                    b += plan[k][1] - (latest[k][7] - scrap.get(k, 0))
            rows.append((4, w * 10 + li, "week of " + _date(w * 21), "All shifts", line, "Weekly net shortfall",
                         "units", float(a), float(b),
                         "Baseline uses the first count of each hour. Scenario uses the latest revision after "
                         "late corrections. Plan is the latest plan version.", "handover",
                         "ho-%d-%04d" % (li + 1, w * 21)))
    rows.sort(key=lambda r: (r[0], r[1]))
    return [(i + 1,) + r[2:10] + ("%s%s:%s" % (_PREFIX, r[10], r[11]),) for i, r in enumerate(rows)]


def generate():
    plans, counts, quality = _plan_rows(), _count_rows(), _quality_rows()
    losses, orders = _loss_rows(), _wo_rows()
    cards = _cards()
    handovers = _handover_rows(cards)
    decision = _decision(plans, counts, quality, orders, losses)
    return {
        _PREFIX + "shift_plan_version": (
            "plan_version_id string,line_id string,shift_date string,shift_code string,hour_index long,"
            "version long,planned_units long,capacity_units long,effective_from_ts string", plans),
        _PREFIX + "hourly_count": (
            "count_id string,line_id string,shift_date string,shift_code string,hour_index long,"
            "hour_start_ts string,revision long,units_produced long,work_order_id string,"
            "recorded_ts string,first_known_ts string", counts),
        _PREFIX + "quality_disposition": (
            "disposition_id string,line_id string,shift_date string,shift_code string,hour_index long,"
            "disposition string,units long,defect_code string", quality),
        _PREFIX + "loss_reason": (
            "loss_id string,line_id string,shift_date string,shift_code string,hour_index long,"
            "reason_code string,reason_group string,lost_units long,work_order_id string", losses),
        _PREFIX + "work_order": (
            "work_order_id string,line_id string,shift_date string,shift_code string,product_code string,"
            "ordered_qty long,unit_cost_minor long,status string", orders),
        _PREFIX + "action_card": (
            "card_id string,line_id string,shift_date string,shift_code string,hour_index long,"
            "loss_id string,title string,status string,created_ts string,owner_role string", _card_rows(cards)),
        _PREFIX + "status_event": (
            "event_id string,card_id string,event_ts string,from_status string,to_status string,"
            "actor_role string", _event_rows(cards)),
        _PREFIX + "handover": (
            "handover_id string,line_id string,shift_date string,shift_code string,to_shift_code string,"
            "unresolved_cards long,net_shortfall_units long,gross_missed_units long,note string", handovers),
        _PREFIX + "decision": (_DECISION, decision),
    }
