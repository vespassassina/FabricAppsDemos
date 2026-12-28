"""Offline tests for the Building notebook, Eventstream, dashboard, KQL contract and emitter (D47).

Boundaries replaced: notebookutils, Event Hubs producer, urllib HTTP and time. The Eventhouse fake
ingests what the producer sent, deduplicates by EventId and applies the publisher's coverage gate.
It does not run KQL, so State, SilentSec, AfterHours and dashboard semantics remain unverified here.
No network, no install, no credentials. Run:
    python -B -m unittest discover -s tests -p "building_pipeline.py"
"""
import ast
import base64
import contextlib
import datetime
import importlib.util
import io
import json
import pathlib
import re
import sys
import types
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
WS = '11111111-1111-4111-8111-111111111111'
LAKE = '22222222-2222-4222-8222-222222222222'
STREAM = '33333333-3333-4333-8333-333333333333'
SOURCE = '44444444-4444-4444-8444-444444444444'
DB = '55555555-5555-4555-8555-555555555555'
URI = 'https://abc123.z9.kusto.fabric.microsoft.com'
ONELAKE = 'https://onelake.test.example'
HUB = 'hub-1'
RUN = 'S20261216T0900Z'
METRICS = ('power_kw', 'heating', 'occupied', 'wifi', 'motion', 'lights')
EXPECTED_PAIRS = {(room, metric) for room in ('R101', 'R102', 'R103', 'R201', 'R202', 'R203') for metric in METRICS}
# Device units from the Devices table in building.kql. An event with another unit is not DeviceKnown.
EXPECTED_UNIT = {'power_kw': 'kW', 'heating': 'flag', 'occupied': 'flag', 'wifi': 'count', 'motion': 'flag', 'lights': 'flag'}
# Rooms and OperatingSchedules from building.kql: room -> (name, floor, schedule); schedule -> (open, close, open kW, closed kW).
ROOM_CONTEXT = {'R101': ('Reception', 1, 'Front'), 'R102': ('Studio', 1, 'Office'), 'R103': ('Cafe', 1, 'Front'),
                'R201': ('Library', 2, 'Office'), 'R202': ('Boardroom', 2, 'Meeting'), 'R203': ('Workshop', 2, 'Meeting')}
SCHEDULES = {'Front': (7, 19, 4.5, 0.6), 'Office': (8, 18, 3.5, 0.4), 'Meeting': (8, 18, 2.5, 0.3)}


def brussels(moment):
    """Local wall time for a UTC-aware moment: CET, or CEST from the last Sunday of March to the last Sunday of
    October, both switching at 01:00 UTC. Written out so the test needs no tz database install."""
    def last_sunday(month):
        day = datetime.date(moment.year, month + 1, 1) - datetime.timedelta(days=1)
        return day - datetime.timedelta(days=(day.weekday() + 1) % 7)
    summer = (datetime.datetime.combine(last_sunday(3), datetime.time(1), tzinfo=datetime.timezone.utc)
              <= moment < datetime.datetime.combine(last_sunday(10), datetime.time(1), tzinfo=datetime.timezone.utc))
    return moment + datetime.timedelta(hours=2 if summer else 1)



def time_of(body):
    return datetime.datetime.fromisoformat(body['EventTime'].replace('Z', '+00:00'))


def whole_seconds(text):
    """UTC seconds since the epoch with fractions dropped. datetime_diff('second') counts whole-second
    boundaries, so SilentSec subtracts these. Subtracting elapsed time would truncate 79.2 to 79."""
    stamp = datetime.datetime.strptime(text[:19], '%Y-%m-%dT%H:%M:%S')
    return int(stamp.replace(tzinfo=datetime.timezone.utc).timestamp())


def load(name, relative):
    spec = importlib.util.spec_from_file_location(name, ROOT / relative)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


ITEMS = load('building_items_under_test', 'scripts/building_items.py')
SIG = load('signals_under_test', 'fabric/streaming/signals_model.py')
PUBLISH_TAIL = '\ntry:\n    publish(runId)'


def decode(part):
    return json.loads(base64.b64decode(part['payload']))


def notebook_cells():
    raw = decode(ITEMS.notebook(WS, LAKE, STREAM, SOURCE, URI)['parts'][0])
    return raw, {cell['id']: ''.join(cell['source']) for cell in raw['cells']}


NB_RAW, CELLS = notebook_cells()


class Response:
    def __init__(self, data):
        self.data, self.offset = data, 0

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def read(self, amount=-1):
        end = len(self.data) if amount is None or amount < 0 else self.offset + amount
        chunk = self.data[self.offset:end]
        self.offset += len(chunk)
        return chunk


