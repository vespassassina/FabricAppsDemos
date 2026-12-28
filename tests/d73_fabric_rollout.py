"""Focused offline regressions for D73 v1.2 Fabric provisioning refinements.

No network and no Fabric capacity calls. Covers:
1. Single-column unique entity keys in depth_19 (occurrence.occlayerkey) and
   depth_20 (turn_task.turntaskkey, holdover_cell.cellkey) required by V2
   1000000 Ontology keyProperty bindings.
2. scripts/signals.py database() resolving F{code}_Events via
   /items?type=KQLDatabase + /kqlDatabases/{id} without calling bulk
   /kqlDatabases (which fails with HTTP 500 when V2 Ontology managed KQL
   databases exist in the same workspace).
3. scripts/lake_demo.py NEW_FOLDERS['20'] Fabric-legal folder display name
   (no ampersand) and 19_20 job-gate registration in lake_demo.py and
   history_rollout.py.
"""
import ast
import importlib.util
import pathlib
import tempfile
import unittest
import uuid

ROOT = pathlib.Path(__file__).resolve().parents[1]
WID = '00000000-0000-4000-8000-0000000000a1'


def load_generator(code):
    path = ROOT / 'fabric' / 'generators' / f'depth_{code}.py'
    spec = importlib.util.spec_from_file_location(f'd73_depth_{code}', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.generate()


def compile_signals_database(journal):
    source = (ROOT / 'scripts' / 'signals.py').read_text(encoding='utf-8')
    tree = ast.parse(source)
    wanted = {'find', 'confirmed', 'database'}
    funcs = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in wanted]
    ns = {
        'EVENTS': 'eventhouse-cli',
        'journal': journal,
        'uuid': uuid,
    }
    exec(compile(ast.Module(funcs, []), 'signals_d73', 'exec'), ns)
    return ns['database']


class OntologyEntityKeyUniqueness(unittest.TestCase):
    def assert_unique_first_key(self, tables, table_name, expected_col, expected_rows):
        schema, rows = tables[table_name]
        first_col = schema.split(',')[0].split()[0]
        self.assertEqual(first_col, expected_col)
        materialised = list(rows)
        self.assertEqual(len(materialised), expected_rows)
        keys = [r[0] for r in materialised]
        self.assertTrue(all(isinstance(k, str) and k.strip() for k in keys))
        self.assertEqual(len(set(keys)), len(keys), f'duplicate {expected_col} in {table_name}')

    def test_depth_19_occurrence_has_unique_occlayerkey(self):
        tables = load_generator('19')
        self.assert_unique_first_key(tables, 'occurrence', 'occlayerkey', 20)

    def test_depth_20_turn_task_and_holdover_cell_have_unique_keys(self):
        tables = load_generator('20')
        self.assert_unique_first_key(tables, 'turn_task', 'turntaskkey', 10)
        self.assert_unique_first_key(tables, 'holdover_cell', 'cellkey', 6)


class SignalsKqlDatabaseLookup(unittest.TestCase):
    def test_database_avoids_bulk_kqldatabases_list_and_matches_parent_eventhouse(self):
        with tempfile.TemporaryDirectory() as tmp:
            journal = pathlib.Path(tmp)
            eh_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, 'eh-20'))
            db_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, 'db-20'))
            other_db_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, 'db-ont-managed'))
            (journal / 'signals-20.eventhouse.id').write_text(eh_id, encoding='utf-8')

            calls = []

            def fake_read(path):
                calls.append(path)
                if path.endswith('/kqlDatabases'):
                    raise AssertionError('bulk /kqlDatabases endpoint must not be called')
                if path.endswith('/eventhouses'):
                    return {'value': [{'id': eh_id, 'displayName': 'F20_Events'}]}
                if path.endswith('/items?type=KQLDatabase'):
                    return {
                        'value': [
                            {'id': other_db_id, 'displayName': 'F20_Relationships_eh_managed'},
                            {'id': db_id, 'displayName': 'F20_Events'},
                        ]
                    }
                if path.endswith(f'/kqlDatabases/{db_id}'):
                    return {
                        'id': db_id,
                        'displayName': 'F20_Events',
                        'properties': {
                            'parentEventhouseItemId': eh_id,
                            'queryServiceUri': 'https://trd-test.z6.kusto.fabric.microsoft.com',
                        },
                    }
                raise AssertionError(f'unexpected path {path}')

            ctx = {'base': f'workspaces/{WID}', 'headers': {}, 'read': fake_read}
            db_fn = compile_signals_database(journal)
            resolved = db_fn(ctx, '20')
            self.assertEqual(resolved['id'], db_id)
            self.assertEqual(ctx['headers']['x-ms-fabric-skill'], 'eventhouse-cli')
            self.assertNotIn(f'workspaces/{WID}/kqlDatabases', calls)
            self.assertNotIn(f'workspaces/{WID}/kqlDatabases/{other_db_id}', calls)


class RolloutScriptContracts(unittest.TestCase):
    def test_lake_demo_folder_20_avoids_ampersand_and_registers_19_20_seed_gate(self):
        src = (ROOT / 'scripts' / 'lake_demo.py').read_text(encoding='utf-8')
        self.assertIn("'20': '20 Airport Gate Turnaround and De-Icing'", src)
        self.assertNotIn('20 Airport Gate Turnaround & De-Icing', src)
        self.assertIn("('Gallery_Seed_V1_19_20', 'seed_19_20.job')", src)

    def test_history_rollout_registers_19_20_history_gate(self):
        src = (ROOT / 'scripts' / 'history_rollout.py').read_text(encoding='utf-8')
        self.assertIn("('Gallery_History_V1_19_20', 'history_19_20.job')", src)


if __name__ == '__main__':
    unittest.main()
