"""Definitions for the Building folder only. Rendering never contacts Fabric."""
import base64
import json
from pathlib import Path
import re
import uuid

STREAM = 'BuildingSensorStream'
DASHBOARD = 'Building sensor arrivals'
NOTEBOOK = 'F09_BuildingSensors'


def part(path, definition):
    payload = json.dumps(definition, separators=(',', ':'), allow_nan=False).encode()
    return dict(path=path, payloadType='InlineBase64', payload=base64.b64encode(payload).decode())


def notebook(workspace, lake, stream, source, uri):
    if not re.fullmatch(r'https://[a-z0-9.-]+\.kusto\.fabric\.microsoft\.com', uri):
        raise ValueError('Expected the Building KQL database query service.')
    settings = dict(workspace=str(uuid.UUID(workspace)), lake=str(uuid.UUID(lake)),
                    stream=str(uuid.UUID(stream)), source=str(uuid.UUID(source)), db='F09_Events', uri=uri)
    folder = Path(__file__).resolve().parents[1] / 'fabric' / 'streaming'
    cells = []
    for name, text in [
        ('install', '%pip install --quiet azure-eventhub==5.15.1 websocket-client==1.9.0\n'),
        ('params', "runId = ''\n"),
        ('model', f'settings = {settings!r}\n' + (folder / 'signals_model.py').read_text(encoding='utf-8')),
        ('publish', (folder / 'emit_building.py').read_text(encoding='utf-8'))
    ]:
        if name != 'install':
            compile(text, name, 'exec')
        cells.append(dict(id=name, cell_type='code', outputs=[], execution_count=None,
                          metadata=dict(tags=['parameters'] if name == 'params' else []),
                          source=(text.rstrip() + '\n').splitlines(True)))
    meta = dict(language_info=dict(name='python'), kernelspec=dict(
        name='synapse_pyspark', display_name='Synapse PySpark', language='Python'))
    return dict(format='ipynb', parts=[part('notebook-content.ipynb', dict(
        nbformat=4, nbformat_minor=5, metadata=meta, cells=cells))])


def eventstream(workspace, database):
    stream = STREAM + '-stream'
    target = dict(dataIngestionMode='ProcessedIngestion', workspaceId=str(uuid.UUID(workspace)),
                  itemId=str(uuid.UUID(database)), databaseName='F09_Events', tableName='BuildingEvents',
                  inputSerialization=dict(type='Json', properties=dict(encoding='UTF8')))
    topology = dict(compatibilityLevel='1.1', operators=[],
                    sources=[dict(name='BuildingSensors', type='CustomEndpoint', properties={})],
                    streams=[dict(name=stream, type='DefaultStream', properties={},
                                  inputNodes=[dict(name='BuildingSensors')])],
                    destinations=[dict(name='BuildingEvents', type='Eventhouse', properties=target,
                                       inputNodes=[dict(name=stream)])])
    return dict(parts=[part('eventstream.json', topology),
                       part('eventstreamProperties.json', dict(retentionTimeInDays=1, eventThroughputLevel='Low'))])


def dashboard(uri):
    def uid(name):
        return str(uuid.uuid5(uuid.NAMESPACE_URL, f'{uri}/F09_Events/dashboard/{name}'))

    source = dict(id=uid('source'), name='Building telemetry', database='F09_Events',
                  clusterUri=uri, kind='manual-kusto', scopeId='kusto')
    page = dict(id=uid('page'), name='North Block')
    tiles, queries = [], []

    def tile(title, kind, grid, text, **options):
        query = dict(id=uid('query/' + title), text=text, usedVariables=[],
                     dataSource=dict(kind='inline', dataSourceId=source['id']))
        queries.append(query)
        tiles.append(dict(id=uid(title), pageId=page['id'], title=title, visualType=kind,
                          layout=dict(zip(('x', 'y', 'width', 'height'), grid)),
                          visualOptions=options, queryRef=dict(kind='query', queryId=query['id'])))

    latest = """BuildingContext(ago(30m))
| where DeviceKnown
| summarize arg_max(EventTime, *) by DeviceId
| extend Status=case(EventTime < now() - 3 * IntervalSec * 1s, 'Silent',
                     isnull(Value) or Quality == 'stale', 'Unknown', 'Reporting')
"""
    raw = "BuildingEvents | where ingestion_time() >= ago(30m) and Domain == 'building'\n"
    for i, (title, query) in enumerate([
        ('Arrivals · last minute', raw + '| where ingestion_time() >= ago(1m) | count'),
        ('Reporting · of 36 devices', latest + "| where Status == 'Reporting' | count"),
        ('Silent or unknown · last 30 min', latest + "| where Status != 'Reporting' | count"),
        ('Lights on after hours', latest + "| where Status == 'Reporting' and Metric == 'lights' and AfterHours and Value == 1 | count")
    ]):
        tile(title, 'card', (6*i, 0, 6, 3), query, multiStat__valueColumn='Count', multiStat__textSize='auto')
    tile('Incoming events · 20 s buckets · UTC', 'timechart', (0, 3, 12, 6),
         raw + '| summarize Events=count() by Arrival=bin(ingestion_time(),20s) | order by Arrival asc',
         xColumn='Arrival', yColumns=['Events'])
    tile('Room demand · kW · UTC', 'timechart', (12, 3, 12, 6),
         "BuildingContext(ago(30m)) | where DeviceKnown and Metric == 'power_kw' and isnotnull(Value) "
         "| project EventTime, RoomName, Power=Value | order by EventTime asc",
         xColumn='EventTime', yColumns=['Power'], seriesColumns=['RoomName'])
    tile('Latest per sensor · synthetic · UTC', 'table', (0, 9, 24, 8),
         latest + '| project EventTime, Arrived, Floor, RoomName, DeviceId, Metric, Value, Unit, Status, Quality, RunId '
         '| order by EventTime desc, DeviceId asc | take 36')
    return dict(parts=[part('RealTimeDashboard.json', dict(
        title=DASHBOARD, schema_version='52', autoRefresh=dict(enabled=True, defaultInterval='30s'),
        dataSources=[source], pages=[page], tiles=tiles, queries=queries, parameters=[], baseQueries=[]))])
