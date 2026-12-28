"""Fabric PySpark notebook body. Only Eventhouse readback may reach the twin."""
import json
import time
import urllib.request

step = 'validate'


def request_json(request, limit):
    with urllib.request.urlopen(request, timeout=20) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError('Building response exceeds its size limit.')
    return json.loads(data)


def sender():
    from azure.eventhub import EventHubProducerClient, TransportType
    url = (f"https://api.fabric.microsoft.com/v1/workspaces/{settings['workspace']}/"
           f"eventstreams/{settings['stream']}/sources/{settings['source']}/connection")
    request = urllib.request.Request(url, headers={
        'Authorization': 'Bearer ' + notebookutils.credentials.getToken('pbi'),
        'x-ms-fabric-skill': 'eventstream-cli'})
    connection = request_json(request, 65536)
    host, hub = connection['fullyQualifiedNamespace'], connection['eventHubName']
    if not re.fullmatch(r'[a-zA-Z0-9-]+\.servicebus\.windows\.net', host) or not re.fullmatch(r'[\w.-]+', hub):
        raise ValueError('Unexpected Eventstream destination.')
    value = connection['accessKeys']['primaryConnectionString']
    if not value.lower().startswith(f'endpoint=sb://{host}'.lower() + ';') and not value.lower().startswith(
            f'endpoint=sb://{host}/;'.lower()):
        raise ValueError('Unexpected Eventstream namespace.')
    return EventHubProducerClient.from_connection_string(
        value, eventhub_name=hub, transport_type=TransportType.AmqpOverWebsocket,
        retry_total=0, logging_enable=False)


def query(text):
    request = urllib.request.Request(settings['uri'] + '/v1/rest/query',
        json.dumps(dict(db=settings['db'], csl=text)).encode(),
        {'Authorization': 'Bearer ' + notebookutils.credentials.getToken('kusto'),
         'Content-Type': 'application/json'})
    table = request_json(request, 524288)['Tables'][0]
    names = [column['ColumnName'] for column in table['Columns']]
    return [dict(zip(names, row)) for row in table['Rows']]


def save(relative, data):
    text = json.dumps(data, allow_nan=False, separators=(',', ':'))
    if len(text.encode()) > 262144:
        raise ValueError('Building file too large.')
    host = notebookutils.conf.get('trident.onelake.endpoint').removeprefix('https://').rstrip('/')
    path = f"abfss://{settings['workspace']}@{host}/{settings['lake']}/Files/gallery-signals/{relative}.json"
    if notebookutils.fs.exists(path):
        if notebookutils.fs.head(path, 262145) != text:
            raise ValueError('Existing Building snapshot differs. Nothing overwritten.')
        return
    notebookutils.fs.mkdirs(path.rsplit('/', 1)[0])
    if not notebookutils.fs.put(path, text, False):
        raise RuntimeError('Building snapshot not saved. Check OneLake access.')


# Mirrors Rooms, OperatingSchedules and Devices in building.kql and the generator in signals_model.py.
ROOM_FACTS = {'R101': ('Reception', 1, 4.5, 0.6), 'R102': ('Studio', 1, 3.5, 0.4), 'R103': ('Cafe', 1, 4.5, 0.6),
              'R201': ('Library', 2, 3.5, 0.4), 'R202': ('Boardroom', 2, 2.5, 0.3), 'R203': ('Workshop', 2, 2.5, 0.3)}
METRIC_UNITS = {'power_kw': 'kW', 'heating': 'flag', 'occupied': 'flag', 'wifi': 'count', 'motion': 'flag', 'lights': 'flag'}


OPEN_HOURS = {'Reception': (7, 19), 'Studio': (8, 18), 'Cafe': (7, 19), 'Library': (8, 18),
              'Boardroom': (8, 18), 'Workshop': (8, 18)}  # OperatingSchedules: Front 7-19, Office and Meeting 8-18


