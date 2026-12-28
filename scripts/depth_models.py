"""Additive Decision table for the 15 Direct Lake models (D43). Executed by lake_demo.py (shares its helpers, journal and guards).

Run from the repository ROOT (local .vscode lives there), optional codes after the action, default 01..15:
  depth-model-plan  read only: resolve models, check binding and generated rows, show what would change
  depth-models      add table Decision (dbo.depth_v1_decision), then one transactional full frame, then verify
  depth-verify      read only: table shape, untouched objects and executeQueries rows vs generated decision rows
Existing objects are never changed or removed. Backups and markers are create-only; an earlier attempt blocks resubmission.
The physical table must already exist (depth seed), otherwise framing fails and the backup allows a manual restore.
"""
import importlib.util
import itertools
import math
import re

depth_codes = [f'{i:02}' for i in range(1, 21)]
depth_selected = sys.argv[2:] or depth_codes
if not set(depth_selected) <= set(depth_codes) or len(set(depth_selected)) != len(depth_selected):
    sys.exit('Depth models cover 01-20, each once.')
if action not in ('depth-model-plan', 'depth-models', 'depth-verify'):
    sys.exit('Use depth-model-plan, depth-models or depth-verify.')
# (model column, TMSL type, generator type). The physical column is the lowercase name.
depth_cols = [('Ordinal', 'int64', 'long'), ('Period', 'string', 'string'), ('Segment', 'string', 'string'),
              ('Entity', 'string', 'string'), ('Metric', 'string', 'string'), ('Unit', 'string', 'string'),
              ('Baseline', 'double', 'double'), ('Scenario', 'double', 'double'),
              ('Evidence', 'string', 'string'), ('SourceKey', 'string', 'string')]
depth_schema = ','.join(n.lower() + ' ' + g for n, _, g in depth_cols)
depth_entity = 'depth_v1_decision'
# Previous and corrected 05 expressions, spaced exactly as src/sample-data.mjs writes them for table Journeys.
depth_fc_old = "DIVIDE ( COUNT ( 'Journeys'[EstimateHours] ), COUNTROWS ( 'Journeys' ) )"
depth_fc_new = "DIVIDE ( COALESCE ( COUNT ( 'Journeys'[EstimateHours] ), 0 ), COUNTROWS ( 'Journeys' ) )"