class World:
    """Everything the notebook can reach. Records the order of each boundary call."""

    def __init__(self):
        self.log = []
        self.files = {}
        self.ingested = []
        self.sent = []            # (wave_index, timeout, body) in send order
        self.drop = set()         # EventIds accepted by send but never visible in Eventhouse
        self.mutate = None        # optional change to projected rows, as lists
        self.existing = {}        # run id -> rows already present before this run
        self.requests = []        # (url, body, authorization)
        self.clients = []         # keyword arguments of each producer
        self.closed = 0
        self.constructor_error = None
        self.connection_pad = 0
        self.query_pad = 0
        self.connection = {
            'fullyQualifiedNamespace': 'ns-demo.servicebus.windows.net',
            'eventHubName': HUB,
            'accessKeys': {'primaryConnectionString':
                           'Endpoint=sb://ns-demo.servicebus.windows.net/;SharedAccessKeyName=test;'
                           'SharedAccessKey=FAKE-NOT-A-SECRET'}}
        self.clock = [1000.0]
        self.waves_sent = 0

    # notebookutils
    def token(self, scope):
        self.log.append(('token', scope))
        return 'token-' + scope

    def exists(self, path):
        return path in self.files

    def head(self, path, count):
        return self.files[path][:count]

    def mkdirs(self, path):
        self.log.append(('mkdirs', path))
        return True

    def put(self, path, text, overwrite):
        if path in self.files and not overwrite:
            raise FileExistsError(path)
        self.files[path] = text
        self.log.append(('put', path))
        return True

    # clock
    def sleep(self, seconds):
        self.clock[0] += seconds
        self.log.append(('sleep', seconds))

    # HTTP
    def urlopen(self, request, timeout=None):
        url = request.full_url
        auth = request.get_header('Authorization')
        if url.endswith('/connection'):
            self.log.append(('connect', url, auth, request.get_header('X-ms-fabric-skill')))
            return Response(json.dumps(self.connection).encode() + b' ' * self.connection_pad)
        body = json.loads(request.data)
        self.requests.append((url, body, auth))
        self.log.append(('query', body['csl']))
        if self.query_pad:
            return Response(b' ' * self.query_pad)
        return Response(json.dumps(self.answer(body['csl'])).encode())

    @staticmethod
    def table(columns, rows):
        return {'Tables': [{'Columns': [{'ColumnName': c} for c in columns], 'Rows': rows}]}

    def answer(self, csl):
        if 'let data' in csl:
            return self.gate(csl)
        if 'RunId ==' in csl and '| count' in csl:
            run = re.search(r"RunId == '([^']+)'", csl).group(1)
            count = self.existing.get(run, 0) + sum(1 for b in self.ingested if b['RunId'] == run)
            return self.table(['Count'], [[count]])
        raise AssertionError('Unexpected Building query: ' + csl[:80])

    COLUMNS = ['EntityId', 'Metric', 'Value', 'Unit', 'Quality', 'LastSeen', 'Events', 'SilentSec',
               'State', 'DeviceId', 'RoomName', 'Floor', 'AfterHours', 'ExpectedKW']

    def gate(self, csl):
        run = re.search(r"BuildingContext\(ago\(1h\), '([^']*)'\)", csl).group(1)
        ceiling = int(re.search(r'Seq <= (\d+)', csl).group(1))
        expected = int(re.search(r'seen == (\d+)', csl).group(1))
        first = {}
        for body in self.ingested:
            if body['RunId'] == run and body['Seq'] <= ceiling and body['Unit'] == EXPECTED_UNIT.get(body['Metric']):
                first.setdefault(body['EventId'], body)
        if len(first) != expected:
            return self.table(self.COLUMNS, [])
        latest, counts = {}, {}
        for body in first.values():
            key = (body['EntityId'], body['Metric'])
            counts[key] = counts.get(key, 0) + 1
            if key not in latest or body['EventTime'] > latest[key]['EventTime']:
                latest[key] = body
        newest = max(whole_seconds(b['EventTime']) for b in latest.values())
        rows = []
        for key, b in sorted(latest.items()):
            # State and SilentSec follow the case() in building.kql, so the readback is never null here.
            silent = newest - whole_seconds(b['EventTime'])
            if silent > 60:
                state = 'silent'
            elif b['Value'] is None or b['Quality'] == 'stale':
                state = 'unknown'
            else:
                state = 'live'
            # Context follows Rooms, OperatingSchedules and the AfterHours and ExpectedKW extends in building.kql.
            name, floor, schedule = ROOM_CONTEXT[b['EntityId']]
            open_hour, close_hour, open_kw, closed_kw = SCHEDULES[schedule]
            local = brussels(time_of(b))
            after = local.isoweekday() in (6, 7) or not open_hour <= local.hour < close_hour
            rows.append([b['EntityId'], b['Metric'], b['Value'], b['Unit'], b['Quality'], b['EventTime'],
                         counts[key], silent, state, f"{b['EntityId']}:{b['Metric']}",
                         name, floor, after, closed_kw if after else open_kw])
        if self.mutate:
            rows = self.mutate(rows)
        return self.table(self.COLUMNS, rows[:37])

    def producer_class(self):
        world = self

        class _Batch:
            def __init__(self):
                self.items = []

            def add(self, data):
                self.items.append(data.body)

        class EventHubProducerClient:
            @classmethod
            def from_connection_string(cls, value, **kwargs):
                if world.constructor_error:
                    raise world.constructor_error
                world.clients.append(kwargs)
                return cls()

            def __enter__(self):
                return self

            def __exit__(self, *_):
                world.closed += 1
                return False

            def create_batch(self):
                return _Batch()

            def send_batch(self, batch, timeout=None):
                for text in batch.items:
                    body = json.loads(text)
                    world.sent.append((world.waves_sent, timeout, body))
                    if body['EventId'] not in world.drop:
                        world.ingested.append(body)
                world.waves_sent += 1
                world.log.append(('send', len(batch.items)))

        return EventHubProducerClient