def after_hours(name, seen):
    """AfterHours as building.kql computes it: Brussels local time, CEST from the last Sunday of March to the
    last Sunday of October (both at 01:00 UTC). seen is a UTC datetime."""
    def last_sunday(month):
        day = datetime.date(seen.year, month + 1, 1) - datetime.timedelta(days=1)
        return day - datetime.timedelta(days=(day.weekday() + 1) % 7)
    start = datetime.datetime.combine(last_sunday(3), datetime.time(1), tzinfo=datetime.timezone.utc)
    end = datetime.datetime.combine(last_sunday(10), datetime.time(1), tzinfo=datetime.timezone.utc)
    local = seen + datetime.timedelta(hours=2 if start <= seen < end else 1)
    open_hour, close_hour = OPEN_HOURS[name]
    return local.isoweekday() in (6, 7) or not open_hour <= local.hour < close_hour


def utc_time(text):
    """Fabric UTC timestamp: Z suffix, 0 to 7 fractional digits. Anything else raises ValueError."""
    match = isinstance(text, str) and re.fullmatch(
        r'(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,7}))?Z', text)
    if not match:
        raise ValueError('Building LastSeen is not a UTC timestamp.')
    year, month, day, hour, minute, second = (int(part) for part in match.groups()[:6])
    return datetime.datetime(year, month, day, hour, minute, second, tzinfo=datetime.timezone.utc)


def check_rows(rows, expected):
    """Refuse a wave whose rows differ from the 36 room devices, before anything is saved."""
    pairs = [(r['EntityId'], r['Metric']) for r in rows]
    if len(rows) != 36 or set(pairs) != {(e, m) for e in ROOM_FACTS for m in METRIC_UNITS} or len(set(pairs)) != 36:
        raise ValueError('Building device coverage mismatch. Check context tables.')
    if sum(r['Events'] for r in rows) != expected:
        raise ValueError('Building event count mismatch. Check context tables.')
    times = []
    for r in rows:
        entity, metric, value = r['EntityId'], r['Metric'], r['Value']
        name, floor, open_kw, closed_kw = ROOM_FACTS[entity]
        silent = r['SilentSec']
        state = ('silent' if silent > 60 else 'unknown' if value is None or r['Quality'] == 'stale' else 'live')
        try:
            seen = utc_time(r.get('LastSeen'))
        except ValueError:
            raise ValueError('Building projection row is inconsistent. Check generator and context tables.')
        after = r.get('AfterHours')
        good = (r.get('DeviceId') == f'{entity}:{metric}' and r['Unit'] == METRIC_UNITS[metric]
                and r['Quality'] in ('ok', 'stale', 'late') and r['Events'] >= 1 and silent >= 0
                and r['State'] == state
                and (value is None or (isinstance(value, (int, float)) and not isinstance(value, bool) and value >= 0
                     and (value in (0, 1) if METRIC_UNITS[metric] == 'flag' else True)
                     and (value == int(value) if metric == 'wifi' else True)))
                and r.get('RoomName') == name
                and type(r.get('Floor')) is int and r['Floor'] == floor
                and type(after) is bool and after == after_hours(name, seen)
                and type(r.get('ExpectedKW')) in (int, float)
                and r['ExpectedKW'] == (closed_kw if after else open_kw))
        if not good:
            raise ValueError('Building projection row is inconsistent. Check generator and context tables.')
        times.append(seen)
    # building.kql: SilentSec = datetime_diff('second', newest, LastSeen), whole UTC seconds, so fractions drop.
    newest = int(max(times).timestamp())
    if any(r['SilentSec'] != newest - int(seen.timestamp()) for r, seen in zip(rows, times)):
        raise ValueError('Building projection row is inconsistent. Check generator and context tables.')


