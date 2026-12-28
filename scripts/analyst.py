"""Provision and configure the 20 workspace-only Fabric Data Agents named 'NN Analyst'.

Run from the repository ROOT (where .vscode lives) with Azure CLI Python, like scripts/lake_demo.py:
  python .worktrees\\v1\\scripts\\analyst.py check            offline: content against the seed contract, no Azure
  python ...\\analyst.py discover                            read-only inventory, writes the analyst-discovery journal
  python ...\\analyst.py plan [NN ...]                       read-only: model schema, runs every example DAX, hashes definitions
  python ...\\analyst.py apply [NN ...] [--write]            dry run unless --write; creates or updates DRAFT agents only
  python ...\\analyst.py verify [NN ...]                     read back definitions, report draft or published, write metadata
  python ...\\analyst.py ask NN "question"                   MCP call to a PUBLISHED agent as the signed-in user
  python ...\\analyst.py mcp-config NN                       print a secret-free VS Code mcp.json entry
  python ...\\analyst.py publish NN [NN ...] [--write]       publish only reviewed drafts, then read back
"""
import base64
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import sys
import time
import uuid

here = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(here))
import analyst_content  # noqa: E402

root = here.parent
local = pathlib.Path('.vscode')
journal = local / 'gallery-v1'
node_cmd = shutil.which('node') or str((local / 'gallery-tools' / 'node_modules' / 'node-win-arm64' / 'bin' / 'node.exe').resolve())
CODES = [f'{i:02}' for i in range(1, 21)]
SCHEMA = 'https://developer.microsoft.com/json-schemas/fabric/item/dataAgent/definition/'
# The official definition article shows the dataAgent/2.1.0 URL on datasource files; kept as documented.
SCHEMAS = dict(agent=SCHEMA + 'dataAgent/2.1.0/schema.json', source=SCHEMA + 'dataAgent/2.1.0/schema.json',
               stage=SCHEMA + 'stageConfiguration/1.0.0/schema.json', shots=SCHEMA + 'fewShots/1.0.0/schema.json')
MAX_TEXT = 15000  # documented cap for data source instructions; applied to agent instructions as a safe bound
MAX_DESCRIPTION = 256  # Create Data Agent REST limit
MAX_EXAMPLES = 20


def agent_name(code):
    return code + ' Analyst'


def source_folder(code, model_name):
    return 'semantic-model-' + re.sub(r'[^A-Za-z0-9_-]+', '_', model_name)


def agent_instructions(code):
    c = analyst_content.C[code]
    examples = '\n'.join('- ' + q for q, _ in c['examples'])
    return (f"You are the {agent_name(code)}, the data agent of the gallery experience {code} {c['name']}.\n\n"
            f"{c['instructions']}\n\n{analyst_content.COMMON}\n\nQuestions this agent is built for:\n- {c['first']}\n{examples}\n\n"
            f"Refuse requests like: {c['refuse']}")


def part(path, value):
    raw = json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()
    return dict(path=path, payloadType='InlineBase64', payload=base64.b64encode(raw).decode())


def elements(model):
    """Selected schema from a TMSL model: visible tables, columns and measures only (hidden columns are unsupported)."""
    out = []
    for table in model['tables']:
        if table.get('isHidden'):
            continue
        children = [dict(display_name=col['name'], type='semantic_model.column', is_selected=True,
                         data_type=col.get('dataType', 'string'), **({'description': col['description']} if col.get('description') else {}))
                    for col in table.get('columns', []) if not col.get('isHidden')]
        children += [dict(display_name=m['name'], type='semantic_model.measure', is_selected=True,
                          **({'description': m['description']} if m.get('description') else {}))
                     for m in table.get('measures', []) if not m.get('isHidden')]
        out.append(dict(display_name=table['name'], type='semantic_model.table', is_selected=True,
                        **({'description': table['description']} if table.get('description') else {}), children=children))
    return out


def render(code, workspace_id, model_id, model_name, model):
    """Draft-only definition. No published parts, so rendering cannot publish."""
    c = analyst_content.C[code]
    folder = f'Files/Config/draft/{source_folder(code, model_name)}/'
    source = dict({'$schema': SCHEMAS['source']}, artifactId=model_id, workspaceId=workspace_id, displayName=model_name,
                  type='semantic_model', userDescription=c['source_description'],
                  dataSourceInstructions=c['source_instructions'], elements=elements(model))
    shots = [dict(id=str(uuid.uuid5(uuid.NAMESPACE_URL, f'gallery-analyst/{code}/{q}')), question=q, query=dax)
             for q, dax in c['examples']]
    return [part('Files/Config/data_agent.json', {'$schema': SCHEMAS['agent']}),
            part('Files/Config/draft/stage_config.json', {'$schema': SCHEMAS['stage'], 'aiInstructions': agent_instructions(code)}),
            part(folder + 'datasource.json', source),
            part(folder + 'fewshots.json', {'$schema': SCHEMAS['shots'], 'fewShots': shots})]


