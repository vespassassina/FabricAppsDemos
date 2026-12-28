"""Offline tests for scripts/depth_seed.py helpers and the fabric/generators/seed_depth.py notebook body.

The notebook runs against small in-memory stand-ins for Spark and Delta. No network, no Azure.
Run: python -m unittest tests/depth_seed_notebook.py
"""
import importlib.util
import pathlib
import sys
import tempfile
import types
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
_SPEC = importlib.util.spec_from_file_location('depth_seed_impl', ROOT / 'scripts' / 'depth_seed.py')
SEED = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(SEED)

DECISION = SEED.DECISION_SCHEMA
GENERATOR = '''
def generate():
    decision = [(i, "2026-01", "n", "e%d" % i, "m", "u", 1.0 * i, None, "why", "k%d" % i) for i in range(1, 7)]
    big = ((i, i * 0.5, None if i % 7 == 0 else "s") for i in range(120_001))
    return {"decision": ("@@", decision),
            "facts": ("id long,value double,tag string", big),
            "dim": ("name string,count long", [("a", 1), ("b", 2)])}
'''.replace('@@', DECISION)
LAKES = {f'{i:02}': f'lake-{i:02}' for i in range(1, 21)}
WORKSPACE = 'ws-1'


class Frame:
    def __init__(self, rows, schema):
        self.rows, self.schema = list(rows), schema
        self.dtypes = [tuple(p.split(' ')) for p in schema.split(',')]
        self.write = self

    def format(self, _):
        return self

    def coalesce(self, n):
        self.spark.coalesced.append(n)
        return self

    def mode(self, mode):
        self.chosen = mode
        return self

    def save(self, target):
        store = self.spark.store
        if self.chosen == 'errorifexists' and target in store:
            raise RuntimeError('exists ' + target)
        if self.chosen == 'append' and target not in store:
            raise RuntimeError('append before create ' + target)
        store.setdefault(target, Frame([], self.schema)).rows.extend(self.rows)
        self.spark.writes.append((self.chosen, len(self.rows)))

    def agg(self, *measures):
        names = [n for n, _ in self.dtypes]
        out = []
        for kind, col in measures:
            values = [] if col == '*' else [r[names.index(col)] for r in self.rows if r[names.index(col)] is not None]
            out.append(len(self.rows) if col == '*' else (len(values) if kind == 'count' else sum(values) if values else None))
        return types.SimpleNamespace(first=lambda: out)

    def collect(self):
        return self.rows


class Spark:
    def __init__(self):
        self.store, self.writes, self.coalesced = {}, [], []

    def createDataFrame(self, rows, schema):
        frame = Frame(rows, schema)
        frame.spark = self
        return frame

    @property
    def read(self):
        return types.SimpleNamespace(format=lambda _: types.SimpleNamespace(load=lambda t: self.store[t]))


def run_notebook(spark, codes=('01',), generator=GENERATOR, context_workspace=WORKSPACE, endpoint='onelake.test.example'):
    source = SEED.notebook_source(ROOT, WORKSPACE, LAKES, codes, {c: generator for c in codes})
    functions = types.SimpleNamespace(count=lambda c: ('count', '*' if c == 1 else c),
                                      sum=lambda c: ('sum', c), col=lambda n: n, lit=lambda v: v)
    modules = {'delta': types.ModuleType('delta'), 'delta.tables': types.ModuleType('delta.tables'),
               'pyspark': types.ModuleType('pyspark'), 'pyspark.sql': types.ModuleType('pyspark.sql')}
    modules['delta.tables'].DeltaTable = types.SimpleNamespace(isDeltaTable=lambda s, t: t in spark.store)
    modules['pyspark.sql'].functions = functions
    names = {'notebookutils': types.SimpleNamespace(
        runtime=types.SimpleNamespace(context={'currentWorkspaceId': context_workspace, 'defaultLakehouseId': LAKES['02']}),
        conf=types.SimpleNamespace(get=lambda key: endpoint)), 'spark': spark}
    saved = {k: sys.modules.get(k) for k in modules}
    sys.modules.update(modules)
    try:
        exec(compile(source, 'notebook', 'exec'), names)
    finally:
        for key, value in saved.items():
            sys.modules.pop(key) if value is None else sys.modules.__setitem__(key, value)


class CheckedRowsTests(unittest.TestCase):
    def rows(self, schema, rows):
        return list(SEED.checked_rows('t', schema, iter(rows)))

    def test_ints_are_rejected_for_double_columns(self):
        for value in (2, True):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    self.rows('a long,b double', [(1, value)])
        self.assertEqual(self.rows('a long,b double', [(1, 2.0)]), [(1, 2.0)])

    def test_bad_values_raise_value_error(self):
        for schema, row in [('a long', (True,)), ('a long', (1.5,)), ('a long', (2 ** 63,)),
                            ('a double', (float('nan'),)), ('a double', (float('inf'),)),
                            ('a string', (1,)), ('a long,b long', (1,)), ('a long', [1])]:
            with self.subTest(schema=schema, row=row):
                with self.assertRaises(ValueError):
                    self.rows(schema, [row])

    def test_nulls_are_allowed(self):
        self.assertEqual(self.rows('a long,b double,c string', [(None, None, None)]), [(None, None, None)])


