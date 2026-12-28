"""
5G RAN & Fiber Slice Twin depth_v1 snapshot (D70, brief 18).

Standalone standard-library module. generate() returns
{lowercase table name: (spark ddl, rows)}. No files, clocks or randomness.

Story: Four DWDM optical transport spans (Span-N2, Span-M1, Span-E4, Span-S1),
three distributed-unit compute pools, six 5G NR sectors, enterprise URLLC
network slices, and 15-minute TWAMP latency histograms. At 09:20 CET, Span-N2
hits 96% utilization (causing shared transport p99 latency breaches on
Harbor-Alpha and Harbor-Beta despite clean >18 dB SINR), Midtown-Alpha hits RF
interference (4.2 dB SINR on Span-M1 at 41% util), East-Port is inside planned
maintenance window MW-409 (0 billable breach minutes), and Docklands-09 has a
silent TWAMP collector kept as None (Unknown).
"""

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


TRANSPORT_SPANS = (
    ("Span-N2", "Harbor DWDM Ring North", 18.4, 96.0, 9.2, 2.8, "Congested"),
    ("Span-M1", "Midtown Metro Fiber", 11.2, 41.0, 0.8, 5.4, "Healthy"),
    ("Span-E4", "East Port Spur", 14.8, 52.0, 1.1, 4.9, "Maintenance MW-409"),
    ("Span-S1", "South Logistics Ring", 21.0, 38.0, 0.8, 6.1, "Healthy"),
)

DU_POOLS = (
    ("DU-NORTH-01", "Span-N2", "Harbor Edge DC", 64, 78.5, 42.0),
    ("DU-MID-01", "Span-M1", "Midtown Central CO", 64, 64.0, 35.0),
    ("DU-EAST-01", "Span-E4", "East Port Crane Gate", 32, 51.2, 38.0),
    ("DU-SOUTH-01", "Span-S1", "South Rail Hub", 32, 44.8, 31.0),
)

SECTORS = (
    ("SEC-HA", "DU-NORTH-01", "Span-N2", "Harbor-Alpha", 3500, 19.4, 62.0, "Transport SLA breach"),
    ("SEC-HB", "DU-NORTH-01", "Span-N2", "Harbor-Beta", 3500, 18.8, 58.0, "Transport SLA breach"),
    ("SEC-MA", "DU-MID-01", "Span-M1", "Midtown-Alpha", 3500, 4.2, 89.0, "RF interference breach"),
    ("SEC-EA", "DU-EAST-01", "Span-E4", "East-Port", 3500, 17.5, 54.0, "Maintenance MW-409"),
    ("GNB-09", "DU-NORTH-01", "Span-N2", "Docklands-09", 3500, None, None, "Silent TWAMP probe"),
    ("SEC-SA", "DU-SOUTH-01", "Span-S1", "South-Yard", 3500, 20.1, 46.0, "Healthy"),
)

NETWORK_SLICES = (
    ("SLICE-URLLC-HA", "SEC-HA", "URLLC Crane Control", 10.0, 16.0, 35.0, "Breaching"),
    ("SLICE-URLLC-HB", "SEC-HB", "URLLC AGV Fleet", 10.0, 16.0, 35.0, "Breaching"),
    ("SLICE-URLLC-MA", "SEC-MA", "URLLC Grid Teleprotection", 10.0, 18.0, 40.0, "Breaching"),
    ("SLICE-URLLC-EA", "SEC-EA", "URLLC Automated Quay", 10.0, 14.0, 30.0, "Maintenance exempt"),
    ("SLICE-URLLC-DK", "GNB-09", "URLLC Cold-Store Robotics", 10.0, None, 30.0, "Unknown"),
    ("SLICE-URLLC-SA", "SEC-SA", "URLLC Intermodal Shunt", 10.0, 8.0, 25.0, "Compliant"),
)

SLA_TICKETS = (
    ("TKT-601", "SLICE-URLLC-HA", "Port Robotics Tier-1", 15, 4500.0, "Open - transport Span-N2"),
    ("TKT-602", "SLICE-URLLC-HB", "Harbor AGV Tier-1", 15, 4500.0, "Open - transport Span-N2"),
    ("TKT-603", "SLICE-URLLC-MA", "Metro Grid Tier-1", 25, 7500.0, "Open - RF SINR 4.2 dB"),
    ("TKT-604", "SLICE-URLLC-EA", "East Quay Tier-2", 0, 0.0, "Exempt - MW-409 window"),
    ("TKT-605", "SLICE-URLLC-DK", "Docklands Tier-1", 0, 0.0, "Pending - silent collector"),
    ("TKT-606", "SLICE-URLLC-SA", "South Rail Tier-2", 0, 0.0, "Closed - compliant"),
)