def digest(parts):
    h = hashlib.sha256()
    for p in sorted(parts, key=lambda p: p['path']):
        h.update(p['path'].encode() + b'\0' + p['payload'].encode() + b'\0')
    return h.hexdigest()


def refs(dax):
    body, _, order = dax.partition(' ORDER BY ')  # ORDER BY may name a column the query itself defines
    aliases = set(re.findall(r'"([^"]+)"', body))
    columns = set(re.findall(r"'([^']+)'\[([^\]]+)\]", dax))
    measures = set(re.findall(r"(?<!')\[([^\]]+)\]", body)) - {c for _, c in columns}
    measures |= set(re.findall(r"(?<!')\[([^\]]+)\]", order)) - {c for _, c in columns} - aliases
    return columns, measures


def schema_problems(code, tables):
    """tables: {table: (set of columns, set of measures)}. Returns a list of text problems."""
    c = analyst_content.C[code]
    allmeasures = set().union(*(m for _, m in tables.values()))
    problems = []
    for question, dax in c['examples']:
        columns, measures = refs(dax)
        for table, col in columns:
            if table not in tables or col not in tables[table][0] | tables[table][1]:
                problems.append(f'{code} "{question}": unknown {table}[{col}]')
        problems += [f'{code} "{question}": unknown measure [{m}]' for m in measures - allmeasures]
        if not dax.lstrip().startswith('EVALUATE'):
            problems.append(f'{code} "{question}": query must start with EVALUATE')
    return problems


def content_problems():
    problems = []
    for code in CODES:
        c = analyst_content.C.get(code)
        if not c:
            problems.append(f'{code}: no content')
            continue
        for key, limit in (('description', MAX_DESCRIPTION), ('source_description', MAX_TEXT), ('source_instructions', MAX_TEXT)):
            if not c[key] or len(c[key]) > limit:
                problems.append(f'{code}: {key} empty or over {limit} characters')
        if len(agent_instructions(code)) > MAX_TEXT:
            problems.append(f'{code}: agent instructions over {MAX_TEXT} characters')
        if not 1 <= len(c['examples']) <= MAX_EXAMPLES or len({q for q, _ in c['examples']}) != len(c['examples']):
            problems.append(f'{code}: examples must be 1-{MAX_EXAMPLES} and unique')
        if any(ch in agent_instructions(code) + c['source_instructions'] for ch in '\u2014\u2013'):
            problems.append(f'{code}: contains a dash character the style rules forbid')
    return problems


def seed_tables():
    specs = json.loads(subprocess.check_output([node_cmd, str(root / 'fabric/generators/lake-seed.mjs')], timeout=20))
    return {code: {spec['table']: ({'Ordinal'} | {f['name'] for f in spec['fields']}, {spec['measure']})}
            for code, spec in specs.items()}


def check():
    problems = content_problems()
    seeds = seed_tables()
    for code in CODES:
        if code in seeds:
            problems += schema_problems(code, seeds[code])
            model = dict(tables=[dict(name=t, columns=[dict(name=c, dataType='string') for c in cols if c != 'Ordinal'],
                                      measures=[dict(name=m) for m in ms]) for t, (cols, ms) in seeds[code].items()])
            parts = render(code, str(uuid.UUID(int=1)), str(uuid.UUID(int=2)), code + ' Measures Direct Lake', model)
            body = [json.loads(base64.b64decode(p['payload'])) for p in parts]
            if len(parts) != 4 or any(p['path'].startswith('Files/Config/published') for p in parts) or len(body[2]['elements']) != 1:
                problems.append(f'{code}: unexpected definition shape')
    if problems:
        print('\n'.join(problems))
        sys.exit(1)
    print(f'{len(CODES)} agents rendered, {len(seeds)} checked against the seed contract, 01 needs live plan')


# ---------------------------------------------------------------- everything below needs Azure CLI Python

