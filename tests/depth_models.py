"""Offline tests for scripts/depth_models.py (D43 Decision table on the 15 Direct Lake models).

Standard library unittest only. No network: the module is executed the way
lake_demo.py executes it (exec with the host globals), but with a fake Fabric
service, a temporary journal and generated fixtures.

Run from the repository root:
    python -B -m unittest discover -s tests -p depth_models.py -v
"""
import base64
import contextlib
import copy
import io
import json
import pathlib
import sys
import tempfile
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

MODULE = pathlib.Path(__file__).resolve().parents[1] / 'scripts' / 'depth_models.py'
CODES = [f'{i:02}' for i in range(1, 21)]
WID = '00000000-0000-4000-8000-0000000000a1'
SCHEMA = ('ordinal long,period string,segment string,entity string,metric string,unit string,'
          'baseline double,scenario double,evidence string,sourcekey string')
NAMES = ['Ordinal', 'Period', 'Segment', 'Entity', 'Metric', 'Unit', 'Baseline', 'Scenario', 'Evidence', 'SourceKey']
FC_OLD = "DIVIDE ( COUNT ( 'Journeys'[EstimateHours] ), COUNTROWS ( 'Journeys' ) )"
FC_NEW = "DIVIDE ( COALESCE ( COUNT ( 'Journeys'[EstimateHours] ), 0 ), COUNTROWS ( 'Journeys' ) )"
SAMPLE = pathlib.Path(__file__).resolve().parents[1] / 'src' / 'sample-data.mjs'
GEN = '''
SCHEMA = %r
def generate():
    rows = [(i + 1, 'P%%d' %% i, 'S', 'E%%d' %% i, 'Metric', 'EUR', 10.5 + i, None if i == 2 else 12.25 + i,
             'Evidence CODE', 'key-CODE-%%d' %% i) for i in range(6)]
    return {'decision': (SCHEMA, rows), 'other': ('a long', [(1,)])}
''' % SCHEMA


def expected(code):
    space = {}
    exec(GEN.replace('CODE', code), space)
    return space['generate']()['decision'][1]


def part(path, value):
    raw = json.dumps(value, separators=(',', ':')).encode()
    return dict(path=path, payloadType='InlineBase64', payload=base64.b64encode(raw).decode())


class Resp:
    def __init__(self, status, headers=None, body=None):
        self.status_code, self.headers, self._body = status, headers or {}, body

    def json(self):
        return self._body


def initial_bim(code, lake):
    source = 'FinanceLake' if code == '01' else 'DemoLake'
    url = f'https://onelake.dfs.fabric.microsoft.com/{WID}/{lake}'

    def table(name):
        return dict(name=name, columns=[dict(name='Ordinal', sourceColumn='ordinal', dataType='int64')],
                    measures=[dict(name='M ' + name, expression='SUM ( 1 )')] if name != 'SeedRun' else [],
                    partitions=[dict(name=name, mode='directLake', source=dict(
                        type='entity', entityName=name.lower(), schemaName='dbo', expressionSource=source))])
    tables = [table('Fact'), table('Dim')] if code == '01' else [table('Fact')]
    if code == '05':
        journeys = table('Journeys')
        journeys['measures'] = [
            dict(name='Other', expression='SUM ( 1 )', formatString='#,0', description='keep'),
            dict(name='Forecast Coverage', expression=FC_OLD, formatString='0.0%', description='Share with an estimate.')]
        tables = [journeys]
    return dict(name='F' + code, compatibilityLevel=1702, model=dict(
        culture='en-US', expressions=[dict(name=source, kind='m',
                                           expression=f'AzureStorage.DataLake("{url}", [HierarchicalNavigation=true])')],
        tables=tables, relationships=[dict(name='R', fromTable='Fact', fromColumn='Ordinal', toTable='Fact', toColumn='Ordinal')]))


