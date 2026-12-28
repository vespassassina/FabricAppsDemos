"""Bounded synthetic telemetry for one of 04 Plant, 08 Cars or 09 Building. Standard library only.

One run is a fixed number of waves. Each wave advances event time by one interval. The plan is
deterministic for a run id and domain, so readback can compare exact counts. This file is also pasted
into the emitter notebook, so keep it free of imports other than the standard library.
"""
import datetime
import random
import re

DOMAINS = ('plant', 'cars', 'building', 'grid', 'telecom', 'aviation', 'finops')
CODES = {'04': 'plant', '08': 'cars', '09': 'building', '16': 'grid', '18': 'telecom', '20': 'aviation', '22': 'finops'}
SILENT = {'plant': 'Line03', 'cars': 'Car07', 'building': 'R202', 'grid': 'FDR-06', 'telecom': 'Docklands-09',
          'aviation': 'GSE-FUEL-07', 'finops': 'PDU-SE04'}
ROOMS = ('R101', 'R102', 'R103', 'R201', 'R202', 'R203')
MIN_WAVES, MAX_WAVES = 6, 20
MIN_INTERVAL, MAX_INTERVAL = 5, 120
MAX_SECONDS = 900
MAX_ROWS = 1000
SAFE = re.compile(r'^[A-Za-z0-9_.:\- ]*$')
RUN_ID = re.compile(r'^S\d{8}T\d{4}Z$')
FIELDS = ('RunId', 'EventId', 'Domain', 'EntityId', 'Metric', 'Value', 'Unit', 'EventTime', 'Quality', 'Seq')


# Replay day for 09 Building: Wednesday 2026-12-16, 96 quarter hours, UTC+01:00. Pure function of the
# tables below, so every process returns the same day. Slots are [start, end) quarter hours.
PRESENT = {
    'R101': ((32, 50), (52, 72)),
    'R102': ((34, 48), (54, 70)),
    'R103': ((40, 48), (56, 64)),
    'R201': ((36, 48), (54, 70)),
    'R202': ((34, 50), (52, 72)),
    'R203': (),
}
STANDBY_KW = {'R101': 0.25, 'R102': 0.3, 'R103': 0.2, 'R201': 0.3, 'R202': 0.25, 'R203': 1.1}
PREHEAT = (24, 36)          # 06:00 to 08:45, before most arrivals
OUTAGE = ('R202', 40, 48)   # occupancy sensor offline 10:00 to 11:45: unknown, not vacant
LEFT_ON = ('R102', 70)      # lights left on from 17:30 to midnight


def building_day():
    frames = []
    for slot in range(96):
        rooms = []
        for index, room in enumerate(ROOMS):
            here = any(a <= slot < b for a, b in PRESENT[room])
            lights = int(here or (room == LEFT_ON[0] and slot >= LEFT_ON[1]))
            heating = int(room != 'R203' and PREHEAT[0] <= slot < PREHEAT[1])
            motion = int(here and (slot + index) % 3 != 0)
            power = STANDBY_KW[room] + 0.35 * lights + 0.9 * heating + 0.5 * here + 0.02 * ((slot * 7 + index * 3) % 5)
            outage = room == OUTAGE[0] and OUTAGE[1] <= slot < OUTAGE[2]
            rooms.append(dict(id=room, power_kw=round(power, 2), heating=heating,
                              occupied=None if outage else int(here),
                              wifi=(1 if room != 'R203' else 2) + (6 + slot % 3) * here,
                              motion=motion, lights=lights))
        frames.append(dict(slot=slot, rooms=rooms))
    return dict(domain='building', day='2026-12-16', offset='+01:00', intervalMinutes=15, frames=frames)


def check_limits(waves, interval):
    if not (MIN_WAVES <= waves <= MAX_WAVES and MIN_INTERVAL <= interval <= MAX_INTERVAL):
        raise ValueError(f'Use {MIN_WAVES}-{MAX_WAVES} waves and {MIN_INTERVAL}-{MAX_INTERVAL} s interval.')
    if waves * interval > MAX_SECONDS:
        raise ValueError(f'Run length is capped at {MAX_SECONDS} s. Reduce waves or interval.')


def run_id_for(moment):
    return moment.strftime('S%Y%m%dT%H%MZ')


