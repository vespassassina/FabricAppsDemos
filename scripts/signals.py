"""Bounded synthetic Real-Time Intelligence telemetry for 04 Plant, 08 Cars, 09 Building, 16 Grid, 18 5G RAN and 20 Aviation.

Each demo owns an Eventhouse F<code>_Events (default KQL database of the same name) and an emitter
notebook F<code>_Emitter, both in the matching gallery folder. Nothing runs continuously.
Run cloud actions from the repository root, where the ignored .vscode folder lives:
  py .worktrees\\v1\\scripts\\signals.py selftest
  py .worktrees\\v1\\scripts\\signals.py plan|status|verify <code>
  py .worktrees\\v1\\scripts\\signals.py create|schema|notebook|run <code> --yes
Auth, workspace and capacity checks follow scripts\\lake_demo.py. Journals live in .vscode\\gallery-v1.
"""
import argparse
import datetime
import json
import pathlib
import re
import sys
import time
import uuid

here = pathlib.Path(__file__).resolve().parents[1] / 'fabric' / 'streaming'
sys.path.insert(0, str(here))
import signals_model as model  # noqa: E402

WAVES, INTERVAL = 10, 20
KEYS = ('EntityId', 'Metric', 'Value', 'Unit', 'Quality', 'LastSeen', 'Events', 'SilentSec', 'State')
FUNCTIONS = ('SignalRuns', 'SignalLatest', 'SignalSeries')
MUTATING = ('create', 'schema', 'notebook', 'run')
EVENTS, SPARK = 'eventhouse-cli', 'spark-cli'
KUSTO_AUDIENCE = 'https://kusto.kusto.windows.net'
STORAGE_AUDIENCE = 'https://storage.azure.com'
local = pathlib.Path('.vscode')
journal = local / 'gallery-v1'


def blocks():
    text = (here / 'signals.kql').read_text(encoding='utf-8')
    parts = [b.strip() for b in text.split('// ---')]
    parts = ['\n'.join(l for l in b.splitlines() if not l.startswith('//')).strip() for b in parts]
    if not parts or any(not b.startswith('.') for b in parts):
        raise ValueError('Every KQL block must be a management command.')
    return parts


def notebook_cells(settings):
    """Two cells: the parameter cell the job API overrides, then settings, model and body."""
    source = (f'settings = {settings!r}\n' + (here / 'signals_model.py').read_text(encoding='utf-8') + '\n'
              + (here / 'emit_signals.py').read_text(encoding='utf-8'))
    compile(source, 'emit_signals', 'exec')
    return [('params', "runId = ''  # Parameter. The server supplies S<yyyyMMdd>T<HHmm>Z.\n", ['parameters']),
            ('emit', source, [])]


def selftest():
    for code, domain in model.CODES.items():
        run = 'S20261219T1100Z'
        rows, facts = model.build(run, WAVES, INTERVAL, domain)
        again, _ = model.build(run, WAVES, INTERVAL, domain)
        assert rows == again, 'generator must be deterministic'
        assert 0 < facts['rows'] <= model.MAX_ROWS and facts['duplicates'] == 1 and facts['late'] == 1, domain
        assert (facts['nullValues'] > 0) == (domain != 'plant'), domain
        assert {r['Domain'] for r in rows} == {domain}
        quiet = [r for r in rows if r['EntityId'] == facts['silentEntity']]
        assert quiet and quiet[-1]['EventTime'] < '2026-12-19T11:03:00.000Z', 'silent entity must stop early'
        assert sum(map(len, model.waves_of(rows, facts))) == facts['rows']
        assert all(model.csv_line(r).count(',') == 9 for r in rows)
        cells = notebook_cells(dict(workspace='w', lake='l', uri='https://x.kusto.fabric.microsoft.com', db='d',
                                    domain=domain))
        assert len(cells) == 2 and cells[0][2] == ['parameters'] and 'runId' in cells[0][1]
    for bad in ((5, 20), (21, 20), (10, 4), (10, 121), (20, 60)):
        try:
            model.check_limits(*bad)
        except ValueError:
            continue
        raise AssertionError(f'limits accepted {bad}')
    for bad in ('S20261219T110000Z', 'x', '', None):
        try:
            model.start_of(bad)
        except ValueError:
            continue
        raise AssertionError(f'run id accepted {bad!r}')
    kql = (here / 'signals.kql').read_text(encoding='utf-8')
    assert len(blocks()) == 5 and all(f in kql for f in FUNCTIONS) and all(k in kql for k in KEYS)
    print('selftest ok', json.dumps({k: v for k, v in facts.items() if k != 'waveEnds'}))


