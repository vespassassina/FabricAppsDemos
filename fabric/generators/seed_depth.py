"""Notebook body. The authoring script supplies workspace, lakes, codes, modules and the validated pure helpers.
Writes NEW depth_v1_* Delta tables only (errorifexists). An existing table is validated, never replaced."""
import itertools

from delta.tables import DeltaTable
from pyspark.sql import functions as F

CHUNK = 50_000
EXACT_LIMIT = 20_000
context = notebookutils.runtime.context
if context['currentWorkspaceId'] != workspace or context['defaultLakehouseId'] != lakes['02']:
    raise ValueError('This seed belongs to a different gallery. Check the notebook binding.')
endpoint = (notebookutils.conf.get('trident.onelake.endpoint') or '')
endpoint = endpoint[len('https://'):] if endpoint.startswith('https://') else endpoint
endpoint = endpoint[:-1] if endpoint.endswith('/') else endpoint
if not re.fullmatch(r'[A-Za-z0-9.-]+', endpoint):
    raise ValueError('Unexpected OneLake endpoint. Expected a host name, optionally with https:// and one trailing /.')


def expected_stats(rows_iter, schema, label, writer=None):
    """One pass over a lazy table: optional chunked write plus counts and sums for readback."""
    cols = columns(label, schema)
    stats = dict(count=0, nonnull=[0] * len(cols), total=[0] * len(cols), size=[0.0] * len(cols))
    exact = []
    rows_iter = checked_rows(label, schema, rows_iter)
    while True:
        chunk = list(itertools.islice(rows_iter, CHUNK))
        if not chunk:
            return stats, exact
        for row in chunk:
            stats['count'] += 1
            for i, ((_, kind), value) in enumerate(zip(cols, row)):
                if value is not None:
                    stats['nonnull'][i] += 1
                    if kind != 'string':
                        stats['total'][i] += value
                        stats['size'][i] += abs(value)
        if stats['count'] <= EXACT_LIMIT:
            exact.extend(chunk)
        if writer:
            writer(chunk)


def check_stored(label, target, schema, stats, exact):
    cols = columns(label, schema)
    stored = spark.read.format('delta').load(target)
    if stored.dtypes != spark.createDataFrame([], schema).dtypes:
        raise ValueError(f'{label}: stored columns differ. No overwrite attempted.')
    measures = [F.count(F.lit(1))] + [F.count(F.col(n)) for n, _ in cols] + [
        F.sum(F.col(n)) for n, kind in cols if kind != 'string']
    got = list(stored.agg(*measures).first())
    sums = iter(got[1 + len(cols):])
    problems = []
    if got[0] != stats['count']:
        problems.append('rows')
    for i, (n, kind) in enumerate(cols):
        if got[1 + i] != stats['nonnull'][i]:
            problems.append(n + ' nulls')
        if kind != 'string':
            have = next(sums) or 0
            tolerance = 0 if kind == 'long' else 1e-8 * max(1.0, stats['size'][i])
            if abs(have - stats['total'][i]) > tolerance:
                problems.append(n + ' sum')
    if not problems and stats['count'] <= EXACT_LIMIT:
        order = lambda r: tuple((v is None, v) for v in r)
        if sorted((tuple(r) for r in stored.collect()), key=order) != sorted(exact, key=order):
            problems.append('rows content')
    if problems:
        raise ValueError(f'{label}: stored data differs ({", ".join(problems)}). No overwrite attempted.')


for code in codes:
    scope = {'__name__': 'depth_' + code}  # isolated globals per generator
    exec(compile(modules[code], f'depth_{code}.py', 'exec'), scope)
    for entity, (schema, rows) in prepare(code, scope['generate']()).items():
        label = f'{code}.{entity}'
        target = f'abfss://{workspace}@{endpoint}/{lakes[code]}/Tables/dbo/{entity}'
        first = [True]
        exists = DeltaTable.isDeltaTable(spark, target)

        def write(chunk):
            frame = spark.createDataFrame(chunk, schema).coalesce(1)
            mode = 'errorifexists' if first[0] else 'append'
            frame.write.format('delta').mode(mode).save(target)
            first[0] = False

        stats, exact = expected_stats(rows, schema, label, None if exists else write)
        if not stats['count']:
            raise ValueError(f'{label}: no rows generated.')
        check_stored(label, target, schema, stats, exact)
        print(code, entity, stats['count'], 'rows', 'verified' if exists else 'written and verified', flush=True)