def connect():
    from azure.cli.core import get_default_cli
    from azure.cli.core._profile import Profile
    from azure.core import PipelineClient
    from azure.core.pipeline.policies import BearerTokenCredentialPolicy
    from azure.core.rest import HttpRequest
    cfg = json.loads((local / 'fabric-config.json').read_text(encoding='utf-8-sig'))
    credential, subscription, tenant = Profile(cli_ctx=get_default_cli()).get_login_credentials(
        subscription_id=cfg['subscription']['subscriptionId'])
    if (subscription, tenant) != (cfg['subscription']['subscriptionId'], cfg['tenant']['tenantId']):
        raise ValueError('Demo account mismatch')
    api, bi = 'https://api.fabric.microsoft.com', 'https://api.powerbi.com'
    fabric = PipelineClient(api, policies=[BearerTokenCredentialPolicy(credential, api + '/.default')])
    power = PipelineClient(bi, policies=[BearerTokenCredentialPolicy(credential, 'https://analysis.windows.net/powerbi/api/.default')])
    return api, bi, fabric, power, HttpRequest


class Cloud:
    def __init__(self):
        self.api, self.bi, self.fabric, self.power, self.http = connect()

    def request(self, path, body=None, method=None):
        is_bi = path.startswith('groups/')
        url = (self.bi + '/v1.0/myorg/' if is_bi else self.api + '/v1/') + path
        req = self.http(method or ('GET' if body is None else 'POST'), url, headers={'x-ms-fabric-skill': 'semantic-model-authoring'},
                        **({} if body is None else {'json': body}))
        r = (self.power if is_bi else self.fabric).send_request(req, connection_timeout=12, read_timeout=90)
        if r.status_code not in (200, 201, 202):
            error = r.json()
            raise RuntimeError(r.status_code, error.get('errorCode') or error.get('error', {}).get('code'), path.split('/')[-1])
        return r

    def read(self, path):
        result = self.request(path).json()
        if result.get('continuationUri') or result.get('continuationToken'):
            raise ValueError('Incomplete inventory. Resolve pagination first.')
        return result

    def post(self, path, body):
        r = self.request(path, body)
        if r.status_code != 202:
            return r.json() if r.content else {}
        op = 'operations/' + str(uuid.UUID(r.headers['x-ms-operation-id']))
        for _ in range(32):
            time.sleep(max(3, int(r.headers.get('Retry-After', 5))))
            state = self.read(op)
            if state['status'] == 'Succeeded':
                return None if path.endswith('/updateDefinition') else self.read(op + '/result')
            if state['status'] not in ('NotStarted', 'Running', 'InProgress'):
                raise RuntimeError(state.get('error', {}).get('errorCode'), op)
        raise TimeoutError(op)


def named(items, name):
    return [i for i in items if i['displayName'] == name]


def inventory(cloud):
    """Workspace guard, folders and the 15 matching semantic models. Read-only."""
    saved = json.loads((local / 'gallery-workspace.json').read_text())
    ws, = named(cloud.read('workspaces')['value'], 'FabricAppDemos')
    wid = str(uuid.UUID(ws['id']))
    base = 'workspaces/' + wid
    if wid != saved['id'] or cloud.read(base)['capacityId'].lower() != saved['capacityId'] or not any(
            c['id'].lower() == saved['capacityId'] and c['state'] == 'Active' for c in cloud.read('capacities')['value']):
        raise ValueError('Wrong workspace or inactive capacity. No fallback workspace is used.')
    folders = cloud.read(base + '/folders')['value']
    items = cloud.read(base + '/items')['value']
    folder = {}
    for code in CODES:
        dest, = [f for f in folders if f['displayName'].startswith(code + ' ') and not f.get('parentFolderId')]
        folder[code] = dest['id']
    models = {}
    for code in CODES:
        found = [i for i in items if i['type'] == 'SemanticModel' and i['displayName'] == f'{code} Measures Direct Lake']  # 01 also has an older "01 Measures"
        if len(found) != 1 or found[0].get('folderId') != folder[code]:
            raise ValueError(f'Expected exactly one "{code} Measures Direct Lake" semantic model in its folder, found {len(found)}')
        models[code] = dict(id=found[0]['id'], name=found[0]['displayName'])
    agents = {i['displayName']: i for i in items if i['type'] == 'DataAgent'}
    return wid, base, folder, models, agents


def model_schema(cloud, base, model_id):
    parts = cloud.post(f'{base}/semanticModels/{model_id}/getDefinition?format=TMSL', {})['definition']['parts']
    bim, = [p for p in parts if p['path'] == 'model.bim']
    return json.loads(base64.b64decode(bim['payload']))['model']


