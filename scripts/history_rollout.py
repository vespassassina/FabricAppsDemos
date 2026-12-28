"""Additive history rollout. Executed by lake_demo.py (shares its helpers, journal and workspace guards).

Run from the repository ROOT (local .vscode lives there):
  history-plan    read only: show what would be added, check nothing exists yet
  history-seed    create notebook Gallery_History_V1 and run it once (writes 3 NEW Delta tables per lakehouse)
  history-status  poll that run
  history-models  add History, DimPeriod, DimCategory, relationships and measures to the existing 14 models
  history-verify  read only: frame state, unchanged scenario rows, bounded history queries
Existing tables are never overwritten or removed. Every submit writes a create-only journal marker first.
"""
_node = globals().get('node_cmd') or 'node'
history = json.loads(subprocess.check_output([_node, str(root / 'fabric/generators/history-seed.mjs')], timeout=20))
history = {c: {e: (t['fields'], t['rows']) for e, t in tables.items()} for c, tables in history.items()}
history_v2 = json.loads(subprocess.check_output([_node, str(root / 'fabric/generators/history-correct-seed.mjs')], timeout=20))
history_v2 = {c: {e: (t['fields'], t['rows']) for e, t in tables.items()} for c, tables in history_v2.items()}


def hist_fact(code):
    """Fact rows the model must show. 07 uses the corrected history_v2 table only."""
    return history_v2['07']['history_v2'][1] if code == '07' else history[code]['history'][1]


hist_labels = {'History': 'history', 'DimPeriod': 'dimperiod', 'DimCategory': 'dimcategory'}
hist_ids = [c for c in ids if c != '02']
hist_labels = {'History': 'history', 'DimPeriod': 'dimperiod', 'DimCategory': 'dimcategory'}
hist_selected = [c for c in sys.argv[2:] or hist_ids]
if not set(hist_selected).issubset(hist_ids) or len(set(hist_selected)) != len(hist_selected):
    sys.exit('History covers 03-22 only.')
hist_meta = json.loads(subprocess.check_output([_node, '-e', (
    "import('./src/history-schema.mjs').then(m=>console.log(JSON.stringify(Object.fromEntries("
    "m.historyIds.map(i=>[i,{label:m.historyLabel(i),query:m.historyQuery(i),measure:m.history[i][0],"
    "periods:m.periodLabels(i)}])))))")], cwd=root, timeout=20))
hist_specs = json.loads(subprocess.check_output([_node, str(root / 'fabric/generators/lake-seed.mjs')], timeout=20))
hist_nb = 'Gallery_History_V1'


def hist_notebook(data=None, extra=''):
    source = (f"workspace = {wid!r}\nlakes = {lakes!r}\nhistory = {(data or history)!r}\n{extra}" +
              (root / 'fabric/generators/seed_history.py').read_text())
    compile(source, 'seed_history', 'exec')
    binding = dict(default_lakehouse=lakes['02'], default_lakehouse_workspace_id=wid,
                   default_lakehouse_name='F02_Facts', known_lakehouses=[dict(id=v) for v in lakes.values()])
    meta = dict(language_info=dict(name='python'), kernelspec=dict(name='synapse_pyspark',
                display_name='Synapse PySpark', language='Python'), dependencies=dict(lakehouse=binding))
    cell = dict(id='seed', cell_type='code', metadata={}, outputs=[], execution_count=None, source=source.splitlines(True))
    return dict(format='ipynb', parts=[part('notebook-content.ipynb', dict(nbformat=4, nbformat_minor=5,
                metadata=meta, cells=[cell]))])


def hist_add(model_obj, code):
    """Return a copy of the TMSL model with the history objects added. Existing objects stay byte-identical."""
    out = json.loads(json.dumps(model_obj))
    meta = hist_meta[code]

    def table(name, cols, measures=()):
        entity = 'history_v2' if code == '07' and name == 'History' else hist_labels[name]
        columns = [dict(name=n, sourceColumn=n.lower(), dataType=t, summarizeBy='none', isHidden=hide)
                   for n, t, hide in cols]
        return dict(name=name, columns=columns, measures=list(measures),
                    partitions=[dict(name=name, mode='directLake', source=dict(
                        type='entity', entityName=entity, schemaName='dbo', expressionSource='DemoLake'))])
    fmt = '#,0'
    out['tables'] += [
        table('History', [('Ordinal', 'int64', True), ('PeriodKey', 'int64', True), ('CategoryKey', 'int64', True),
                          ('Value', 'int64', False), ('Target', 'int64', False)], [
            dict(name='History ' + meta['measure'], expression="AVERAGE ( 'History'[Value] )", formatString='#,0.0',
                 description='Unweighted average of the monthly or weekly readings across the selected periods and '
                             'categories, not weighted by volume. ' + meta['label']),
            dict(name='History Target', expression="AVERAGE ( 'History'[Target] )", formatString='#,0.0',
                 description='Unweighted average of the synthetic target for the same periods and categories.')]),
        table('DimPeriod', [('PeriodKey', 'int64', True), ('Period', 'string', False)]),
        table('DimCategory', [('CategoryKey', 'int64', True), ('Category', 'string', False)])]
    out['relationships'] = out.get('relationships', []) + [
        dict(name='History_Period', fromTable='History', fromColumn='PeriodKey', toTable='DimPeriod', toColumn='PeriodKey'),
        dict(name='History_Category', fromTable='History', fromColumn='CategoryKey', toTable='DimCategory', toColumn='CategoryKey')]
    return out


