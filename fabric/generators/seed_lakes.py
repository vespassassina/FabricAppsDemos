"""Notebook body. The authoring script supplies workspace and synthetic sources."""
from delta.tables import DeltaTable

context = notebookutils.runtime.context
expected_default = globals().get('default_lakehouse') or next(iter(sources.values()))[0]
if context['currentWorkspaceId'] != workspace or context['defaultLakehouseId'] != expected_default:
    raise ValueError('This seed belongs to a different gallery. Check the notebook binding.')

for code, (lake, entity, schema, rows) in sources.items():
    target = f'abfss://{workspace}@onelake.dfs.fabric.microsoft.com/{lake}/Tables/dbo/{entity}'
    frame = spark.createDataFrame([[i, *values] for i, values in enumerate(rows)], schema).coalesce(1)
    if not DeltaTable.isDeltaTable(spark, target):
        frame.write.format('delta').mode('errorifexists').save(target)
    stored = spark.read.format('delta').load(target)
    if stored.dtypes != frame.dtypes or [list(r) for r in stored.orderBy('ordinal').limit(len(rows)+1).collect()] != [
            [i, *values] for i, values in enumerate(rows)]:
        raise ValueError(f'{code}: unexpected Delta rows. Inspect the existing edition; no overwrite attempted.')
    print(code, entity, len(rows))