def project(run, number, events):
    # Limit each projection to this wave even if a later wave landed first.
    ceiling = max(row['Seq'] for row in events)
    expected = len({row['EventId'] for row in events})
    latest = query(f"""
    let data = BuildingContext(ago(1h), '{run}') | where Seq <= {ceiling} and DeviceKnown;
    let seen = toscalar(data | count);
    let newest = toscalar(data | summarize max(EventTime));
    data | where seen == {expected}
    | summarize Events=count(), arg_max(EventTime, *) by EntityId, Metric
    | extend SilentSec=datetime_diff('second',newest,EventTime)
    | project EntityId, Metric, Value, Unit, Quality, LastSeen=EventTime, Events, SilentSec,
        State=case(SilentSec > 60,'silent',isnull(Value) or Quality == 'stale','unknown','live'),
        DeviceId, RoomName, Floor, AfterHours, ExpectedKW
    | order by EntityId asc, Metric asc | take 37
    """)
    if not latest:
        return False
    if {r['DeviceId'] for r in latest} != {f"{e['EntityId']}:{e['Metric']}" for e in events}:
        raise ValueError('Building device coverage mismatch. Check context tables.')
    check_rows(latest, expected)
    save(f'{run}/{number}', dict(domain='building', runId=run, wave=number, rows=latest))
    print('Eventhouse verified', run, number, expected, flush=True)
    return True


def publish(run):
    global step
    step = 'validate'
    if notebookutils.runtime.context['currentWorkspaceId'] != settings['workspace']:
        raise ValueError('Wrong Building workspace.')
    age = (datetime.datetime.now(datetime.timezone.utc) - start_of(run)).total_seconds()
    if not -5 <= age <= 600:
        raise ValueError('Use a fresh UTC minute for the Building run.')
    step = 'check-run'
    if query(f"BuildingEvents | where RunId == '{run}' | count")[0]['Count']:
        raise ValueError('Building run already exists. Check job history.')
    step = 'replay'
    save('building-day-v1', building_day())
    step = 'generate'
    rows, facts = build(run, 10, 20, 'building')
    groups = waves_of(rows, facts)
    sent, stamps = [], {}
    next_wave = 1
    step = 'sdk'
    from azure.eventhub import EventData
    step = 'connect'
    with sender() as producer:
        for wave, group in enumerate(groups):
            step = 'send'
            started = time.monotonic()
            moment = datetime.datetime.now(datetime.timezone.utc)
            batch = producer.create_batch()
            for event in group:
                # Spark startup may lag the receipt by minutes. Stamp actual publication,
                # preserving the original time of a duplicate and the late event's age.
                lag = wave * 20 - (start_of_event(event) - start_of(run)).total_seconds()
                stamp = (moment - datetime.timedelta(seconds=lag)).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
                event['EventTime'] = stamps.setdefault(event['EventId'], stamp)
                batch.add(EventData(json.dumps(event, allow_nan=False, separators=(',', ':'))))
            producer.send_batch(batch, timeout=25)
            sent.extend(group)
            step = 'readback'
            while next_wave <= wave + 1:
                if not project(run, next_wave, sent[:facts['waveEnds'][next_wave-1]]):
                    break
                next_wave += 1
            if wave < 9:
                time.sleep(max(0, 20 - (time.monotonic() - started)))
    deadline = time.monotonic() + 150
    while next_wave <= 10 and time.monotonic() < deadline:
        if project(run, next_wave, sent[:facts['waveEnds'][next_wave-1]]):
            next_wave += 1
        else:
            time.sleep(5)
    if next_wave <= 10:
        raise TimeoutError('Missing Building events. Inspect Eventstream and Eventhouse, do not resend.')


def start_of_event(event):
    return datetime.datetime.fromisoformat(event['EventTime'].replace('Z', '+00:00'))


try:
    publish(runId)
except Exception as problem:
    # Never include SDK diagnostics or connection details in notebook output.
    kind = type(problem).__name__
    if step != 'validate':
        try:
            save(f'diagnostics/{runId}', dict(runId=runId, step=step, error=kind))
        except Exception:
            raise RuntimeError(f'Building run stopped at {step} ({kind}). Diagnostic write failed. Check OneLake access.') from None
    raise RuntimeError(f'Building run stopped at {step} ({kind}). Check Fabric job, endpoint and arrivals before retrying.') from None
