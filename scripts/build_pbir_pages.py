"""Deterministic 3-page PBIR builder for reports 01..20 (D79 / v1.4.0).

Expands each experience's Power BI report from 1 page (Executive Overview) to
3 pages while keeping Page 1, activePageName, theme palette, schema versions,
and portable relative datasetReference bindings intact:
  - Page 1: Existing Executive Overview (101 visuals across 01..20)
  - Page 2: Decision & Scenario Variance (5 visuals x 20 = 100 visuals)
  - Page 3: Historical & Domain Audit (5 visuals x 20 = 100 visuals)
Total: 60 pages, 301 visuals across 20 PBIP/PBIR reports.
"""
from __future__ import annotations

import base64
import hashlib
import importlib.util
import json
import pathlib
import shutil
import sys
import uuid

VISUAL_SCHEMA = (
    'https://developer.microsoft.com/json-schemas/fabric/item/report/'
    'definition/visualContainer/2.9.0/schema.json'
)
PAGE_SCHEMA = (
    'https://developer.microsoft.com/json-schemas/fabric/item/report/'
    'definition/page/2.1.0/schema.json'
)
PAGES_SCHEMA = (
    'https://developer.microsoft.com/json-schemas/fabric/item/report/'
    'definition/pagesMetadata/1.1.0/schema.json'
)

AGG_NAMES = {0: 'Sum', 1: 'Avg'}
RECTS = {
    'title': (32, 32, 1232, 144),
    'slicer': (1288, 48, 600, 104),
    'left': (32, 200, 760, 496),
    'right': (816, 200, 1072, 496),
    'bottom': (32, 720, 1856, 328),
}


def read_json(path: pathlib.Path) -> dict:
    return json.loads(path.read_text(encoding='utf8'))


