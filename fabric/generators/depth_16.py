"""
Grid & BESS Dispatch depth_v1 snapshot (D70, brief 16).

Standalone standard-library module. generate() returns
{lowercase table name: (spark ddl, rows)}. No files, clocks or randomness:
every value comes from deterministic arithmetic and integer hashing.

Story: Two substation buses (Bus-A, Bus-B), six feeders (FDR-01..FDR-06),
four BESS racks, contracted curtailment orders, and 14 days of 15-minute
SCADA dispatch intervals. At the 18:15 CET peak, FDR-04 hits 20.0 MVA
(16.0 MW active + 12.0 MVAr reactive = 100.0% thermal rating), FDR-02 is
curtailed under market order ORD-19, and FDR-06 has a silent RTU whose
telemetry stays None rather than zero.
"""
import math

_M = (1 << 64) - 1
DECISION_SCHEMA = (
    "ordinal long,period string,segment string,entity string,metric string,"
    "unit string,baseline double,scenario double,evidence string,sourcekey string"
)


def _h(*xs):
    x = 0x9E3779B97F4A7C15
    for v in xs:
        x = ((x ^ v) * 0xBF58476D1CE4E5B9) & _M
        x ^= x >> 31
        x = (x * 0x94D049BB133111EB) & _M
        x ^= x >> 29
    return x


def _u(*xs):
    return (_h(*xs) >> 11) / float(1 << 53)


SUBSTATIONS = (
    ("Bus-A", "West Ring 110/20 kV", "West", 36.0, 96.4),
    ("Bus-B", "North Industrial 110/20 kV", "North", 35.0, 91.8),
)

FEEDERS = (
    ("FDR-01", "Bus-A", "Civic Hospital Ring", 18.0, 12.2, 3.8, 70.9, "Within rating"),
    ("FDR-02", "Bus-A", "Solar Park West", 18.0, 7.5, 2.0, 43.1, "Curtailed (ORD-19)"),
    ("FDR-03", "Bus-A", "Transit Traction", 16.0, 11.4, 4.1, 75.7, "Within rating"),
    ("FDR-04", "Bus-B", "North Industrial", 20.0, 16.0, 12.0, 100.0, "Thermal overload"),
    ("FDR-05", "Bus-B", "Foundry Induction", 18.0, 14.4, 6.9, 88.7, "Thermal watch"),
    ("FDR-06", "Bus-B", "East Harbor", 15.0, None, None, None, "Silent RTU"),
)

BESS_UNITS = (
    ("BESS-A1", "FDR-01", "Bus-A", 12.0, 4.0, 68.0, 30.0, 4.195),
    ("BESS-A2", "FDR-02", "Bus-A", 16.0, 5.0, 74.0, 30.0, 6.477),
    ("BESS-B1", "FDR-04", "Bus-B", 20.0, 6.0, 62.0, 30.0, 5.888),
    ("BESS-B2", "FDR-05", "Bus-B", 15.0, 4.5, 58.0, 30.0, 3.864),
)

MARKET_ORDERS = (
    ("ORD-19", "BESS-A2", "INT-1815-FDR-02", "Contracted solar curtailment", 3.0, 74.5, "Active"),
    ("ORD-21", "BESS-A1", "INT-1815-FDR-01", "FCR primary frequency reserve", 1.2, 92.0, "Reserved"),
    ("ORD-24", "BESS-B1", "INT-1815-FDR-04", "Bus-B reactive + active peak shave", 4.5, 118.0, "Proposed"),
    ("ORD-25", "BESS-B2", "INT-1815-FDR-05", "Foundry ramp support", 2.0, 112.5, "Proposed"),
    ("ORD-27", "BESS-A2", "INT-1845-FDR-02", "Evening ramp release", 2.0, 68.0, "Scheduled"),
    ("ORD-29", "BESS-B1", "INT-1900-FDR-04", "Post-peak recharge block", 3.5, 41.0, "Scheduled"),
)


def _intervals():
    days = 7
    slots_per_day = 96  # 15-minute intervals across 2026-12-13..2026-12-19
    seq = 0
    for d in range(days):
        day_num = 13 + d
        for s in range(slots_per_day):
            hh = s // 4
            mm = (s % 4) * 15
            stamp = f"2026-12-{day_num:02d}T{hh:02d}:{mm:02d}Z"
            diurnal = 0.72 + 0.28 * math.sin(math.pi * max(0, hh - 5) / 15.0)
            for fi, (fid, bus, _, rated, base_p, base_q, _, _) in enumerate(FEEDERS):
                seq += 1
                ikey = f"INT-{day_num:02d}{hh:02d}{mm:02d}-{fid}"
                # Keep FDR-06 silent on the final evening ramp so RTU loss is visible in SQL/Ontology too.
                if d == days - 1 and 72 <= s <= 75 and fid == "FDR-06":
                    yield (ikey, fid, bus, stamp, None, None, None, 50.0)
                    continue
                ref_p = 9.1 if base_p is None else base_p
                ref_q = 3.4 if base_q is None else base_q
                jitter = (_u(16, d, s, fi) - 0.5) * 0.6
                p_mw = round(max(1.2, ref_p * diurnal + jitter), 3)
                q_mvar = round(max(0.4, ref_q * diurnal + jitter * 0.4), 3)
                s_mva = round(math.hypot(p_mw, q_mvar), 3)
                freq = round(49.96 + 0.08 * _u(17, d, s), 3)
                yield (ikey, fid, bus, stamp, p_mw, q_mvar, s_mva, freq)