def hist_wait(path, label):
    for _ in range(60):
        time.sleep(4)
        state = read(path)
        if state['status'] == 'Completed':
            return
        if state['status'] not in ('Unknown', 'NotStarted', 'InProgress'):
            raise RuntimeError(label, state['status'])
    raise TimeoutError('Pending: ' + label)


def hist_push(code, model_id, definition, bim, marker_name):
    parts = [part('model.bim', bim) if p['path'] == 'model.bim' else p for p in definition['parts']]
    marker = journal / (code + marker_name)
    with marker.open('x') as f:
        r = request(base + '/semanticModels/' + model_id + '/updateDefinition', dict(definition=dict(parts=parts)))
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


def hist_model(code):
    spec = hist_specs[code]
    name = code + ' Measures Direct Lake'
    model_id = str(uuid.UUID((journal / (name + '.id')).read_text()))
    dataset = f'groups/{wid}/datasets/{model_id}'
    definition = post(base + '/semanticModels/' + model_id + '/getDefinition?format=TMSL', {})['definition']
    bim_part, = [p for p in definition['parts'] if p['path'] == 'model.bim']
    bim = json.loads(base64.b64decode(bim_part['payload']))
    names = [t['name'] for t in bim['model']['tables']]
    fact_name = 'history_v2' if code == '07' else 'history'
    fsuffix = ''
    if names == [spec['table']]:
        if action != 'history-models':
            if action == 'history-verify':
                raise ValueError('History not added yet: ' + code)
            print(code, 'plan: add History, DimPeriod, DimCategory', len(hist_fact(code)), 'fact rows from', fact_name)
            return model_id
        before = journal / (code + '.history-before.bim')
        if not before.exists():
            before.write_bytes(base64.b64decode(bim_part['payload']))
        bim['model'] = hist_add(bim['model'], code)
        hist_push(code, model_id, definition, bim, '.history-update')
    elif set(names) != {spec['table'], 'History', 'DimPeriod', 'DimCategory'}:
        raise ValueError('Unexpected tables in model ' + code + ': ' + ', '.join(names))
    else:
        # Already added. Replace only the History table when it is stale (wrong fact table or non-AVERAGE measures).
        want, = [t for t in hist_add({'tables': [], 'relationships': []}, code)['tables'] if t['name'] == 'History']
        have, = [t for t in bim['model']['tables'] if t['name'] == 'History']
        same = (have['partitions'][0]['source']['entityName'] == want['partitions'][0]['source']['entityName'] and
                [m['expression'] for m in have['measures']] == [m['expression'] for m in want['measures']])
        if not same:
            if action == 'history-plan':
                print(code, 'plan: replace stale History table (fact', fact_name + ', AVERAGE measures)')
                return model_id
            if action != 'history-models':
                raise ValueError('History table is stale (fact table or measures): ' + code)
            fix = journal / (code + '.history-fix')
            if fix.exists():
                raise ValueError('Stale History table already fixed once. Inspect the model: ' + code)
            (journal / (code + '.history-before-fix.bim')).write_bytes(base64.b64decode(bim_part['payload']))
            bim['model']['tables'] = [want if t['name'] == 'History' else t for t in bim['model']['tables']]
            hist_push(code, model_id, definition, bim, '.history-fix')
            fsuffix = '-fix'
    if action == 'history-plan':
        print(code, 'plan: history already present')
        return model_id
    if (journal / (code + '.history-fix')).exists():
        fsuffix = '-fix'
    frame = journal / (code + '.history-frame' + fsuffix)
    if not frame.exists():
        if action != 'history-models':
            raise ValueError('History not framed yet: ' + code)
        with frame.open('x') as f:
            r = request(dataset + '/refreshes', dict(type='full', commitMode='transactional', retryCount=0))
            f.write(str(uuid.UUID(r.headers['Location'].rstrip('/').split('/')[-1])))
    hist_wait(dataset + '/refreshes/' + str(uuid.UUID(frame.read_text())), code)

    def query(dax):
        result = request(dataset + '/executeQueries', dict(queries=[dict(query=dax)],
                         serializerSettings=dict(includeNulls=True))).json()
        answer, = result['results']
        if 'error' in answer or 'error' in result:
            raise ValueError('DAX failed: ' + code)
        tbl, = answer['tables']
        if 'error' in tbl:
            raise ValueError('Partial result: ' + code)
        return tbl['rows']
    table = spec['table']
    keys = ['Ordinal'] + [c['name'] for c in spec['fields']]
    if [[r[f'{table}[{k}]'] for k in keys] for r in query(spec['query'])] != [[i, *row] for i, row in enumerate(spec['rows'])]:
        raise ValueError('Scenario rows changed: ' + code)
    fact, periods, categories = hist_fact(code), history[code]['dimperiod'][1], history[code]['dimcategory'][1]
    expected = [[o, periods[p - 1][1], categories[c - 1][1], v, t] for o, p, c, v, t in fact]
    rows = query(hist_meta[code]['query'])
    got = [[r['[' + k + ']'] for k in ('Ordinal', 'Period', 'Category', 'Value', 'Target')] for r in rows]
    if got != expected:
        raise ValueError('History rows differ from seed: ' + code)
    if len({(r[1], r[2]) for r in got}) != len(got):
        raise ValueError('Duplicate period and category: ' + code)
    measure = 'History ' + hist_meta[code]['measure']
    total, = query(f'EVALUATE ROW("Value", [{measure}], "Target", [History Target])')
    mean = [sum(r[3] for r in expected) / len(expected), sum(r[4] for r in expected) / len(expected)]
    # Unweighted mean of the stored rows. Tolerance covers floating point only.
    if abs(total['[Value]'] - mean[0]) > 0.005 or abs(total['[Target]'] - mean[1]) > 0.005:
        raise ValueError('Measure differs from the unweighted average: ' + code)
    print(code, 'history verified', len(rows), 'rows', total, flush=True)
    return model_id


