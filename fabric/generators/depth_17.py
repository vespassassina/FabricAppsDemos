"""
Pharma Cold-Chain Release depth_v1 snapshot (D70, brief 17).

Standalone standard-library module. generate() returns
{lowercase table name: (spark ddl, rows)}. No files, clocks or randomness.

Story: GMP biologics cold-chain custody across Basel, Zurich, Frankfurt,
Dublin, and Antwerp. LOT-B201 passes Kelvin MKT and cumulative TOR; LOT-B204
breaches the 24.0 h cumulative TOR budget across two airside handovers (14 h +
11 h = 25 h); LOT-B206 suffers a -0.4 C freeze excursion that arithmetic mean
hides; LOT-B205 carries an expired NIST calibration certificate and a 120 min
telemetry gap, keeping MKT None (Unknown) rather than Eligible.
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


COLD_ROOMS = (
    ("CR-BSL-01", "Basel GMP Vault A", "2-8 C Validated", "Qualified"),
    ("CR-BSL-02", "Basel Quarantine Cage", "2-8 C Segregated", "Qualified"),
    ("CR-ZRH-01", "Zurich Fill-Finish Vault", "2-8 C Validated", "Qualified"),
)

LANES = (
    ("LN-ZRH-BSL", "CR-BSL-01", "Zurich", "Basel Vault", "SwissBio CryoAir", 36),
    ("LN-FRA-BSL", "CR-BSL-01", "Frankfurt", "Basel Airlock", "RhinePharma Cargo", 48),
    ("LN-DUB-BSL", "CR-BSL-01", "Dublin", "Basel Vault", "Celtic ColdLine", 48),
    ("LN-ANR-BSL", "CR-BSL-02", "Antwerp", "Quarantine Cage", "Benelux MedFreight", 36),
)

CONTAINERS = (
    ("CNT-401", "LN-ZRH-BSL", "Envirotainer RKN e1", "Intact", 11.2),
    ("CNT-404", "LN-FRA-BSL", "SkyCell 1500C", "Intact", 10.8),
    ("CNT-406", "LN-DUB-BSL", "PhaseChange PCM-4", "Intact", 4.5),
    ("CNT-405", "LN-ANR-BSL", "Passive Pallet Shipper", "Quarantined", 5.8),
    ("CNT-407", "LN-ZRH-BSL", "Envirotainer RKN e1", "Intact", 5.4),
    ("CNT-408", "LN-FRA-BSL", "SkyCell 1500C", "Intact", 7.6),
)

LOTS = (
    ("LOT-B201", "CNT-401", "mAb-740", 4800, 5.18, 1.0, 4.6, "Eligible"),
    ("LOT-B204", "CNT-404", "mAb-740", 5200, 7.64, 25.0, 5.0, "TOR breach"),
    ("LOT-B206", "CNT-406", "Cell-Vec-19", 2400, 4.41, 0.0, -0.4, "Freeze hold"),
    ("LOT-B205", "CNT-405", "Enzyme-K12", 3600, None, 0.0, None, "Unknown telemetry"),
    ("LOT-B207", "CNT-407", "mAb-740", 4500, 4.92, 0.0, 4.2, "Eligible"),
    ("LOT-B208", "CNT-408", "Cell-Vec-19", 3100, 5.65, 2.0, 3.9, "Eligible"),
)

LOGGERS = (
    ("LOG-901", "CNT-401", "LOT-B201", "NIST-SN-8801", 15, 148, 0),
    ("LOG-904", "CNT-404", "LOT-B204", "NIST-SN-8804", 15, 268, 0),
    ("LOG-906", "CNT-406", "LOT-B206", "NIST-SN-8806", 30, 88, 0),
    ("LOG-905", "CNT-405", "LOT-B205", "NIST-SN-8805", 15, 96, 120),
    ("LOG-907", "CNT-407", "LOT-B207", "NIST-SN-8807", 15, 144, 0),
    ("LOG-908", "CNT-408", "LOT-B208", "NIST-SN-8808", 15, 160, 0),
)

CALIBRATION_CERTS = (
    ("CERT-701", "LOG-901", "METAS Bern", "2027-06-30", 0.15, "Valid"),
    ("CERT-704", "LOG-904", "PTB Braunschweig", "2027-04-15", 0.15, "Valid"),
    ("CERT-706", "LOG-906", "NSAI Dublin", "2027-08-01", 0.20, "Valid"),
    ("CERT-705", "LOG-905", "BELAC Antwerp", "2026-11-30", 0.25, "Expired"),
    ("CERT-707", "LOG-907", "METAS Bern", "2027-09-30", 0.15, "Valid"),
    ("CERT-708", "LOG-908", "PTB Braunschweig", "2027-05-20", 0.15, "Valid"),
)

QP_DISPOSITIONS = (
    ("DISP-501", "LOT-B201", "QP Biologics Basel", 24.0, 23.0, "Release ready"),
    ("DISP-504", "LOT-B204", "QP Biologics Basel", 24.0, -1.0, "Quarantine: cumulative TOR 25.0 h"),
    ("DISP-506", "LOT-B206", "QP ATMP Basel", 24.0, 24.0, "Reject hold: -0.4 C freeze excursion"),
    ("DISP-505", "LOT-B205", "QP Enzymes Basel", 24.0, None, "Withheld: expired cert + 120 min gap"),
    ("DISP-507", "LOT-B207", "QP Biologics Basel", 24.0, 24.0, "Release ready"),
    ("DISP-508", "LOT-B208", "QP ATMP Basel", 24.0, 22.0, "Release ready"),
)


def _traces():
    for li, (logkey, _, lotkey, _, _, count, gap_min) in enumerate(LOGGERS):
        for step in range(count):
            day = 17 + (step // 96)
            rem = step % 96
            hh = rem // 4
            mm = (rem % 4) * 15
            stamp = f"2026-12-{day:02d}T{hh:02d}:{mm:02d}Z"
            tkey = f"TRC-{logkey}-{step + 1:04d}"
            if lotkey == "LOT-B205" and 40 <= step < 48:
                yield (tkey, logkey, lotkey, stamp, None, 48.0)
                continue
            if lotkey == "LOT-B204" and 52 <= step < 152:
                temp = round(10.4 + 0.5 * _u(17, li, step), 2)
            elif lotkey == "LOT-B206" and step in (60, 61):
                temp = -0.4 if step == 60 else 0.2
            elif lotkey == "LOT-B201" and 36 <= step < 40:
                temp = round(9.4 + 1.6 * _u(18, li, step), 2)
            else:
                temp = round(4.6 + 0.7 * (_u(19, li, step) - 0.5), 2)
            rh = round(44.0 + 6.0 * _u(20, li, step), 1)
            yield (tkey, logkey, lotkey, stamp, temp, rh)


def _decisions():
    return [
        (1, "2026-12", "mAb-740", "LOT-B201", "Remaining TOR Budget", "hours", 23.0, 23.0,
         "Kelvin MKT 5.18 C (<= 8.0 C) and 1.0 h cumulative TOR leave 23.0 h stability budget; eligible for QP release.",
         "pharma-dec-b201-tor"),
        (2, "2026-12", "mAb-740", "LOT-B204", "Cumulative TOR Excursion", "hours", 25.0, 14.0,
         "Pre-conditioning airlock transfer at Frankfurt eliminates the 11.0 h Basel tarmac queue and keeps lot inside 24.0 h TOR.",
         "pharma-dec-b204-tor"),
        (3, "2026-12", "mAb-740", "LOT-B204", "Releaseable Vials", "vials", 0.0, 5200.0,
         "Under baseline custody LOT-B204 stays quarantined (25.0 h > 24.0 h); active container lane unlocks 5,200 vials.",
         "pharma-dec-b204-vials"),
        (4, "2026-12", "Cell-Vec-19", "LOT-B206", "Minimum Probe Temperature", "degC", -0.4, 3.8,
         "Switching Dublin CryoPack from over-chilled PCM-0 bricks to conditioned +4 C phase packs prevents sub-zero denaturation.",
         "pharma-dec-b206-minc"),
        (5, "2026-12", "Enzyme-K12", "LOT-B205", "Haynes Kelvin MKT", "degC", None, None,
         "CERT-705 expired 2026-11-30 with a 120 min gap; MKT remains Unknown until physical stability assay completes.",
         "pharma-dec-b205-mkt"),
        (6, "2026-12", "Biologics Vault", "Basel GMP", "Confirmed Eligible Vials", "vials", 12400.0, 17600.0,
         "Total release-ready vials across LOT-B201, LOT-B207, LOT-B208 plus remediated Frankfurt active lane.",
         "pharma-dec-vault-vials"),
        (7, "2026-12", "mAb-740", "LOT-B201", "Haynes Kelvin MKT", "degC", 5.18, 4.92,
         "Arrhenius activation-energy weighted MKT across Origin Vault and Basel Airlock custody legs.",
         "pharma-dec-b201-mkt"),
        (8, "2026-12", "mAb-740", "LOT-B204", "Haynes Kelvin MKT", "degC", 8.34, 5.64,
         "Baseline tarmac dwell pushes Arrhenius MKT past 8.0 C limit; active Envirotainer holds 5.64 C.",
         "pharma-dec-b204-mkt"),
        (9, "2026-12", "mAb-740", "LOT-B207", "Remaining TOR Budget", "hours", 24.0, 24.0,
         "Zero excursion intervals recorded across Zurich fill-finish to Basel vault transfer.",
         "pharma-dec-b207-tor"),
        (10, "2026-12", "Cell-Vec-19", "LOT-B208", "Remaining TOR Budget", "hours", 22.0, 23.5,
         "Direct cryovan dock assignment trims 1.5 h cross-dock staging exposure.",
         "pharma-dec-b208-tor"),
        (11, "2026-12", "Cell-Vec-19", "LOT-B206", "Releaseable Vials", "vials", 0.0, 1800.0,
         "Preventing the -0.4 C freeze spike preserves 1,800 viral-vector vials otherwise rejected.",
         "pharma-dec-b206-vials"),
        (12, "2026-12", "Enzyme-K12", "LOT-B205", "Releaseable Vials", "vials", None, None,
         "Disposition withheld pending ELISA potency assay because logger CERT-705 expired.",
         "pharma-dec-b205-vials"),
        (13, "2026-12", "Biologics Vault", "Frankfurt Hub", "Cumulative TOR Excursion", "hours", 14.0, 2.5,
         "Pre-chilled tarmac dolly protocol slashes Frankfurt airside thermal exposure by 11.5 h.",
         "pharma-dec-fra-tor"),
        (14, "2026-12", "Biologics Vault", "Dublin CryoPack", "Minimum Probe Temperature", "degC", -0.4, 3.8,
         "Conditioned +4 C phase-change cassettes eliminate sub-zero contact risk at pack-out.",
         "pharma-dec-dub-minc"),
        (15, "2026-11", "mAb-740", "LOT-B191", "Remaining TOR Budget", "hours", 21.5, 23.0,
         "November mAb-740 reference campaign completed inside 24.0 h cumulative TOR budget.",
         "pharma-dec-2611-b191-tor"),
        (16, "2026-11", "mAb-740", "LOT-B194", "Cumulative TOR Excursion", "hours", 19.0, 11.0,
         "November Frankfurt customs queue consumed 19.0 h of TOR prior to active-container trial.",
         "pharma-dec-2611-b194-tor"),
        (17, "2026-11", "mAb-740", "LOT-B194", "Haynes Kelvin MKT", "degC", 7.42, 5.35,
         "November lane MKT stayed below 8.0 C ceiling but triggered preventive CAPA review.",
         "pharma-dec-2611-b194-mkt"),
        (18, "2026-11", "Cell-Vec-19", "LOT-B196", "Minimum Probe Temperature", "degC", 1.9, 4.0,
         "November Dublin pack-out approached +0.5 C freeze guard without breaching.",
         "pharma-dec-2611-b196-minc"),
        (19, "2026-11", "Cell-Vec-19", "LOT-B196", "Releaseable Vials", "vials", 1800.0, 1800.0,
         "All 1,800 November Cell-Vec-19 vials cleared QP release with intact logger calibration.",
         "pharma-dec-2611-b196-vials"),
        (20, "2026-11", "Enzyme-K12", "LOT-B195", "Haynes Kelvin MKT", "degC", 5.05, 4.88,
         "November Enzyme-K12 shipment completed before CERT-705 NIST calibration expiry.",
         "pharma-dec-2611-b195-mkt"),
        (21, "2026-11", "Enzyme-K12", "LOT-B195", "Remaining TOR Budget", "hours", 22.5, 23.5,
         "Antwerp road corridor maintained continuous 15-minute logger telemetry throughout November.",
         "pharma-dec-2611-b195-tor"),
        (22, "2026-11", "Biologics Vault", "Basel GMP", "Confirmed Eligible Vials", "vials", 15800.0, 17400.0,
         "November GMP vault release volume prior to December winter tarmac congestion.",
         "pharma-dec-2611-vault-vials"),
        (23, "2026-10", "mAb-740", "LOT-B182", "Haynes Kelvin MKT", "degC", 5.12, 4.95,
         "October autumn baseline MKT across validated European cold-chain corridors.",
         "pharma-dec-2610-b182-mkt"),
        (24, "2026-10", "Biologics Vault", "Basel GMP", "Confirmed Eligible Vials", "vials", 16900.0, 17600.0,
         "October full-quarter opening biologics disposition benchmark.",
         "pharma-dec-2610-vault-vials"),
    ]


def generate():
    return {
        "cold_room": (
            "roomkey string,site string,zone_c string,validation_state string",
            list(COLD_ROOMS),
        ),
        "lane": (
            "lanekey string,roomkey string,origin string,destination string,carrier string,sla_hours long",
            list(LANES),
        ),
        "container": (
            "containerkey string,lanekey string,container_type string,seal_state string,ambient_peak_c double",
            list(CONTAINERS),
        ),
        "lot": (
            "lotkey string,containerkey string,product string,vials long,mkt_celsius double,tor_hours double,min_temp_c double,status string",
            list(LOTS),
        ),
        "logger": (
            "loggerkey string,containerkey string,lotkey string,serial string,interval_min long,readings_count long,gap_min long",
            list(LOGGERS),
        ),
        "calibration_cert": (
            "certkey string,loggerkey string,lab string,valid_until string,uncertainty_c double,cert_state string",
            list(CALIBRATION_CERTS),
        ),
        "qp_disposition": (
            "dispkey string,lotkey string,reviewer_role string,stability_budget_h double,remaining_budget_h double,disposition string",
            list(QP_DISPOSITIONS),
        ),
        "thermal_trace": (
            "tracekey string,loggerkey string,lotkey string,utc_time string,temp_c double,chamber_rh_pct double",
            _traces(),
        ),
        "decision": (DECISION_SCHEMA, _decisions()),
    }