class PipelineCase(unittest.TestCase):
    def setUp(self):
        self.world = World()
        world = self.world
        self.nbu = types.SimpleNamespace(
            credentials=types.SimpleNamespace(getToken=world.token),
            conf=types.SimpleNamespace(get=lambda key: ONELAKE if key == 'trident.onelake.endpoint' else ''),
            runtime=types.SimpleNamespace(context={'currentWorkspaceId': WS}),
            fs=types.SimpleNamespace(exists=world.exists, head=world.head, mkdirs=world.mkdirs, put=world.put))
        azure = types.ModuleType('azure')
        eventhub = types.ModuleType('azure.eventhub')
        eventhub.EventData = type('EventData', (), {'__init__': lambda self, body: setattr(self, 'body', body)})
        eventhub.EventHubProducerClient = world.producer_class()
        eventhub.TransportType = types.SimpleNamespace(AmqpOverWebsocket='AmqpOverWebsocket')
        azure.eventhub = eventhub
        self.enterContext(mock.patch.dict(sys.modules, {'azure': azure, 'azure.eventhub': eventhub}))
        self.enterContext(mock.patch('urllib.request.urlopen', side_effect=world.urlopen))
        self.enterContext(mock.patch('time.sleep', side_effect=world.sleep))
        self.enterContext(mock.patch('time.monotonic', side_effect=lambda: world.clock[0]))
        self.enterContext(contextlib.redirect_stdout(io.StringIO()))

    def load(self, run=None, full=False):
        """Execute the notebook's model and publish cells in one namespace, as Fabric does."""
        publish = CELLS['publish']
        if not full:
            self.assertIn(PUBLISH_TAIL, publish, 'Publish cell must end with the module-level call.')
            publish = publish.split(PUBLISH_TAIL)[0] + '\n'
        names = {'__name__': 'notebook', 'notebookutils': self.nbu, 'runId': run or ''}
        exec(compile(CELLS['model'], 'model', 'exec'), names)
        exec(compile(publish, 'publish', 'exec'), names)
        return names

    def fresh_run(self, minutes=0):
        moment = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=minutes)
        return SIG.run_id_for(moment)

    def path(self, relative):
        return f'abfss://{WS}@onelake.test.example/{LAKE}/Files/gallery-signals/{relative}.json'

    def projections(self, run):
        prefix = f'abfss://{WS}@onelake.test.example/{LAKE}/Files/gallery-signals/{run}/'
        return {p for p in self.world.files if p.startswith(prefix)}


class SilenceMockTests(unittest.TestCase):
    """The KQL mock must give SilentSec as datetime_diff('second') does: whole UTC seconds, not elapsed time."""

    def readback(self, events):
        world = World()
        world.ingested = events
        csl = (f"let data = BuildingContext(ago(1h), '{RUN}') | where Seq <= {len(events)} and DeviceKnown;\n"
               f"let seen = toscalar(data | count);\n"
               f"let newest = toscalar(data | summarize max(EventTime));\n"
               f"data | where seen == {len(events)}\n")
        rows = world.answer(csl)['Tables'][0]['Rows']
        return {(r[0], r[1]): dict(zip(World.COLUMNS, r)) for r in rows}

    def test_fractions_do_not_truncate_the_silence_difference(self):
        # 08:31:40.9234567 to 08:33:00.1234567 is 79.2 s of elapsed time but 80 whole-second boundaries.
        events = [
            dict(RunId=RUN, EventId='old', Seq=1, EntityId='R202', Metric='occupied', Value=1, Unit='flag',
                 Quality='ok', EventTime='2026-12-16T08:31:40.9234567Z'),
            dict(RunId=RUN, EventId='new', Seq=2, EntityId='R101', Metric='power_kw', Value=2.5, Unit='kW',
                 Quality='ok', EventTime='2026-12-16T08:33:00.1234567Z'),
        ]
        rows = self.readback(events)
        self.assertEqual(rows[('R202', 'occupied')]['SilentSec'], 80)
        self.assertEqual(rows[('R202', 'occupied')]['State'], 'silent')
        self.assertEqual(rows[('R101', 'power_kw')]['SilentSec'], 0)