def depth_rows(code):
    """Generated decision rows, checked against the D43 projection contract. Errors never echo values."""
    path = root / 'fabric' / 'generators' / f'depth_{code}.py'
    spec = importlib.util.spec_from_file_location('depth_' + code, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    schema, rows = module.generate()['decision']
    if ','.join(' '.join(p.split()).lower() for p in schema.split(',')) != depth_schema:
        raise ValueError('Decision schema differs from the contract: ' + code)
    rows = list(itertools.islice(rows, 501))
    if not 6 <= len(rows) <= 500:
        raise ValueError('Decision needs 6-500 rows: ' + code)
    seen = set()
    for n, row in enumerate(rows):
        if len(row) != len(depth_cols):
            raise ValueError(f'Decision row {n} has the wrong width: {code}')
        for (name, _, kind), v in zip(depth_cols, row):
            if kind == 'long':
                good = type(v) is int and v > 0 and v not in seen
                seen.add(v)
            elif kind == 'string':
                good = type(v) is str and v.strip() != '' and len(v) <= 512
            else:
                good = v is None or (type(v) is float and math.isfinite(v))
            if not good:
                raise ValueError(f'Decision row {n} column {name} is invalid: {code}')
    return sorted(rows, key=lambda r: r[0])


def depth_model_id(code):
    name = code + ' Measures Direct Lake'
    try:
        if code == '01':
            raw = (journal.parent / 'finance-direct.submitted').read_text(encoding='utf-8-sig').strip()
        else:
            verified = json.loads((journal / 'verified.json').read_text(encoding='utf-8-sig'))
            if str(uuid.UUID(verified['workspace'])) != wid:
                raise ValueError('verified.json belongs to another workspace')
            raw = verified['models'][code]
        model_id = str(uuid.UUID(raw))
    except (OSError, KeyError, ValueError) as e:
        raise ValueError('No verified model ID for ' + code + ': ' + type(e).__name__) from e
    found = [i for i in inventory if i['type'] == 'SemanticModel' and i['displayName'] == name]
    if len(found) != 1 or found[0]['id'].lower() != model_id:
        raise ValueError('Model ID does not match the workspace inventory: ' + code)
    if code in folder and found[0].get('folderId') != folder[code]:
        raise ValueError('Model is not in its experience folder: ' + code)
    return model_id


def depth_binding(code, model):
    """Name of the expression every partition uses, after proving it points at this experience's lakehouse."""
    expressions = model.get('expressions', [])
    sources = {p['source'].get('expressionSource') for t in model['tables'] for p in t['partitions']}
    if len(expressions) != 1 or sources != {expressions[0]['name']}:
        raise ValueError('Expected one expression shared by every partition: ' + code)
    text = expressions[0]['expression']
    text = ''.join(text) if isinstance(text, list) else text
    found = re.findall(r'AzureStorage\.DataLake\(\s*"([^"]+)"', text)
    want = f'https://onelake.dfs.fabric.microsoft.com/{wid}/{lakes[code]}'.lower()
    if [f.rstrip('/').lower() for f in found] != [want]:
        raise ValueError('Existing model is not bound to its own lakehouse: ' + code)
    return expressions[0]['name']


def depth_table(source):
    columns = [dict(name=n, sourceColumn=n.lower(), dataType=t, summarizeBy='none', isHidden=n == 'Ordinal')
               for n, t, _ in depth_cols]
    return dict(name='Decision', description='Synthetic decision comparisons. Rows are never summed across metrics.',
                columns=columns, partitions=[dict(name='Decision', mode='directLake', source=dict(
                    type='entity', entityName=depth_entity, schemaName='dbo', expressionSource=source))])


def depth_shape(table):
    return ([(c['name'], c.get('sourceColumn'), c['dataType'], c.get('summarizeBy', 'none'), bool(c.get('isHidden')))
             for c in table['columns']],
            [(p['mode'], p['source'].get('entityName'), p['source'].get('schemaName'), p['source'].get('expressionSource'))
             for p in table['partitions']], table.get('measures', []))


def depth_load(code):
    model_id = depth_model_id(code)
    definition = post(base + '/semanticModels/' + model_id + '/getDefinition?format=TMSL', {})['definition']
    bim_part, = [p for p in definition['parts'] if p['path'] == 'model.bim']
    return dict(code=code, id=model_id, definition=definition, bim=json.loads(base64.b64decode(bim_part['payload'])))


def depth_preflight(code):
    item = depth_load(code)
    model = item['bim']['model']
    item['want'] = depth_table(depth_binding(code, model))
    item['rows'] = depth_rows(code)
    have = [t for t in model['tables'] if t['name'].lower() == 'decision']
    if have and (len(have) > 1 or depth_shape(have[0]) != depth_shape(item['want'])):
        raise ValueError('A different Decision table already exists. It is never replaced: ' + code)
    item['present'] = bool(have)
    item['fix'] = depth_fc_state(item['bim']) if code == '05' else None
    return item


def depth_preserved(before, after, code):
    """Every object that existed before must be unchanged; only Decision may be new."""
    def outside_tables(bim):
        return [{k: v for k, v in bim.items() if k != 'model'}, {k: v for k, v in bim['model'].items() if k != 'tables'}]
    old = {t['name']: t for t in before['model']['tables']}
    new = {t['name']: t for t in after['model']['tables'] if t['name'] != 'Decision'}
    if old != new or outside_tables(before) != outside_tables(after):
        raise ValueError('Existing model objects changed: ' + code)


def depth_update(item):
    bim = json.loads(json.dumps(item['bim']))
    bim['model']['tables'].append(item['want'])
    depth_submit(item, 'depth', bim)


def depth_submit(item, tag, bim):
    """Create-only backup and marker, then updateDefinition of model.bim only, waiting for the operation."""
    code = item['code']
    backup, marker = journal / f'{code}.{tag}-before.json', journal / f'{code}.{tag}-update'
    if backup.exists() or marker.exists():
        raise ValueError(f'Earlier {tag} attempt for {code}. Inspect the model and {backup.name}; do not resubmit.')
    with backup.open('x') as f:
        json.dump(dict(model=item['id'], definition=item['definition']), f)
    parts = [part('model.bim', bim) if p['path'] == 'model.bim' else p for p in item['definition']['parts']]
    with marker.open('x') as f:
        r = request(base + '/semanticModels/' + item['id'] + '/updateDefinition', dict(definition=dict(parts=parts)))
        f.write(r.headers.get('x-ms-operation-id', 'sync'))
        if r.status_code == 202:
            for _ in range(30):
                time.sleep(max(3, int(r.headers.get('Retry-After', 5))))
                state = read('operations/' + r.headers['x-ms-operation-id'])
                if state['status'] == 'Succeeded':
                    break
                if state['status'] not in ('NotStarted', 'Running', 'InProgress'):
                    raise RuntimeError('Update failed', code)
            else:
                raise TimeoutError('Update pending: ' + code)


def depth_frame(item, create):
    code, dataset = item['code'], f'groups/{wid}/datasets/{item["id"]}'
    frame = journal / (code + '.depth-frame')
    if not frame.exists():
        if not create:
            raise ValueError('Decision not framed yet: ' + code)
        with frame.open('x') as f:
            r = request(dataset + '/refreshes', dict(type='full', commitMode='transactional', retryCount=0))
            f.write(str(uuid.UUID(r.headers['Location'].rstrip('/').split('/')[-1])))
    try:
        refresh = str(uuid.UUID(frame.read_text(encoding='utf-8-sig').strip()))
    except ValueError:
        raise ValueError('Frame marker has no refresh ID. Inspect refresh history: ' + code) from None
    for _ in range(60):
        status = read(dataset + '/refreshes/' + refresh)['status']
        if status == 'Completed':
            return dataset
        if status not in ('Unknown', 'NotStarted', 'InProgress'):
            raise RuntimeError('Framing failed', code, status)
        time.sleep(4)
    raise TimeoutError('Pending framing: ' + code)


def depth_same(kind, got, want):
    if kind == 'long':
        return type(got) is int and got == want
    if kind == 'string':
        return type(got) is str and got == want
    if want is None or got is None:
        return want is got
    return type(got) in (int, float) and math.isclose(got, want, rel_tol=1e-9, abs_tol=1e-9)


def depth_query(dataset, dax, code):
    result = request(dataset + '/executeQueries', dict(
        queries=[dict(query=dax)], serializerSettings=dict(includeNulls=True))).json()
    answer, = result['results']
    if 'error' in answer or 'error' in result:
        raise ValueError('DAX failed: ' + code)
    tbl, = answer['tables']
    if 'error' in tbl:
        raise ValueError('Partial result: ' + code)
    return tbl['rows']


def depth_check_rows(item, dataset):
    code = item['code']
    rows = depth_query(dataset, "EVALUATE 'Decision' ORDER BY 'Decision'[Ordinal]", code)
    keys = {f'Decision[{n}]' for n, _, _ in depth_cols}
    if len(rows) != len(item['rows']):
        raise ValueError(f'Decision has {len(rows)} rows, generated {len(item["rows"])}: {code}')
    for n, (got, want) in enumerate(zip(rows, item['rows'])):
        if set(got) != keys:
            raise ValueError(f'Decision row {n} has unexpected columns: {code}')
        for (name, _, kind), w in zip(depth_cols, want):
            if not depth_same(kind, got[f'Decision[{name}]'], w):
                raise ValueError(f'Decision row {n} column {name} differs from the generated data: {code}')
    return len(rows)


def depth_fc_measure(bim):
    """05 only: the Forecast Coverage measure, which must hold exactly the previous or the corrected expression."""
    found = [m for t in bim['model']['tables'] if t['name'] == 'Journeys' for m in t.get('measures', [])
             if m['name'] == 'Forecast Coverage']
    if len(found) != 1:
        raise ValueError('Expected one Forecast Coverage measure in Journeys: 05')
    return found[0]


def depth_fc_state(bim):
    expression = depth_fc_measure(bim)['expression']
    text = '\n'.join(expression) if isinstance(expression, list) else expression
    if text == depth_fc_new:
        return 'new'
    if text == depth_fc_old:
        return 'old'
    raise ValueError('Forecast Coverage has an unexpected expression. It is not replaced: 05')


def depth_fc_fixed(bim):
    """Copy with only the expression replaced; type, format and description stay as they are."""
    out = json.loads(json.dumps(bim))
    measure = depth_fc_measure(out)
    measure['expression'] = [depth_fc_new] if isinstance(measure['expression'], list) else depth_fc_new
    return out


def depth_fc_check(item, corrected):
    """Baseline: 6 shipments, 5 estimates, coverage 5/6, Durban BLANK. Corrected: 5/6, Durban 0, empty BLANK."""
    dataset = f'groups/{wid}/datasets/{item["id"]}'

    def one(dax):
        row, = depth_query(dataset, dax, '05')
        return row['[Coverage]']
    counts, = depth_query(dataset, 'EVALUATE ROW("Shipments", COUNTROWS(\'Journeys\'), "Estimates", '
                          'COUNT(\'Journeys\'[EstimateHours]), "Coverage", [Forecast Coverage])', '05')
    durban = one('EVALUATE ROW("Coverage", CALCULATE([Forecast Coverage], \'Journeys\'[Destination] = "Durban"))')
    empty = one('EVALUATE ROW("Coverage", CALCULATE([Forecast Coverage], \'Journeys\'[Shipment] = "none"))')
    ok = (counts.get('[Shipments]') == 6 and counts.get('[Estimates]') == 5
          and depth_same('double', counts.get('[Coverage]'), 5 / 6) and empty is None
          and (depth_same('double', durban, 0.0) if corrected else durban is None))
    if not ok:
        raise ValueError('Forecast Coverage ' + ('post-correction' if corrected else 'baseline') + ' check failed: 05')


def depth_run(item):
    code = item['code']
    if item['fix']:
        if item['fix'] == 'old':
            if action == 'depth-verify':
                raise ValueError('Forecast Coverage not corrected yet: ' + code)
            depth_fc_check(item, False)
            depth_submit(item, 'depth-fix', depth_fc_fixed(item['bim']))
            after = depth_preflight(code)
            if after['bim'] != depth_fc_fixed(item['bim']):
                raise ValueError('The correction changed more than Forecast Coverage: ' + code)
            item = after
    if not item['present']:
        if action == 'depth-verify':
            raise ValueError('Decision not added yet: ' + code)
        depth_update(item)
        after = depth_preflight(code)
        if not after['present']:
            raise ValueError('Decision missing after update: ' + code)
        depth_preserved(item['bim'], after['bim'], code)
        item = after
    backup = journal / (code + '.depth-before.json')
    if backup.exists():
        saved = json.loads(backup.read_text(encoding='utf-8-sig'))['definition']['parts']
        original, = [p for p in saved if p['path'] == 'model.bim']
        depth_preserved(json.loads(base64.b64decode(original['payload'])), item['bim'], code)
    dataset = depth_frame(item, action == 'depth-models')
    print(code, 'depth verified', depth_check_rows(item, dataset), 'rows', flush=True)
    if item['fix']:
        depth_fc_check(item, True)
        print(code, 'Forecast Coverage verified: 5/6, Durban 0, empty selection BLANK', flush=True)


with ThreadPoolExecutor(3) as depth_pool:
    # Read-only pass over every selected model first, so one bad binding blocks all mutation.
    depth_items = list(depth_pool.map(depth_preflight, depth_selected))
    if action == 'depth-model-plan':
        for item in depth_items:
            print(item['code'], 'plan: Decision already present' if item['present'] else
                  'plan: add Decision (dbo.' + depth_entity + ')', len(item['rows']), 'generated rows, expressionSource',
                  item['want']['partitions'][0]['source']['expressionSource'],
                  *(['plan: correct Forecast Coverage'] if item['fix'] == 'old' else []), flush=True)
    else:
        list(depth_pool.map(depth_run, depth_items))
sys.exit()