def connect(skill):
    from azure.cli.core import get_default_cli
    from azure.cli.core._profile import Profile
    from azure.core import PipelineClient
    from azure.core.pipeline.policies import BearerTokenCredentialPolicy
    from azure.core.rest import HttpRequest
    cfg = json.loads((local / 'fabric-config.json').read_text(encoding='utf-8-sig'))
    saved = json.loads((local / 'gallery-workspace.json').read_text())
    credential, subscription, tenant = Profile(cli_ctx=get_default_cli()).get_login_credentials(
        subscription_id=cfg['subscription']['subscriptionId'])
    if (subscription, tenant) != (cfg['subscription']['subscriptionId'], cfg['tenant']['tenantId']):
        raise ValueError('Demo account mismatch')
    clients = {}
    api = 'https://api.fabric.microsoft.com'
    headers = {'x-ms-fabric-skill': skill}  # Callers switch the value between eventhouse-cli and spark-cli.

    def send(url, audience, method='GET', body=None, extra=None):
        if audience not in clients:
            clients[audience] = PipelineClient(audience, policies=[BearerTokenCredentialPolicy(credential, audience + '/.default')])
        req = HttpRequest(method, url, headers=extra or {}, **({} if body is None else {'json': body}))
        r = clients[audience].send_request(req, connection_timeout=12, read_timeout=120)
        if r.status_code not in (200, 201, 202):
            try:
                error = r.json()
                code = error.get('errorCode') or error.get('error', {}).get('code')
            except ValueError:
                code = None
            raise RuntimeError(r.status_code, code, url.split('?')[0].split('/')[-1])
        return r

    def fab(path, body=None):
        return send(f'{api}/v1/{path}', api, 'GET' if body is None else 'POST', body, dict(headers))

    def read(path):
        result = fab(path).json()
        if result.get('continuationUri') or result.get('continuationToken'):
            raise ValueError('Incomplete inventory. Resolve pagination first.')
        return result

    def post(path, body):
        r = fab(path, body)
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

    ws = [w for w in read('workspaces')['value'] if w['displayName'] == 'FabricAppDemos']
    if len(ws) != 1:
        raise ValueError('Workspace FabricAppDemos not found exactly once.')
    wid = str(uuid.UUID(ws[0]['id']))
    base = 'workspaces/' + wid
    if wid != saved['id'] or read(base)['capacityId'].lower() != saved['capacityId'] or not any(
            c['id'].lower() == saved['capacityId'] and c['state'] == 'Active' for c in read('capacities')['value']):
        raise ValueError('Wrong workspace or inactive capacity')
    return dict(send=send, read=read, post=post, base=base, wid=wid, headers=headers, api=api)


def find(ctx, path, name):
    found = [i for i in ctx['read'](ctx['base'] + '/' + path)['value'] if i['displayName'] == name]
    if len(found) > 1:
        raise ValueError(f'More than one {name}. Resolve by hand.')
    return found[0] if found else None


def journaled(marker, create):
    """Claim the marker before the request so a rerun cannot create twice. A 4xx rejection releases it."""
    marker.open('x').close()
    try:
        obj = create()
    except RuntimeError as error:
        if error.args and isinstance(error.args[0], int) and 400 <= error.args[0] < 500:
            marker.unlink()
        raise
    marker.write_text(str(uuid.UUID(obj['id'])))
    return obj


def confirmed(item, marker):
    if not marker.exists() or item['id'] != marker.read_text():
        raise ValueError(f'Unconfirmed item {item["displayName"]}: journal {marker.name} missing or different.')
    return item


def folder_of(ctx, code):
    folders = ctx['read'](ctx['base'] + '/folders')['value']
    dest, = [f for f in folders if f['displayName'].startswith(code + ' ') and not f.get('parentFolderId')]
    return dest['id']