class NotebookDefinitionTests(unittest.TestCase):
    def test_rejects_non_kusto_query_uris(self):
        for uri in ['http://abc.z9.kusto.fabric.microsoft.com', 'https://evil.example',
                    URI + '/extra']:
            with self.subTest(uri=uri):
                with self.assertRaises(ValueError):
                    ITEMS.notebook(WS, LAKE, STREAM, SOURCE, uri)

    def test_install_restarts_python_once_before_run_parameters(self):
        self.assertEqual([c['id'] for c in NB_RAW['cells']], ['install', 'params', 'model', 'publish'])
        self.assertNotIn('restartPython', ''.join(CELLS.values()))

    def test_only_the_parameter_cell_is_tagged_and_defaults_to_blank_run(self):
        tagged = [c['id'] for c in NB_RAW['cells'] if c['metadata']['tags']]
        self.assertEqual(tagged, ['params'])
        self.assertEqual(CELLS['params'], "runId = ''\n")

    def test_install_pins_the_event_hub_sdk_and_sync_websocket_transport(self):
        self.assertEqual(CELLS['install'], '%pip install --quiet azure-eventhub==5.15.1 websocket-client==1.9.0\n')

    def test_settings_name_the_workspace_lake_stream_source_and_F09_Events(self):
        first = CELLS['model'].split('\n', 1)[0]
        settings = ast.literal_eval(first.removeprefix('settings = '))
        self.assertEqual(settings, dict(workspace=WS, lake=LAKE, stream=STREAM, source=SOURCE,
                                        db='F09_Events', uri=URI))

    def test_publish_cell_is_the_emitter_source(self):
        text = (ROOT / 'fabric' / 'streaming' / 'emit_building.py').read_text(encoding='utf-8')
        self.assertEqual(CELLS['publish'], text.rstrip() + '\n')


class EventstreamDefinitionTests(unittest.TestCase):
    def setUp(self):
        self.parts = {p['path']: decode(p) for p in ITEMS.eventstream(WS, DB)['parts']}

    def test_destination_is_BuildingEvents_in_F09_Events_with_processed_json(self):
        destination = self.parts['eventstream.json']['destinations'][0]
        self.assertEqual(destination['name'], 'BuildingEvents')
        self.assertEqual(destination['type'], 'Eventhouse')
        self.assertEqual(destination['properties'], dict(
            dataIngestionMode='ProcessedIngestion', workspaceId=WS, itemId=DB, databaseName='F09_Events',
            tableName='BuildingEvents', inputSerialization=dict(type='Json', properties=dict(encoding='UTF8'))))

    def test_graph_runs_source_to_default_stream_to_destination(self):
        topology = self.parts['eventstream.json']
        source = topology['sources'][0]['name']
        stream = topology['streams'][0]
        destination = topology['destinations'][0]
        self.assertEqual(stream['inputNodes'], [dict(name=source)])
        self.assertEqual(destination['inputNodes'], [dict(name=stream['name'])])
        self.assertEqual(stream['type'], 'DefaultStream')

    def test_retention_is_one_day_on_low_throughput(self):
        self.assertEqual(self.parts['eventstreamProperties.json'],
                         dict(retentionTimeInDays=1, eventThroughputLevel='Low'))


class DashboardDefinitionTests(unittest.TestCase):
    def setUp(self):
        self.dashboard = decode(ITEMS.dashboard(URI)['parts'][0])
        self.queries = {q['id']: q['text'] for q in self.dashboard['queries']}

    def test_layout_has_four_cards_two_timecharts_and_one_table(self):
        kinds = [t['visualType'] for t in self.dashboard['tiles']]
        self.assertEqual(kinds, ['card'] * 4 + ['timechart', 'timechart', 'table'])

    def test_tiles_fit_the_24_column_grid(self):
        for tile in self.dashboard['tiles']:
            with self.subTest(title=tile['title']):
                layout = tile['layout']
                self.assertLessEqual(layout['x'] + layout['width'], 24)

    def test_every_tile_resolves_to_a_query_on_the_building_tables_only(self):
        for tile in self.dashboard['tiles']:
            with self.subTest(title=tile['title']):
                text = self.queries[tile['queryRef']['queryId']]
                self.assertTrue('BuildingEvents' in text or 'BuildingContext' in text)
                self.assertNotIn('Signals', text)

    def test_cards_count_rows_into_the_Count_column(self):
        for tile in self.dashboard['tiles'][:4]:
            with self.subTest(title=tile['title']):
                self.assertEqual(tile['visualOptions']['multiStat__valueColumn'], 'Count')
                self.assertTrue(self.queries[tile['queryRef']['queryId']].rstrip().endswith('| count'))

    def test_latest_table_is_capped_at_36_sensors(self):
        table = self.dashboard['tiles'][-1]
        self.assertTrue(self.queries[table['queryRef']['queryId']].rstrip().endswith('| take 36'))

    def test_auto_refresh_is_30_seconds_and_source_is_the_building_cluster(self):
        self.assertEqual(self.dashboard['autoRefresh'], dict(enabled=True, defaultInterval='30s'))
        source = self.dashboard['dataSources'][0]
        self.assertEqual((source['clusterUri'], source['database']), (URI, 'F09_Events'))

    def test_definition_is_deterministic(self):
        self.assertEqual(ITEMS.dashboard(URI), ITEMS.dashboard(URI))