def tables_of(model):
    return {t['name']: ({c['name'] for c in t.get('columns', [])}, {m['name'] for m in t.get('measures', [])}) for t in model['tables']}


def run_dax(cloud, wid, model_id, dax):
    dataset = f'groups/{wid}/datasets/{model_id}'
    result = cloud.request(dataset + '/executeQueries', dict(queries=[dict(query=dax)], serializerSettings=dict(includeNulls=True))).json()
    answer, = result['results']
    if 'error' in answer or 'error' in result:
        raise ValueError('DAX failed')
    table, = answer['tables']
    if 'error' in table:
        raise ValueError('Partial result')
    return table['rows']


def selected(codes):
    chosen = [a for a in codes if re.fullmatch(r'\d\d', a)] or CODES
    if not set(chosen) <= set(CODES):
        sys.exit('Unexpected code. Use 01 to 20.')
    return chosen


def save(name, value):
    journal.mkdir(parents=True, exist_ok=True)
    (journal / name).write_text(json.dumps(value, indent=1, sort_keys=True), encoding='utf-8')


def load(name):
    path = journal / name
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}


def discover(cloud):
    wid, base, folder, models, agents = inventory(cloud)
    save('analyst-discovery.json', dict(workspace=wid, folders=folder, models=models,
                                         agents={n: dict(id=a['id'], folderId=a.get('folderId')) for n, a in agents.items()
                                                 if re.match(r'^\d\d Analyst$', n)}))
    print(f'Workspace {wid}: {len(models)} matching semantic models, '
          f'{len([n for n in agents if re.match(r"^\d\d Analyst$", n)])} existing "NN Analyst" agents')
    for code in CODES:
        print(code, models[code]['name'], 'agent exists' if agent_name(code) in agents else 'agent missing')


def plan(cloud, codes):
    wid, base, folder, models, agents = inventory(cloud)
    out = load('analyst-plan.json')
    problems = content_problems()
    for code in codes:
        model = model_schema(cloud, base, models[code]['id'])
        problems += schema_problems(code, tables_of(model))
        if problems:
            continue
        parts = render(code, wid, models[code]['id'], models[code]['name'], model)
        counts = []
        for question, dax in analyst_content.C[code]['examples']:
            rows = run_dax(cloud, wid, models[code]['id'], dax)
            if not rows:
                problems.append(f'{code} "{question}": query returned no rows')
            counts.append(len(rows))
        out[code] = dict(model=models[code]['id'], sha256=digest(parts), exampleRows=counts)
        print(code, models[code]['name'], 'definition', out[code]['sha256'][:12], 'example rows', counts, flush=True)
    if problems:
        print('\n'.join(problems))
        sys.exit(1)
    save('analyst-plan.json', out)
    print('Plan saved. Review it, then run apply (dry run) and apply --write.')


def apply(cloud, codes, write):
    wid, base, folder, models, agents = inventory(cloud)
    approved = load('analyst-plan.json')
    for code in codes:
        model = model_schema(cloud, base, models[code]['id'])
        parts = render(code, wid, models[code]['id'], models[code]['name'], model)
        if approved.get(code, {}).get('sha256') != digest(parts) or approved[code]['model'] != models[code]['id']:
            raise ValueError(f'{code}: definition differs from the reviewed plan. Run plan again.')
        name = agent_name(code)
        marker = journal / f'analyst-{code}.id'
        found = named(list(agents.values()), name)
        if found:
            item, = found
            if not marker.exists() or item['id'] != marker.read_text() or item.get('folderId') != folder[code]:
                raise ValueError('Unconfirmed existing agent ' + name + '. Not touching it.')
            current = cloud.post(f'{base}/dataAgents/{item["id"]}/getDefinition', {})['definition']['parts']
            if any('/published/' in p['path'] or p['path'].endswith('publish_info.json') for p in current):
                raise ValueError(name + ' is published. Updating would replace published state; needs developer.')
            if digest([p for p in current if p['path'] in {q['path'] for q in parts}]) == digest(parts):
                print(name, 'unchanged', flush=True)
                continue
            print(name, 'would update draft' if not write else 'updating draft', flush=True)
            if write:
                cloud.post(f'{base}/dataAgents/{item["id"]}/updateDefinition', dict(definition=dict(parts=parts)))
        else:
            print(name, 'would create draft in folder' if not write else 'creating draft', folder[code], flush=True)
            if write:
                with marker.open('x') as f:  # marker first so a failed call cannot silently duplicate the agent
                    obj = cloud.post(base + '/dataAgents', dict(displayName=name, description=analyst_content.C[code]['description'],
                                                                folderId=folder[code], definition=dict(parts=parts)))
                    f.write(str(uuid.UUID(obj['id'])))
    print('Done.' if write else 'Dry run only. Add --write to apply.')


