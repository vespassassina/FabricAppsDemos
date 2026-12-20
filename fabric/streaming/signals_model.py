"""Bounded synthetic telemetry for one of 04 Plant, 08 Cars or 09 Building. Standard library only.

One run is a fixed number of waves. Each wave advances event time by one interval. The plan is
deterministic for a run id and domain, so readback can compare exact counts. This file is also pasted
into the emitter notebook, so keep it free of imports other than the standard library.
"""
import datetime
import random
import re

DOMAINS = ('plant', 'cars', 'building')
CODES = {'04': 'plant', '08': 'cars', '09': 'building'}
SILENT = {'plant': 'Line03', 'cars': 'Car07', 'building': 'R202'}
ROOMS = ('R101', 'R102', 'R103', 'R201', 'R202', 'R203')
MIN_WAVES, MAX_WAVES = 6, 20
MIN_INTERVAL, MAX_INTERVAL = 5, 120
MAX_SECONDS = 900
MAX_ROWS = 1000
SAFE = re.compile(r'^[A-Za-z0-9_.:\- ]*$')
RUN_ID = re.compile(r'^S\d{8}T\d{4}Z$')
FIELDS = ('RunId', 'EventId', 'Domain', 'EntityId', 'Metric', 'Value', 'Unit', 'EventTime', 'Quality', 'Seq')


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
        raise ValueError('Domain must be plant, cars or building.')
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
        else:
            for room in ROOMS:
                unknown = room == 'R203'
                add(room, 'kwh', None if unknown else 0.05 + 0.4 * rng.random(), 'kWh', wave,
                    'stale' if unknown else 'ok')
                add(room, 'occupied', rng.randint(0, 1), 'flag', wave)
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
