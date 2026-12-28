"""Additive depth seed. Loaded by lake_demo.py, which passes its helpers, journal and workspace guards to main().

Run from the repository ROOT (local .vscode lives there):
  depth-plan    read only: validate all generators offline, show tables and row counts, show notebook and job state
  depth-seed    create notebook Gallery_Depth_V1 and run it once (writes NEW depth_v1_* Delta tables only)
  depth-status  poll that run
Optional trailing arguments select experience codes (default 01..15). A subset uses its own notebook and job marker.
Existing tables are never overwritten or removed. The submit writes a create-only journal marker first.

The section between the pure markers has no side effects and no Azure imports.
The notebook embeds it, so scripts and Fabric run the same validation.
"""
# --- pure begin ---
import math
import re

PREFIX = 'depth_v1_'
NAME = re.compile(r'[a-z][a-z0-9_]{0,59}', re.ASCII)
COLUMN = re.compile(r'([a-z][a-z0-9_]{0,59}) (long|double|string)', re.ASCII)
CODE = re.compile(r'(0[1-9]|1[0-9]|2[0-2])', re.ASCII)
DECISION_SCHEMA = ('ordinal long,period string,segment string,entity string,metric string,'
                   'unit string,baseline double,scenario double,evidence string,sourcekey string')
MAX_TABLES = 32
MAX_COLUMNS = 64
MAX_TABLE_ROWS = 5_000_000


def columns(label, schema):
    """Return [(name, type)] for simple Spark DDL. Only long, double and string are allowed."""
    if not isinstance(schema, str) or not schema:
        raise ValueError(f'{label}: schema must be a non-empty DDL string.')
    parts = schema.split(',')
    if len(parts) > MAX_COLUMNS:
        raise ValueError(f'{label}: more than {MAX_COLUMNS} columns.')
    result = []
    for part in parts:
        match = COLUMN.fullmatch(part)
        if not match:
            words = part.split()
            raise ValueError(f"{label}: column {words[0] if words else repr(part)!s} needs a lowercase "
                             f"name and one type of long, double or string, as 'name type' (got {part!r}).")
        if match[1] in [name for name, _ in result]:
            raise ValueError(f'{label}: duplicate column {match[1]}.')
        result.append((match[1], match[2]))
    return result


def prepare(code, tables):
    """Validate one experience's generated tables and return them under depth_v1_ names. Rows stay lazy."""
    if not isinstance(code, str) or not CODE.fullmatch(code):
        raise ValueError(f'Invalid code {code!r}. Use 01 to 20.')
    if not isinstance(tables, dict) or 'decision' not in tables:
        raise ValueError(f'{code}: the decision table is required.')
    if len(tables) < 3:
        raise ValueError(f'{code}: decision plus at least two linked tables are required.')
    if len(tables) > MAX_TABLES:
        raise ValueError(f'{code}: more than {MAX_TABLES} tables.')
    prepared = {}
    for name, value in tables.items():
        if not isinstance(name, str) or not NAME.fullmatch(name):
            raise ValueError(f'{code}: unsafe table name {name!r}. Use lowercase letters, digits and underscores.')
        if not isinstance(value, (tuple, list)) or len(value) != 2:
            raise ValueError(f'{code}.{name}: expected a (schema, rows) pair.')
        schema, rows = value
        columns(f'{code}.{name}', schema)
        if isinstance(rows, (str, bytes, dict)) or not hasattr(rows, '__iter__'):
            raise ValueError(f'{code}.{name}: rows must be an iterable of tuples.')
        if name == 'decision' and schema != DECISION_SCHEMA:
            raise ValueError(f'{code}.decision: schema must be exactly {DECISION_SCHEMA!r}.')
        prepared[PREFIX + name] = (schema, rows)
    return prepared


def checked_rows(label, schema, rows):
    """Yield rows after strict type checks: str for string, int for long, finite float for double, None anywhere."""
    kinds = [kind for _, kind in columns(label, schema)]
    for number, row in enumerate(rows, 1):
        if number > MAX_TABLE_ROWS:
            raise ValueError(f'{label}: more than {MAX_TABLE_ROWS} rows.')
        if not isinstance(row, tuple) or len(row) != len(kinds):
            raise ValueError(f'{label}: row {number} must be a tuple of {len(kinds)} values.')
        out = []
        for value, kind in zip(row, kinds):
            if value is not None:
                if kind == 'string' and not isinstance(value, str):
                    raise ValueError(f'{label}: row {number} has a non-string value {value!r}.')
                if kind == 'long' and (isinstance(value, bool) or not isinstance(value, int) or abs(value) >= 2 ** 63):
                    raise ValueError(f'{label}: row {number} has a non-long value {value!r}.')
                if kind == 'double' and (not isinstance(value, float) or not math.isfinite(value)):
                    raise ValueError(f'{label}: row {number} needs a finite float for a double column, got {value!r}.')
            out.append(value)
        yield tuple(out)
# --- pure end ---

import base64
import hashlib
import importlib.util
import json
import pathlib
import time
import uuid

GALLERY_CODES = [f'{i:02}' for i in range(1, 23)]
MAX_MODULE_BYTES = 1_000_000