class NotebookSourceTests(unittest.TestCase):
    def test_source_compiles_and_embeds_pure_helpers_and_modules(self):
        source = SEED.notebook_source(ROOT, WORKSPACE, LAKES, ['01'], {'01': GENERATOR})
        self.assertIn('def prepare(', source)
        self.assertIn("modules = {'01':", source)
        self.assertNotIn('azure', source)
        self.assertNotIn('import importlib', source)

    def test_source_ends_with_newline_and_cell_lines_keep_theirs(self):
        source = SEED.notebook_source(ROOT, WORKSPACE, LAKES, ['01'], {'01': GENERATOR.rstrip()})
        self.assertTrue(source.endswith('\n'))
        lines = source.splitlines(True)
        self.assertTrue(all(line.endswith('\n') for line in lines))

    def test_sources_reads_only_named_repo_modules_and_rejects_bad_codes(self):
        with tempfile.TemporaryDirectory() as tmp:
            gen = pathlib.Path(tmp, 'fabric', 'generators')
            gen.mkdir(parents=True)
            (gen / 'depth_03.py').write_text('x = 1', encoding='utf-8')
            self.assertEqual(SEED.sources(tmp, ['03']), {'03': 'x = 1'})
            with self.assertRaises(ValueError):
                SEED.sources(tmp, ['04'])
            for bad in ['../x', '19', '3']:
                with self.assertRaises(ValueError):
                    SEED.sources(tmp, [bad])


class NotebookRunTests(unittest.TestCase):
    def test_writes_new_tables_in_chunks_with_create_then_append(self):
        spark = Spark()
        run_notebook(spark)
        base = f'abfss://{WORKSPACE}@onelake.test.example/lake-01/Tables/dbo/'
        self.assertEqual(sorted(spark.store), [base + 'depth_v1_' + n for n in ('decision', 'dim', 'facts')])
        self.assertEqual(len(spark.store[base + 'depth_v1_facts'].rows), 120_001)
        facts = [w for w in spark.writes if w[1] > 6 and w[1] != 2]
        self.assertEqual([m for m, _ in facts], ['errorifexists', 'append', 'append'])
        self.assertTrue(all(n <= 50_000 for _, n in facts))

    def test_second_run_writes_nothing_and_still_verifies(self):
        spark = Spark()
        run_notebook(spark)
        before = len(spark.writes)
        run_notebook(spark)
        self.assertEqual(len(spark.writes), before)

    def test_existing_table_with_different_rows_is_not_overwritten(self):
        spark = Spark()
        run_notebook(spark)
        key = [k for k in spark.store if k.endswith('depth_v1_dim')][0]
        spark.store[key].rows[0] = ('z', 1)
        with self.assertRaises(ValueError):
            run_notebook(spark)
        self.assertEqual(spark.store[key].rows[0], ('z', 1))

    def test_existing_table_with_wrong_count_is_rejected(self):
        spark = Spark()
        run_notebook(spark)
        key = [k for k in spark.store if k.endswith('depth_v1_facts')][0]
        spark.store[key].rows.pop()
        with self.assertRaises(ValueError):
            run_notebook(spark)

    def test_https_and_trailing_slash_endpoint_is_normalised(self):
        for given in ['https://onelake.test.example', 'https://onelake.test.example/', 'onelake.test.example/']:
            with self.subTest(endpoint=given):
                spark = Spark()
                run_notebook(spark, endpoint=given)
                self.assertTrue(all(k.startswith(f'abfss://{WORKSPACE}@onelake.test.example/lake-01/')
                                    for k in spark.store))

    def test_bad_endpoints_are_rejected_before_any_write(self):
        for given in ['http://onelake.test.example', 'https://host//', 'host/path', 'https://', '', None]:
            with self.subTest(endpoint=given):
                spark = Spark()
                with self.assertRaisesRegex(ValueError, 'OneLake endpoint'):
                    run_notebook(spark, endpoint=given)
                self.assertEqual(spark.writes, [])

    def test_every_chunk_is_coalesced_to_one_file(self):
        spark = Spark()
        run_notebook(spark)
        self.assertEqual(len(spark.coalesced), len(spark.writes))
        self.assertEqual(set(spark.coalesced), {1})

    def test_generator_with_future_annotations_runs(self):
        generator = 'from __future__ import annotations\n' + GENERATOR.replace('def generate():', 'def generate() -> dict:')
        spark = Spark()
        run_notebook(spark, generator=generator)
        self.assertEqual(len(spark.store), 3)

    def test_wrong_binding_stops_before_any_write(self):
        spark = Spark()
        with self.assertRaisesRegex(ValueError, 'different gallery'):
            run_notebook(spark, context_workspace='other')
        self.assertEqual(spark.writes, [])


if __name__ == '__main__':
    unittest.main(verbosity=2)
