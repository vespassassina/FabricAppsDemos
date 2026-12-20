"""Protected headcount projection for E02 (designs 02.md, seed step 4, subset).

Pure standard library. project_headcount() turns the reconciled bridge into the
publishable SafePath, Cell and Pair tables for the 24 nonbaseline months, using
headcount metrics only (Open, Hire, Exit, In, Out, Close; band ALL). A nonempty
result with fewer than five distinct people is never published, even with many
events or a zero-looking neighbour, and neither is anything that would let a
reader subtract it back out. The rules are deliberately conservative:

* a level (enterprise, region, division, department) holding any small cell is
  hidden in every month, because adjacent closes and openings link the months;
* a small flow also hides that flow, and then all four flows, at every ancestor
  with a nonzero value; a zero boundary stays published;
* when the hierarchy is reorganised and anything is small, every level below the
  enterprise is hidden, so differences of restated sums cannot isolate a cell;
* a month publishes directed pairs only if every pair has five distinct people
  and every department In and Out cell is published; otherwise it has none;
* a small pair hides every level that separates its two endpoints, in every month,
  because boundary legs minus other pairs would reveal it; the common ancestor
  keeps its zero boundary. Descendants of a hidden level are hidden too;
* a missing prior close makes Open and the flows incomplete, never zero, while a
  separately safe Close is kept.

Output carries counts, labels and stable IDs only: no person keys, contributor
counts or reasons. A previous edition must equal this projection exactly, or the
call raises ValueError. Errors name tables and fields, never keys.
"""
import re

import hr_bridge
import hr_close
from hr_close import _date, _fail, _get, _rows, _unique

THRESHOLD = 5
POLICY = "headcount-min5-v1"
FLOWS = ("Hire", "Exit", "In", "Out")
MAX_SCOPES = hr_bridge.MAX_PATHS * hr_close.MAX_MONTHS
MAX_CELLS = MAX_SCOPES * len(hr_bridge.MEASURES)
MAX_PAIRS = 2 * hr_close.MAX_MOVES
SAFE_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,39}")
SAFE_LABEL = re.compile(r"[A-Za-z0-9][A-Za-z0-9 ._&()-]{0,79}")
PERSON_LIKE = re.compile(r"P\d{3}")  # the synthetic person-key shape, rejected even when embedded
LEVELS = hr_bridge.LEVELS


def _safe(value, pattern, field):
    if not isinstance(value, str) or not pattern.fullmatch(value) or PERSON_LIKE.search(value):
        _fail("%s is not an approved label or identifier" % field)
    return value


def _paths(seed):
    """Per month: ordered path ids and id -> (parentId, level, label, deptId)."""
    tree = {}
    for p in _rows(seed, "Path", MAX_SCOPES):
        month = _date(_get(p, "Path", "month"), "Path", "month").isoformat()
        pid = _safe(_get(p, "Path", "pathId"), SAFE_ID, "Path.pathId")
        parent = _get(p, "Path", "parentId")
        if parent is not None:
            _safe(parent, SAFE_ID, "Path.parentId")
        label = _safe(_get(p, "Path", "label"), SAFE_LABEL, "Path.label")
        dept = _get(p, "Path", "deptId")
        if dept is not None:
            _safe(dept, SAFE_ID, "Path.deptId")
        order, info = tree.setdefault(month, ([], {}))
        order.append(pid)
        info[pid] = (parent, p["level"], label, dept)
    return tree


def _ancestors(info, pid):
    up = []
    pid = info[pid][0]
    while pid is not None:  # reconcile proved parents are one level up in the same month
        up.append(pid)
        pid = info[pid][0]
    return up


def _hierarchy_signature(info):
    return frozenset((dept, tuple(_ancestors(info, pid))) for pid, (_p, _l, _n, dept) in info.items()
                     if dept is not None)


def _small(count):
    return count is not None and 0 < count < THRESHOLD


def _pairs_by_month(seed, months, depts):
    """Directed department pairs per month: (origin, destination) -> (events, distinct people)."""
    result = {}
    for month, moves in hr_bridge._movements(seed, months, depts).items():
        events, who = {}, {}
        for _d, _s, _id, person, kind, src, dst in moves:
            if kind == "transfer":
                events[(src, dst)] = events.get((src, dst), 0) + 1
                who.setdefault((src, dst), set()).add(person)
        result[month] = {k: (n, len(who[k])) for k, n in events.items()}
    return result


