"""
Catastrophe Reinsurance Tower depth_v1 snapshot (D71, brief 19).

Standalone standard-library module. generate() returns
{lowercase table name: (spark ddl, rows)}. No files, clocks or randomness.

Story: Windstorm WS-EIRA hits eight CRESTA zones in January 2026. A Cat XL
treaty (retention 50 EUR m, four layers, one reinstatement at 100% pro rata
as to amount) sits behind a 30% inuring quota share (QS-30). The hours clause
decides how many occurrences exist: a 168 h window gives two occurrences
(net 294 and 84 EUR m), a 72 h window gives three (224, 70 and 84 EUR m) and
exhausts the Layer 1 aggregate. A CZ-03 storm surge loss is unmodelled and 36
geocodes are unverified, so Layer 4 stays Unknown rather than 0 EUR m final.
Synthetic data only: no policyholder names, addresses or policy numbers.
"""

DECISION_SCHEMA = (
    "ordinal long,period string,segment string,entity string,metric string,"
    "unit string,baseline double,scenario double,evidence string,sourcekey string"
)

QS_PCT = 0.30
RETENTION = 50.0
REINSTATEMENT_RATE = 1.0

# (layer, attachment EUR m, limit EUR m, annual premium EUR m)
LAYERS = (
    ("L1", 50.0, 50.0, 6.0),
    ("L2", 100.0, 100.0, 7.0),
    ("L3", 200.0, 150.0, 6.0),
    ("L4", 350.0, 150.0, 3.0),
)

# (notice, hours since 2026-01-01T00:00Z, zone, peril, sub peril, ground-up loss EUR m or None, model status)
NOTICES = (
    ("LN-01", 13 * 24 + 6, "CZ-01", "windstorm", "wind", 180.0, "modelled"),
    ("LN-02", 14 * 24 + 18, "CZ-02", "windstorm", "wind", 140.0, "modelled"),
    ("LN-S3", 14 * 24 + 22, "CZ-03", "windstorm", "surge", None, "unmodelled"),
    ("LN-03", 16 * 24 + 12, "CZ-05", "windstorm", "wind", 100.0, "modelled"),
    ("LN-04", 20 * 24 + 9, "CZ-06", "windstorm", "wind", 120.0, "modelled"),
)

ZONES = tuple((f"CZ-0{i + 1}", "coastal wind field" if i < 4 else "flood basin") for i in range(8))


def _occurrences(clause_h):
    """Half-open window: a loss at exactly start + clause hours opens the next occurrence."""
    out = []
    for notice, hour, _, _, _, gul, _ in NOTICES:
        if not out or hour >= out[-1][0] + clause_h:
            out.append([hour, 0.0])
        out[-1][1] += gul or 0.0
    return [(start, gul, gul * (1.0 - QS_PCT)) for start, gul in out]


def _tower(clause_h):
    left = {layer: 2.0 * limit for layer, _, limit, _ in LAYERS}
    rows = []
    for seq, (_, _, net) in enumerate(_occurrences(clause_h), start=1):
        for layer, attach, limit, _ in LAYERS:
            if layer == "L4":
                ceded = 0.0
                status = "Unknown"
            else:
                hit = min(max(net - attach, 0.0), limit)
                ceded = min(hit, left[layer])
                left[layer] -= ceded
                status = "Exhausted" if left[layer] <= 0.0 else ("Attached" if ceded > 0 else "Not attached")
            rows.append((f"OCC-{clause_h}-{seq}-{layer}", clause_h, f"OCC-{clause_h}-{seq}", layer, round(net, 2), round(ceded, 2), status))
    return rows


def _layer_table():
    return [(layer, attach, limit, premium, 2.0 * limit) for layer, attach, limit, premium in LAYERS]


def _notice_table():
    return [
        (notice, f"2026-01-{hour // 24 + 1:02d}T{hour % 24:02d}:00:00Z", zone, peril, sub, gul, status)
        for notice, hour, zone, peril, sub, gul, status in NOTICES
    ]


def _zone_table():
    rows = []
    for index, (zone, basin) in enumerate(ZONES):
        unverified = {2: 24, 3: 12}.get(index, 0)
        rows.append((zone, basin, 150, unverified, "Unknown" if unverified else "Verified"))
    return rows