def _decisions():
    return [
        (1, "2026-12-19T18:15Z", "Bus-B", "FDR-04", "Apparent Load", "MVA", 20.0, 15.1,
         "Dispatching 4.5 MW + 2.8 MVAr from BESS-B1 drops apparent load from 100.0% to 75.5% of 20 MVA rating.",
         "grid-dec-fdr04-mva"),
        (2, "2026-12-19T18:15Z", "Bus-B", "FDR-04", "Thermal Loading", "pct", 100.0, 75.5,
         "Reactive power contributes 4.0 MVA above active-only MW; vector MVA relief clears thermal alarm.",
         "grid-dec-fdr04-pct"),
        (3, "2026-12-19T18:15Z", "Bus-B", "FDR-05", "Thermal Loading", "pct", 88.7, 78.2,
         "BESS-B2 2.0 MW peak-shave trims Foundry Induction feeder below the 88% watch band.",
         "grid-dec-fdr05-pct"),
        (4, "2026-12-19T18:15Z", "Bus-B", "BESS-B1", "Usable Dispatch Energy", "MWh", 5.888, 3.638,
         "Net of 20% FCR reserve, 10% hardware floor and 92% inverter efficiency after 30 min peak shave.",
         "grid-dec-bessb1-mwh"),
        (5, "2026-12-19T18:15Z", "Bus-A", "FDR-02", "Contracted Curtailment", "MW", 3.0, 3.0,
         "ORD-19 market curtailment stays attributed to dispatch order rather than unexplained feeder loss.",
         "grid-dec-fdr02-ord19"),
        (6, "2026-12-19T18:15Z", "Bus-A", "FDR-01", "Apparent Load", "MVA", 12.778, 12.778,
         "Civic Hospital Ring remains within 18 MVA rating; BESS-A1 stays held for FCR frequency reserve.",
         "grid-dec-fdr01-mva"),
        (7, "2026-12-19T18:15Z", "Bus-B", "FDR-06", "Apparent Load", "MVA", None, None,
         "East Harbor RTU silent since 17:58Z; apparent MVA withheld as Unknown rather than coerced to 0 MVA.",
         "grid-dec-fdr06-silent"),
        (8, "2026-12-19T18:15Z", "Bus-B", "Bus-B", "Confirmed Bus Headroom", "MVA", 2.94, 8.92,
         "Coordinated BESS-B1 and BESS-B2 injection restores N-1 transformer headroom on reporting feeders.",
         "grid-dec-busb-headroom"),
        (9, "2026-12-19T18:15Z", "Bus-A", "FDR-03", "Apparent Load", "MVA", 16.4, 14.9,
         "Hospital ring tie-open shifts 1.5 MVA industrial load off FDR-03 onto Bus-A reserve.",
         "grid-dec-fdr03-mva"),
        (10, "2026-12-19T18:15Z", "Bus-B", "FDR-05", "Apparent Load", "MVA", 17.74, 15.64,
         "BESS-B2 four-quadrant inverter trims both active MW and inductive MVAr on Foundry Induction.",
         "grid-dec-fdr05-mva"),
        (11, "2026-12-19T18:15Z", "Bus-A", "BESS-A1", "Usable Dispatch Energy", "MWh", 7.36, 7.36,
         "BESS-A1 remains locked on primary FCR-N frequency containment with 20% statutory floor intact.",
         "grid-dec-bessa1-mwh"),
        (12, "2026-12-19T18:15Z", "Bus-B", "BESS-B2", "Usable Dispatch Energy", "MWh", 4.416, 3.416,
         "BESS-B2 contributes 1.0 MWh energy across the 30-minute evening peak window.",
         "grid-dec-bessb2-mwh"),
        (13, "2026-12-19T18:15Z", "Bus-A", "Bus-A", "Confirmed Bus Headroom", "MVA", 9.82, 11.32,
         "Bus-A transformer bank stays well inside 45 MVA ONAN rating throughout peak dispatch.",
         "grid-dec-busa-headroom"),
        (14, "2026-12-19T18:15Z", "Bus-B", "FDR-04", "Reactive Margin", "MVAr", 0.0, 2.8,
         "Capacitor bank step plus BESS-B1 reactive injection restores 2.8 MVAr voltage stability margin.",
         "grid-dec-fdr04-mvar"),
        (15, "2026-12-19T17:30Z", "Bus-B", "FDR-04", "Apparent Load", "MVA", 16.26, 13.85,
         "Pre-peak 17:30Z ramp cut shows early reactive climb on FDR-04 before 18:15Z thermal crest.",
         "grid-dec-1730-fdr04-mva"),
        (16, "2026-12-19T17:30Z", "Bus-B", "FDR-04", "Thermal Loading", "pct", 81.3, 69.25,
         "Early BESS-B1 pre-dispatch at 17:30Z holds feeder loading under 70% ahead of evening ramp.",
         "grid-dec-1730-fdr04-pct"),
        (17, "2026-12-19T17:30Z", "Bus-B", "FDR-05", "Thermal Loading", "pct", 76.4, 71.0,
         "Foundry arc-furnace melt phase starts at 17:30Z within normal thermal band.",
         "grid-dec-1730-fdr05-pct"),
        (18, "2026-12-19T17:30Z", "Bus-B", "FDR-06", "Apparent Load", "MVA", 9.714, 9.714,
         "At 17:30Z East Harbor RTU was still reporting 9.1 MW and 3.4 MVAr prior to 17:58Z comms loss.",
         "grid-dec-1730-fdr06-mva"),
        (19, "2026-12-19T17:30Z", "Bus-A", "FDR-01", "Apparent Load", "MVA", 10.852, 10.852,
         "Civic Hospital Ring baseline afternoon load at 17:30Z SCADA snapshot.",
         "grid-dec-1730-fdr01-mva"),
        (20, "2026-12-19T17:30Z", "Bus-A", "FDR-02", "Contracted Curtailment", "MW", 1.5, 1.5,
         "First tranche of ORD-19 demand-response block active at 1.5 MW during 17:30Z interval.",
         "grid-dec-1730-fdr02-ord19"),
        (21, "2026-12-19T17:30Z", "Bus-B", "BESS-B1", "Usable Dispatch Energy", "MWh", 6.256, 5.888,
         "State of energy at 17:30Z following midday solar charging cycle.",
         "grid-dec-1730-bessb1-mwh"),
        (22, "2026-12-19T17:30Z", "Bus-B", "Bus-B", "Confirmed Bus Headroom", "MVA", 6.45, 9.85,
         "All Bus-B feeders reporting at 17:30Z yield verified N-1 substation margin.",
         "grid-dec-1730-busb-headroom"),
        (23, "2026-12-18T18:15Z", "Bus-B", "FDR-04", "Apparent Load", "MVA", 18.9, 14.6,
         "Prior-day evening peak comparison confirms recurring inductive MVAr surge on FDR-04.",
         "grid-dec-d18-fdr04-mva"),
        (24, "2026-12-18T18:15Z", "Bus-B", "FDR-06", "Apparent Load", "MVA", 10.2, 9.8,
         "Prior-day 18:15Z telemetry healthy on FDR-06 before optical RTU transceiver degradation.",
         "grid-dec-d18-fdr06-mva"),
        (25, "2026-12-18T18:15Z", "Bus-A", "FDR-01", "Thermal Loading", "pct", 68.5, 68.5,
         "Prior-day Bus-A hospital ring thermal loading within nominal seasonal envelope.",
         "grid-dec-d18-fdr01-pct"),
        (26, "2026-12-18T18:15Z", "Bus-A", "Bus-A", "Confirmed Bus Headroom", "MVA", 10.4, 11.1,
         "Prior-day Bus-A N-1 transformer headroom verified across all connected feeders.",
         "grid-dec-d18-busa-headroom"),
    ]


def generate():
    return {
        "substation": (
            "substationkey string,name string,region string,rated_mva double,transformer_health_pct double",
            list(SUBSTATIONS),
        ),
        "feeder": (
            "feederkey string,substationkey string,name string,rated_mva double,active_mw double,reactive_mvar double,loading_pct double,status string",
            list(FEEDERS),
        ),
        "bess_unit": (
            "besskey string,feederkey string,substationkey string,capacity_mwh double,max_mw double,soe_pct double,reserve_floor_pct double,usable_mwh double",
            list(BESS_UNITS),
        ),
        "market_order": (
            "orderkey string,besskey string,intervalkey string,service string,dispatch_mw double,price_eur_mwh double,state string",
            list(MARKET_ORDERS),
        ),
        "dispatch_interval": (
            "intervalkey string,feederkey string,substationkey string,utc_slot string,active_mw double,reactive_mvar double,apparent_mva double,freq_hz double",
            _intervals(),
        ),
        "decision": (DECISION_SCHEMA, _decisions()),
    }