def project_headcount(seed, snapshots, previous=None):
    rows = hr_bridge.reconcile(seed, snapshots)  # validates seed and snapshots, proves membership
    months = [m.isoformat() for m in hr_close._months(seed)]
    for p in _rows(seed, "Period", hr_close.MAX_MONTHS):
        if p.get("complete") is not True:
            _fail("Period.complete must be true for every period")
    depts = _unique(_rows(seed, "Department", hr_close.MAX_DEPTS), "Department", "deptId")
    tree = _paths(seed)
    value = {(r["month"], r["pathId"]): r for r in rows}
    found = _pairs_by_month(seed, months, depts)

    # Which levels hold a small cell, and which flows must be hidden above a small flow.
    unsafe_levels = set()
    hidden = set()  # (month, pathId, metric) hidden because a descendant flow is small
    for month in months[1:]:
        order, info = tree[month]
        for pid in order:
            contrib = value[(month, pid)]["contributors"]
            no_prior = value[(month, pid)]["Open"] is None
            for k in hr_bridge.MEASURES:
                if no_prior and k != "Close":
                    continue  # incomplete cells are never published, so they cannot be small
                if _small(contrib[k]):
                    unsafe_levels.add(info[pid][1])
                    if k in FLOWS:
                        for a in _ancestors(info, pid):
                            if value[(month, a)]["contributors"][k] > 0:
                                hidden.update((month, a, f) for f in FLOWS)
        # A small pair can be recovered by subtracting boundary legs, so hide every level
        # that separates its endpoints. The common ancestor and above keep their zero boundary.
        leaf = {dept: pid for pid, (_p, _l, _n, dept) in info.items() if dept is not None}
        for (origin, dest), (_n, distinct) in found.get(month, {}).items():
            if distinct < THRESHOLD:
                for lo, ld in zip(_ancestors(info, leaf[origin]), _ancestors(info, leaf[dest])):
                    if lo != ld:
                        unsafe_levels.add(info[lo][1])
                unsafe_levels.add("department")
    signatures = {_hierarchy_signature(info) for _o, info in tree.values()}
    if unsafe_levels and len(signatures) > 1:
        unsafe_levels.update(("region", "division", "department"))
    if unsafe_levels:  # descendants of an unsafe level are unsafe too
        unsafe_levels.update(LEVELS[min(LEVELS.index(lv) for lv in unsafe_levels):])

    scopes, cells, pairs = [], [], []
    state_of = {}
    for month in months[1:]:
        order, info = tree[month]
        key = {pid: "%s|%s" % (month, pid) for pid in order}
        for pid in order:
            parent, level, label, _dept = info[pid]
            scopes.append({"scopeKey": key[pid], "month": month, "pathId": pid,
                           "parentKey": key[parent] if parent is not None else None,
                           "level": level, "label": label, "policy": POLICY})
            r = value[(month, pid)]
            for k in hr_bridge.MEASURES:
                if r["Open"] is None and k != "Close":
                    state, amount = "incomplete", None
                elif level in unsafe_levels or (month, pid, k) in hidden or _small(r["contributors"][k]):
                    state, amount = "suppressed", None
                else:
                    state, amount = "available", r[k]
                state_of[(month, pid, k)] = state
                cells.append({"scopeKey": key[pid], "metric": k, "bandOrAll": "ALL",
                              "amount": amount, "state": state})

    for month, month_pairs in sorted(found.items()):
        order, info = tree[month]
        leaf = {dept: pid for pid, (_p, _l, _n, dept) in info.items() if dept is not None}
        if value[(month, order[0])]["Open"] is None:
            continue  # no prior close: the breakdown has no verified opening
        if any(distinct < THRESHOLD for _n, distinct in month_pairs.values()):
            continue
        if any(state_of[(month, pid, k)] != "available" for pid in leaf.values() for k in ("In", "Out")):
            continue
        for (origin, dest), (n, _distinct) in sorted(month_pairs.items()):
            pairs.append({"scopeKey": "%s|%s" % (month, leaf[origin]), "direction": "Out",
                          "origin": origin, "destination": dest, "events": n})
            pairs.append({"scopeKey": "%s|%s" % (month, leaf[dest]), "direction": "In",
                          "origin": origin, "destination": dest, "events": n})

    result = {"SafePath": scopes, "Cell": cells, "Pair": pairs}
    if previous is not None:
        _check_previous(previous, result)
    return result


def _check_previous(previous, result):
    caps = {"SafePath": MAX_SCOPES, "Cell": MAX_CELLS, "Pair": MAX_PAIRS}
    if type(previous) is not dict or len(previous) != len(caps):
        _fail("previous must hold exactly SafePath, Cell and Pair")
    for table, cap in caps.items():
        rows = previous.get(table)
        if type(rows) is not list or len(rows) > cap:
            _fail("previous %s must be a list within the cap of %d rows" % (table, cap))
    if not _same(previous, result):
        _fail("previous edition differs from this projection, so it is rejected")


def _same(a, b):
    """Exact equality including primitive types, so False never equals 0. The caller's
    value is compared against our own bounded result, so row and key counts are checked
    before anything is iterated."""
    if type(a) is not type(b):
        return False
    if isinstance(b, dict):
        return len(a) == len(b) and all(k in a and _same(a[k], v) for k, v in b.items())
    if isinstance(b, list):
        return len(a) == len(b) and all(_same(x, y) for x, y in zip(a, b))
    return a == b