def normalised(parts):
    by = {p['path']: json.loads(base64.b64decode(p['payload'])) for p in parts}
    stage = by.get('Files/Config/draft/stage_config.json', {})
    source_path, = [p for p in by if p.startswith('Files/Config/draft/') and p.endswith('/datasource.json')]
    source = by[source_path]
    shots = by.get(source_path.replace('datasource.json', 'fewshots.json'), {}).get('fewShots', [])
    tables = {e['display_name'] for e in source.get('elements', []) if e.get('is_selected')}
    return dict(ai=stage.get('aiInstructions'), source=[source.get('artifactId'), source.get('workspaceId'), source.get('type'),
                                                         source.get('userDescription'), source.get('dataSourceInstructions')],
                tables=sorted(tables), shots=sorted((s['question'], s['query']) for s in shots))


def published_matches(parts, expected):
    published = [dict(p, path=p['path'].replace('/published/', '/draft/')) for p in parts
                 if p['path'].startswith('Files/Config/published/')]
    info = any(p['path'] == 'Files/Config/publish_info.json' for p in parts)
    if not published and not info:
        return False
    if not info or len(published) != 3 or normalised(published) != expected:
        raise ValueError('Incomplete or mismatched published definition. Inspect Fabric before changing it.')
    return True


def publish(cloud, codes, write):
    wid, base, folders, models, agents = inventory(cloud)
    plan = load('analyst-plan.json')
    for code in codes:
        item = agents[agent_name(code)]
        model = models[code]
        if item['id'] != (journal / f'analyst-{code}.id').read_text() or item.get('folderId') != folders[code]:
            raise ValueError(f'{code}: unexpected agent or folder')
        target = f'{base}/dataAgents/{item["id"]}'
        draft = render(code, wid, model['id'], model['name'], model_schema(cloud, base, model['id']))
        parts = cloud.post(target + '/getDefinition', {})['definition']['parts']
        expected = normalised(draft)
        if digest(draft) != plan[code]['sha256'] or normalised(parts) != expected:
            raise ValueError(f'{code}: draft or model changed since review')
        if published_matches(parts, expected):
            print(code, 'already published and verified', flush=True)
            continue
        if len([p for p in parts if p['path'] != '.platform']) != 4:
            raise ValueError(f'{code}: unexpected definition parts')
        if not write:
            print(code, 'would publish', flush=True)
            continue
        with (journal / f'analyst-{code}.prepublish.json').open('x', encoding='utf-8') as backup:
            json.dump(parts, backup)
        payload = [p for p in parts if p['path'] != '.platform']
        payload.extend(dict(p, path=p['path'].replace('/draft/', '/published/')) for p in parts
                       if p['path'].startswith('Files/Config/draft/'))
        payload.append(part('Files/Config/publish_info.json', {
            '$schema': SCHEMA + 'publishInfo/1.0.0/schema.json', 'description': analyst_content.C[code]['description']}))
        cloud.post(target + '/updateDefinition', dict(definition=dict(parts=payload)))
        saved = cloud.post(target + '/getDefinition', {})['definition']['parts']
        if normalised(saved) != expected or not published_matches(saved, expected):
            raise ValueError(f'{code}: publication not confirmed, inspect before retry')
        print(code, 'published and verified', flush=True)


