"""Deterministic synthetic depth model for 21 Retail Omni-Channel Markdown & Inventory Twin.

Computes store-level BOPIS and display ringfences, inter-store reallocation margin
vs chain-wide clearance markdowns after sibling cannibalisation and return drag,
and keeps overdue RFID cycle-count inventory (STR-04, 47 d > 30 d ceiling) Unknown.
"""

DECISION_SCHEMA = (
    "ordinal long,period string,segment string,entity string,metric string,"
    "unit string,baseline double,scenario double,evidence string,sourcekey string"
)

STORE_SCHEMA = (
    "storeid string,storename string,segment string,onhand long,bopisringfence long,"
    "displaymin long,rfidauditagedays long,auditstate string"
)

SKU_LOT_SCHEMA = (
    "skuid string,stylename string,role string,priceeur double,cogseur double,"
    "ownelasticity double,crosselasticity double,returncosteur double"
)

ALLOCATION_MOVE_SCHEMA = (
    "moveid string,period string,storeid string,skuid string,markdownpct double,"
    "transferdelta long,exportableunits double,cannibalisationeur double,"
    "returndrageur double,netmargineur double,evidence string"
)

RFID_CEILING_DAYS = 30
TRANSFER_COST_EUR = 2.4

STORES = [
    ("STR-01", "Flagship-North", "Flagships", 220, 18, 12, 6, "Verified"),
    ("STR-02", "Hub-Central", "Suburban", 14, 4, 4, 4, "Verified"),
    ("STR-03", "Store-West", "Suburban", 9, 6, 4, 9, "Verified"),
    ("STR-04", "Store-Harbor", "Flagships", 18, 5, 4, 47, "Unknown"),
]

SKUS = [
    ("SKU-8840", "Linen Overshirt", "Seasonal hero", 78.0, 31.0, -1.8, 0.0, 6.5),
    ("SKU-8842", "Core Overshirt", "Year-round staple", 84.0, 33.0, -1.1, -0.35, 5.5),
]


def _exportable(store_row):
    _, _, _, on_hand, bopis, display_min, audit_age, _ = store_row
    if audit_age > RFID_CEILING_DAYS:
        return None
    return float(max(0, on_hand - bopis - display_min))


def _allocation_moves():
    store_map = {r[0]: r for r in STORES}
    exp_01 = _exportable(store_map["STR-01"])
    exp_02 = _exportable(store_map["STR-02"])
    exp_03 = _exportable(store_map["STR-03"])
    exp_04 = _exportable(store_map["STR-04"])
    assert exp_01 == 190.0 and exp_02 == 6.0 and exp_03 == 0.0 and exp_04 is None
    transfer_fee = round(140 * TRANSFER_COST_EUR, 2)
    return [
        ("MOV-21-01", "2026-12", "STR-01", "SKU-8840", 0.0, 0, exp_01, 0.0, 220.0, 3840.0, "Hold baseline on verified Flagship-North lot."),
        ("MOV-21-02", "2026-12", "STR-02", "SKU-8840", 0.0, 0, exp_02, 0.0, 132.0, 1920.0, "Hold baseline in stockout-constrained Hub-Central."),
        ("MOV-21-03", "2026-12", "STR-03", "SKU-8840", 0.0, 0, exp_03, 0.0, 96.0, 1432.0, "Store-West blocked at 0 exportable units by 10-unit ringfence."),
        ("MOV-21-04", "2026-12", "STR-04", "SKU-8840", 0.0, 0, None, None, None, None, "Store-Harbor RFID cycle count is 47 d (> 30 d ceiling); margin Unknown."),
        ("MOV-21-05", "2026-12", "STR-01", "SKU-8840", 0.0, -140, 50.0, 0.0, 180.0, 3640.0, f"Donor ships 140 u above 30 u ringfence ({transfer_fee} EUR shuttle)."),
        ("MOV-21-06", "2026-12", "STR-02", "SKU-8840", 0.0, 80, 86.0, 0.0, 164.0, 4200.0, "Hub-Central captures full-price unmet seasonal demand."),
        ("MOV-21-07", "2026-12", "STR-03", "SKU-8840", 0.0, 60, 59.0, 0.0, 128.0, 3032.0, "Store-West replenished without breaching BOPIS floor."),
        ("MOV-21-08", "2026-12", "STR-01", "SKU-8842", 30.0, 0, 120.0, 1680.0, 944.0, 1680.0, "Chain -30% markdown cannibalises 1,680 EUR on sibling SKU-8842."),
    ]