class KqlContractTests(unittest.TestCase):
    def setUp(self):
        self.text = (ROOT / 'fabric' / 'streaming' / 'building.kql').read_text(encoding='utf-8')

    def test_BuildingEvents_columns_match_the_producer_fields(self):
        match = re.search(r'\.create-merge table BuildingEvents \(([^)]*)\)', self.text)
        self.assertIsNotNone(match)
        names = tuple(part.split(':')[0].strip() for part in match.group(1).split(','))
        self.assertEqual(names, SIG.FIELDS)

    def test_device_units_match_the_units_the_producer_emits(self):
        rows, _ = SIG.build(RUN, 6, 20, 'building')
        produced = {r['Metric']: r['Unit'] for r in rows if r['EntityId'] == 'R101'}
        declared = dict(re.findall(r"'(power_kw|heating|occupied|wifi|motion|lights)','(\w+)'", self.text))
        self.assertEqual(declared, produced)

    def test_rooms_match_the_producer_rooms_in_order(self):
        self.assertEqual(re.findall(r"'(R\d{3})','[A-Za-z ]+',\d", self.text), list(SIG.ROOMS))


class PublishGateTests(PipelineCase):
    def test_wrong_workspace_fails_closed_before_any_boundary_call(self):
        self.nbu.runtime.context['currentWorkspaceId'] = 'other-workspace'
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'Wrong Building workspace'):
            ns['publish'](self.fresh_run())
        self.assertEqual(self.world.log, [])

    def test_stale_run_is_rejected_before_any_send(self):
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'fresh UTC minute'):
            ns['publish'](self.fresh_run(minutes=20))
        self.assertEqual(self.world.log, [])

    def test_future_run_is_rejected_before_any_send(self):
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'fresh UTC minute'):
            ns['publish'](self.fresh_run(minutes=-20))
        self.assertEqual(self.world.log, [])

    def test_existing_run_is_rejected_without_sending(self):
        run = self.fresh_run()
        self.world.existing[run] = 3
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'already exists'):
            ns['publish'](run)
        self.assertEqual([e[0] for e in self.world.log if e[0] in ('send', 'put')], [])

    def test_replay_conflict_stops_before_any_send_and_keeps_the_file(self):
        run = self.fresh_run()
        self.world.files[self.path('building-day-v1')] = '{}'
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'Nothing overwritten'):
            ns['publish'](run)
        self.assertEqual(self.world.files[self.path('building-day-v1')], '{}')
        self.assertFalse([e for e in self.world.log if e[0] == 'send'])