def database(ctx, code):
    ctx['headers']['x-ms-fabric-skill'] = EVENTS
    name = f'F{code}_Events'
    house = find(ctx, 'eventhouses', name)
    if not house:
        raise ValueError('Eventhouse missing. Run create first.')
    confirmed(house, journal / f'signals-{code}.eventhouse.id')
    candidates = [
        ctx['read'](ctx['base'] + '/kqlDatabases/' + str(uuid.UUID(i['id'])))
        for i in ctx['read'](ctx['base'] + '/items?type=KQLDatabase')['value']
        if i['displayName'] == name
    ]
    dbs = [d for d in candidates if d.get('properties', {}).get('parentEventhouseItemId') == house['id']]
    if len(dbs) != 1:
        raise ValueError('Expected one KQL database under ' + name)
    return dbs[0]


def kusto(ctx, db, command, mgmt=False):
    uri = db['properties']['queryServiceUri'].rstrip('/')
    if not re.fullmatch(r'https://[a-z0-9.-]+\.kusto\.(fabric\.microsoft\.com|data\.microsoft\.com|windows\.net)', uri):
        raise ValueError('Unexpected query service URI.')
    body = dict(db=db['displayName'], csl=command)
    result = ctx['send'](uri + ('/v1/rest/mgmt' if mgmt else '/v1/rest/query'), KUSTO_AUDIENCE, 'POST', body).json()
    primary = result['Tables'][0]
    names = [c['ColumnName'] for c in primary['Columns']]
    return [dict(zip(names, row)) for row in primary['Rows']]


def lake_id(ctx, code):
    lake = find(ctx, 'lakehouses', f'F{code}_Facts')
    if not lake:
        raise ValueError(f'F{code}_Facts missing. Seed lakes first.')
    return lake['id']


def notebook_definition(ctx, code, db):
    import base64
    settings = dict(workspace=ctx['wid'], lake=lake_id(ctx, code), domain=model.CODES[code],
                    uri=db['properties']['queryServiceUri'].rstrip('/'), db=db['displayName'])
    cells = [dict(id=i, cell_type='code', metadata=dict(tags=tags), outputs=[], execution_count=None,
                  source=src.splitlines(True)) for i, src, tags in notebook_cells(settings)]
    meta = dict(language_info=dict(name='python'), kernelspec=dict(
        name='synapse_pyspark', display_name='Synapse PySpark', language='Python'))
    raw = json.dumps(dict(nbformat=4, nbformat_minor=5, metadata=meta, cells=cells), separators=(',', ':')).encode()
    return dict(format='ipynb', parts=[dict(path='notebook-content.ipynb', payloadType='InlineBase64',
                                            payload=base64.b64encode(raw).decode())]), cells


def notebook_item(ctx, code):
    ctx['headers']['x-ms-fabric-skill'] = SPARK
    item = find(ctx, 'notebooks', f'F{code}_Emitter')
    if not item:
        raise ValueError('Emitter notebook missing. Run notebook first.')
    return confirmed(item, journal / f'signals-{code}.notebook.id')


def jobs_path(ctx, nid):
    return ctx['base'] + '/items/' + nid + '/jobs/instances'


def wait_job(ctx, jobs, job_id, limit):
    deadline = time.monotonic() + limit
    while time.monotonic() < deadline:
        run = ctx['read'](jobs + '/' + job_id)
        if run['status'] == 'Completed':
            return run
        if run['status'] not in ('NotStarted', 'InProgress', 'Running'):
            raise RuntimeError('Notebook job ' + run['status'], (run.get('failureReason') or {}).get('errorCode'), job_id)
        time.sleep(8)
    raise TimeoutError('Notebook job still running. Use status; do not resubmit. ' + job_id)


def latest_job(code, run_id):
    files = sorted(journal.glob(f'signals-{code}-S*.job'))
    files = [f for f in files if not run_id or f.name == f'signals-{code}-{run_id}.job']
    if not files:
        raise ValueError('No journaled run. Run first or pass a journaled --run-id.')
    return files[-1].stem.split('-', 2)[2], json.loads(files[-1].read_text() or '{}')


def read_onelake(ctx, code, db, run_id, number, lake):
    url = (f"https://onelake.dfs.fabric.microsoft.com/{ctx['wid']}/{lake}/Files/gallery-signals/{run_id}/{number}.json")
    return json.loads(ctx['send'](url, STORAGE_AUDIENCE).content)


