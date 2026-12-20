"""Emitter notebook body. The authoring script supplies settings, runId (notebook parameter) and signals_model.

Ingests one bounded run for one domain into its own Eventhouse, then after each wave writes a bounded
JSON projection of SignalLatest to the matching Facts lakehouse. The Kusto token stays in memory.
"""
import json
import time
import urllib.error
import urllib.request

WAVES, INTERVAL = 10, 20
KEYS = ('EntityId', 'Metric', 'Value', 'Unit', 'Quality', 'LastSeen', 'Events', 'SilentSec', 'State')
MAX_JSON = 262144

context = notebookutils.runtime.context
if context['currentWorkspaceId'] != settings['workspace']:
    raise ValueError('This emitter belongs to a different gallery. Check the notebook binding.')
run_id = runId  # noqa: F821  Notebook parameter supplied by the server.
age = (datetime.datetime.now(datetime.timezone.utc) - start_of(run_id)).total_seconds()
if not -5 <= age <= 600:
    raise ValueError('runId must name a minute within the last 10 minutes, UTC. Pass a fresh runId.')
domain = settings['domain']
rows, facts = build(run_id, WAVES, INTERVAL, domain)
token = notebookutils.credentials.getToken('kusto')  # In memory only. Never print or store.


def kusto(kind, csl):
    request = urllib.request.Request(
        f"{settings['uri']}/v1/rest/{kind}", json.dumps(dict(db=settings['db'], csl=csl)).encode(),
        {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            result = json.loads(response.read(2000000))
    except urllib.error.HTTPError as error:
        raise RuntimeError(f'Kusto {kind} failed with HTTP {error.code}. Check emitter access.') from None
    primary = result['Tables'][0]
    names = [c['ColumnName'] for c in primary['Columns']]
    return [dict(zip(names, row)) for row in primary['Rows']]


def put(number, text):
    path = (f"abfss://{settings['workspace']}@onelake.dfs.fabric.microsoft.com/{settings['lake']}"
            f"/Files/gallery-signals/{run_id}/{number}.json")
    if notebookutils.fs.exists(path):  # Write once: an identical rerun is accepted, a different one is not.
        if notebookutils.fs.head(path, MAX_JSON + 1) != text:
            raise ValueError(f'{path} exists with different content. Not overwritten.')
        return
    notebookutils.fs.mkdirs(path.rsplit('/', 1)[0])
    if not notebookutils.fs.put(path, text, False):
        raise RuntimeError('OneLake projection could not be saved. Check emitter access.')


count = f'Signals | where RunId == "{run_id}" | count'
if kusto('query', count)[0]['Count'] != 0:
    raise ValueError(f'Run {run_id} already has rows. Use a new runId; nothing written.')
done = 0
for number, group in enumerate(waves_of(rows, facts), 1):
    started = time.monotonic()
    body = '\n'.join(csv_line(r) for r in group)
    kusto('mgmt', f".ingest inline into table Signals with (format='csv') <|\n{body}")
    done += len(group)
    for _ in range(12):
        if kusto('query', count)[0]['Count'] == done:
            break
        time.sleep(3)
    else:
        raise TimeoutError(f'Wave {number}: expected {done} rows in Kusto. Not projected.')
    latest = kusto('query', f'SignalLatest("{run_id}", "{domain}", 60, {INTERVAL * 3})')
    text = json.dumps(dict(runId=run_id, domain=domain, wave=number,
                           rows=[{k: r[k] for k in KEYS} for r in latest]), separators=(',', ':'))
    if not latest or len(latest) > 200 or len(text.encode()) > MAX_JSON:
        raise ValueError(f'Wave {number}: projection empty or over its bound.')
    put(number, text)
    print('wave', number, 'rows', len(group), 'projected', len(latest), flush=True)
    if number < WAVES:
        time.sleep(max(0, INTERVAL - (time.monotonic() - started)))
print('done', run_id, domain, facts['rows'])