def verify(cloud, codes):
    wid, base, folder, models, agents = inventory(cloud)
    metadata = load('analyst-metadata.json').get('agents', {})
    failed = []
    for code in codes:
        item = agents.get(agent_name(code))
        if not item:
            failed.append(code + ' missing')
            continue
        parts = cloud.post(f'{base}/dataAgents/{item["id"]}/getDefinition', {})['definition']['parts']
        expected = normalised(render(code, wid, models[code]['id'], models[code]['name'], model_schema(cloud, base, models[code]['id'])))
        actual = normalised(parts)
        if actual != expected:
            failed.append(code + ' differs: ' + ', '.join(k for k in expected if expected[k] != actual[k]))
        published = published_matches(parts, expected)
        metadata[code] = dict(displayName=agent_name(code), dataAgentId=item['id'], folderId=item.get('folderId'),
                              semanticModelId=models[code]['id'], semanticModelName=models[code]['name'],
                              sourceType='semantic_model', exampleQueries=len(expected['shots']), state='published' if published else 'draft',
                              mcpUrl=mcp_url(wid, item['id']), mcpUsable=published, firstQuestion=analyst_content.C[code]['first'],
                              refusalProbe=analyst_content.C[code]['refuse'], verifiedAt=time.strftime('%Y-%m-%dT%H:%M:%S%z'))
        print(code, metadata[code]['state'], 'matches' if actual == expected else 'DIFFERS', flush=True)
    save('analyst-metadata.json', dict(schema='gallery-analyst-metadata/1', workspaceId=wid, agents=metadata))
    if failed:
        print('\n'.join(failed))
        sys.exit(1)


def mcp_url(wid, agent_id):
    return f'https://api.fabric.microsoft.com/v1/mcp/workspaces/{wid}/dataagents/{agent_id}/agent'


def agent_meta(code):
    meta = load('analyst-metadata.json').get('agents', {}).get(code)
    if not meta:
        sys.exit('Run verify first.')
    return meta


def ask(cloud, code, question):
    """Minimal MCP streamable-HTTP client (initialize, tools/list, tools/call) so no dependency is needed."""
    meta = agent_meta(code)
    if not meta['mcpUsable']:
        sys.exit(f'{agent_name(code)} is not published. The MCP endpoint only works after publication.')
    session = {}

    def rpc(method, params=None, ident=None):
        body = dict(jsonrpc='2.0', method=method, **({} if params is None else dict(params=params)), **({} if ident is None else dict(id=ident)))
        req = cloud.http('POST', meta['mcpUrl'], json=body, headers=dict({'Accept': 'application/json, text/event-stream',
                         'x-ms-fabric-skill': 'semantic-model-authoring'}, **session))
        r = cloud.fabric.send_request(req, connection_timeout=12, read_timeout=180)
        if r.status_code not in (200, 202):
            raise RuntimeError(r.status_code, method)
        if r.headers.get('Mcp-Session-Id'):
            session['Mcp-Session-Id'] = r.headers['Mcp-Session-Id']
        text = r.text()
        if ident is None or not text.strip():
            return {}
        payload = [json.loads(line[5:]) for line in text.splitlines() if line.startswith('data:')] if text.lstrip().startswith(('event:', 'data:')) else [json.loads(text)]
        reply = [p for p in payload if p.get('id') == ident]
        if not reply or 'error' in reply[0]:
            raise RuntimeError('MCP error', method, (reply[0].get('error', {}).get('message') if reply else 'no reply'))
        return reply[0]['result']
    rpc('initialize', dict(protocolVersion='2025-06-18', capabilities={}, clientInfo=dict(name='gallery-analyst', version='1')), 1)
    rpc('notifications/initialized')
    tool = rpc('tools/list', {}, 2)['tools'][0]
    arg = next(iter(tool['inputSchema']['properties']))
    result = rpc('tools/call', dict(name=tool['name'], arguments={arg: question}), 3)
    print('\n'.join(b['text'] for b in result.get('content', []) if b.get('type') == 'text'))


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    action, rest = (sys.argv[1] if len(sys.argv) > 1 else ''), sys.argv[2:]
    if action == 'check':
        return check()
    if action == 'mcp-config':
        meta = agent_meta(selected(rest)[0])
        print(json.dumps(dict(servers={f'gallery-{meta["displayName"].replace(" ", "-").lower()}': dict(type='http', url=meta['mcpUrl'])}), indent=2))
        return
    if action not in ('discover', 'plan', 'apply', 'verify', 'ask', 'publish'):
        sys.exit(__doc__)
    cloud = Cloud()
    if action == 'publish':
        codes = [code for code in rest if code != '--write']
        if not codes or not set(codes) <= set(CODES):
            sys.exit('Specify the exact approved agent numbers, 01 to 20.')
        publish(cloud, codes, '--write' in rest)
    elif action == 'discover':
        discover(cloud)
    elif action == 'plan':
        plan(cloud, selected(rest))
    elif action == 'apply':
        apply(cloud, selected([a for a in rest if a != '--write']), '--write' in rest)
    elif action == 'verify':
        verify(cloud, selected(rest))
    else:
        ask(cloud, selected(rest[:1])[0], ' '.join(rest[1:]))


if __name__ == '__main__':
    main()