def save_json(path: pathlib.Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


def lit(value) -> str:
    if isinstance(value, bool):
        return str(value).lower()
    if isinstance(value, int):
        return f'{value}D'
    return "'" + str(value).replace("'", "''") + "'"


def expr(value) -> dict:
    return {'expr': {'Literal': {'Value': lit(value)}}}


def color(hex_value: str) -> dict:
    return {'solid': {'color': expr(hex_value)}}


def obj(**props) -> list[dict]:
    return [{'properties': props}]


def hid(seed: str) -> str:
    return hashlib.sha256(seed.encode('utf8')).hexdigest()[:20]


def text_run(text: str, size: int, hex_color: str, bold: bool = False) -> dict:
    return {
        'value': text,
        'textStyle': {
            'fontFamily': 'Segoe UI Semibold' if bold else 'Segoe UI',
            'fontSize': f'{size}pt',
            'color': hex_color,
        },
    }


def col_expr(entity: str, prop: str, alias: bool = False) -> dict:
    source = {'Source': 's'} if alias else {'Entity': entity}
    return {'Column': {'Expression': {'SourceRef': source}, 'Property': prop}}


def measure_expr(entity: str, prop: str) -> dict:
    return {'Measure': {'Expression': {'SourceRef': {'Entity': entity}}, 'Property': prop}}


def agg_expr(entity: str, prop: str, func: int) -> dict:
    return {'Aggregation': {'Expression': col_expr(entity, prop), 'Function': func}}


def make_proj(spec: tuple) -> dict:
    kind = spec[0]
    if kind == 'col':
        _, entity, prop = spec
        return {
            'field': col_expr(entity, prop),
            'queryRef': f'{entity}.{prop}',
            'nativeQueryRef': prop,
        }
    if kind == 'measure':
        _, entity, prop = spec
        return {
            'field': measure_expr(entity, prop),
            'queryRef': f'{entity}.{prop}',
            'nativeQueryRef': prop,
        }
    if kind == 'agg':
        _, entity, prop, func, label = spec
        prefix = AGG_NAMES[func]
        return {
            'field': agg_expr(entity, prop, func),
            'queryRef': f'{prefix}({entity}.{prop})',
            'nativeQueryRef': label,
        }
    raise ValueError(f'Unknown field spec: {spec!r}')


def spec_field(spec: tuple) -> dict:
    kind = spec[0]
    if kind == 'col':
        return col_expr(spec[1], spec[2])
    if kind == 'measure':
        return measure_expr(spec[1], spec[2])
    if kind == 'agg':
        return agg_expr(spec[1], spec[2], spec[3])
    raise ValueError(f'Unknown field spec: {spec!r}')


def spec_ref(spec: tuple) -> str:
    kind = spec[0]
    if kind in ('col', 'measure'):
        return f'{spec[1]}.{spec[2]}'
    if kind == 'agg':
        return f'{AGG_NAMES[spec[3]]}({spec[1]}.{spec[2]})'
    raise ValueError(f'Unknown field spec: {spec!r}')


def in_filter(entity: str, prop: str, value) -> dict:
    return {
        'Version': 2,
        'From': [{'Name': 's', 'Entity': entity, 'Type': 0}],
        'Where': [
            {
                'Condition': {
                    'In': {
                        'Expressions': [col_expr(entity, prop, alias=True)],
                        'Values': [[{'Literal': {'Value': lit(value)}}]],
                    }
                }
            }
        ],
    }


def extract_palette(page1_dir: pathlib.Path) -> dict:
    pjson = read_json(page1_dir / 'page.json')
    bg = (
        pjson['objects']['background'][0]['properties']['color']['solid']['color']['expr']['Literal']['Value']
        .strip("'")
    )
    surface = '#FFFFFF'
    ink = '#152C40'
    accent = '#174F72'
    secondary = None
    for vf in sorted((page1_dir / 'visuals').glob('*/visual.json')):
        v = read_json(vf)['visual']
        vt = v['visualType']
        if vt == 'textbox':
            paragraphs = v['objects']['general'][0]['properties']['paragraphs']
            accent = paragraphs[0]['textRuns'][0]['textStyle']['color']
            ink = paragraphs[1]['textRuns'][0]['textStyle']['color']
        elif vt == 'tableEx':
            surface = (
                v['visualContainerObjects']['background'][0]['properties']['color']['solid']['color']['expr'][
                    'Literal'
                ]['Value']
                .strip("'")
            )
        elif vt == 'lineChart':
            dps = v['objects'].get('dataPoint', [])
            if len(dps) >= 2 and 'fill' in dps[1].get('properties', {}):
                secondary = (
                    dps[1]['properties']['fill']['solid']['color']['expr']['Literal']['Value'].strip("'")
                )
    return {
        'bg': bg,
        'surface': surface,
        'ink': ink,
        'accent': accent,
        'secondary': secondary or ink,
    }


def load_primary_metric(gen_dir: pathlib.Path, code: str) -> str:
    spec = importlib.util.spec_from_file_location(f'depth_{code}', gen_dir / f'depth_{code}.py')
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    rows = list(mod.generate()['decision'][1])
    return str(rows[0][4])


def load_history_measures(code: str, gallery_v1: pathlib.Path | None) -> list[str]:
    known = {
        '03': ['History Stoppage', 'History Target'],
        '04': ['History OEE', 'History Target'],
        '05': ['History ETA error', 'History Target'],
        '06': ['History Exposure', 'History Target'],
        '07': ['History Accuracy', 'History Target'],
        '08': ['History Ready share', 'History Target'],
        '09': ['History Vacant energy', 'History Target'],
        '10': ['History Usable occupancy', 'History Target'],
        '11': ['History Net units', 'History Target'],
        '12': ['History Contribution', 'History Target'],
        '13': ['History Open conflicts', 'History Target'],
        '14': ['History Seal cover', 'History Target'],
        '15': ['History Good units', 'History Target'],
        '16': ['History Peak loading', 'History Target'],
        '17': ['History Excursion time', 'History Target'],
        '18': ['History Tail latency', 'History Target'],
        '19': ['History Ceded loss', 'History Target'],
        '20': ['History CTOT delay', 'History Target'],
        '21': ['History Realised margin', 'History Target'],
        '22': ['History Carbon intensity', 'History Target'],
    }
    if gallery_v1 and (gallery_v1 / f'{code}.depth-before.json').exists():
        raw = read_json(gallery_v1 / f'{code}.depth-before.json')
        part = next(p for p in raw['definition']['parts'] if p['path'] == 'model.bim')
        bim = json.loads(base64.b64decode(part['payload']))['model']
        for tbl in bim['tables']:
            if tbl['name'] == 'History':
                return [m['name'] for m in tbl.get('measures', [])]
    return known.get(code, [])


def make_visual(
    code: str,
    page_tag: str,
    slot: str,
    z_index: int,
    kind: str,
    pal: dict,
    *,
    eyebrow: str = '',
    heading: str = '',
    subnote: str = '',
    title: str = '',
    alt_text: str = '',
    roles: dict[str, list[tuple]] | None = None,
    series_colors: list[str] | None = None,
    single_select: bool = False,
    default_value=None,
    sort_spec: tuple | None = None,
    sort_dir: str = 'Descending',
    filters: list[tuple[str, str, object]] | None = None,
) -> dict:
    x, y, w, h = RECTS[slot]
    vname = hid(f'{code}:{page_tag}:{slot}')
    bg_hex = pal['bg'] if kind == 'textbox' else pal['surface']
    container: dict = {'background': obj(show=expr(True), color=color(bg_hex), transparency=expr(0))}
    objects: dict = {}
    body: dict = {'visualType': kind, 'objects': objects, 'visualContainerObjects': container}
    out: dict = {
        '$schema': VISUAL_SCHEMA,
        'name': vname,
        'position': {'x': x, 'y': y, 'width': w, 'height': h, 'z': z_index * 1000, 'tabOrder': z_index * 1000},
        'visual': body,
    }
    if kind == 'textbox':
        objects['general'] = obj(
            paragraphs=[
                {'textRuns': [text_run(eyebrow, 14, pal['accent'], True)]},
                {'textRuns': [text_run(heading, 28, pal['ink'], True)]},
                {'textRuns': [text_run(subnote, 14, pal['ink'], False)]},
            ]
        )
        return out

    assert roles is not None
    query_state = {role: {'projections': [make_proj(s) for s in specs]} for role, specs in roles.items()}
    query: dict = {'queryState': query_state}
    body['query'] = query

    if kind == 'slicer':
        objects['data'] = obj(mode=expr('Dropdown'))
        objects['selection'] = obj(strictSingleSelect=expr(single_select))
        if single_select and default_value is not None:
            col_spec = roles['Values'][0]
            objects['general'] = obj(filter={'filter': in_filter(col_spec[1], col_spec[2], default_value)})
        return out

    container['title'] = obj(
        show=expr(True),
        text=expr(title),
        fontSize=expr(16),
        fontColor=color(pal['ink']),
        fontFamily=expr('Segoe UI Semibold'),
    )
    container['general'] = obj(altText=expr(alt_text or f'{title}. {subnote}'))

    if kind == 'tableEx':
        objects['total'] = obj(totals=expr(False))
        objects['columnHeaders'] = obj(
            autoSizeColumnWidth=expr(True),
            columnAdjustment=expr('growToFit'),
            fontSize=expr(14),
            fontColor=color(pal['surface']),
            backColor=color(pal['accent']),
        )
        objects['values'] = obj(
            fontSize=expr(14),
            fontColorPrimary=color(pal['ink']),
            fontColorSecondary=color(pal['ink']),
            backColorPrimary=color(pal['surface']),
            backColorSecondary=color(pal['bg']),
        )
    else:
        for axis in ('categoryAxis', 'valueAxis'):
            objects[axis] = obj(fontSize=expr(16), labelColor=color(pal['ink']), showAxisTitle=expr(False))
        ys = roles['Y']
        colors = series_colors or [pal['accent'], pal['secondary']]
        if len(ys) == 1:
            objects['dataPoint'] = obj(defaultColor=color(colors[0]))
        else:
            objects['dataPoint'] = [
                {'properties': {'fill': color(c)}, 'selector': {'metadata': spec_ref(s)}}
                for s, c in zip(ys, colors)
            ]
            objects['legend'] = obj(show=expr(True), fontSize=expr(14), labelColor=color(pal['ink']))
            if kind == 'lineChart':
                objects['lineStyles'] = [
                    {
                        'properties': {'lineStyle': expr(style), 'strokeWidth': expr(3)},
                        'selector': {'metadata': spec_ref(s)},
                    }
                    for s, style in zip(ys, ('solid', 'dashed'))
                ]

    if sort_spec is not None:
        query['sortDefinition'] = {
            'sort': [{'field': spec_field(sort_spec), 'direction': sort_dir}],
        }

    if filters:
        out['filterConfig'] = {
            'filters': [
                {
                    'name': hid(f'{code}:{page_tag}:{slot}:f:{ent}.{prp}'),
                    'field': col_expr(ent, prp),
                    'type': 'Categorical',
                    'filter': in_filter(ent, prp, fval),
                }
                for ent, prp, fval in filters
            ]
        }
    return out


def page_interactions(code: str, page_tag: str) -> list[dict]:
    slots = ['slicer', 'left', 'right', 'bottom']
    names = {s: hid(f'{code}:{page_tag}:{s}') for s in slots}
    interactions = []
    for a in slots:
        for b in slots:
            if a == b:
                continue
            # Slicer filters data visuals except 01 page_audit right (multi-month trend keeps all closed months).
            if a != 'slicer' or (code == '01' and page_tag == 'page_audit' and b == 'right'):
                interactions.append({'source': names[a], 'target': names[b], 'type': 'NoFilter'})
    return interactions


def write_page(
    pages_root: pathlib.Path,
    code: str,
    page_tag: str,
    display_name: str,
    pal: dict,
    visuals: list[dict],
) -> str:
    pid = hid(f'{code}:{page_tag}')
    pdir = pages_root / pid
    if pdir.exists():
        shutil.rmtree(pdir)
    pdir.mkdir(parents=True, exist_ok=True)
    meta = {
        '$schema': PAGE_SCHEMA,
        'name': pid,
        'displayName': display_name,
        'displayOption': 'FitToPage',
        'height': 1080,
        'width': 1920,
        'objects': {'background': obj(color=color(pal['bg']), transparency=expr(0))},
        'visualInteractions': page_interactions(code, page_tag),
    }
    save_json(pdir / 'page.json', meta)
    for vis in visuals:
        save_json(pdir / 'visuals' / vis['name'] / 'visual.json', vis)
    return pid


def build_page2(code: str, report_title: str, pal: dict, primary_metric: str) -> tuple[str, list[dict]]:
    note = (
        'Single-metric guardrail: select one Decision metric so units never mix; '
        'blank Scenario values indicate unknown outcomes.'
    )
    base_agg = ('agg', 'Decision', 'Baseline', 1, 'Baseline')
    scen_agg = ('agg', 'Decision', 'Scenario', 1, 'Scenario')
    ent_col = ('col', 'Decision', 'Entity')
    seg_col = ('col', 'Decision', 'Segment')
    visuals = [
        make_visual(
            code,
            'page_decision',
            'title',
            0,
            'textbox',
            pal,
            eyebrow=f'{report_title.upper()}   /   DECISION & SCENARIO',
            heading='Decision & Scenario Variance',
            subnote=note,
        ),
        make_visual(
            code,
            'page_decision',
            'slicer',
            1,
            'slicer',
            pal,
            roles={'Values': [('col', 'Decision', 'Metric')]},
            single_select=True,
            default_value=primary_metric,
        ),
        make_visual(
            code,
            'page_decision',
            'left',
            2,
            'clusteredBarChart',
            pal,
            title='Scenario vs Baseline by Entity',
            subnote=note,
            roles={'Category': [ent_col], 'Y': [base_agg, scen_agg]},
            series_colors=[pal['secondary'], pal['accent']],
            sort_spec=scen_agg,
            sort_dir='Descending',
        ),
        make_visual(
            code,
            'page_decision',
            'right',
            3,
            'clusteredColumnChart',
            pal,
            title='Baseline vs Scenario by Segment',
            subnote=note,
            roles={'Category': [seg_col], 'Y': [base_agg, scen_agg]},
            series_colors=[pal['secondary'], pal['accent']],
            sort_spec=scen_agg,
            sort_dir='Descending',
        ),
        make_visual(
            code,
            'page_decision',
            'bottom',
            4,
            'tableEx',
            pal,
            title='Decision Workbench Evidence',
            subnote=note,
            roles={
                'Values': [
                    ('col', 'Decision', 'Period'),
                    ('col', 'Decision', 'Segment'),
                    ('col', 'Decision', 'Entity'),
                    ('col', 'Decision', 'Metric'),
                    ('col', 'Decision', 'Baseline'),
                    ('col', 'Decision', 'Scenario'),
                    ('col', 'Decision', 'Unit'),
                    ('col', 'Decision', 'Evidence'),
                ]
            },
            sort_spec=('col', 'Decision', 'Period'),
            sort_dir='Descending',
        ),
    ]
    return 'Decision & Scenario', visuals


def build_page3(code: str, report_title: str, pal: dict, hist_measures: list[str]) -> tuple[str, list[dict]]:
    if code == '01':
        note = 'Closed-period fee yield and processed volume across channels and regions. Synthetic close data.'
        yield_m = ('measure', 'PaymentSlot', 'Yield bp')
        plan_yield_m = ('measure', 'PaymentSlot', 'Plan yield bp')
        fees_m = ('measure', 'LedgerSlot', 'Net fees cents')
        plan_fees_m = ('measure', 'LedgerSlot', 'Plan net fees cents')
        proc_m = ('measure', 'PaymentSlot', 'Processed cents')
        closed_filter = [('Period', 'closed', True)]
        return 'Channel Yield Audit', [
            make_visual(
                code,
                'page_audit',
                'title',
                0,
                'textbox',
                pal,
                eyebrow=f'{report_title.upper()}   /   FEE YIELD & AUDIT',
                heading='Channel Yield Audit',
                subnote=note,
            ),
            make_visual(
                code,
                'page_audit',
                'slicer',
                1,
                'slicer',
                pal,
                roles={'Values': [('col', 'Period', 'month')]},
                single_select=True,
                default_value='2026-11',
                filters=closed_filter,
            ),
            make_visual(
                code,
                'page_audit',
                'left',
                2,
                'clusteredBarChart',
                pal,
                title='Yield vs Plan by Channel (bp)',
                subnote=note,
                roles={'Category': [('col', 'Unit', 'channel')], 'Y': [yield_m, plan_yield_m]},
                series_colors=[pal['accent'], pal['secondary']],
                sort_spec=yield_m,
                sort_dir='Descending',
                filters=closed_filter,
            ),
            make_visual(
                code,
                'page_audit',
                'right',
                3,
                'lineChart',
                pal,
                title='Net Fees vs Plan by Closed Month',
                subnote=note,
                roles={'Category': [('col', 'Period', 'month')], 'Y': [fees_m, plan_fees_m]},
                series_colors=[pal['accent'], pal['secondary']],
                sort_spec=('col', 'Period', 'month'),
                sort_dir='Ascending',
                filters=closed_filter,
            ),
            make_visual(
                code,
                'page_audit',
                'bottom',
                4,
                'tableEx',
                pal,
                title='Regional & Channel Fee Yield Evidence',
                subnote=note,
                roles={
                    'Values': [
                        ('col', 'Unit', 'region'),
                        ('col', 'Unit', 'channel'),
                        ('col', 'Period', 'month'),
                        proc_m,
                        yield_m,
                        plan_yield_m,
                    ]
                },
                sort_spec=yield_m,
                sort_dir='Descending',
                filters=closed_filter,
            ),
        ]

    if code == '02':
        note = 'Department closing FTE, hiring/transfer mobility, and suppressed-band safe payroll cost breakdown.'
        fte_m = ('measure', 'Workforce', 'Closing FTE')
        base_agg = ('agg', 'Workforce', 'Base', 0, 'Base')
        ot_agg = ('agg', 'Workforce', 'Overtime', 0, 'Overtime')
        return 'Cost & Mobility Audit', [
            make_visual(
                code,
                'page_audit',
                'title',
                0,
                'textbox',
                pal,
                eyebrow=f'{report_title.upper()}   /   COST & MOBILITY',
                heading='Cost & Mobility Audit',
                subnote=note,
            ),
            make_visual(
                code,
                'page_audit',
                'slicer',
                1,
                'slicer',
                pal,
                roles={'Values': [('col', 'Workforce', 'month')]},
                single_select=True,
                default_value='2025-06',
            ),
            make_visual(
                code,
                'page_audit',
                'left',
                2,
                'barChart',
                pal,
                title='Closing FTE by Scope',
                subnote=note,
                roles={'Category': [('col', 'Workforce', 'label')], 'Y': [fte_m]},
                series_colors=[pal['accent']],
                sort_spec=fte_m,
                sort_dir='Descending',
            ),
            make_visual(
                code,
                'page_audit',
                'right',
                3,
                'clusteredColumnChart',
                pal,
                title='Base Pay vs Overtime by Scope',
                subnote=note,
                roles={'Category': [('col', 'Workforce', 'label')], 'Y': [base_agg, ot_agg]},
                series_colors=[pal['accent'], pal['secondary']],
                sort_spec=ot_agg,
                sort_dir='Descending',
            ),
            make_visual(
                code,
                'page_audit',
                'bottom',
                4,
                'tableEx',
                pal,
                title='Workforce Mobility & Payroll Ledger',
                subnote=note,
                roles={
                    'Values': [
                        ('col', 'Workforce', 'month'),
                        ('col', 'Workforce', 'label'),
                        ('col', 'Workforce', 'path'),
                        ('col', 'Workforce', 'Hire'),
                        ('col', 'Workforce', 'Exit'),
                        ('col', 'Workforce', 'In'),
                        ('col', 'Workforce', 'Out'),
                        ('col', 'Workforce', 'Base'),
                        ('col', 'Workforce', 'Overtime'),
                        ('col', 'Workforce', 'Cost'),
                    ]
                },
                sort_spec=('col', 'Workforce', 'Close'),
                sort_dir='Descending',
            ),
        ]

    hist_actual, hist_target = hist_measures[0], hist_measures[1]
    short_metric = hist_actual.replace('History ', '')
    note = f'Multi-period {short_metric} category breakdown compared against target across operating cuts.'
    act_m = ('measure', 'History', hist_actual)
    tgt_m = ('measure', 'History', hist_target)
    return 'Historical Audit', [
        make_visual(
            code,
            'page_audit',
            'title',
            0,
            'textbox',
            pal,
            eyebrow=f'{report_title.upper()}   /   HISTORICAL AUDIT',
            heading='Historical & Category Audit',
            subnote=note,
        ),
        make_visual(
            code,
            'page_audit',
            'slicer',
            1,
            'slicer',
            pal,
            roles={'Values': [('col', 'DimCategory', 'Category')]},
            single_select=False,
        ),
        make_visual(
            code,
            'page_audit',
            'left',
            2,
            'clusteredBarChart',
            pal,
            title=f'{short_metric} vs Target by Category',
            subnote=note,
            roles={'Category': [('col', 'DimCategory', 'Category')], 'Y': [act_m, tgt_m]},
            series_colors=[pal['accent'], pal['secondary']],
            sort_spec=act_m,
            sort_dir='Descending',
        ),
        make_visual(
            code,
            'page_audit',
            'right',
            3,
            'clusteredColumnChart',
            pal,
            title=f'{short_metric} vs Target by Period',
            subnote=note,
            roles={'Category': [('col', 'DimPeriod', 'Period')], 'Y': [act_m, tgt_m]},
            series_colors=[pal['accent'], pal['secondary']],
            sort_spec=('col', 'DimPeriod', 'Period'),
            sort_dir='Ascending',
        ),
        make_visual(
            code,
            'page_audit',
            'bottom',
            4,
            'tableEx',
            pal,
            title='Category & Period History Evidence',
            subnote=note,
            roles={
                'Values': [
                    ('col', 'DimPeriod', 'Period'),
                    ('col', 'DimCategory', 'Category'),
                    act_m,
                    tgt_m,
                ]
            },
            sort_spec=('col', 'DimPeriod', 'Period'),
            sort_dir='Ascending',
        ),
    ]


def ensure_new_base_reports(target_reports: pathlib.Path) -> None:
    specs = {
        '21': {
            'title': '21 Retail Omni-Channel Markdown & Inventory Twin',
            'pal': {'bg': '#FAF3EE', 'surface': '#FFFFFF', 'ink': '#2E1D18', 'accent': '#92371D', 'secondary': '#0F5E66'},
            'subnote': 'Compare chain markdown ladders against inter-store reallocation above BOPIS ringfences; STR-04 stays Unknown.',
            'slicer': (('col', 'Allocations', 'Move'), 'Reallocate 140u'),
            'left': (
                'clusteredColumnChart',
                'Realised Net Margin EUR by Store',
                {'Category': [('col', 'Allocations', 'Store')], 'Y': [('measure', 'Allocations', 'Realised Net Margin EUR')]},
                ('measure', 'Allocations', 'Realised Net Margin EUR'),
            ),
            'right': (
                'lineChart',
                'Monthly Realised Margin vs Floor (bp)',
                {
                    'Category': [('col', 'DimPeriod', 'Period')],
                    'Y': [
                        ('measure', 'History', 'History Realised margin'),
                        ('measure', 'History', 'History Target'),
                    ],
                },
                ('col', 'DimPeriod', 'Period'),
            ),
            'bottom': (
                'Store Allocation & BOPIS Ringfence Ledger',
                [
                    ('col', 'Allocations', 'Move'),
                    ('col', 'Allocations', 'Store'),
                    ('col', 'Allocations', 'Style'),
                    ('col', 'Allocations', 'OnHand'),
                    ('col', 'Allocations', 'Ringfence'),
                    ('col', 'Allocations', 'ExportableUnits'),
                    ('measure', 'Allocations', 'Realised Net Margin EUR'),
                    ('col', 'Allocations', 'AuditState'),
                ],
                ('col', 'Allocations', 'Store'),
            ),
        },
        '22': {
            'title': '22 AI FinOps, GPU Quota & Carbon Twin',
            'pal': {'bg': '#EDF6F4', 'surface': '#FFFFFF', 'ink': '#0F2926', 'accent': '#0A6355', 'secondary': '#2A4B9B'},
            'subnote': 'Separate HBM3e KV-cache memory roofs from compute load and shift batch spillover to low-carbon PTUs; POD-SE04 stays Unknown.',
            'slicer': (('col', 'Clusters', 'Policy'), 'Shift SE-Central'),
            'left': (
                'clusteredColumnChart',
                'Hourly Spillover EUR by GPU Pod',
                {'Category': [('col', 'Clusters', 'Pod')], 'Y': [('measure', 'Clusters', 'Hourly Spillover EUR')]},
                ('measure', 'Clusters', 'Hourly Spillover EUR'),
            ),
            'right': (
                'lineChart',
                'Monthly Carbon Intensity vs Ceiling (gCO2/MTok)',
                {
                    'Category': [('col', 'DimPeriod', 'Period')],
                    'Y': [
                        ('measure', 'History', 'History Carbon intensity'),
                        ('measure', 'History', 'History Target'),
                    ],
                },
                ('col', 'DimPeriod', 'Period'),
            ),
            'bottom': (
                'GPU Pod KV-Cache, Power & Spillover Ledger',
                [
                    ('col', 'Clusters', 'Policy'),
                    ('col', 'Clusters', 'Region'),
                    ('col', 'Clusters', 'Pod'),
                    ('col', 'Clusters', 'Workload'),
                    ('col', 'Clusters', 'ActiveTokK'),
                    ('col', 'Clusters', 'KvCachePct'),
                    ('col', 'Clusters', 'PowerKW'),
                    ('measure', 'Clusters', 'Hourly Spillover EUR'),
                    ('col', 'Clusters', 'Status'),
                ],
                ('col', 'Clusters', 'Pod'),
            ),
        },
    }
    for code, spec in specs.items():
        code_dir = target_reports / code
        title = spec['title']
        report_dir = code_dir / f'{title}.Report'
        pbip_path = code_dir / f'{title}.pbip'
        if (report_dir / 'definition' / 'pages' / 'pages.json').exists():
            continue
        code_dir.mkdir(parents=True, exist_ok=True)
        save_json(
            pbip_path,
            {
                '$schema': 'https://developer.microsoft.com/json-schemas/fabric/pbip/pbipProperties/1.0.0/schema.json',
                'version': '1.0',
                'artifacts': [{'report': {'path': f'{title}.Report'}}],
                'settings': {'enableAutoRecovery': True},
            },
        )
        logical_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f'https://github.com/vespassassina/FabricAppsDemos/reports/{code}'))
        save_json(
            report_dir / '.platform',
            {
                '$schema': 'https://developer.microsoft.com/json-schemas/fabric/gitIntegration/platformProperties/2.0.0/schema.json',
                'metadata': {'type': 'Report', 'displayName': title},
                'config': {'version': '2.0', 'logicalId': logical_id},
            },
        )
        save_json(
            report_dir / 'definition.pbir',
            {
                '$schema': 'https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json',
                'version': '4.0',
                'datasetReference': {'byPath': {'path': f'../{code} Measures Direct Lake.SemanticModel'}},
            },
        )
        save_json(
            report_dir / 'definition' / 'version.json',
            {
                '$schema': 'https://developer.microsoft.com/json-schemas/fabric/item/report/definition/versionMetadata/1.0.0/schema.json',
                'version': '2.0.0',
            },
        )
        save_json(
            report_dir / 'definition' / 'report.json',
            {
                '$schema': 'https://developer.microsoft.com/json-schemas/fabric/item/report/definition/report/3.3.0/schema.json',
                'themeCollection': {},
                'settings': {
                    'useStylableVisualContainerHeader': True,
                    'exportDataMode': 'AllowSummarized',
                    'defaultDrillFilterOtherVisuals': True,
                    'allowChangeFilterTypes': True,
                    'useEnhancedTooltips': True,
                    'useDefaultAggregateDisplayName': True,
                },
            },
        )
        pal = spec['pal']
        subnote = spec['subnote']
        slicer_col, slicer_default = spec['slicer']
        left_kind, left_title, left_roles, left_sort = spec['left']
        right_kind, right_title, right_roles, right_sort = spec['right']
        bot_title, bot_cols, bot_sort = spec['bottom']
        p1_visuals = [
            make_visual(
                code,
                'page_overview',
                'title',
                0,
                'textbox',
                pal,
                eyebrow=f'{title.upper()}   /   EXECUTIVE OVERVIEW',
                heading=title[3:],
                subnote=subnote,
            ),
            make_visual(
                code,
                'page_overview',
                'slicer',
                1,
                'slicer',
                pal,
                roles={'Values': [slicer_col]},
                single_select=True,
                default_value=slicer_default,
            ),
            make_visual(
                code,
                'page_overview',
                'left',
                2,
                left_kind,
                pal,
                title=left_title,
                subnote=subnote,
                roles=left_roles,
                series_colors=[pal['accent']],
                sort_spec=left_sort,
                sort_dir='Descending',
            ),
            make_visual(
                code,
                'page_overview',
                'right',
                3,
                right_kind,
                pal,
                title=right_title,
                subnote=subnote,
                roles=right_roles,
                series_colors=[pal['accent'], pal['secondary']],
                sort_spec=right_sort,
                sort_dir='Ascending',
            ),
            make_visual(
                code,
                'page_overview',
                'bottom',
                4,
                'tableEx',
                pal,
                title=bot_title,
                subnote=subnote,
                roles={'Values': bot_cols},
                sort_spec=bot_sort,
                sort_dir='Ascending',
            ),
        ]
        pages_root = report_dir / 'definition' / 'pages'
        p1_id = write_page(pages_root, code, 'page_overview', 'Executive Overview', pal, p1_visuals)
        # Keep right-hand multi-period History trend independent of scenario slicer on Page 1
        p1_json_path = pages_root / p1_id / 'page.json'
        p1_json = read_json(p1_json_path)
        slicer_vid = hid(f'{code}:page_overview:slicer')
        right_vid = hid(f'{code}:page_overview:right')
        if not any(i['source'] == slicer_vid and i['target'] == right_vid for i in p1_json['visualInteractions']):
            p1_json['visualInteractions'].append({'source': slicer_vid, 'target': right_vid, 'type': 'NoFilter'})
        save_json(p1_json_path, p1_json)
        save_json(
            pages_root / 'pages.json',
            {'$schema': PAGES_SCHEMA, 'pageOrder': [p1_id], 'activePageName': p1_id},
        )


