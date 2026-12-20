"""Run from the gallery checkout with Azure CLI Python and project-local settings."""
import base64
import json
import pathlib
import subprocess
import sys
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import jmespath
from azure.cli.core import get_default_cli
from azure.cli.core._profile import Profile
from azure.core import PipelineClient
from azure.core.pipeline.policies import BearerTokenCredentialPolicy
from azure.core.rest import HttpRequest

root = pathlib.Path(__file__).resolve().parents[1]
local = pathlib.Path('.vscode')
cfg = json.loads((local / 'fabric-config.json').read_text(encoding='utf-8-sig'))
saved = json.loads((local / 'gallery-workspace.json').read_text())
credential, subscription, tenant = Profile(cli_ctx=get_default_cli()).get_login_credentials(
    subscription_id=cfg['subscription']['subscriptionId'])
if (subscription, tenant) != (cfg['subscription']['subscriptionId'], cfg['tenant']['tenantId']):
    raise ValueError('Demo account mismatch')
api = 'https://api.fabric.microsoft.com'
bi = 'https://api.powerbi.com'
action = sys.argv[1]
skill = 'spark-cli' if action in ('lakes', 'seed', 'status', 'history-seed', 'history-status', 'history-correct', 'history-correct-status') else 'semantic-model-authoring'
ids = [f'{i:02}' for i in range(2, 16)]
journal = local / 'gallery-v1'
journal.mkdir(exist_ok=True)


def client(url, audience):
    return PipelineClient(url, policies=[BearerTokenCredentialPolicy(credential, audience + '/.default')])


fabric = client(api, api)
power = client(bi, 'https://analysis.windows.net/powerbi/api')


def request(path, body=None):
    is_bi = path.startswith('groups/')
    url = (bi + '/v1.0/myorg/' if is_bi else api + '/v1/') + path
    req = HttpRequest('GET' if body is None else 'POST', url,
                      headers={'x-ms-fabric-skill': skill}, **({} if body is None else {'json': body}))
    r = (power if is_bi else fabric).send_request(req, connection_timeout=12, read_timeout=90)
    if r.status_code not in (200, 201, 202):
        error = r.json()
        raise RuntimeError(r.status_code, error.get('errorCode') or error.get('error', {}).get('code'), path.split('/')[-1])
    return r


def read(path):
    result = request(path).json()
    if result.get('continuationUri') or result.get('continuationToken'):
        raise ValueError('Incomplete inventory. Resolve pagination first.')
    return result


def post(path, body):
    r = request(path, body)
    if r.status_code != 202:
        return r.json()
    op = 'operations/' + str(uuid.UUID(r.headers['x-ms-operation-id']))
    for _ in range(32):
        time.sleep(max(3, int(r.headers.get('Retry-After', 5))))
        state = read(op)
        if state['status'] == 'Succeeded':
            return read(op + '/result')
        if state['status'] not in ('NotStarted', 'Running', 'InProgress'):
            raise RuntimeError(state.get('error', {}).get('errorCode'), op)
    raise TimeoutError(op)


def named(items, name):
    return jmespath.search("[?displayName=='" + name + "']", items)


ws, = named(read('workspaces')['value'], 'FabricAppDemos')
wid = str(uuid.UUID(ws['id']))
base = 'workspaces/' + wid
if wid != saved['id'] or read(base)['capacityId'].lower() != saved['capacityId'] or not any(
        c['id'].lower() == saved['capacityId'] and c['state'] == 'Active' for c in read('capacities')['value']):
    raise ValueError('Wrong workspace or inactive capacity')
folders = read(base + '/folders')['value']
inventory = read(base + '/items')['value']
folder = {}
for code in ids:
    dest, = [f for f in folders if f['displayName'].startswith(code+' ') and not f.get('parentFolderId')]
    folder[code] = dest['id']


def provision(name, kind, parent, create, path='', **payload):
    found = named([i for i in inventory if i['type'] == kind], name)
    marker = journal / (name + '.id')
    if not found and create:
        with marker.open('x') as f:
            obj = post(base + '/' + (path or 'items'), dict(displayName=name, folderId=parent, **payload))
            f.write(str(uuid.UUID(obj['id'])))
        found = named(read(base + '/items?type=' + kind)['value'], name)
    item, = found
    if item.get('folderId') != parent or item['id'] != marker.read_text():
        raise ValueError('Unconfirmed item ' + name)
    print(name, 'verified', flush=True)
    return item['id']


def lake(code):
    return provision('F'+code+'_Facts', 'Lakehouse', folder[code], action == 'lakes', 'lakehouses',
                     creationPayload={'enableSchemas': True}, description='Synthetic gallery data only')