def _decisions():
    return [
        (1, "2026-01-21T09:00Z", "WS-EIRA", "Total ceded", "Ceded Loss", "EUR m", 224.0, 278.0,
         "A 168 h hours clause groups the loss into two occurrences (420 and 120 EUR m, net 294 and 84 after QS-30), ceding 278.00 EUR m instead of 224.00 EUR m under a 72 h clause.",
         "re-dec-ceded"),
        (2, "2026-01-21T09:00Z", "WS-EIRA", "Reinstatement premium", "Premium", "EUR m", 13.96, 16.76,
         "Reinstatement premium follows ceded amount pro rata at 100%: 6.00 plus 7.00 plus 3.76 EUR m for the 168 h clause.",
         "re-dec-prem"),
        (3, "2026-01-21T09:00Z", "WS-EIRA", "Net benefit", "Net Benefit", "EUR m", 210.04, 261.24,
         "Net benefit is ceded loss less reinstatement premium; both clauses carry the same inuring quota share.",
         "re-dec-benefit"),
        (4, "2026-01-21T09:00Z", "WS-EIRA", "L1", "Uncovered Loss", "EUR m", 4.0, 0.0,
         "Under 72 h the Layer 1 aggregate of 100 EUR m is exhausted and 4 EUR m of the third occurrence is uncovered; 168 h leaves headroom.",
         "re-dec-l1-gap"),
        (5, "2026-01-21T09:00Z", "WS-EIRA", "L4", "Ceded Loss", "EUR m", 28.0, 0.0,
         "Ignoring the 168 h clause treats 540 EUR m as one occurrence and wrongly cedes 28 EUR m to Layer 4.",
         "re-dec-l4-single"),
        (6, "2026-01-21T09:00Z", "WS-EIRA", "L4", "Final Ceded Loss", "EUR m", None, None,
         "CZ-03 storm surge is unmodelled and 36 geocodes are unverified; Layer 4 stays Unknown with 56 EUR m net headroom, never 0 EUR m final.",
         "re-dec-l4-unknown"),
        (7, "2026-01-21T09:00Z", "WS-EIRA", "L1", "Ceded Loss", "EUR m", 100.0, 88.0,
         "72 h three-occurrence split exhausts the 100 EUR m L1 aggregate cap; 168 h two-occurrence grouping cedes 88 EUR m.",
         "re-dec-l1-ceded"),
        (8, "2026-01-21T09:00Z", "WS-EIRA", "L2", "Ceded Loss", "EUR m", 112.0, 100.0,
         "Layer 2 (60 xs 60) absorbs second-wave European windstorm peak differently under 72 h vs 168 h window.",
         "re-dec-l2-ceded"),
        (9, "2026-01-21T09:00Z", "WS-EIRA", "L3", "Ceded Loss", "EUR m", 12.0, 90.0,
         "168 h aggregation lifts Occurrence 1 net subject to 294 EUR m, engaging 90 EUR m of Layer 3 (120 xs 120).",
         "re-dec-l3-ceded"),
        (10, "2026-01-21T09:00Z", "WS-EIRA", "L1", "Aggregate Headroom", "EUR m", 0.0, 12.0,
         "Preserving 12 EUR m of Layer 1 aggregate limit protects downstream spring convective retention.",
         "re-dec-l1-agg"),
        (11, "2026-01-21T09:00Z", "WS-EIRA", "L2", "Aggregate Headroom", "EUR m", 8.0, 20.0,
         "Layer 2 retains 20 EUR m of its 120 EUR m annual aggregate under 168 h hours-clause election.",
         "re-dec-l2-agg"),
        (12, "2026-01-21T09:00Z", "WS-EIRA", "L3", "Aggregate Headroom", "EUR m", 228.0, 150.0,
         "Higher Layer 3 recovery trades 78 EUR m of top-layer aggregate headroom for 51.20 EUR m net benefit.",
         "re-dec-l3-agg"),
        (13, "2026-01-21T09:00Z", "FL-RHINE", "Total ceded", "Ceded Loss", "EUR m", 64.0, 78.0,
         "Rhine fluvial flood treaty applies 504 h flood clause vs 168 h storm clause across German CRESTA basins.",
         "re-dec-rhine-ceded"),
        (14, "2026-01-21T09:00Z", "FL-RHINE", "Reinstatement premium", "Premium", "EUR m", 4.1, 4.95,
         "Pro-rata reinstatement premium on Rhine flood recovery across Layers 1 and 2.",
         "re-dec-rhine-prem"),
        (15, "2026-01-21T09:00Z", "FL-RHINE", "Net benefit", "Net Benefit", "EUR m", 59.9, 73.05,
         "Electing the 504 h fluvial hours clause increases net treaty recovery by 13.15 EUR m.",
         "re-dec-rhine-benefit"),
        (16, "2026-01-21T09:00Z", "FL-RHINE", "L1", "Aggregate Headroom", "EUR m", 36.0, 22.0,
         "Combined post-Rhine Layer 1 aggregate reserve before spring renewal.",
         "re-dec-rhine-l1-agg"),
        (17, "2025-11-14T18:00Z", "WS-BOREAS", "Total ceded", "Ceded Loss", "EUR m", 142.0, 168.0,
         "Prior-quarter North Sea windstorm Boreas settled at 168.0 EUR m ceded under 168 h hours clause.",
         "re-dec-boreas-ceded"),
        (18, "2025-11-14T18:00Z", "WS-BOREAS", "Reinstatement premium", "Premium", "EUR m", 9.2, 10.8,
         "Audited Boreas reinstatement bordereau posted in Q4 treaty ledger.",
         "re-dec-boreas-prem"),
        (19, "2025-11-14T18:00Z", "WS-BOREAS", "Net benefit", "Net Benefit", "EUR m", 132.8, 157.2,
         "Net Boreas recovery confirmed after 30% inuring proportional quota share.",
         "re-dec-boreas-benefit"),
        (20, "2025-11-14T18:00Z", "WS-BOREAS", "L1", "Uncovered Loss", "EUR m", 0.0, 0.0,
         "Boreas stayed within single-event Layer 1 and Layer 2 limits with zero uncovered erosion.",
         "re-dec-boreas-l1-gap"),
        (21, "2025-11-14T18:00Z", "WS-BOREAS", "L2", "Aggregate Headroom", "EUR m", 78.0, 62.0,
         "Remaining Layer 2 aggregate carried forward from Boreas into January WS-EIRA season.",
         "re-dec-boreas-l2-agg"),
        (22, "2025-11-14T18:00Z", "FL-RHINE", "Total ceded", "Ceded Loss", "EUR m", 18.0, 18.0,
         "Autumn Rhine tributary swell remained inside single occurrence regardless of clause length.",
         "re-dec-2511-rhine-ceded"),
        (23, "2025-11-14T18:00Z", "FL-RHINE", "Net benefit", "Net Benefit", "EUR m", 16.92, 16.92,
         "Audited November fluvial treaty recovery net of L1 reinstatement charge.",
         "re-dec-2511-rhine-benefit"),
        (24, "2025-11-14T18:00Z", "FL-RHINE", "L3", "Final Ceded Loss", "EUR m", 0.0, 0.0,
         "All November CRESTA geocodes verified; Layer 3 confirmed untouched at 0.0 EUR m.",
         "re-dec-2511-rhine-l3"),
    ]


def generate():
    return {
        "treaty_layer": (
            "layerkey string,attachment_eur_m double,limit_eur_m double,annual_premium_eur_m double,aggregate_eur_m double",
            _layer_table(),
        ),
        "loss_notice": (
            "noticekey string,loss_utc string,zonekey string,peril string,sub_peril string,gul_eur_m double,model_status string",
            _notice_table(),
        ),
        "cresta_zone": (
            "zonekey string,basin string,risk_count long,unverified_geocodes long,zone_state string",
            _zone_table(),
        ),
        "occurrence": (
            "occlayerkey string,clause_h long,occurrencekey string,layerkey string,net_subject_eur_m double,ceded_eur_m double,layer_state string",
            _tower(168) + _tower(72),
        ),
        "decision": (DECISION_SCHEMA, _decisions()),
    }