def expand_reports_dir(
    target_reports: pathlib.Path,
    gen_dir: pathlib.Path,
    gallery_v1: pathlib.Path | None = None,
) -> tuple[int, int]:
    ensure_new_base_reports(target_reports)
    total_pages = 0
    total_visuals = 0
    for idx in range(1, 23):
        code = f'{idx:02d}'
        report_dir = next((target_reports / code).glob('*.Report'))
        report_title = report_dir.name[: -len('.Report')]
        pages_root = report_dir / 'definition' / 'pages'
        pages_meta = read_json(pages_root / 'pages.json')
        page1_id = pages_meta['activePageName']
        page1_dir = pages_root / page1_id
        pal = extract_palette(page1_dir)
        primary_metric = load_primary_metric(gen_dir, code)
        hist_measures = load_history_measures(code, gallery_v1)

        p2_name, p2_visuals = build_page2(code, report_title, pal, primary_metric)
        p3_name, p3_visuals = build_page3(code, report_title, pal, hist_measures)

        p2_id = write_page(pages_root, code, 'page_decision', p2_name, pal, p2_visuals)
        p3_id = write_page(pages_root, code, 'page_audit', p3_name, pal, p3_visuals)

        # Remove any stale non-standard page directories while preserving Page 1 + Page 2 + Page 3.
        keep = {page1_id, p2_id, p3_id}
        for child in pages_root.iterdir():
            if child.is_dir() and child.name not in keep:
                shutil.rmtree(child)

        save_json(
            pages_root / 'pages.json',
            {
                '$schema': PAGES_SCHEMA,
                'pageOrder': [page1_id, p2_id, p3_id],
                'activePageName': page1_id,
            },
        )
        total_pages += 3
        for pid in (page1_id, p2_id, p3_id):
            total_visuals += len(list((pages_root / pid / 'visuals').glob('*/visual.json')))
    return total_pages, total_visuals