class PublishHappyPathTests(PipelineCase):
    def publish_run(self):
        run = self.fresh_run()
        ns = self.load(run=run, full=True)
        return run, ns

    def test_full_module_run_succeeds_with_ten_waves_and_one_session(self):
        run, _ = self.publish_run()
        sends = [e for e in self.world.log if e[0] == 'send']
        self.assertEqual(len(sends), 10)
        self.assertEqual({t for _, t, _ in self.world.sent}, {25})
        self.assertEqual((len(self.world.clients), self.world.closed), (1, 1))

    def test_replay_day_is_written_before_the_first_send_and_matches_the_contract(self):
        self.publish_run()
        log = [e for e in self.world.log if e[0] in ('send', 'put')]
        self.assertEqual(log[0], ('put', self.path('building-day-v1')))
        self.assertEqual(json.loads(self.world.files[self.path('building-day-v1')]), SIG.building_day())

    def test_each_wave_is_projected_only_after_it_is_sent(self):
        run, _ = self.publish_run()
        positions = [i for i, e in enumerate(self.world.log) if e[0] == 'send']
        for number in range(1, 11):
            with self.subTest(wave=number):
                put = self.world.log.index(('put', self.path(f'{run}/{number}')))
                self.assertGreater(put, positions[number - 1])

    def test_projection_files_hold_exactly_the_36_devices_per_wave(self):
        run, _ = self.publish_run()
        self.assertEqual(len(self.projections(run)), 10)
        for number in range(1, 11):
            with self.subTest(wave=number):
                saved = json.loads(self.world.files[self.path(f'{run}/{number}')])
                self.assertEqual(set(saved), {'domain', 'runId', 'wave', 'rows'})
                self.assertEqual((saved['domain'], saved['runId'], saved['wave']), ('building', run, number))
                self.assertEqual({(r['EntityId'], r['Metric']) for r in saved['rows']}, EXPECTED_PAIRS)

    def test_replay_separation_keeps_fixed_day_and_run_files_apart(self):
        run, _ = self.publish_run()
        self.assertEqual(set(self.world.files), {self.path('building-day-v1')} | self.projections(run))
        self.assertNotIn(run, self.world.files[self.path('building-day-v1')])

    def test_duplicate_event_keeps_the_first_publication_time(self):
        run, _ = self.publish_run()
        rows, _ = SIG.build(run, 10, 20, 'building')
        ids = [r['EventId'] for r in rows]
        duplicate = next(i for i in ids if ids.count(i) > 1)
        times = [b['EventTime'] for _, _, b in self.world.sent if b['EventId'] == duplicate]
        self.assertEqual(len(times), 2)
        self.assertEqual(times[0], times[1])

    def test_late_event_is_stamped_sixty_seconds_before_its_wave(self):
        self.publish_run()
        late = [(w, b) for w, _, b in self.world.sent if b['Quality'] == 'late']
        self.assertEqual(len(late), 1)
        wave, body = late[0]
        self.assertEqual(wave, 3)
        on_time = next(b for w, _, b in self.world.sent if w == wave and b['Quality'] != 'late')
        delta = (datetime.datetime.fromisoformat(on_time['EventTime'])
                 - datetime.datetime.fromisoformat(body['EventTime'])).total_seconds()
        self.assertEqual(delta, 60.0)

    def test_stale_power_and_silent_room_reach_the_wire_as_defined(self):
        self.publish_run()
        power_r203 = [b for _, _, b in self.world.sent if b['EntityId'] == 'R203' and b['Metric'] == 'power_kw']
        self.assertEqual(len(power_r203), 10)
        self.assertTrue(all(b['Value'] is None and b['Quality'] == 'stale' for b in power_r203))
        last_r202 = max(w for w, _, b in self.world.sent if b['EntityId'] == 'R202')
        self.assertEqual(last_r202, 5)

    def test_end_to_end_module_run_refuses_to_start_when_the_day_is_already_present(self):
        run = self.fresh_run()
        self.world.existing[run] = 1
        with self.assertRaises(RuntimeError) as caught:
            self.load(run=run, full=True)
        self.assertIn('(ValueError)', str(caught.exception))
        self.assertFalse([e for e in self.world.log if e[0] == 'send'])


class FailureModeTests(PipelineCase):
    def test_incomplete_ingest_writes_no_projection_and_times_out_without_resend(self):
        run = self.fresh_run()
        rows, facts = SIG.build(run, 10, 20, 'building')
        self.world.drop = {rows[facts['waveEnds'][0]]['EventId']}
        ns = self.load()
        with self.assertRaisesRegex(TimeoutError, 'do not resend'):
            ns['publish'](run)
        self.assertEqual(self.projections(run), {self.path(f'{run}/1')})
        self.assertEqual(len([e for e in self.world.log if e[0] == 'send']), 10)

    def test_coverage_shortfall_fails_closed_with_no_projection(self):
        run = self.fresh_run()
        self.world.mutate = lambda rows: rows[:35]
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'coverage mismatch'):
            ns['publish'](run)
        self.assertEqual(self.projections(run), set())

    def test_device_set_mismatch_fails_closed_with_no_projection(self):
        run = self.fresh_run()

        def wrong_device(rows):
            rows[0][9] = 'R999:power_kw'
            return rows

        self.world.mutate = wrong_device
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'coverage mismatch'):
            ns['publish'](run)
        self.assertEqual(self.projections(run), set())

    def test_stale_run_fails_before_the_replay_is_written(self):
        ns = self.load()
        with self.assertRaises(ValueError):
            ns['publish'](self.fresh_run(minutes=20))
        self.assertNotIn(self.path('building-day-v1'), self.world.files)

    def test_module_failure_surfaces_only_the_exception_type(self):
        self.world.constructor_error = RuntimeError('Endpoint=sb://ns.example/;SharedAccessKey=FAKE-LEAK')
        run = self.fresh_run()
        with self.assertRaises(RuntimeError) as caught:
            self.load(run=run, full=True)
        text = str(caught.exception)
        self.assertIn('(RuntimeError)', text)
        self.assertNotIn('FAKE-LEAK', text)
        self.assertNotIn('SharedAccessKey', text)
        self.assertIsNone(caught.exception.__cause__)
        self.assertEqual(json.loads(self.world.files[self.path(f'diagnostics/{run}')]),
                         dict(runId=run, step='connect', error='RuntimeError'))
        self.assertFalse(self.projections(run))

    def test_bad_run_id_at_module_level_reports_the_type_only(self):
        with self.assertRaises(RuntimeError) as caught:
            self.load(run='', full=True)
        self.assertIn('(ValueError)', str(caught.exception))
        self.assertIsNone(caught.exception.__cause__)
        self.assertFalse(self.world.files)