def start_of(run_id):
    if not isinstance(run_id, str) or not RUN_ID.match(run_id):
        raise ValueError('Run id must look like S20261219T1100Z.')
    return datetime.datetime.strptime(run_id[1:], '%Y%m%dT%H%MZ').replace(tzinfo=datetime.timezone.utc)


def build(run_id, waves, interval, domain):
    """Return (rows, facts). Rows are dicts keyed by FIELDS; Value None means unknown."""
    if domain not in DOMAINS:
        raise ValueError('Domain must be plant, cars, building, grid, telecom, aviation or finops.')
    check_limits(waves, interval)
    start = start_of(run_id)
    rng = random.Random(f'{run_id}-{domain}')
    rows, ends = [], []
    silent_from = max(2, int(waves * 0.6))
    quiet = SILENT[domain]
    first = {}

    def add(entity, metric, value, unit, wave, quality='ok', event_wave=None):
        if entity == quiet and wave >= silent_from:
            return  # Absence is the signal, not a zero.
        seq = len(rows) + 1
        moment = start + datetime.timedelta(seconds=interval * (wave if event_wave is None else event_wave))
        row = dict(RunId=run_id, EventId=f'{run_id}-{seq:05d}', Domain=domain, EntityId=entity,
                   Metric=metric, Value=None if value is None else round(value, 3), Unit=unit,
                   EventTime=moment.strftime('%Y-%m-%dT%H:%M:%S.000Z'), Quality=quality, Seq=seq)
        rows.append(row)
        first.setdefault('anchor', row)
        if wave == 1:
            first.setdefault('wave1', row)

    battery = {c: rng.randint(45, 95) for c in range(1, 9)}
    pickups = {c: 0 for c in range(1, 9)}
    for wave in range(waves):
        if domain == 'plant':
            for line in range(1, 5):
                name = f'Line{line:02}'
                add(name, 'productive_s', interval * (0.7 + 0.25 * rng.random()), 's', wave)
                add(name, 'rejects', rng.randint(0, 3), 'count', wave)
                add(name, 'heartbeat', 1, 'flag', wave)
        elif domain == 'cars':
            for car in range(1, 9):
                name = f'Car{car:02}'
                state = rng.choice((0, 1, 1, 2))  # 0 parked, 1 driving, 2 charging
                battery[car] = max(5, min(100, battery[car] + (4 if state == 2 else -rng.randint(0, 3) * state)))
                pickups[car] += 1 if state == 1 and rng.random() < 0.4 else 0
                stale = car == 5 and wave >= 3  # Stale telemetry: unknown, never invented.
                add(name, 'state', None if stale else state, 'code', wave, 'stale' if stale else 'ok')
                add(name, 'battery_pct', None if stale else battery[car], 'pct', wave, 'stale' if stale else 'ok')
                add(name, 'pickups', pickups[car], 'count', wave)
        elif domain == 'grid':
            grid_specs = (('FDR-01', 12.8, 18.0, 68.0), ('FDR-02', 7.8, 18.0, 74.0),
                          ('FDR-04', 20.0, 20.0, 62.0), ('FDR-05', 16.0, 18.0, 58.0), ('FDR-06', 9.8, 15.0, 64.0))
            for fid, base_mva, rated_mva, base_soe in grid_specs:
                stale = fid == 'FDR-05' and wave >= 3
                mva = base_mva + (rng.random() - 0.5) * 0.4
                soe = max(30.0, base_soe - 0.4 * wave + (rng.random() - 0.5) * 0.3)
                add(fid, 'apparent_mva', None if stale else mva, 'MVA', wave, 'stale' if stale else 'ok')
                add(fid, 'load_pct', None if stale else (mva / rated_mva) * 100.0, 'pct', wave, 'stale' if stale else 'ok')
                add(fid, 'bess_soe_pct', soe, 'pct', wave)
        elif domain == 'telecom':
            tel_specs = (('Harbor-Alpha', 16.0, 19.4, 96.0), ('Harbor-Beta', 15.8, 18.8, 96.0),
                         ('Midtown-Alpha', 18.0, 4.2, 41.0), ('East-Port', 14.0, 17.5, 52.0), ('Docklands-09', 8.4, 18.2, 96.0))
            for sec, base_p99, base_sinr, base_util in tel_specs:
                stale = sec == 'East-Port' and wave >= 3
                p99 = base_p99 + (rng.random() - 0.5) * 0.5
                sinr = base_sinr + (rng.random() - 0.5) * 0.4
                util = min(100.0, max(10.0, base_util + (rng.random() - 0.5) * 1.2))
                add(sec, 'p99_ms', p99, 'ms', wave)
                add(sec, 'sinr_db', None if stale else sinr, 'dB', wave, 'stale' if stale else 'ok')
                add(sec, 'span_util_pct', util, 'pct', wave)
        elif domain == 'aviation':
            # Seven ground-support units, two signals each. GSE-FUEL-07 goes silent: its turn stays Unknown.
            for asset in ('GSE-FUEL-03', 'GSE-FUEL-07', 'GSE-BAG-02', 'GSE-CAT-02', 'GSE-CLN-01', 'GSE-BRG-03', 'GSE-DEI-01'):
                stale = asset == 'GSE-FUEL-07' and wave >= 3
                progress = min(100.0, 12.0 * (wave + 1) + 4.0 * rng.random())
                add(asset, 'task_progress_pct', None if stale else progress, 'pct', wave, 'stale' if stale else 'ok')
                add(asset, 'pulse_age_s', 5.0 + 20.0 * rng.random(), 's', wave)
        elif domain == 'finops':
            finops_specs = (('POD-DE01', 95.8, 168.0, 285.0), ('POD-DE02', 88.0, 164.0, 240.0),
                            ('POD-SE03', 42.0, 118.0, 192.0), ('POD-NL01', 72.0, 142.0, 215.0),
                            ('PDU-SE04', 48.0, 112.0, 198.0))
            for pod, base_kv, base_kw, base_ttft in finops_specs:
                stale = pod == 'POD-NL01' and wave >= 3
                kv_pct = min(99.8, max(20.0, base_kv + (0.6 * wave if pod == 'POD-DE01' else (rng.random() - 0.5) * 1.4)))
                kw = base_kw + (rng.random() - 0.5) * 2.2
                ttft = base_ttft + (48.0 * max(0, wave - 3) if pod == 'POD-DE01' else (rng.random() - 0.5) * 6.0)
                add(pod, 'kv_cache_pct', None if stale else kv_pct, 'pct', wave, 'stale' if stale else 'ok')
                add(pod, 'power_kw', None if stale else kw, 'kW', wave, 'stale' if stale else 'ok')
                add(pod, 'ttft_p99_ms', ttft, 'ms', wave)
        else:
            for room in ROOMS:
                unknown = room == 'R203'
                add(room, 'power_kw', None if unknown else 0.2 + 2.0 * rng.random(), 'kW', wave,
                    'stale' if unknown else 'ok')  # Stale power stays unknown, never invented.
                add(room, 'heating', rng.randint(0, 1), 'flag', wave)
                add(room, 'occupied', rng.randint(0, 1), 'flag', wave)
                add(room, 'wifi', rng.randint(0, 14), 'count', wave)
                add(room, 'motion', rng.randint(0, 1), 'flag', wave)
                add(room, 'lights', rng.randint(0, 1), 'flag', wave)
        if wave == 3:  # Late arrival: sent now, stamped three waves earlier.
            a = first['anchor']
            add(a['EntityId'], a['Metric'], a['Value'], a['Unit'], wave, 'late', event_wave=wave - 3)
        if wave == 4:  # Exact duplicate of a wave 1 event, same EventId.
            rows.append(dict(first['wave1']))
        if len(rows) > MAX_ROWS:
            raise ValueError('Row cap exceeded.')
        ends.append(len(rows))
    unique = {r['EventId'] for r in rows}
    end = start + datetime.timedelta(seconds=interval * (waves - 1))
    facts = dict(runId=run_id, domain=domain, waves=waves, intervalSec=interval, rows=len(rows),
                 distinct=len(unique), duplicates=len(rows) - len(unique),
                 late=sum(r['Quality'] == 'late' for r in rows), nullValues=sum(r['Value'] is None for r in rows),
                 endTime=end.strftime('%Y-%m-%dT%H:%M:%SZ'), waveEnds=ends, silentEntity=quiet,
                 silentFromWave=silent_from)
    return rows, facts


def waves_of(rows, facts):
    """Split rows into emission waves using the recorded boundaries."""
    edges = [0, *facts['waveEnds']]
    return [rows[a:b] for a, b in zip(edges, edges[1:])]


def csv_line(row):
    cells = ['' if row[k] is None else str(row[k]) for k in FIELDS]
    if any(not SAFE.match(c) for c in cells):
        raise ValueError('Unsafe character in a generated field.')
    return ','.join(cells)