def sync_live_bound_copies(
    sanitized_reports: pathlib.Path,
    live_reports: pathlib.Path,
    gallery_v1: pathlib.Path,
) -> int:
    count = 0
    for idx in range(1, 23):
        code = f'{idx:02d}'
        if code == '01':
            existing_pbir = live_reports / '01' / '01 Executive Briefing.Report' / 'definition.pbir'
            if not existing_pbir.exists():
                continue
            conn = read_json(existing_pbir)['datasetReference']['byConnection']['connectionString']
        else:
            id_file = gallery_v1 / f'{code} Measures Direct Lake.id'
            if not id_file.exists():
                continue
            model_id = id_file.read_text(encoding='utf8').strip()
            conn = (
                f'Data Source=powerbi://api.powerbi.com/v1.0/myorg/FabricAppDemos;'
                f'Initial Catalog={code} Measures Direct Lake;'
                f'Integrated Security=ClaimsToken;semanticModelId={model_id}'
            )
        dst = live_reports / code
        if dst.exists():
            shutil.rmtree(dst)
        shutil.copytree(sanitized_reports / code, dst)
        rdir = next(dst.glob('*.Report'))
        pbir_path = rdir / 'definition.pbir'
        pbir = read_json(pbir_path)
        pbir['datasetReference'] = {'byConnection': {'connectionString': conn}}
        save_json(pbir_path, pbir)
        count += 1
    return count


