"""
Airport Gate Turnaround & De-Icing Twin depth_v1 snapshot (D71, brief 20).

Standalone standard-library module. generate() returns
{lowercase table name: (spark ddl, rows)}. No files, clocks or randomness.

Story: One synthetic hub on 2026-12-16. Turn T-417 (on-block 05:10Z) has a
critical path through deboard, fuel, board and doors close, giving target off
block time 05:53Z and estimated take-off 06:05Z against a 06:00Z calculated
take-off (slot tolerance -5 to +10 min). A late catering truck is absorbed by
14 min of slack; a late fuel bowser is not. De-icing flight DEP-522 (Type IV,
-3 C, light snow, 35 min holdover floor) loses its slot if a 4 min queue pushes
elapsed time to 36 min. Wide-body ARR-731 fits only stand G-B05, and the silent
fuel bowser GSE-FUEL-07 (142 s) leaves T-438 off block time Unknown.
Synthetic data only: no passenger PNR, passport or crew identifiers.
"""

DECISION_SCHEMA = (
    "ordinal long,period string,segment string,entity string,metric string,"
    "unit string,baseline double,scenario double,evidence string,sourcekey string"
)

TAXI_OUT_MIN = 12

# (task, duration min, predecessors, equipment)
TASKS = (
    ("deboard", 8, (), "GSE-BRG-03"),
    ("unload", 10, (), "GSE-BAG-02"),
    ("potableWater", 6, (), "GSE-WTR-01"),
    ("fuel", 18, ("deboard",), "GSE-FUEL-03"),
    ("cabinClean", 12, ("deboard",), "GSE-CLN-01"),
    ("catering", 19, ("deboard",), "GSE-CAT-02"),
    ("loadBaggage", 22, ("unload",), "GSE-BAG-02"),
    ("board", 15, ("cabinClean", "fuel"), "GSE-BRG-03"),
    ("doorsClose", 2, ("board", "catering", "loadBaggage", "potableWater"), None),
)

STANDS = (
    ("G-A01", "A", 36.0), ("G-A02", "A", 36.0), ("G-A03", "A", 36.0), ("G-A04", "A", 36.0),
    ("G-A05", "A", 36.0), ("G-A06", "A", 36.0), ("G-B01", "B", 36.0), ("G-B02", "B", 36.0),
    ("G-B03", "B", 36.0), ("G-B04", "B", 36.0), ("G-B05", "B", 65.0), ("G-B06", "B", 65.0),
)

# (asset, kind, seconds since last pulse). Over 90 s counts as silent.
ASSETS = (
    ("GSE-FUEL-03", "fuel", 12), ("GSE-FUEL-05", "fuel", 9), ("GSE-FUEL-07", "fuel", 142),
    ("GSE-BAG-02", "baggage", 7), ("GSE-BAG-04", "baggage", 15), ("GSE-CAT-02", "catering", 22),
    ("GSE-CAT-04", "catering", 31), ("GSE-CLN-01", "cleaning", 18), ("GSE-WTR-01", "water", 11),
    ("GSE-BRG-03", "bridge", 5), ("GSE-BRG-05", "bridge", 8), ("GSE-BRG-06", "bridge", 14),
    ("GSE-DEI-01", "deice", 10), ("GSE-DEI-02", "deice", 27),
)

HOLDOVER = (
    ("IV", "0 to -3", "light-snow", 35), ("IV", "0 to -3", "moderate-snow", 20),
    ("IV", "0 to -3", "freezing-drizzle", 25), ("I", "0 to -3", "light-snow", 9),
    ("I", "0 to -3", "moderate-snow", 5), ("I", "0 to -3", "freezing-drizzle", 6),
)


def _cpm():
    """Forward and backward pass; slack is latest minus earliest start."""
    by_id = {t[0]: t for t in TASKS}
    early = {}
    for task, duration, preds, _ in TASKS:
        start = max((early[p][1] for p in preds), default=0)
        early[task] = (start, start + duration)
    finish = early["doorsClose"][1]
    late = {}
    for task, duration, _, _ in reversed(TASKS):
        latest_finish = min((late[s][0] for s in by_id if task in by_id[s][2]), default=finish)
        late[task] = (latest_finish - duration, latest_finish)
    return early, late, finish