def verify(ctx, code, db, run_id):
    domain = model.CODES[code]
    _, facts = model.build(run_id, WAVES, INTERVAL, domain)
    q = f'Signals | where RunId == "{run_id}" '
    for _ in range(8):
        total, = kusto(ctx, db, q + '| summarize Rows = count(), Distinct = dcount(EventId), Nulls = countif(isnull(Value)), Late = countif(Quality == "late"), Last = max(EventTime)')
        if total['Rows'] == facts['rows']:
            break
        time.sleep(5)
    expected = (facts['rows'], facts['distinct'], facts['nullValues'], facts['late'])
    got = (total['Rows'], total['Distinct'], total['Nulls'], total['Late'])
    if got != expected or not total['Last'].startswith(facts['endTime'][:19]):
        raise ValueError(f'Readback differs. Expected {expected} ending {facts["endTime"]}, got {got} ending {total["Last"]}.')
    latest = kusto(ctx, db, f'SignalLatest("{run_id}", "{domain}", 60, {INTERVAL * 3})')
    states = {r['State'] for r in latest if r['EntityId'] == facts['silentEntity']}
    if states != {'silent'}:
        raise ValueError(f'{facts["silentEntity"]} should read silent, got {sorted(states)}')
    lake = lake_id(ctx, code)
    counts = []
    for number in range(1, WAVES + 1):
        doc = read_onelake(ctx, code, db, run_id, number, lake)
        if (set(doc) != {'runId', 'domain', 'wave', 'rows'} or doc['runId'] != run_id or doc['domain'] != domain
                or doc['wave'] != number or not doc['rows'] or any(tuple(r) != KEYS for r in doc['rows'])):
            raise ValueError(f'Projection {number} breaks the contract.')
        counts.append(len(doc['rows']))
    if doc['rows'] != [{k: r[k] for k in KEYS} for r in latest]:
        raise ValueError('Last projection differs from SignalLatest readback.')
    print(code, domain, 'verified', json.dumps(dict(rows=facts['rows'], duplicates=facts['duplicates'],
          late=facts['late'], unknown=facts['nullValues'], projectionRows=counts)), flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('action', choices=('selftest', 'plan', 'status', 'create', 'schema', 'notebook', 'run', 'verify'))
    p.add_argument('code', nargs='?', choices=sorted(model.CODES))
    p.add_argument('--run-id', help='run: UTC minute like S20261219T1100Z (default now); verify: a journaled run')
    p.add_argument('--yes', action='store_true', help='confirm a cloud change; required for create, schema, notebook, run')
    args = p.parse_args()
    if args.action == 'selftest':
        return selftest()
    if not args.code:
        sys.exit('Pass a code: 04, 08 or 09.')
    code, domain = args.code, model.CODES[args.code]
    if args.action == 'plan':
        run = args.run_id or model.run_id_for(datetime.datetime.now(datetime.timezone.utc))
        _, facts = model.build(run, WAVES, INTERVAL, domain)
        print(json.dumps({k: v for k, v in facts.items() if k != 'waveEnds'}, indent=1))
        print('Real duration about', WAVES * INTERVAL, 's plus Spark start. Projections:', WAVES)
        return
    if args.action in MUTATING and not args.yes:
        sys.exit('Cloud change refused. Re-run with --yes after approval.')
    journal.mkdir(exist_ok=True)
    ctx = connect(EVENTS)
    name = f'F{code}_Events'
    if args.action == 'create':
        if not find(ctx, 'eventhouses', name):
            journaled(journal / f'signals-{code}.eventhouse.id', lambda: ctx['post'](
                ctx['base'] + '/eventhouses', dict(displayName=name, folderId=folder_of(ctx, code),
                                                   description='Synthetic gallery telemetry only')))
        for _ in range(12):  # The default KQL database appears just after the Eventhouse.
            try:
                db = database(ctx, code)
                break
            except ValueError:
                time.sleep(5)
        else:
            raise TimeoutError('KQL database not visible. Use status later; do not recreate.')
        print(name, 'verified with database', db['displayName'], 'in expected folder:',
              db.get('folderId') == folder_of(ctx, code))
        return
    db = database(ctx, code)
    if args.action == 'status':
        roles = {}
        for r in kusto(ctx, db, f".show database ['{name}'] principals", True):
            key = (r['Role'], r['PrincipalType'])
            roles[key] = roles.get(key, 0) + 1
        funcs = {r['Name'] for r in kusto(ctx, db, '.show functions', True)}
        tables = {r['TableName'] for r in kusto(ctx, db, '.show tables', True)}
        print(name, 'tables', sorted(tables), 'functions', sorted(funcs & set(FUNCTIONS)))
        print('principals', {f'{a}/{b}': n for (a, b), n in sorted(roles.items())})
        ctx['headers']['x-ms-fabric-skill'] = SPARK
        item = find(ctx, 'notebooks', f'F{code}_Emitter')
        print('notebook', 'present' if item else 'missing', 'journal', sorted(f.name for f in journal.glob(f'signals-{code}*')))
        return
    if args.action == 'schema':
        for block in blocks():
            kusto(ctx, db, block, True)
        funcs = {r['Name'] for r in kusto(ctx, db, '.show functions', True)}
        if not set(FUNCTIONS) <= funcs or 'Signals' not in {r['TableName'] for r in kusto(ctx, db, '.show tables', True)}:
            raise ValueError('Schema not visible after apply.')
        print('Schema and functions confirmed', sorted(FUNCTIONS))
        return
    if args.action == 'notebook':
        ctx['headers']['x-ms-fabric-skill'] = SPARK
        definition, cells = notebook_definition(ctx, code, db)
        marker = journal / f'signals-{code}.notebook.id'
        item = find(ctx, 'notebooks', f'F{code}_Emitter')
        if not item:
            journaled(marker, lambda: ctx['post'](ctx['base'] + '/items', dict(
                displayName=f'F{code}_Emitter', type='Notebook', folderId=folder_of(ctx, code), definition=definition)))
            item = find(ctx, 'notebooks', f'F{code}_Emitter')
        confirmed(item, marker)
        import base64
        actual = ctx['post'](ctx['base'] + '/notebooks/' + item['id'] + '/getDefinition?format=ipynb', {})['definition']
        part, = [x for x in actual['parts'] if x['path'].endswith('.ipynb')]
        saved = json.loads(base64.b64decode(part['payload']))['cells']
        same = [''.join(c['source']).strip() for c in saved] == [''.join(c['source']).strip() for c in cells]
        if not same or item.get('folderId') != folder_of(ctx, code):
            raise ValueError('Notebook content or folder differs from this script. Not overwritten.')
        print('Notebook verified', item['displayName'])
        return
    if args.action == 'verify':
        run_id, _ = latest_job(code, args.run_id)
        return verify(ctx, code, db, run_id)
    nid = notebook_item(ctx, code)['id']  # args.action == 'run'
    jobs = jobs_path(ctx, nid)
    if any(j['status'] in ('NotStarted', 'InProgress', 'Running') for j in ctx['read'](jobs)['value']):
        raise ValueError('A notebook job is still active. Use status; do not resubmit.')
    run_id = args.run_id or model.run_id_for(datetime.datetime.now(datetime.timezone.utc))
    model.start_of(run_id)
    marker = journal / f'signals-{code}-{run_id}.job'
    marker.open('x').close()
    body = dict(executionData=dict(parameters=dict(runId=dict(value=run_id, type='string'))))
    try:
        response = ctx['send'](f"{ctx['api']}/v1/{jobs}?jobType=RunNotebook", ctx['api'], 'POST', body,
                               dict(ctx['headers']))
    except RuntimeError as error:
        if error.args and isinstance(error.args[0], int) and 400 <= error.args[0] < 500:
            marker.unlink()
        raise
    job_id = str(uuid.UUID(response.headers['Location'].split('?')[0].rstrip('/').split('/')[-1]))
    marker.write_text(json.dumps(dict(jobId=job_id, runId=run_id)))
    print('Submitted', run_id, 'job', job_id, flush=True)
    wait_job(ctx, jobs, job_id, WAVES * INTERVAL + 480)
    verify(ctx, code, db, run_id)


if __name__ == '__main__':
    main()
