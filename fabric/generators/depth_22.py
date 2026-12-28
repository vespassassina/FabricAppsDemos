"""Deterministic synthetic depth model for 22 AI FinOps, GPU Quota & Carbon Twin.

Computes liquid-cooled H100 GPU pod KV-cache memory watermarks, reserved PTU
spillover EUR/h vs hydro-backed batch shifting, and PUE-adjusted Scope-2 carbon,
while keeping silent Redfish/DCIM meter PDU-SE04 (POD-SE04) explicitly Unknown.
"""

DECISION_SCHEMA = (
    "ordinal long,period string,segment string,entity string,metric string,"
    "unit string,baseline double,scenario double,evidence string,sourcekey string"
)

GPU_POD_SCHEMA = (
    "podid string,region string,tier string,hbmcapacitygb double,smcomputepct double,"
    "pue double,carbongperkwh double,telemetrystate string"
)

WORKLOAD_SCHEMA = (
    "workloadid string,podid string,latencyclass string,contextceilingk long,"
    "activetokm double,reservedcaptokm double,slottftms double"
)

ROUTING_CUT_SCHEMA = (
    "cutid string,period string,policy string,podid string,kvcachepct double,"
    "powerkw double,spillovereur double,scope2kgh double,evidence string"
)

PAYG_EUR_PER_1M = 4.2

PODS = [
    ("POD-DE01", "DE-West", "Interactive PTU", 80.0, 54.0, 1.34, 380.0, "Live"),
    ("POD-DE02", "DE-West", "Spillover PAYG", 80.0, 78.0, 1.34, 380.0, "Live"),
    ("POD-SE03", "SE-Central", "Reserved PTU", 80.0, 31.0, 1.12, 28.0, "Live"),
    ("POD-SE04", "SE-Central", "Reserved PTU", 80.0, None, 1.12, 28.0, "Silent > 90s"),
]

WORKLOADS = [
    ("WL-RAG", "POD-DE01", "Interactive", 32, 310.0, 310.0, 350.0),
    ("WL-COPILOT", "POD-DE02", "Interactive", 32, 180.0, 180.0, 350.0),
    ("WL-BATCH", "POD-DE02", "Batch-4h", 16, 420.0, 0.0, 2400.0),
    ("WL-EVAL", "POD-SE04", "Batch-6h", 32, 0.0, 240.0, 2400.0),
]


def _scope2_kg(power_kw, pue, g_per_kwh):
    if power_kw is None:
        return None
    return round((power_kw * pue * g_per_kwh) / 1000.0, 1)


def _routing_cuts():
    pod_map = {r[0]: r for r in PODS}
    cuts = []
    specs = [
        ("CUT-22-01", "2026-12", "Pin DE-West", "POD-DE01", 96.0, 160.4, round(266.67 * PAYG_EUR_PER_1M, 0), "KV-cache at 96% HBM despite 54% SM compute."),
        ("CUT-22-02", "2026-12", "Pin DE-West", "POD-DE02", 88.0, 156.7, round(153.33 * PAYG_EUR_PER_1M, 0), "Batch embeddings spilling into DE-West PAYG pool."),
        ("CUT-22-03", "2026-12", "Pin DE-West", "POD-SE03", 42.0, 118.0, 0.0, "Idle hydro-backed PTU headroom in SE-Central."),
        ("CUT-22-04", "2026-12", "Pin DE-West", "POD-SE04", None, None, None, "Rack meter PDU-SE04 silent > 90 s; placement quarantined as Unknown."),
        ("CUT-22-05", "2026-12", "Shift SE-Central", "POD-DE01", 68.0, 135.7, 216.0, "Interactive RAG pinned in DE-West below 350 ms TTFT SLO."),
        ("CUT-22-06", "2026-12", "Shift SE-Central", "POD-DE02", 54.0, 112.7, 120.0, "340M tok/h batch drained to SE-Central reserved PTUs."),
        ("CUT-22-07", "2026-12", "Shift SE-Central", "POD-SE03", 79.0, 162.6, 0.0, "SE-Central absorbs shifted batch at 28 gCO2/kWh and 0 EUR spillover."),
        ("CUT-22-08", "2026-12", "Shift SE-Central", "POD-SE04", None, None, None, "POD-SE04 remains excluded while PDU-SE04 telemetry is silent."),
    ]
    for cut_id, period, policy, pod_id, kv_pct, kw, spill, ev in specs:
        _, _, _, _, _, pue, carbon_g, _ = pod_map[pod_id]
        cuts.append((cut_id, period, policy, pod_id, kv_pct, kw, spill, _scope2_kg(kw, pue, carbon_g), ev))
    return cuts


