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