class Fake:
    def __init__(self, tmp):
        self.tmp = pathlib.Path(tmp)
        self.journal = self.tmp / '.vscode' / 'gallery-v1'
        self.journal.mkdir(parents=True)
        self.root = self.tmp / 'repo'
        (self.root / 'fabric' / 'generators').mkdir(parents=True)
        for c in CODES:
            (self.root / 'fabric' / 'generators' / f'depth_{c}.py').write_text(GEN.replace('CODE', c))
        self.lakes = {c: str(uuid.uuid5(uuid.NAMESPACE_DNS, 'lake' + c)) for c in CODES}
        self.ids = {c: str(uuid.uuid5(uuid.NAMESPACE_DNS, 'model' + c)) for c in CODES}
        self.parts = {self.ids[c]: [part('.platform', dict(c=c)), part('definition.pbism', dict(version='1.0')),
                                    part('model.bim', initial_bim(c, self.lakes[c]))] for c in CODES}
        (self.tmp / '.vscode' / 'finance-direct.submitted').write_text(self.ids['01'])
        (self.journal / 'verified.json').write_text(json.dumps(dict(
            workspace=WID, models={c: self.ids[c] for c in CODES if c != '01'})))
        self.inventory = [dict(id=self.ids[c], displayName=c + ' Measures Direct Lake', type='SemanticModel',
                               folderId='folder-' + c) for c in CODES]
        self.folder = {c: 'folder-' + c for c in CODES if c != '01'}
        self.calls = []
        self.op_status = 'Succeeded'
        self.refresh_status = 'Completed'
        self.framed = set()
        self.rows = {}
        self.measure_queries = []
        self.durban_old, self.durban_new = None, 0

    def bim(self, code):
        p, = [x for x in self.parts[self.ids[code]] if x['path'] == 'model.bim']
        return json.loads(base64.b64decode(p['payload']))

    def good_rows(self, code):
        return [{f'Decision[{n}]': v for n, v in zip(NAMES, r)} for r in expected(code)]

    def request(self, path, body=None):
        mid = next((i for i in self.ids.values() if i in path), None)
        self.calls.append(('GET' if body is None else 'POST', path.rsplit('/', 1)[-1].split('?')[0], mid))
        if body is None:
            if path.startswith('operations/'):
                return Resp(200, body=dict(status=self.op_status))
            return Resp(200, body=dict(status=self.refresh_status))
        if path.endswith('/updateDefinition'):
            self.parts[mid] = copy.deepcopy(body['definition']['parts'])
            return Resp(202, {'x-ms-operation-id': 'op-1'})
        if path.endswith('/refreshes'):
            self.framed.add(mid)
            self.refresh_body = body
            return Resp(202, {'Location': f'https://x/groups/{WID}/datasets/{mid}/refreshes/{uuid.uuid4()}'})
        if path.endswith('/executeQueries'):
            code = next(c for c, i in self.ids.items() if i == mid)
            query = body['queries'][0]['query']
            if 'Decision' not in query:
                return Resp(200, body=dict(results=[dict(tables=[dict(rows=[self.measure_row(code, query)])])]))
            if mid not in self.framed or not any(t['name'] == 'Decision' for t in self.bim(code)['model']['tables']):
                raise RuntimeError(400, 'bad query', 'executeQueries')
            rows = self.rows.get(code, self.good_rows(code))
            return Resp(200, body=dict(results=[dict(tables=[dict(rows=rows)])]))
        raise AssertionError(path)

    def measure_row(self, code, query):
        self.measure_queries.append(query)
        journeys, = [t for t in self.bim(code)['model']['tables'] if t['name'] == 'Journeys']
        expr, = [m['expression'] for m in journeys['measures'] if m['name'] == 'Forecast Coverage']
        new = ''.join(expr) == FC_NEW
        if 'Shipments' in query:
            return {'[Shipments]': 6, '[Estimates]': 5, '[Coverage]': 5 / 6}
        if 'Durban' in query:
            return {'[Coverage]': self.durban_new if new else self.durban_old}
        return {'[Coverage]': None}

    def read(self, path):
        return self.request(path).json()

    def post(self, path, body):
        mid = next(i for i in self.ids.values() if i in path)
        assert path.endswith('/getDefinition?format=TMSL')
        self.calls.append(('POST', 'getDefinition', mid))
        return dict(definition=dict(parts=copy.deepcopy(self.parts[mid])))

    def mutations(self):
        return [c for c in self.calls if c[1] in ('updateDefinition', 'refreshes') and c[0] == 'POST']

    def execute(self, action, *codes):
        g = dict(json=json, base64=base64, time=SimpleNamespace(sleep=lambda s: None), uuid=uuid,
                 sys=SimpleNamespace(argv=['lake_demo.py', action, *codes], exit=sys.exit), pathlib=pathlib,
                 ThreadPoolExecutor=ThreadPoolExecutor, part=part, base='workspaces/' + WID, wid=WID,
                 inventory=self.inventory, folder=self.folder, read=self.read, post=self.post, request=self.request,
                 lakes=self.lakes, root=self.root, journal=self.journal, action=action)
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            try:
                exec(compile(MODULE.read_text(encoding='utf-8-sig'), 'depth_models', 'exec'), g)
                status = 'fell through'
            except SystemExit as e:
                status = e.code
        return status, out.getvalue()