def _decisions():
    cuts = {r[0]: r for r in _routing_cuts()}
    note = "Hourly PAYG token spillover above reserved PTU envelopes per liquid-cooled GPU pod."
    unk = "Rack meter PDU-SE04 is silent over 90 s, so POD-SE04 telemetry is Unknown."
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
            f"DEC-22-{ordinal:02d}",
        ))

    primary_curr = [
        ("DE-West", "POD-DE01", cuts["CUT-22-01"][6], cuts["CUT-22-05"][6], note),
        ("DE-West", "POD-DE02", cuts["CUT-22-02"][6], cuts["CUT-22-06"][6], note),
        ("DE-West", "WL-COPILOT", 410.0, 216.0, note),
        ("DE-West", "WL-RAG", 710.0, 120.0, note),
        ("SE-Central", "POD-SE03", cuts["CUT-22-03"][6], cuts["CUT-22-07"][6], note),
        ("SE-Central", "POD-SE04", None, None, f"{note} {unk}"),
        ("SE-Central", "WL-BATCH", 520.0, 0.0, note),
        ("SE-Central", "WL-EVAL", 124.0, 0.0, note),
    ]
    for seg, ent, b, s, ev in primary_curr:
        add("2026-12", seg, ent, "spillover_cost", "EUR/h", b, s, ev)

    primary_prior = [
        ("DE-West", "POD-DE01", 1075.2, 207.36, f"{note} Prior comparative window (2026-11)."),
        ("DE-West", "POD-DE02", 618.24, 105.6, f"{note} Prior comparative window (2026-11)."),
        ("DE-West", "WL-COPILOT", 360.8, 207.36, f"{note} Prior comparative window (2026-11)."),
        ("DE-West", "WL-RAG", 681.6, 115.2, f"{note} Prior comparative window (2026-11)."),
        ("SE-Central", "POD-SE03", 0.0, 0.0, f"{note} Prior comparative window (2026-11)."),
        ("SE-Central", "POD-SE04", 0.0, None, f"{note} {unk}"),
        ("SE-Central", "WL-BATCH", 499.2, 0.0, f"{note} Prior comparative window (2026-11)."),
        ("SE-Central", "WL-EVAL", 109.12, 0.0, f"{note} Prior comparative window (2026-11)."),
    ]
    for seg, ent, b, s, ev in primary_prior:
        add("2026-11", seg, ent, "spillover_cost", "EUR/h", b, s, ev)

    kv_note = "Peak HBM3e KV-cache memory watermark across active context windows."
    for seg, ent, b, s, ev in [
        ("DE-West", "POD-DE01", 96.0, 68.0, kv_note),
        ("DE-West", "POD-DE02", 88.0, 54.0, kv_note),
        ("SE-Central", "POD-SE03", 42.0, 79.0, kv_note),
        ("SE-Central", "POD-SE04", None, None, f"{kv_note} {unk}"),
    ]:
        add("2026-12", seg, ent, "kv_cache_occupancy", "%", b, s, ev)

    c_note = "PUE-adjusted regional Scope-2 operational carbon emission rate."
    for seg, ent, b, s in [
        ("DE-West", "POD-DE01", cuts["CUT-22-01"][7], cuts["CUT-22-05"][7]),
        ("DE-West", "POD-DE02", cuts["CUT-22-02"][7], cuts["CUT-22-06"][7]),
        ("SE-Central", "POD-SE03", cuts["CUT-22-03"][7], cuts["CUT-22-07"][7]),
        ("SE-Central", "WL-BATCH", 46.2, 5.1),
    ]:
        add("2026-12", seg, ent, "scope2_carbon_rate", "kgCO2/h", b, s, c_note)

    return rows


def generate():
    return {
        "gpu_pod": (GPU_POD_SCHEMA, list(PODS)),
        "workload": (WORKLOAD_SCHEMA, list(WORKLOADS)),
        "routing_cut": (ROUTING_CUT_SCHEMA, _routing_cuts()),
        "decision": (DECISION_SCHEMA, _decisions()),
    }