if action in ('history-seed', 'history-status', 'history-correct', 'history-correct-status'):
    fix07 = action.startswith('history-correct')
    if fix07:
        # Corrected 07 fact only. The original notebook, job and tables stay as submitted.
        definition = hist_notebook(history_v2, "requires = {'07': ['dimperiod', 'dimcategory', 'history']}\n")
        nb_name, job_name = 'Gallery_History_V2_07', 'history2.job'
    else:
        tag = '' if hist_selected == hist_ids else '_' + '_'.join(hist_selected)
        subset_data = None if hist_selected == hist_ids else {c: history[c] for c in hist_selected}
        definition, nb_name, job_name = hist_notebook(subset_data), hist_nb + tag, 'history' + tag + '.job'
    submit = action in ('history-seed', 'history-correct')
    nid = provision(nb_name, 'Notebook', None, submit, type='Notebook', definition=definition)
    jobs = base + '/items/' + nid + '/jobs/instances'
    marker = journal / job_name
    if submit:
        if fix07 and not (journal / 'history.job').exists():
            raise ValueError('Run the original history-seed first. The corrected fact reuses its dimensions.')
        if read(jobs)['value']:
            raise ValueError('Prior jobs exist for ' + nb_name + '. Do not submit.')
        with marker.open('x') as f:
            response = request(jobs + '?jobType=RunNotebook', {})
            f.write(str(uuid.UUID(response.headers['Location'].split('?')[0].rstrip('/').split('/')[-1])))
    for _ in range(90):
        run = read(jobs + '/' + str(uuid.UUID(marker.read_text())))
        if run['status'] == 'Completed':
            print(nb_name, 'completed')
            sys.exit()
        if run['status'] not in ('NotStarted', 'InProgress', 'Running'):
            print(run['status'], (run.get('failureReason') or {}).get('errorCode'))
            sys.exit(1)
        time.sleep(8)
    sys.exit(nb_name + ' pending. Use the matching status action only.')
if action == 'history-plan':
    print('Plan covers', len(hist_selected), 'models;', sum(len(hist_fact(c)) for c in hist_selected), 'fact rows')
elif action in ('history-models', 'history-verify'):
    gates = []
    if any(int(c) <= 15 for c in hist_selected) or not (
            (journal / 'Gallery_History_V1_16_17_18.id').exists() or (journal / 'Gallery_History_V1_19_20.id').exists()):
        gates.append(('Gallery_History_V1', 'history.job'))
    if any(16 <= int(c) <= 18 for c in hist_selected) and (journal / 'Gallery_History_V1_16_17_18.id').exists():
        gates.append(('Gallery_History_V1_16_17_18', 'history_16_17_18.job'))
    if any(19 <= int(c) <= 20 for c in hist_selected) and (journal / 'Gallery_History_V1_19_20.id').exists():
        gates.append(('Gallery_History_V1_19_20', 'history_19_20.job'))
    if any(int(c) >= 21 for c in hist_selected) and (journal / 'Gallery_History_V1_21_22.id').exists():
        gates.append(('Gallery_History_V1_21_22', 'history_21_22.job'))
    if '07' in hist_selected:
        gates.append(('Gallery_History_V2_07', 'history2.job'))
    for gate, job in gates:
        notebook_id = str(uuid.UUID((journal / (gate + '.id')).read_text()))
        job_id = str(uuid.UUID((journal / job).read_text()))
        if read(base + '/items/' + notebook_id + '/jobs/instances/' + job_id)['status'] != 'Completed':
            sys.exit(gate + ' not completed.')
else:
    sys.exit('Use history-plan, history-seed, history-status, history-correct, history-correct-status, history-models or history-verify.')
with ThreadPoolExecutor(3) as pool:
    list(pool.map(hist_model, hist_selected))
sys.exit()