class DepthModels(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.f = Fake(tmp.name)

    def apply(self, *codes):
        return self.f.execute('depth-models', *codes)

    # plan
    def test_plan_is_read_only_and_covers_all_fifteen_by_default(self):
        status, out = self.f.execute('depth-model-plan')
        self.assertIsNone(status)
        self.assertEqual(self.f.mutations(), [])
        self.assertEqual(list(self.f.journal.glob('*.depth-*')), [])
        for c in CODES:
            self.assertIn(c + ' plan: add Decision', out)

    def test_plan_reports_present_table(self):
        self.apply('03')
        self.f.calls.clear()
        _, out = self.f.execute('depth-model-plan', '03')
        self.assertIn('03 plan: Decision already present', out)
        self.assertEqual(self.f.mutations(), [])

    def test_selection_is_validated_before_any_call(self):
        for bad in (['21'], ['00'], ['03', '03'], ['x']):
            status, _ = self.f.execute('depth-models', *bad)
            self.assertIsInstance(status, str)
        self.assertEqual(self.f.calls, [])

    def test_unknown_action_exits(self):
        status, _ = self.f.execute('depth-nope')
        self.assertIsInstance(status, str)
        self.assertEqual(self.f.mutations(), [])

    # identity
    def test_model_id_mismatch_with_inventory_blocks_everything(self):
        self.f.inventory[3]['id'] = str(uuid.uuid4())
        with self.assertRaises(ValueError):
            self.apply('02', '04')
        self.assertEqual(self.f.mutations(), [])

    def test_verified_json_wrong_workspace_blocks(self):
        (self.f.journal / 'verified.json').write_text(json.dumps(dict(workspace=str(uuid.uuid4()), models={'02': self.f.ids['02']})))
        with self.assertRaises(ValueError):
            self.apply('02')
        self.assertEqual(self.f.mutations(), [])

    def test_model_in_wrong_folder_or_duplicate_name_blocks(self):
        self.f.inventory[1]['folderId'] = 'elsewhere'
        with self.assertRaises(ValueError):
            self.apply('02')
        self.f.inventory[1]['folderId'] = 'folder-02'
        self.f.inventory.append(dict(self.f.inventory[1], id=str(uuid.uuid4())))
        with self.assertRaises(ValueError):
            self.apply('02')
        self.assertEqual(self.f.mutations(), [])

    def test_01_id_comes_from_finance_marker(self):
        (self.f.tmp / '.vscode' / 'finance-direct.submitted').write_text(str(uuid.uuid4()))
        with self.assertRaises(ValueError):
            self.apply('01')

    # binding
    def test_wrong_lakehouse_binding_blocks_all_mutation(self):
        mid = self.f.ids['05']
        bim = self.f.bim('05')
        bim['model']['expressions'][0]['expression'] = bim['model']['expressions'][0]['expression'].replace(
            self.f.lakes['05'], self.f.lakes['06'])
        self.f.parts[mid][2] = part('model.bim', bim)
        with self.assertRaises(ValueError):
            self.apply('03', '05')
        self.assertEqual(self.f.mutations(), [])

    def test_mixed_expression_sources_block(self):
        bim = self.f.bim('04')
        bim['model']['tables'][0]['partitions'][0]['source']['expressionSource'] = 'Other'
        self.f.parts[self.f.ids['04']][2] = part('model.bim', bim)
        with self.assertRaises(ValueError):
            self.apply('04')
        self.assertEqual(self.f.mutations(), [])

    # generated rows
    def test_bad_generated_decision_rows_block(self):
        gen = self.f.root / 'fabric' / 'generators' / 'depth_06.py'
        for bad in (GEN.replace('range(6)', 'range(5)'), GEN.replace("i + 1,", "1,"),
                    GEN.replace('baseline double', 'baseline long'), GEN.replace("'EUR'", "''"),
                    GEN.replace('10.5 + i', "float('nan')")):
            gen.write_text(bad.replace('CODE', '06'))
            with self.assertRaises(ValueError):
                self.apply('06')
        self.assertEqual(self.f.mutations(), [])

    # apply
    def test_apply_adds_only_decision_and_copies_expression_source(self):
        for c in ('01', '07'):
            before = self.f.bim(c)
            self.f.calls.clear()
            self.apply(c)
            after = self.f.bim(c)
            decision, = [t for t in after['model']['tables'] if t['name'] == 'Decision']
            self.assertEqual(after['model']['tables'][:-1], before['model']['tables'])
            self.assertEqual(after['model']['tables'][-1], decision)
            for key in before['model']:
                if key != 'tables':
                    self.assertEqual(after['model'][key], before['model'][key])
            self.assertEqual(after['name'], before['name'])
            source = decision['partitions'][0]['source']
            self.assertEqual(source, dict(type='entity', entityName='depth_v1_decision', schemaName='dbo',
                                          expressionSource='FinanceLake' if c == '01' else 'DemoLake'))
            self.assertEqual(decision['partitions'][0]['mode'], 'directLake')
            self.assertEqual([x['name'] for x in decision['columns']], NAMES)
            self.assertEqual([x['sourceColumn'] for x in decision['columns']], [n.lower() for n in NAMES])
            self.assertEqual([x['dataType'] for x in decision['columns']],
                             ['int64'] + ['string'] * 5 + ['double'] * 2 + ['string'] * 2)
            self.assertTrue(all(x['summarizeBy'] == 'none' for x in decision['columns']))
            self.assertFalse(decision.get('measures'))

    def test_other_definition_parts_are_untouched(self):
        mid = self.f.ids['02']
        before = [p for p in self.f.parts[mid] if p['path'] != 'model.bim']
        self.apply('02')
        self.assertEqual([p for p in self.f.parts[mid] if p['path'] != 'model.bim'], before)

    def test_order_update_then_full_transactional_frame_then_queries(self):
        self.apply('08')
        kinds = [c[1] for c in self.f.calls if c[2] == self.f.ids['08']]
        self.assertLess(kinds.index('updateDefinition'), kinds.index('refreshes'))
        self.assertLess(kinds.index('refreshes'), kinds.index('executeQueries'))
        self.assertEqual(self.f.refresh_body, dict(type='full', commitMode='transactional', retryCount=0))

    def test_backup_and_markers_are_written_before_and_never_overwritten(self):
        self.apply('09')
        backup = self.f.journal / '09.depth-before.json'
        saved = json.loads(backup.read_text())
        self.assertEqual(saved['model'], self.f.ids['09'])
        original = [p for p in saved['definition']['parts'] if p['path'] == 'model.bim']
        self.assertEqual(json.loads(base64.b64decode(original[0]['payload'])),
                         initial_bim('09', self.f.lakes['09']))
        self.assertTrue((self.f.journal / '09.depth-update').exists())
        self.assertTrue((self.f.journal / '09.depth-frame').exists())
        text = backup.read_text()
        self.apply('09')
        self.assertEqual(backup.read_text(), text)

    def test_rerun_is_idempotent(self):
        self.apply('10')
        self.f.calls.clear()
        self.apply('10')
        self.assertEqual(self.f.mutations(), [])

    def test_existing_marker_or_backup_blocks_resubmission(self):
        (self.f.journal / '11.depth-update').write_text('')
        with self.assertRaises(ValueError):
            self.apply('11')
        self.assertEqual(self.f.mutations(), [])
        (self.f.journal / '11.depth-update').unlink()
        (self.f.journal / '11.depth-before.json').write_text('{}')
        with self.assertRaises(ValueError):
            self.apply('11')
        self.assertEqual(self.f.mutations(), [])
        self.assertEqual((self.f.journal / '11.depth-before.json').read_text(), '{}')

    def test_different_decision_table_is_never_replaced(self):
        bim = self.f.bim('12')
        bim['model']['tables'].append(dict(name='Decision', columns=[dict(name='X', dataType='string')], partitions=[
            dict(name='Decision', mode='directLake', source=dict(entityName='other', schemaName='dbo', expressionSource='DemoLake'))]))
        self.f.parts[self.f.ids['12']][2] = part('model.bim', bim)
        with self.assertRaises(ValueError):
            self.apply('12')
        self.assertEqual(self.f.mutations(), [])

    def test_failed_long_running_update_raises_and_keeps_markers(self):
        self.f.op_status = 'Failed'
        with self.assertRaises(RuntimeError):
            self.apply('13')
        self.assertTrue((self.f.journal / '13.depth-update').exists())
        self.assertFalse((self.f.journal / '13.depth-frame').exists())

    def test_failed_refresh_raises(self):
        self.f.refresh_status = 'Failed'
        with self.assertRaises(RuntimeError):
            self.apply('14')

    def test_update_that_alters_other_objects_is_detected(self):
        real = self.f.request

        def drift(path, body=None):
            r = real(path, body)
            if path.endswith('/updateDefinition'):
                bim = self.f.bim('15')
                bim['model']['tables'][0]['columns'].append(dict(name='Extra', dataType='string'))
                self.f.parts[self.f.ids['15']][2] = part('model.bim', bim)
            return r
        self.f.request = drift
        with self.assertRaises(ValueError):
            self.apply('15')
        self.assertFalse((self.f.journal / '15.depth-frame').exists())

    # verify
    def test_verify_is_read_only_and_passes_after_apply(self):
        self.apply('03')
        self.f.calls.clear()
        status, out = self.f.execute('depth-verify', '03')
        self.assertIsNone(status)
        self.assertEqual(self.f.mutations(), [])
        self.assertIn('03 depth verified 6 rows', out)

    def test_verify_requires_table_and_frame(self):
        with self.assertRaises(ValueError):
            self.f.execute('depth-verify', '03')
        self.apply('03')
        (self.f.journal / '03.depth-frame').unlink()
        count = len(self.f.mutations())
        with self.assertRaises(ValueError):
            self.f.execute('depth-verify', '03')
        self.assertEqual(len(self.f.mutations()), count)

    def test_verify_detects_every_kind_of_row_drift(self):
        self.apply('04')
        good = self.f.good_rows('04')
        cases = {}
        cases['value'] = [dict(r) for r in good]
        cases['value'][1]['Decision[Baseline]'] += 1
        cases['null'] = [dict(r) for r in good]
        cases['null'][2]['Decision[Scenario]'] = 0.0
        cases['null2'] = [dict(r) for r in good]
        cases['null2'][0]['Decision[Scenario]'] = None
        cases['short'] = good[:-1]
        cases['extra'] = good + [dict(good[0])]
        cases['order'] = [good[1], good[0]] + good[2:]
        cases['ordinal'] = [dict(r) for r in good]
        cases['ordinal'][3]['Decision[Ordinal]'] = 99
        cases['column'] = [{k: v for k, v in r.items() if k != 'Decision[Unit]'} for r in good]
        cases['text'] = [dict(r) for r in good]
        cases['text'][4]['Decision[SourceKey]'] = 'x'
        cases['type'] = [dict(r) for r in good]
        cases['type'][4]['Decision[Ordinal]'] = '5'
        for name, rows in cases.items():
            self.f.rows['04'] = rows
            with self.assertRaises(ValueError, msg=name):
                self.f.execute('depth-verify', '04')
        self.f.rows['04'] = good
        self.assertIsNone(self.f.execute('depth-verify', '04')[0])

    def test_verify_detects_changed_other_objects_against_backup(self):
        self.apply('05')
        bim = self.f.bim('05')
        bim['model']['relationships'] = []
        self.f.parts[self.f.ids['05']][2] = part('model.bim', bim)
        with self.assertRaises(ValueError):
            self.f.execute('depth-verify', '05')

    def test_all_eighteen_apply_and_verify(self):
        status, _ = self.apply()
        self.assertIsNone(status)
        self.assertEqual(len([c for c in self.f.mutations() if c[1] == 'updateDefinition']), 21)
        status, out = self.f.execute('depth-verify')
        self.assertIsNone(status)
        self.assertEqual(out.count('depth verified'), 20)

    # Logistics 05 Forecast Coverage correction
    def fc_measures(self):
        journeys, = [t for t in self.f.bim('05')['model']['tables'] if t['name'] == 'Journeys']
        return {m['name']: m for m in journeys['measures']}

    def test_source_seed_has_corrected_expression_only(self):
        text = SAMPLE.read_text(encoding='utf-8-sig')
        self.assertIn("'DIVIDE ( COALESCE ( COUNT ( @[EstimateHours] ), 0 ), COUNTROWS ( @ ) )','0.0%'", text)
        self.assertNotIn("'DIVIDE ( COUNT ( @[EstimateHours] ), COUNTROWS ( @ ) )'", text)

    def test_05_correction_replaces_only_the_expression(self):
        before = self.f.bim('05')
        self.apply('05')
        after = self.f.bim('05')
        measures = self.fc_measures()
        self.assertEqual(measures['Forecast Coverage'], dict(
            name='Forecast Coverage', expression=FC_NEW, formatString='0.0%', description='Share with an estimate.'))
        old_journeys = before['model']['tables'][0]
        new_journeys = after['model']['tables'][0]
        self.assertEqual(new_journeys['measures'][0], old_journeys['measures'][0])
        for key in old_journeys:
            if key != 'measures':
                self.assertEqual(new_journeys[key], old_journeys[key])
        self.assertEqual({k: v for k, v in after['model'].items() if k != 'tables'},
                         {k: v for k, v in before['model'].items() if k != 'tables'})
        self.assertEqual([t['name'] for t in after['model']['tables']], ['Journeys', 'Decision'])

    def test_05_baseline_is_checked_before_the_fix_and_post_state_after(self):
        self.apply('05')
        kinds = [c[1] for c in self.f.calls if c[2] == self.f.ids['05']]
        first_update = kinds.index('updateDefinition')
        queries = [i for i, k in enumerate(kinds) if k == 'executeQueries']
        self.assertGreaterEqual(len([q for q in queries if q < first_update]), 3)
        self.assertGreaterEqual(len([q for q in queries if q > first_update]), 3)
        self.assertTrue(any('Durban' in q for q in self.f.measure_queries))

    def test_05_fix_has_its_own_create_only_backup_and_marker(self):
        self.apply('05')
        backup = self.f.journal / '05.depth-fix-before.json'
        self.assertTrue(backup.exists() and (self.f.journal / '05.depth-fix-update').exists())
        saved = json.loads(backup.read_text())
        bim, = [p for p in saved['definition']['parts'] if p['path'] == 'model.bim']
        self.assertEqual(json.loads(base64.b64decode(bim['payload'])), initial_bim('05', self.f.lakes['05']))

    def test_05_unexpected_previous_expression_blocks(self):
        bim = self.f.bim('05')
        bim['model']['tables'][0]['measures'][1]['expression'] = FC_OLD.replace('COUNT', 'COUNTA')
        self.f.parts[self.f.ids['05']][2] = part('model.bim', bim)
        with self.assertRaises(ValueError):
            self.apply('05')
        self.assertEqual(self.f.mutations(), [])

    def test_05_list_expression_and_format_are_preserved(self):
        bim = self.f.bim('05')
        bim['model']['tables'][0]['measures'][1]['expression'] = [FC_OLD]
        self.f.parts[self.f.ids['05']][2] = part('model.bim', bim)
        self.apply('05')
        measure = self.fc_measures()['Forecast Coverage']
        self.assertEqual(measure['expression'], [FC_NEW])
        self.assertEqual(measure['formatString'], '0.0%')

    def test_05_wrong_baseline_blocks_before_any_mutation(self):
        self.f.durban_old = 0
        with self.assertRaises(ValueError):
            self.apply('05')
        self.assertEqual(self.f.mutations(), [])

    def test_05_wrong_post_state_raises(self):
        self.f.durban_new = None
        with self.assertRaises(ValueError):
            self.apply('05')

    def test_05_verify_requires_the_correction_and_stays_read_only(self):
        with self.assertRaises(ValueError):
            self.f.execute('depth-verify', '05')
        self.assertEqual(self.f.mutations(), [])
        self.apply('05')
        self.f.calls.clear()
        self.assertIsNone(self.f.execute('depth-verify', '05')[0])
        self.assertEqual(self.f.mutations(), [])
        self.f.durban_new = 0.5
        with self.assertRaises(ValueError):
            self.f.execute('depth-verify', '05')

    def test_05_plan_mentions_correction_and_rerun_is_idempotent(self):
        _, out = self.f.execute('depth-model-plan', '05', '06')
        self.assertIn('correct Forecast Coverage', out.split('05')[1].split('06')[0])
        self.assertNotIn('Forecast', out.split('06 plan')[1])
        self.assertEqual(self.f.mutations(), [])
        self.apply('05')
        self.f.calls.clear()
        self.apply('05')
        self.assertEqual(self.f.mutations(), [])

    def test_other_models_get_no_measure_correction(self):
        self.apply('06')
        self.assertFalse((self.f.journal / '06.depth-fix-update').exists())
        self.assertEqual(self.f.measure_queries, [])

    # UTF-8 BOM
    def test_bom_in_local_files_generators_and_definition_is_tolerated(self):
        bom = '\ufeff'
        marker = self.f.tmp / '.vscode' / 'finance-direct.submitted'
        marker.write_text(bom + marker.read_text(), encoding='utf-8')
        verified = self.f.journal / 'verified.json'
        verified.write_text(bom + verified.read_text(), encoding='utf-8')
        gen = self.f.root / 'fabric' / 'generators' / 'depth_01.py'
        gen.write_text(bom + gen.read_text(), encoding='utf-8')
        mid = self.f.ids['02']
        raw = base64.b64decode(self.f.parts[mid][2]['payload'])
        self.f.parts[mid][2]['payload'] = base64.b64encode(b'\xef\xbb\xbf' + raw).decode()
        self.assertIsNone(self.apply('01', '02')[0])
        frame = self.f.journal / '02.depth-frame'
        frame.write_text(bom + frame.read_text(), encoding='utf-8')
        self.assertIsNone(self.f.execute('depth-verify', '01', '02')[0])


if __name__ == '__main__':
    unittest.main()