def _twamp_windows():
    for day in range(16, 20):
        for slot in range(96):
            hh = slot // 4
            mm = (slot % 4) * 15
            stamp = f"2026-12-{day:02d}T{hh:02d}:{mm:02d}Z"
            burst = day == 19 and slot in (37, 38)
            for si, (slic, sec, _, _, base_p99, _, _) in enumerate(NETWORK_SLICES):
                wkey = f"TW-{day:02d}{hh:02d}{mm:02d}-{sec}"
                if sec == "GNB-09" and day == 19 and 36 <= slot <= 39:
                    yield (wkey, slic, sec, stamp, None, 0, 0, 0)
                    continue
                ref = 7.8 if base_p99 is None else (base_p99 if burst else min(8.6, base_p99 * 0.55))
                p99 = round(ref + 0.6 * (_u(21, day, slot, si) - 0.5), 2)
                b4 = 320 if p99 > 10.0 else 410
                b8 = 140 if p99 > 10.0 else 86
                b16 = 40 if p99 > 10.0 else 4
                yield (wkey, slic, sec, stamp, p99, b4, b8, b16)


def _decisions():
    return [
        (1, "2026-12-19T09:20Z", "Span-N2", "Harbor-Alpha", "Histogram Pooled p99 Latency", "ms", 16.0, 7.6,
         "Rerouting best-effort eMBB backhaul off Span-N2 to Span-S1 cuts queue delay from 9.2 ms to 1.4 ms without radio retuning.",
         "tel-dec-ha-p99"),
        (2, "2026-12-19T09:20Z", "Span-N2", "Harbor-Beta", "Histogram Pooled p99 Latency", "ms", 16.0, 7.8,
         "Correlated Span-N2 optical congestion clears simultaneously across both Harbor sectors once DWDM ring protection activates.",
         "tel-dec-hb-p99"),
        (3, "2026-12-19T09:20Z", "Span-M1", "Midtown-Alpha", "Histogram Pooled p99 Latency", "ms", 18.0, 8.9,
         "Span-M1 is uncongested (41%); dynamic PRB preemption + inter-cell interference blanking lifts SINR from 4.2 dB to 13.5 dB.",
         "tel-dec-ma-p99"),
        (4, "2026-12-19T09:20Z", "Span-E4", "East-Port", "Billable Breach Minutes", "min", 0.0, 0.0,
         "Approved change window MW-409 excludes East-Port latency elevation from enterprise SLA penalty billing.",
         "tel-dec-ea-mw409"),
        (5, "2026-12-19T09:20Z", "Span-N2", "Docklands-09", "Histogram Pooled p99 Latency", "ms", None, None,
         "TWAMP reflector GNB-09 stopped emitting; slice latency stays Unknown rather than 0 ms compliant.",
         "tel-dec-dk-silent"),
        (6, "2026-12-19T09:20Z", "URLLC Fleet", "All Active Slices", "Billable Breach Minutes", "min", 45.0, 0.0,
         "Combined DWDM ring protection on Span-N2 and PRB preemption on Midtown-Alpha eliminates billable breach minutes.",
         "tel-dec-fleet-breach"),
        (7, "2026-12-19T09:20Z", "Span-N2", "Harbor-Alpha", "Transport Queue Delay", "ms", 9.2, 1.4,
         "Offloading eMBB crane video traffic from Span-N2 drains packet buffer queue delay.",
         "tel-dec-ha-qdelay"),
        (8, "2026-12-19T09:20Z", "Span-M1", "Midtown-Alpha", "Radio SINR", "dB", 4.2, 13.5,
         "Coordinated PRB blanking suppresses adjacent-sector crane telemetry interference.",
         "tel-dec-ma-sinr"),
        (9, "2026-12-19T09:20Z", "Span-S1", "South-Rail", "Histogram Pooled p99 Latency", "ms", 6.8, 7.2,
         "Absorbing rerouted Harbor eMBB traffic nudges South-Rail p99 by +0.4 ms, safely below 10.0 ms SLA.",
         "tel-dec-sr-p99"),
        (10, "2026-12-19T09:20Z", "Span-N2", "Harbor-Alpha", "SLA Credit Exposure", "EUR k", 18.5, 0.0,
         "Clearing Span-N2 contention prevents automated crane URLLC SLA penalty credit.",
         "tel-dec-ha-credit"),
        (11, "2026-12-19T09:20Z", "Span-M1", "Midtown-Alpha", "SLA Credit Exposure", "EUR k", 12.0, 0.0,
         "Restoring Midtown-Alpha robotics slice below 10 ms protects quarterly enterprise credit cap.",
         "tel-dec-ma-credit"),
        (12, "2026-12-19T09:20Z", "Span-E4", "East-Port", "SLA Credit Exposure", "EUR k", 0.0, 0.0,
         "Approved maintenance ticket MW-409 suspends credit accrual during microwave swap.",
         "tel-dec-ea-credit"),
        (13, "2026-12-19T09:05Z", "Span-N2", "Harbor-Alpha", "Histogram Pooled p99 Latency", "ms", 11.4, 7.4,
         "Pre-burst 09:05Z TWAMP window captures initial container-vessel crane handoff surge.",
         "tel-dec-0905-ha-p99"),
        (14, "2026-12-19T09:05Z", "Span-N2", "Harbor-Beta", "Histogram Pooled p99 Latency", "ms", 11.1, 7.5,
         "Harbor-Beta tracks Harbor-Alpha within 0.3 ms, proving shared Span-N2 transport bottleneck.",
         "tel-dec-0905-hb-p99"),
        (15, "2026-12-19T09:05Z", "Span-M1", "Midtown-Alpha", "Histogram Pooled p99 Latency", "ms", 13.2, 8.4,
         "Midtown-Alpha interference onset visible in 09:05Z 16-ms histogram tail bin.",
         "tel-dec-0905-ma-p99"),
        (16, "2026-12-19T09:05Z", "Span-N2", "Docklands-09", "Histogram Pooled p99 Latency", "ms", 8.1, 7.9,
         "At 09:05Z reflector GNB-09 reported 8.1 ms p99 before losing PTP sync at 09:11Z.",
         "tel-dec-0905-dk-p99"),
        (17, "2026-12-19T09:05Z", "Span-N2", "Harbor-Alpha", "Transport Queue Delay", "ms", 5.8, 1.3,
         "Optical ring protection pre-switch keeps 09:05Z transport queue below 1.5 ms.",
         "tel-dec-0905-ha-qdelay"),
        (18, "2026-12-19T09:05Z", "Span-M1", "Midtown-Alpha", "Radio SINR", "dB", 6.8, 13.8,
         "Early uplink power-control step plus PRB blanking stabilizes 09:05Z SINR.",
         "tel-dec-0905-ma-sinr"),
        (19, "2026-12-19T09:05Z", "URLLC Fleet", "All Active Slices", "Billable Breach Minutes", "min", 15.0, 0.0,
         "First 15-minute breach window avoided when DWDM + PRB policies trigger at 09:05Z.",
         "tel-dec-0905-fleet-breach"),
        (20, "2026-12-19T09:05Z", "URLLC Fleet", "All Active Slices", "SLA Credit Exposure", "EUR k", 10.2, 0.0,
         "Early remediation eliminates initial SLA penalty tranche across Harbor and Midtown.",
         "tel-dec-0905-fleet-credit"),
        (21, "2026-12-18T09:20Z", "Span-N2", "Harbor-Alpha", "Histogram Pooled p99 Latency", "ms", 7.9, 7.5,
         "Prior-day 09:20Z reference window shows nominal sub-8 ms URLLC performance.",
         "tel-dec-d18-ha-p99"),
        (22, "2026-12-18T09:20Z", "Span-M1", "Midtown-Alpha", "Radio SINR", "dB", 13.1, 13.6,
         "Prior-day Midtown-Alpha radio floor clean prior to crane RF repeater misconfiguration.",
         "tel-dec-d18-ma-sinr"),
        (23, "2026-12-18T09:20Z", "Span-N2", "Docklands-09", "Histogram Pooled p99 Latency", "ms", 8.0, 7.8,
         "Prior-day Docklands-09 TWAMP session active with zero silent intervals.",
         "tel-dec-d18-dk-p99"),
        (24, "2026-12-18T09:20Z", "URLLC Fleet", "All Active Slices", "Billable Breach Minutes", "min", 0.0, 0.0,
         "Zero billable URLLC SLA breach minutes recorded across all slices on 2026-12-18.",
         "tel-dec-d18-fleet-breach"),
    ]


def generate():
    return {
        "transport_span": (
            "spankey string,corridor string,length_km double,util_pct double,queue_delay_ms double,optical_margin_db double,span_state string",
            list(TRANSPORT_SPANS),
        ),
        "du_pool": (
            "poolkey string,spankey string,site string,compute_cores long,cpu_load_pct double,ptp_sync_ns double",
            list(DU_POOLS),
        ),
        "sector": (
            "sectorkey string,poolkey string,spankey string,sector_name string,band_mhz long,sinr_db double,prb_pct double,sector_state string",
            list(SECTORS),
        ),
        "network_slice": (
            "slicekey string,sectorkey string,sst_class string,sla_p99_ms double,observed_p99_ms double,reserved_prb_pct double,slice_state string",
            list(NETWORK_SLICES),
        ),
        "sla_ticket": (
            "ticketkey string,slicekey string,enterprise_tier string,billable_breach_min long,credit_risk_eur double,ticket_state string",
            list(SLA_TICKETS),
        ),
        "twamp_window": (
            "windowkey string,slicekey string,sectorkey string,utc_window string,p99_ms double,bin_4ms long,bin_8ms long,bin_16ms long",
            _twamp_windows(),
        ),
        "decision": (DECISION_SCHEMA, _decisions()),
    }