def sources(root, codes):
    """Read only fabric/generators/depth_XX.py for the requested codes. Nothing remote."""
    found = {}
    for code in codes:
        if not CODE.fullmatch(code):
            raise ValueError(f'Invalid code {code!r}. Use 01 to 22.')
        path = pathlib.Path(root) / 'fabric' / 'generators' / f'depth_{code}.py'
        if not path.is_file() or path.stat().st_size > MAX_MODULE_BYTES:
            raise ValueError(f'Generator missing or too large: {path.name}.')
        found[code] = path.read_text(encoding='utf-8-sig')
    return found


def generate(code, source):
    """Run one standalone generator in its own globals, as the notebook does."""
    scope = {'__name__': f'depth_{code}'}
    exec(compile(source, f'depth_{code}.py', 'exec'), scope)
    return prepare(code, scope['generate']())


def pure_section(root):
    text = (pathlib.Path(root) / 'scripts' / 'depth_seed.py').read_text(encoding='utf-8')
    return text.split('# --- pure begin ---\n')[1].split('# --- pure end ---')[0]


def notebook_source(root, workspace, lakes, codes, modules):
    body = (pathlib.Path(root) / 'fabric' / 'generators' / 'seed_depth.py').read_text(encoding='utf-8')
    source = (f'workspace = {workspace!r}\nlakes = {lakes!r}\ncodes = {list(codes)!r}\nmodules = {modules!r}\n'
              + pure_section(root) + '\n' + body)
    compile(source, 'seed_depth', 'exec')
    return source if source.endswith('\n') else source + '\n'


def main(env):
    """Entry for depth-plan, depth-seed and depth-status. env is lake_demo's globals."""
    action, root, journal, base = env['action'], env['root'], env['journal'], env['base']
    read, post, request, named, part = env['read'], env['post'], env['request'], env['named'], env['part']
    wid, lakes, folders, provision = env['wid'], env['lakes'], env['folders'], env['provision']
    codes = env['depth_codes']
    full = codes == GALLERY_CODES
    tag = '' if full else '_' + '_'.join(codes)
    name, marker = 'Gallery_Depth_V1' + tag, journal / ('depth' + tag + '.job')
    modules = sources(root, codes)
    if action == 'depth-plan':
        total = 0
        for code in codes:
            for table, (schema, rows) in generate(code, modules[code]).items():
                count = sum(1 for _ in checked_rows(f'{code}.{table}', schema, rows))
                if table == PREFIX + 'decision' and not 6 <= count <= 500:
                    raise ValueError(f'{code}.decision: {count} rows. Use 6 to 500.')
                total += count
                print(code, table, count, 'rows', len(columns(table, schema)), 'columns', flush=True)
        print('Plan covers', len(codes), 'experiences;', total, 'rows;', 'notebook', name,
              'exists' if named([i for i in env['inventory'] if i['type'] == 'Notebook'], name) else 'not created',
              '; job marker', 'present' if marker.exists() else 'absent')
        return
    submit = action == 'depth-seed'
    source = notebook_source(root, wid, lakes, codes, modules)
    binding = dict(default_lakehouse=lakes['02'], default_lakehouse_workspace_id=wid,
                   default_lakehouse_name='F02_Facts', known_lakehouses=[dict(id=v) for v in lakes.values()])
    meta = dict(language_info=dict(name='python'), kernelspec=dict(name='synapse_pyspark',
                display_name='Synapse PySpark', language='Python'), dependencies=dict(lakehouse=binding))
    cell = dict(id='seed', cell_type='code', metadata={}, outputs=[], execution_count=None,
                source=source.splitlines(True))
    definition = dict(format='ipynb', parts=[part('notebook-content.ipynb', dict(
        nbformat=4, nbformat_minor=5, metadata=meta, cells=[cell]))])
    nid = provision(name, 'Notebook', None, submit, type='Notebook', definition=definition)
    jobs = base + '/items/' + nid + '/jobs/instances'
    if submit:
        actual = post(base + '/notebooks/' + nid + '/getDefinition?format=ipynb', {})['definition']

        def decode(value):
            file, = [p for p in value['parts'] if p['path'].endswith('.ipynb')]
            return json.loads(base64.b64decode(file['payload']))
        saved_nb = decode(actual)
        if (len(saved_nb['cells']) != 1 or ''.join(saved_nb['cells'][0]['source']).strip() != source.strip()
                or read(jobs)['value']):
            raise ValueError('Notebook or prior jobs differ. Do not submit.')
        print('Submitting', name, 'sha256', hashlib.sha256(source.encode()).hexdigest()[:16], flush=True)
        with marker.open('x') as f:
            response = request(jobs + '?jobType=RunNotebook', {})
            f.write(str(uuid.UUID(response.headers['Location'].split('?')[0].rstrip('/').split('/')[-1])))
    if not marker.exists() or not marker.read_text().strip():
        raise ValueError('No job id journalled for ' + name + '. Check the job list in Fabric before any retry.')
    for _ in range(90):
        run = read(jobs + '/' + str(uuid.UUID(marker.read_text())))
        if run['status'] == 'Completed':
            print(name, 'completed')
            return
        if run['status'] not in ('NotStarted', 'InProgress', 'Running'):
            print(run['status'], (run.get('failureReason') or {}).get('errorCode'))
            raise SystemExit(1)
        time.sleep(10)
    raise SystemExit(name + ' pending. Use depth-status only.')