def _task_table():
    early, late, _ = _cpm()
    rows = []
    for task, duration, _, gse in TASKS:
        es, ef = early[task]
        ls, _ = late[task]
        rows.append((f"T-417-{task}", "T-417", task, "G-A03", duration, float(ls - es), gse or "none"))
    rows.append(("T-438-fuel", "T-438", "fuel", "G-B04", 18, None, "GSE-FUEL-07"))
    return rows


def _decisions():
    return [
        (1, "2026-12-16T05:10Z", "T-417", "Catering", "Departure Shift", "min", 9.0, 0.0,
         "A 9 min catering delay is absorbed by 14 min of slack: door close, TOBT 05:53Z and ETOT 06:05Z do not move.",
         "av-dec-catering"),
        (2, "2026-12-16T05:10Z", "T-417", "Fuel", "CTOT Delta", "min", 5.0, 11.0,
         "Fuel has zero slack: a 6 min delay moves TOBT to 05:59Z and ETOT to 06:11Z, CTOT +11 min, outside the -5 to +10 min tolerance.",
         "av-dec-fuel"),
        (3, "2026-12-16T05:10Z", "T-417", "Cabin clean", "Departure Shift", "min", 6.0, 0.0,
         "Cabin clean has 6 min of slack: +6 min changes nothing, +7 min shifts departure by 1 min.",
         "av-dec-cabin"),
        (4, "2026-12-16T06:30Z", "DEP-522", "PAD-W1", "Holdover Elapsed", "min", 35.0, 36.0,
         "Type IV light snow at -3 C has a 35 min floor: 35 min is protected, a 4 min taxi queue makes it 36 min, expired, and adds an 18 min re-spray.",
         "av-dec-holdover"),
        (5, "2026-12-16T07:40Z", "ARR-731", "G-B05", "Stand Fit", "m", 36.0, 65.0,
         "Wide-body span 64.8 m is rejected at Code C G-A04 (36.0 m) and at G-B06 whose MARS half G-B06R is occupied; only G-B05 (65.0 m) fits.",
         "av-dec-stand"),
        (6, "2026-12-16T05:10Z", "T-438", "GSE-FUEL-07", "TOBT", "min", None, None,
         "GSE-FUEL-07 has been silent 142 s, past the 90 s limit: T-438 off block time stays Unknown and G-B02 is not offered.",
         "av-dec-silent"),
        (7, "2026-12-16T05:10Z", "T-417", "Baggage offload", "Critical Slack", "min", 0.0, 4.0,
         "Adding belt-loader BELT-03 creates 4 min float on the baggage-to-fuel critical chain.",
         "av-dec-t417-bag"),
        (8, "2026-12-16T05:10Z", "T-417", "Boarding", "Critical Slack", "min", 2.0, 5.0,
         "Dual-jetbridge boarding at G-A01 protects CTOT compliance when catering slips.",
         "av-dec-t417-board"),
        (9, "2026-12-16T06:30Z", "DEP-522", "PAD-W1", "Respray Penalty", "min", 0.0, 18.0,
         "Crossing the 35 min SAE Type IV holdover floor mandates return to PAD-W1 and 18 min respray.",
         "av-dec-dep522-respray"),
        (10, "2026-12-16T06:30Z", "DEP-529", "PAD-E2", "Holdover Elapsed", "min", 28.0, 24.0,
         "Sequencing DEP-529 onto East pad PAD-E2 cuts taxi queue by 4 min inside Type IV window.",
         "av-dec-dep529-hold"),
        (11, "2026-12-16T07:40Z", "ARR-731", "G-A04", "Stand Fit", "m", 36.0, 36.0,
         "Code C stand G-A04 hard-blocks 64.8 m A350 wingspan with 28.8 m deficit.",
         "av-dec-arr731-ga04"),
        (12, "2026-12-16T07:40Z", "ARR-731", "G-B06", "Stand Fit", "m", 36.0, 65.0,
         "Clearing regional aircraft off MARS sub-stand G-B06R unlocks full 65.0 m Code E envelope.",
         "av-dec-arr731-gb06"),
        (13, "2026-12-16T06:30Z", "T-422", "Fuel", "CTOT Delta", "min", 8.0, 3.0,
         "Reassigning live hydrant dispenser GSE-FUEL-04 brings T-422 comfortably inside +10 min CTOT band.",
         "av-dec-t422-fuel"),
        (14, "2026-12-16T06:30Z", "T-422", "Pushback", "Departure Shift", "min", 4.0, 0.0,
         "Pre-staging towbarless tug TUG-02 eliminates pushback hook-up delay at Pier A.",
         "av-dec-t422-push"),
        (15, "2026-12-15T05:10Z", "T-417", "Fuel", "CTOT Delta", "min", 2.0, 4.0,
         "Prior-morning dry-runway wave kept T-417 well inside -5 to +10 min EUROCONTROL slot window.",
         "av-dec-d15-t417-fuel"),
        (16, "2026-12-15T05:10Z", "T-417", "Cabin clean", "Departure Shift", "min", 0.0, 0.0,
         "Prior-morning cabin turnaround completed with 7 min positive CPM float.",
         "av-dec-d15-t417-cabin"),
        (17, "2026-12-15T06:30Z", "DEP-522", "PAD-W1", "Holdover Elapsed", "min", 19.0, 18.0,
         "Prior-morning frost-only Type II treatment held 45 min floor with 19 min taxi-to-takeoff.",
         "av-dec-d15-dep522-hold"),
        (18, "2026-12-15T06:30Z", "DEP-522", "PAD-W1", "Respray Penalty", "min", 0.0, 0.0,
         "Zero de-icing holdover expiries recorded during 2026-12-15 frost wave.",
         "av-dec-d15-dep522-respray"),
        (19, "2026-12-15T07:40Z", "ARR-731", "G-B05", "Stand Fit", "m", 65.0, 65.0,
         "Prior-morning wide-body arrival docked directly at dedicated Code E stand G-B05.",
         "av-dec-d15-arr731-gb05"),
        (20, "2026-12-15T05:10Z", "T-438", "GSE-FUEL-07", "CTOT Delta", "min", 3.0, 2.0,
         "On 2026-12-15 GSE-FUEL-07 UWB beacon was live (12 s heartbeat) and T-438 pushed on schedule.",
         "av-dec-d15-t438-live"),
        (21, "2026-12-15T06:30Z", "T-422", "Baggage offload", "Critical Slack", "min", 5.0, 6.0,
         "Dry apron ramp speeds preserved 5 min baggage float across Pier B narrow-body turns.",
         "av-dec-d15-t422-bag"),
        (22, "2026-12-15T06:30Z", "DEP-529", "PAD-E2", "Holdover Elapsed", "min", 17.0, 16.0,
         "East de-icing pad operated single-stream frost spray with zero runway holding delay.",
         "av-dec-d15-dep529-hold"),
        (23, "2026-12-15T07:40Z", "T-438", "Boarding", "Critical Slack", "min", 4.0, 4.0,
         "Pier B gate boarding completed on target prior to winter snow squall arrival.",
         "av-dec-d15-t438-board"),
        (24, "2026-12-15T07:40Z", "T-422", "Pushback", "Departure Shift", "min", 0.0, 0.0,
         "All Pier A morning bank departures pushed within +/- 3 min of scheduled TOBT.",
         "av-dec-d15-t422-push"),
    ]


def generate():
    return {
        "gate_stand": (
            "standkey string,pier string,max_span_m double,sensor_state string",
            [(s, p, span, "silent" if s == "G-B02" else "live") for s, p, span in STANDS],
        ),
        "turn_task": (
            "turntaskkey string,turnkey string,taskkey string,standkey string,duration_min long,slack_min double,gsekey string",
            _task_table(),
        ),
        "gse_asset": (
            "assetkey string,kind string,silent_sec long,asset_state string",
            [(a, k, sec, "Silent" if sec > 90 else "Live") for a, k, sec in ASSETS],
        ),
        "holdover_cell": (
            "cellkey string,fluid_type string,oat_band string,precip string,floor_min long",
            [(f"{ft}-{precip}", ft, band, precip, floor) for ft, band, precip, floor in HOLDOVER],
        ),
        "decision": (DECISION_SCHEMA, _decisions()),
    }