class ProjectionValidationTests(PipelineCase):
    """D47 finding 1: a projection row that is wrong must stop the wave before anything is saved.

    Row layout from gate(): 0 EntityId, 1 Metric, 2 Value, 3 Unit, 4 Quality, 5 LastSeen, 6 Events,
    7 SilentSec, 8 State, 9 DeviceId, 10 RoomName, 11 Floor, 12 AfterHours, 13 ExpectedKW.
    Each case corrupts one row of an otherwise complete wave 1.
    """

    def corrupt(self, change, message=None):
        run = self.fresh_run()

        def mutate(rows):
            change(rows)
            return rows

        self.world.mutate = mutate
        ns = self.load()
        if message:
            with self.assertRaisesRegex(ValueError, message):
                ns['publish'](run)
        else:
            with self.assertRaises(ValueError):
                ns['publish'](run)
        self.assertEqual(self.projections(run), set())

    @staticmethod
    def row(rows, entity, metric):
        return next(r for r in rows if r[0] == entity and r[1] == metric)

    def test_wrong_unit_projection_is_refused_before_save(self):
        self.corrupt(lambda rows: self.row(rows, 'R101', 'power_kw').__setitem__(3, 'W'))

    def test_mismatched_device_id_on_a_complete_wave_is_refused_before_save(self):
        def swap_device_ids(rows):
            a = self.row(rows, 'R101', 'power_kw')
            b = self.row(rows, 'R101', 'heating')
            a[9], b[9] = b[9], a[9]

        self.corrupt(swap_device_ids)

    def test_stale_power_marked_live_is_refused_before_save(self):
        def live_but_empty(rows):
            r = self.row(rows, 'R203', 'power_kw')
            r[2], r[4], r[8] = None, 'stale', 'live'

        self.corrupt(live_but_empty)

    def test_state_inconsistent_with_silence_is_refused_before_save(self):
        def live_after_five_minutes(rows):
            r = self.row(rows, 'R202', 'occupied')
            r[7], r[8] = 300, 'live'

        self.corrupt(live_after_five_minutes)

    def test_bad_wave_after_a_good_one_leaves_the_earlier_projection_alone(self):
        run = self.fresh_run()
        calls = [0]

        def wrong_unit_from_wave_two(rows):
            calls[0] += 1
            if calls[0] >= 2:
                self.row(rows, 'R101', 'power_kw')[3] = 'W'
            return rows

        self.world.mutate = wrong_unit_from_wave_two
        ns = self.load()
        with self.assertRaises(ValueError):
            ns['publish'](run)
        self.assertEqual(self.projections(run), {self.path(f'{run}/1')})

    def test_missing_device_id_is_refused_before_save(self):
        # Guard, not a new red: project() already refuses a device set that does not match the 36 devices.
        self.corrupt(lambda rows: self.row(rows, 'R101', 'power_kw').__setitem__(9, None), message='coverage mismatch')

    def test_missing_room_context_is_refused_before_save(self):
        def no_room(rows):
            r = self.row(rows, 'R102', 'heating')
            r[10], r[11] = None, None

        self.corrupt(no_room)

    def test_expected_kw_inconsistent_with_after_hours_is_refused_before_save(self):
        def wrong_kw_for_the_hour(rows):
            open_kw, closed_kw = SCHEDULES['Front'][2], SCHEDULES['Front'][3]
            r = self.row(rows, 'R101', 'power_kw')
            r[13] = closed_kw if not r[12] else open_kw  # always the figure the AfterHours flag rules out

        self.corrupt(wrong_kw_for_the_hour, message='projection row is inconsistent')

    def test_malformed_last_seen_is_refused_before_save(self):
        self.corrupt(lambda rows: self.row(rows, 'R103', 'lights').__setitem__(5, 'not-a-time'))

    def test_r202_occupied_in_final_wave_is_refused_when_silence_says_live_but_last_seen_is_80s_old(self):
        # Final wave only (the 10th projection). SilentSec 0 and State live, yet LastSeen is 80 s before the
        # newest row. Each validator must derive silence from LastSeen, not trust SilentSec.
        run = self.fresh_run()
        calls = [0]

        def forged_final_wave(rows):
            calls[0] += 1
            if calls[0] == 10:
                newest = max(datetime.datetime.fromisoformat(r[5].replace('Z', '+00:00')) for r in rows)
                seen = newest - datetime.timedelta(seconds=80)
                local = brussels(seen)
                open_hour, close_hour, open_kw, closed_kw = SCHEDULES[ROOM_CONTEXT['R202'][2]]
                after = local.isoweekday() in (6, 7) or not open_hour <= local.hour < close_hour
                r = self.row(rows, 'R202', 'occupied')
                r[2], r[4] = 1, 'ok'
                r[5] = seen.isoformat(timespec='milliseconds').replace('+00:00', 'Z')
                r[7], r[8] = 0, 'live'
                r[12], r[13] = after, closed_kw if after else open_kw
            return rows

        self.world.mutate = forged_final_wave
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'projection row is inconsistent'):
            ns['publish'](run)
        self.assertEqual(calls[0], 10)
        self.assertEqual(self.projections(run), {self.path(f'{run}/{number}') for number in range(1, 10)})