def _decisions():
    moves = {r[0]: r for r in _allocation_moves()}
    m01_base = moves["MOV-21-01"][9]
    m05_scen = moves["MOV-21-05"][9]
    m02_base = moves["MOV-21-02"][9]
    m06_scen = moves["MOV-21-06"][9]
    m03_base = moves["MOV-21-03"][9]
    m07_scen = moves["MOV-21-07"][9]

    note = "Realised seasonal cohort net margin after cannibalisation, return surge and transfer logistics."
    unk = "Store STR-04 RFID cycle count is 47 days old, so exportable margin is Unknown."
    rows = []

    def add(period, segment, entity, metric, unit, base, scen, ev):
        ordinal = len(rows) + 1
        rows.append((
            ordinal,
            period,
            segment,
            entity,
            metric,
            unit,
            base,
            scen,
            ev,
            f"DEC-21-{ordinal:02d}",
        ))

    primary_curr = [
        ("Flagships", "STR-01", m01_base, m05_scen, note),
        ("Flagships", "STR-04", None, None, f"{note} {unk}"),
        ("Flagships", "SKU-8840", 2480.0, 3190.0, note),
        ("Flagships", "SKU-8842", 1680.0, 1680.0, note),
        ("Suburban", "STR-02", m02_base, m06_scen, note),
        ("Suburban", "STR-03", m03_base, m07_scen, note),
        ("Suburban", "BOPIS-Pool", 960.0, 960.0, note),
        ("Suburban", "Lane-North", 0.0, -588.0, "Inter-store transfer shuttle and split-parcel logistics drag."),
    ]
    for seg, ent, b, s, ev in primary_curr:
        add("2026-12", seg, ent, "realised_margin", "EUR", b, s, ev)

    primary_prior = [
        ("Flagships", "STR-01", 3686.4, 3494.4, f"{note} Prior comparative window (2026-11)."),
        ("Flagships", "STR-04", 1075.2, None, f"{note} {unk}"),
        ("Flagships", "SKU-8840", 2380.8, 2807.2, f"{note} Prior comparative window (2026-11)."),
        ("Flagships", "SKU-8842", 1478.4, 1612.8, f"{note} Prior comparative window (2026-11)."),
        ("Suburban", "STR-02", 1843.2, 4032.0, f"{note} Prior comparative window (2026-11)."),
        ("Suburban", "STR-03", 1374.72, 2668.16, f"{note} Prior comparative window (2026-11)."),
        ("Suburban", "BOPIS-Pool", 844.8, 921.6, f"{note} Prior comparative window (2026-11)."),
        ("Suburban", "Lane-North", 0.0, -564.48, "Prior-month shuttle cost across northern replenishment corridor."),
    ]
    for seg, ent, b, s, ev in primary_prior:
        add("2026-11", seg, ent, "realised_margin", "EUR", b, s, ev)

    exp_note = "Backroom stock eligible for inter-store transfer above BOPIS and display ringfences."
    for seg, ent, b, s, ev in [
        ("Flagships", "STR-01", 190.0, 50.0, exp_note),
        ("Flagships", "STR-04", None, None, f"{exp_note} {unk}"),
        ("Suburban", "STR-02", 6.0, 86.0, exp_note),
        ("Suburban", "STR-03", 0.0, 59.0, exp_note),
    ]:
        add("2026-12", seg, ent, "exportable_units", "units", b, s, ev)

    can_note = "Full-price margin lost on sibling SKU-8842 during promotional markdowns."
    for seg, ent, b, s in [
        ("Flagships", "STR-01", 0.0, 820.0),
        ("Flagships", "SKU-8842", 0.0, 1680.0),
        ("Suburban", "STR-02", 0.0, 460.0),
        ("Suburban", "STR-03", 0.0, 400.0),
    ]:
        add("2026-12", seg, ent, "cannibalisation_drag", "EUR", b, s, can_note)

    return rows


def generate():
    return {
        "store": (STORE_SCHEMA, list(STORES)),
        "sku_lot": (SKU_LOT_SCHEMA, list(SKUS)),
        "allocation_move": (ALLOCATION_MOVE_SCHEMA, _allocation_moves()),
        "decision": (DECISION_SCHEMA, _decisions()),
    }