def main() -> None:
    repo = pathlib.Path(__file__).resolve().parents[1]
    root_checkout = pathlib.Path(r'C:\Projects\FabricAppDemosGallery')
    pub_reports = root_checkout / '.worktrees' / 'public-candidate' / 'reports'
    gallery_v1 = root_checkout / '.vscode' / 'gallery-v1'
    live_reports = root_checkout / '.vscode' / 'report-tools' / 'reports'

    d79_reports = repo / 'reports'
    if not d79_reports.exists() and pub_reports.exists():
        shutil.copytree(pub_reports, d79_reports)

    pages, visuals = expand_reports_dir(
        d79_reports,
        repo / 'fabric' / 'generators',
        gallery_v1 if gallery_v1.exists() else None,
    )
    print(f'pbir reports expanded: pages={pages}, visuals={visuals}')

    if '--sync-public' in sys.argv and pub_reports.exists() and pub_reports.resolve() != d79_reports.resolve():
        shutil.rmtree(pub_reports)
        shutil.copytree(d79_reports, pub_reports)
        print('synced sanitized 3-page reports to public-candidate/reports')

    if '--sync-live' in sys.argv and gallery_v1.exists() and live_reports.parent.exists():
        synced = sync_live_bound_copies(d79_reports, live_reports, gallery_v1)
        print(f'synced live byConnection 3-page reports: {synced}')


if __name__ == '__main__':
    main()