class BoundaryTests(PipelineCase):
    def test_sender_connects_to_the_building_source_with_pbi_token_and_skill_header(self):
        ns = self.load()
        ns['sender']()
        connect = [e for e in self.world.log if e[0] == 'connect'][0]
        self.assertTrue(connect[1].endswith(f'/workspaces/{WS}/eventstreams/{STREAM}/sources/{SOURCE}/connection'))
        self.assertEqual(connect[2], 'Bearer token-pbi')
        self.assertEqual(connect[3], 'eventstream-cli')

    def test_sender_is_built_with_the_hub_websocket_and_no_retries(self):
        ns = self.load()
        ns['sender']()
        self.assertEqual(self.world.clients, [dict(eventhub_name=HUB, transport_type='AmqpOverWebsocket',
                                                   retry_total=0, logging_enable=False)])

    def test_sender_rejects_a_foreign_host_before_building_a_client(self):
        self.world.connection['fullyQualifiedNamespace'] = 'evil.example.com'
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'Unexpected Eventstream destination'):
            ns['sender']()
        self.assertEqual(self.world.clients, [])

    def test_sender_rejects_a_connection_string_for_another_namespace(self):
        self.world.connection['accessKeys']['primaryConnectionString'] = (
            'Endpoint=sb://other.servicebus.windows.net/;SharedAccessKey=FAKE')
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'Unexpected Eventstream namespace'):
            ns['sender']()
        self.assertEqual(self.world.clients, [])

    def test_sender_response_over_its_cap_is_rejected(self):
        self.world.connection_pad = 65536
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'exceeds its size limit'):
            ns['sender']()

    def test_query_goes_to_the_building_cluster_with_kusto_token_and_F09_Events(self):
        ns = self.load()
        ns['query'](f"BuildingEvents | where RunId == '{RUN}' | count")
        url, body, auth = self.world.requests[-1]
        self.assertEqual(url, URI + '/v1/rest/query')
        self.assertEqual((body['db'], auth), ('F09_Events', 'Bearer token-kusto'))

    def test_query_response_over_its_cap_is_rejected(self):
        self.world.query_pad = 524289
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'exceeds its size limit'):
            ns['query'](f"BuildingEvents | where RunId == '{RUN}' | count")

    def test_save_rejects_payloads_over_256_kib_before_any_write(self):
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'too large'):
            ns['save']('oversized', {'t': 'a' * 262200})
        self.assertFalse([e for e in self.world.log if e[0] == 'put'])

    def test_save_writes_under_gallery_signals_in_the_workspace_lake(self):
        ns = self.load()
        ns['save']('check/1', {'a': 1})
        self.assertEqual(self.world.files, {self.path('check/1'): '{"a":1}'})

    def test_identical_existing_snapshot_is_accepted_without_rewrite(self):
        self.world.files[self.path('check/1')] = '{"a":1}'
        ns = self.load()
        ns['save']('check/1', {'a': 1})
        self.assertFalse([e for e in self.world.log if e[0] == 'put'])

    def test_different_existing_snapshot_is_never_overwritten(self):
        self.world.files[self.path('check/1')] = '{"a":2}'
        ns = self.load()
        with self.assertRaisesRegex(ValueError, 'Nothing overwritten'):
            ns['save']('check/1', {'a': 1})
        self.assertEqual(self.world.files[self.path('check/1')], '{"a":2}')

    def test_replay_day_fits_under_the_snapshot_cap(self):
        text = json.dumps(SIG.building_day(), allow_nan=False, separators=(',', ':'))
        self.assertLess(len(text.encode()), 262144)


if __name__ == '__main__':
    unittest.main(verbosity=2)