with ThreadPoolExecutor(3) as pool:
    lakes = dict(zip(ids, pool.map(lake, ids)))
details = read(base + '/lakehouses')['value']
for code, lid in lakes.items():
    obj, = named(details, 'F'+code+'_Facts')
    props = obj['properties']
    if obj['id'] != lid or props.get('defaultSchema') != 'dbo' or lid not in props['oneLakeTablesPath']:
        raise ValueError('Check table path and default schema for '+code)
if action == 'lakes':
    print('14 schema-enabled Lakehouses confirmed')
    sys.exit()
if action.startswith('history-'):
    # Needs part(); defined here, ahead of the seed path, so the additive script stays self-contained.
    def part(path, value):
        raw = json.dumps(value, separators=(',', ':')).encode()
        return dict(path=path, payloadType='InlineBase64', payload=base64.b64encode(raw).decode())
    exec(compile((root / 'scripts/history_rollout.py').read_text(encoding='utf-8'), 'history_rollout', 'exec'), globals())

specs = json.loads(subprocess.check_output(['node', str(root / 'fabric/generators/lake-seed.mjs')], timeout=20))


def part(path, value):
    raw = json.dumps(value, separators=(',', ':')).encode()
    return dict(path=path, payloadType='InlineBase64', payload=base64.b64encode(raw).decode())


def notebook():
    sources = {}
    for code, spec in specs.items():
        schema = ['ordinal long'] + ['`'+field['name'].lower()+'` '+('string' if field['text'] else 'long')
                                      for field in spec['fields']]
        sources[code] = [lakes[code], spec['table'].lower(), ', '.join(schema), spec['rows']]
    source = f"workspace = {wid!r}\nsources = {sources!r}\n" + (root / 'fabric/generators/seed_lakes.py').read_text()
    compile(source, 'seed_lakes', 'exec')
    binding = dict(default_lakehouse=lakes['02'], default_lakehouse_workspace_id=wid,
                   default_lakehouse_name='F02_Facts', known_lakehouses=[dict(id=v) for v in lakes.values()])
    meta = dict(language_info=dict(name='python'), kernelspec=dict(name='synapse_pyspark',
                display_name='Synapse PySpark', language='Python'), dependencies=dict(lakehouse=binding))
    cell = dict(id='seed', cell_type='code', metadata={}, outputs=[], execution_count=None, source=source.splitlines(True))
    return dict(format='ipynb', parts=[part('notebook-content.ipynb', dict(nbformat=4, nbformat_minor=5,
                metadata=meta, cells=[cell]))])


if action in ('seed', 'status'):
    gallery, = named(folders, 'Gallery')
    definition = notebook()
    nid = provision('Gallery_Seed_V1', 'Notebook', gallery['id'], action == 'seed', type='Notebook', definition=definition)
    jobs = base + '/items/' + nid + '/jobs/instances'
    marker = journal / 'seed.job'
    if action == 'seed':
        actual = post(base+'/notebooks/'+nid+'/getDefinition?format=ipynb', {})['definition']
        def decode(value):
            file, = [p for p in value['parts'] if p['path'].endswith('.ipynb')]
            return json.loads(base64.b64decode(file['payload']))
        saved_nb = decode(actual)
        if (''.join(saved_nb['cells'][0]['source']).strip() != ''.join(decode(definition)['cells'][0]['source']).strip()
                or len(saved_nb['cells']) != 1 or read(jobs)['value']):
            raise ValueError('Notebook or prior jobs differ. Do not submit.')
        with marker.open('x') as f:
            response = request(jobs+'?jobType=RunNotebook', {})
            f.write(str(uuid.UUID(response.headers['Location'].split('?')[0].rstrip('/').split('/')[-1])))
    for _ in range(90):
        run = read(jobs + '/' + str(uuid.UUID(marker.read_text())))
        if run['status'] == 'Completed':
            print('Seed completed')
            sys.exit()
        if run['status'] not in ('NotStarted', 'InProgress', 'Running'):
            print(run['status'], (run.get('failureReason') or {}).get('errorCode'))
            sys.exit(1)
        time.sleep(8)
    sys.exit('Seed pending. Use status only.')


