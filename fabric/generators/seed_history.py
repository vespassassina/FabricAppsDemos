"""Notebook body. Adds three NEW history tables per lakehouse. Never touches existing tables."""
from delta.tables import DeltaTable

context = notebookutils.runtime.context
if context['currentWorkspaceId'] != workspace or context['defaultLakehouseId'] != lakes['02']:
    raise ValueError('This seed belongs to a different gallery. Check the notebook binding.')

requires = globals().get('requires', {})
for code, tables in history.items():
    for needed in requires.get(code, []):
        if not DeltaTable.isDeltaTable(spark, f'abfss://{workspace}@onelake.dfs.fabric.microsoft.com/{lakes[code]}/Tables/dbo/{needed}'):
            raise ValueError(f'{code}: required table {needed} is missing. Run the original history seed first.')
    for entity, (schema, rows) in tables.items():
        target = f'abfss://{workspace}@onelake.dfs.fabric.microsoft.com/{lakes[code]}/Tables/dbo/{entity}'
        frame = spark.createDataFrame(rows, schema).coalesce(1)
        if not DeltaTable.isDeltaTable(spark, target):
            frame.write.format('delta').mode('errorifexists').save(target)
        stored = spark.read.format('delta').load(target)
        if sorted(stored.dtypes) != sorted(frame.dtypes) or sorted(list(r) for r in stored.limit(len(rows) + 1).collect()) != sorted(
                list(r) for r in rows):
            raise ValueError(f'{code}.{entity}: unexpected Delta rows. No overwrite attempted.')
        print(code, entity, len(rows))