def build_model(code, spec):
    location = f'https://onelake.dfs.fabric.microsoft.com/{wid}/{lakes[code]}'
    table = spec['table']
    source = dict(type='entity', entityName=table.lower(), schemaName='dbo', expressionSource='DemoLake')
    fields = [{'name':'Ordinal','text':False}] + spec['fields']
    columns = [dict(name=f['name'], sourceColumn=f['name'].lower(), dataType='string' if f['text'] else 'int64',
                    summarizeBy='none', isHidden=f['name']=='Ordinal') for f in fields]
    fact = dict(name=table, description='Synthetic data. One row per '+spec['grain']+'.', columns=columns,
                partitions=[dict(name=table, mode='directLake', source=source)],
                measures=[dict(name=spec['measure'], expression=spec['expression'], formatString=spec['format'],
                               description=spec['measure']+' for the selected '+spec['grain']+'.')])
    expr = dict(name='DemoLake', kind='m', expression=f'AzureStorage.DataLake("{location}", [HierarchicalNavigation=true])')
    model = dict(culture='en-US', defaultPowerBIDataSourceVersion='powerBI_V3',
                 discourageImplicitMeasures=True, expressions=[expr], tables=[fact])
    db = dict(name='F'+code+'_DirectLake', compatibilityLevel=1702, model=model)
    return dict(parts=[part('model.bim', db),part('definition.pbism', dict(version='1.0', settings={}))])


def check_model(code):
    spec = specs[code]
    name = code+' Measures Direct Lake'
    model = provision(name, 'SemanticModel', folder[code], action == 'models', 'semanticModels',
                      definition=build_model(code, spec))
    parts = post(base+'/semanticModels/'+model+'/getDefinition?format=TMSL', {})['definition']['parts']
    bim, = [p for p in parts if p['path']=='model.bim']
    actual = json.loads(base64.b64decode(bim['payload']))['model']
    fact, = actual['tables']
    partition, = fact['partitions']
    if (partition['mode']!='directLake' or partition['source']['entityName'] != spec['table'].lower()
            or lakes[code] not in str(actual['expressions']) or fact['name'] != spec['table']):
        raise ValueError('Wrong OneLake binding: '+code)
    dataset = f'groups/{wid}/datasets/{model}'
    frame = journal / (code+'.frame')
    if not frame.exists():
        if action != 'models' or read(dataset+'/refreshes?$top=1')['value']:
            raise ValueError('Check existing framing history: '+code)
        with frame.open('x') as f:
            r = request(dataset+'/refreshes',dict(type='full',commitMode='transactional',retryCount=0))
            f.write(str(uuid.UUID(r.headers['Location'].rstrip('/').split('/')[-1])))
    for _ in range(40):
        state = read(dataset+'/refreshes/'+str(uuid.UUID(frame.read_text())))
        if state['status']=='Completed':
            break
        if state['status'] not in ('Unknown','NotStarted','InProgress'):
            raise RuntimeError(code, state['status'], [s for s in ['credential','permission','column','expression','DAX','framing','gateway'] if s.lower() in str(state).lower()])
        time.sleep(4)
    else:
        raise TimeoutError('Pending framing: '+code)

    def query(dax):
        result = request(dataset+'/executeQueries',dict(queries=[dict(query=dax)],serializerSettings=dict(includeNulls=True))).json()
        answer, = result['results']
        if 'error' in answer or 'error' in result:
            raise ValueError('DAX failed: '+code)
        table, = answer['tables']
        if 'error' in table:
            raise ValueError('Partial result: '+code)
        return table['rows']
    rows = query(spec['query'])
    table = spec['table']
    expected = [[idx,*row] for idx,row in enumerate(spec['rows'])]
    names = ['Ordinal']+[c['name'] for c in spec['fields']]
    if [[row[f'{table}[{k}]'] for k in names] for row in rows] != expected:
        raise ValueError('Model differs from synthetic seed: '+code)
    measure = spec['measure']
    result = query(f"""EVALUATE ROW("All", [{measure}], "First", CALCULATE([{measure}], '{table}'[Ordinal] = 0))""")
    print(code, 'Direct Lake', len(rows), measure, result, flush=True)
    return model


if action not in ('models','verify'):
    sys.exit('Use lakes, seed, status, models or verify.')
notebook_id = str(uuid.UUID((journal/'Gallery_Seed_V1.id').read_text()))
job_id = str(uuid.UUID((journal/'seed.job').read_text()))
if read(base+'/items/'+notebook_id+'/jobs/instances/'+job_id)['status'] != 'Completed':
    sys.exit('Seed not completed.')
selected = sys.argv[2:] or ids
if not set(selected).issubset(ids):
    sys.exit('Unexpected route.')
with ThreadPoolExecutor(3) as pool:
    mapping = dict(zip(selected, pool.map(check_model, selected)))
if selected == ids:
    (journal/'verified.json').write_text(json.dumps(dict(workspace=wid,models=mapping)))
