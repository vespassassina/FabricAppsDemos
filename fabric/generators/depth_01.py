"""Expanded synthetic snapshot for 01 Executive Briefing (D43, depth_v1_ tables).

Standalone standard library module. The ledger is a line-for-line port of the local D42
ledger in src/industry-data.mjs (same noise, rounding and largest-remainder splits), so the
24 closes, 16 units and 36 accounts reproduce the November 2026 rehearsal exactly:
actual 2,281,288 cents against a plan of 2,365,000 (gap -83,712).
Money is stored as integer cents. The decision projection converts to EUR once.
"""
import math

P = ''
DECISION_SCHEMA = ('ordinal long,period string,segment string,entity string,metric string,'
                   'unit string,baseline double,scenario double,evidence string,sourcekey string')

FAMILIES = [('Income', 9000000), ('Fees', 4200000), ('Rebates', -1500000), ('Payroll', -3800000),
            ('Operating', -2600000), ('Costs', -3100000)]
REGIONS = ['North', 'South', 'East', 'West']
CHANNELS = ['Retail', 'Corporate', 'Online', 'Partner']
LOWER_YIELD = ['Online', 'Partner']
# (code, name, weight %). The last Operating account is the one-off charge: zero except East Partner 2026-11.
ACCOUNTS = {
    'Income': [('4010', 'Product revenue', 30), ('4020', 'Service revenue', 24), ('4030', 'Licence income', 16), ('4040', 'Interest income', 12), ('4050', 'Advisory income', 10), ('4060', 'Other income', 8)],
    'Fees': [('4210', 'Subscription fees', 28), ('4220', 'Transaction fees', 26), ('4230', 'Card scheme fees', 16), ('4240', 'Settlement fees', 12), ('4250', 'FX fees', 10), ('4260', 'Account fees', 8)],
    'Rebates': [('4510', 'Volume rebates', 30), ('4520', 'Promotional rebates', 22), ('4530', 'Partner rebates', 16), ('4540', 'Scheme rebates', 12), ('4550', 'Loyalty rebates', 12), ('4560', 'Other rebates', 8)],
    'Payroll': [('6010', 'Salaries and wages', 40), ('6020', 'Employer contributions', 20), ('6030', 'Bonuses', 12), ('6040', 'Contractors', 12), ('6050', 'Training', 6), ('6060', 'Benefits', 10)],
    'Operating': [('6410', 'Facilities and utilities', 30), ('6420', 'Software and licences', 24), ('6430', 'Travel', 14), ('6440', 'Professional fees', 18), ('6450', 'Marketing', 14), ('6490', 'One-off service charge', 0)],
    'Costs': [('5010', 'Cost of goods sold', 34), ('5020', 'Freight and logistics', 22), ('5030', 'Payment processing', 16), ('5040', 'Fraud losses', 8), ('5050', 'Chargeback costs', 8), ('5060', 'Bank charges', 12)],
}
ONE_OFF = {'month': '2026-11', 'region': 'East', 'channel': 'Partner', 'family': 'Operating', 'code': '6490', 'cents': -35750}
CHANNEL_SHARE = {'Retail': 0.38, 'Corporate': 0.32, 'Online': 0.17, 'Partner': 0.13}
NET_SHARE = {'Retail': 36, 'Corporate': 32, 'Online': 18, 'Partner': 14}
FEE_BPS10 = {'Retail': 340, 'Corporate': 300, 'Online': 190, 'Partner': 160}
REBATE_BPS10 = {'Retail': 60, 'Corporate': 80, 'Online': 50, 'Partner': 50}
REGION_VOLUME_CENTS = 250000000
ARCHIVE_PERCENT = {'Income': 96, 'Fees': 97, 'Rebates': 104, 'Payroll': 98, 'Operating': 103, 'Costs': 95}
FAMILY_OF = {code: family for family, rows in ACCOUNTS.items() for code, _, _ in rows}


class _Rows:
    """Re-iterable lazy table body."""

    def __init__(self, make, size=None):
        self._make, self._size = make, size

    def __iter__(self):
        return iter(self._make())

    def __len__(self):
        if self._size is None:
            self._size = sum(1 for _ in self._make())
        return self._size


def _round(x):
    """JavaScript Math.round: halves round toward +infinity."""
    r = math.floor(x)
    return r + 1 if x - r >= 0.5 else r


def _noise(*parts):
    h = 2166136261
    for c in '|'.join(str(p) for p in parts):
        h = ((h ^ ord(c)) * 16777619) & 0xFFFFFFFF
    return h / 4294967296


def _jitter(spread, *key):
    return 1 + (_noise(*key) - 0.5) * 2 * spread


def _allocate(total, weights):
    """Largest-remainder split of a signed integer; the parts always sum to the total."""
    sign = -1 if total < 0 else 1
    t, w = abs(total), sum(weights)
    if not w > 0:
        raise ValueError('Ledger split has no weight to allocate to')
    parts = [t * x // w for x in weights]
    left = t - sum(parts)
    for _, i in sorted(((t * x % w, i) for i, x in enumerate(weights)), key=lambda p: (-p[0], p[1])):
        if left <= 0:
            break
        parts[i] += 1
        left -= 1
    return [sign * p for p in parts]


def _months():
    out, y, m = [], 2024, 12
    while (y, m) <= (2026, 11):
        out.append(f'{y}-{m:02d}')
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


MONTHS = _months()


def _month_index(month):
    return (int(month[:4]) - 2024) * 12 + int(month[5:]) - 1


D41_START = _month_index('2026-06')


def _sample_close(month):
    m = int(month[5:]) + int(month[2:4])
    cells = {}
    for f, (family, base) in enumerate(FAMILIES):
        for r, region in enumerate(REGIONS):
            plan = _round(base / 4 * (1 + r * 0.05))
            actual = _round(plan * (1 + (((m * 7 + f * 5 + r * 3) % 11) - 5) / 100))
            cells[(region, family)] = (plan, actual)
    return cells


def _ledger_month(month):
    """16 units for one month: region, channel, volumes and cells[code] = [plan, actual]."""
    i = _month_index(month)
    growth = 1 if i >= D41_START else 0.78 + 0.22 * i / D41_START
    season = 1 if i >= D41_START else 1 + 0.04 * math.sin(2 * math.pi * (i % 12) / 12)
    anchors = _sample_close(month)
    units = []
    for r, region in enumerate(REGIONS):
        for channel in CHANNELS:
            key = (month, region, channel)
            plan_v = _round(REGION_VOLUME_CENTS * (1 + r * 0.05) * CHANNEL_SHARE[channel] * growth *
                            (1 + 0.05 * math.sin(2 * math.pi * (i % 12) / 12 + r)) * _jitter(0.03, 'volume', *key))
            level = 1.03 if month == '2026-11' else 1 + (_noise('level', month) - 0.4) * 0.06
            if channel in LOWER_YIELD:
                shift = 0.06 if month == '2026-11' else 0.02 + 0.05 * i / 34
            else:
                shift = 0
            actual_v = _round(plan_v * (level + shift) * _jitter(0.01, 'actual', *key))
            units.append({'region': region, 'channel': channel, 'plan_volume': plan_v,
                          'actual_volume': actual_v, 'cells': {}})
    for region in REGIONS:
        own = [u for u in units if u['region'] == region]
        for family, accounts in ACCOUNTS.items():
            anchor = anchors[(region, family)]
            one_off_here = (month == ONE_OFF['month'] and region == ONE_OFF['region'] and family == ONE_OFF['family'])
            for side, side_name in ((0, 'plan'), (1, 'actual')):
                total = _round(anchor[side] * (season * growth))
                one_off = ONE_OFF['cents'] if side_name == 'actual' and one_off_here else 0
                total -= one_off
                weights = []
                for u in own:
                    vol = u[f'{side_name}_volume']
                    if family == 'Fees':
                        weights.append(_round(vol / 1e4 * FEE_BPS10[u['channel']] * _jitter(0.05, 'fee', month, u['channel'])))
                    elif family == 'Rebates':
                        weights.append(_round(vol / 1e4 * REBATE_BPS10[u['channel']]))
                    else:
                        weights.append(_round(NET_SHARE[u['channel']] * 100 *
                                              _jitter(0.06, 'mix', month, region, family, side_name, u['channel'])))
                shares = _allocate(total, weights)
                for k, u in enumerate(own):
                    parts = _allocate(shares[k], [_round(w * 100 * _jitter(0.15, 'acct', month, region, u['channel'], code, side_name))
                                                  for code, _, w in accounts])
                    for a, (code, _, _) in enumerate(accounts):
                        u['cells'].setdefault(code, [0, 0])[side] = parts[a]
                    if one_off and u['channel'] == ONE_OFF['channel']:
                        u['cells'][ONE_OFF['code']][1] = one_off
    for (region, family), (plan, actual) in anchors.items():
        mine = [u['cells'][code] for u in units if u['region'] == region for code, _, _ in ACCOUNTS[family]]
        scale = season * growth
        if sum(c[0] for c in mine) != _round(plan * scale) or sum(c[1] for c in mine) != _round(actual * scale):
            raise ValueError(f'Ledger close for {month} is incomplete: {region} {family} does not reconcile')
    return units


def _unit_id(region, channel):
    return f'{region}-{channel}'.upper()


def _trunc_pct(cents, pct):
    sign = -1 if cents < 0 else 1
    return sign * (abs(cents) * pct // 100)


def _key(table, *parts):
    return f'{P}{table}:' + '|'.join(parts)


def _stamp(month, revision):
    y, m = int(month[:4]), int(month[5:])
    y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return f'{y}-{m:02d}-{3 if revision == 1 else 5:02d}T17:00:00Z'


def _revision(month):
    return 2 if _month_index(month) % 7 == 3 else 1


def _eur(cents):
    return cents / 100.0


def _bps(net, vol):
    return net * 10000 / vol if vol > 0 else None


def _sums(data, month, pick):
    out = {'plan': 0, 'actual': 0, 'net_plan': 0, 'net_actual': 0, 'pv': 0, 'av': 0, 'n': 0}
    best = vol_best = None
    for u in data[month]:
        if not pick(u):
            continue
        uid = _unit_id(u['region'], u['channel'])
        out['pv'] += u['plan_volume']
        out['av'] += u['actual_volume']
        cand = (abs(u['actual_volume'] - u['plan_volume']), _key('payment_volume', month, uid))
        vol_best = cand if vol_best is None else max(vol_best, cand)
        for code, (plan, actual) in u['cells'].items():
            out['plan'] += plan
            out['actual'] += actual
            out['n'] += 1
            if FAMILY_OF[code] in ('Fees', 'Rebates'):
                out['net_plan'] += plan
                out['net_actual'] += actual
            is_one_off = month == ONE_OFF['month'] and code == ONE_OFF['code'] and actual == ONE_OFF['cents']
            cand = (2 ** 60 if is_one_off else abs(actual - plan), _key('balance', month, uid, code, 'actual', 'Approved'))
            best = cand if best is None else max(best, cand)
    out['key'], out['vol_key'] = best[1], vol_best[1]
    return out


def _decision(data):
    """Bounded comparison rows. Baseline is the approved plan, scenario the approved actual close."""
    groups = []
    latest = MONTHS[-1]

    def contribution(month, segment, entities, pick_for):
        rows = []
        for name in entities:
            s = _sums(data, month, pick_for(name))
            gap = s['actual'] - s['plan']
            note = ''
            if s['key'].endswith('|6490|actual|Approved') and month == ONE_OFF['month']:
                note = (f" Includes the one-off service charge of {_eur(ONE_OFF['cents']):.2f} EUR booked to "
                        f"{ONE_OFF['region']} {ONE_OFF['channel']} account 6490.")
            rows.append((gap, (month, segment, name, 'contribution', 'EUR', _eur(s['plan']), _eur(s['actual']),
                               f'Baseline is the approved plan and scenario the approved actual close for {month}, {segment}. '
                               f'Signed contribution across {s["n"]} balances; gap {_eur(gap):+.2f} EUR. '
                               f'Payment volume is a separate fact and is not added in.{note}', s['key'])))
        groups.append([r for _, r in sorted(rows, key=lambda r: r[0])])

    def net_yield(month, segment, entities, pick_for):
        rows = []
        for name in entities:
            s = _sums(data, month, pick_for(name))
            base, scen = _bps(s['net_plan'], s['pv']), _bps(s['net_actual'], s['av'])
            rows.append((0 if base is None or scen is None else scen - base,
                         (month, segment, name, 'net_fee_yield', 'bps', base, scen,
                          f'Net fee yield is Fees plus Rebates over processed volume for {month}, {segment}. '
                          f'Baseline is the plan and scenario the actual; volume mix shifts toward lower-yield channels. '
                          f'Volume is {_eur(s["pv"]):.2f} planned and {_eur(s["av"]):.2f} actual EUR.', s['vol_key'])))
        groups.append([r for _, r in sorted(rows, key=lambda r: r[0])])

    def volume(month, segment, entities, pick_for):
        rows = []
        for name in entities:
            s = _sums(data, month, pick_for(name))
            rows.append((s['av'] - s['pv'], (month, segment, name, 'payment_volume', 'EUR', _eur(s['pv']), _eur(s['av']),
                                             f'Processed payment volume for {month}, {segment}, kept at unit level and never repeated '
                                             f'across accounts. Baseline is the plan and scenario the actual.', s['vol_key'])))
        groups.append([r for _, r in sorted(rows, key=lambda r: -r[0])])

    by_region = lambda name: (lambda u: u['region'] == name)
    by_channel = lambda name: (lambda u: u['channel'] == name)
    contribution(latest, 'All channels', REGIONS, by_region)
    net_yield(latest, 'All regions', CHANNELS, by_channel)
    net_yield(latest, 'All channels', REGIONS, by_region)
    volume(latest, 'All regions', CHANNELS, by_channel)
    volume(latest, 'All channels', REGIONS, by_region)
    for region in REGIONS:
        contribution(latest, region, CHANNELS,
                     lambda name, region=region: (lambda u: u['region'] == region and u['channel'] == name))
    for month in MONTHS[:-1]:
        contribution(month, 'All channels', REGIONS, by_region)
    for month in MONTHS[:-1]:
        net_yield(month, 'All regions', CHANNELS, by_channel)
    out = []
    for group in groups:
        for row in group:
            out.append((len(out) + 1, *row))
    return out


def generate():
    data = {month: _ledger_month(month) for month in MONTHS}
    unit_ids = [(_unit_id(r, c), r, c) for r in REGIONS for c in CHANNELS]
    accounts = [(code, name, family) for family, rows in ACCOUNTS.items() for code, name, _ in rows]

    def balances():
        for month in MONTHS:
            by_unit = {_unit_id(u['region'], u['channel']): u for u in data[month]}
            for uid, _, _ in unit_ids:
                u = by_unit[uid]
                for code, _, family in accounts:
                    plan, actual = u['cells'][code]
                    yield (month, uid, code, 'plan', 'Approved', plan, _key('balance', month, uid, code, 'plan', 'Approved'))
                    yield (month, uid, code, 'actual', 'Approved', actual, _key('balance', month, uid, code, 'actual', 'Approved'))
                    yield (month, uid, code, 'plan', 'Original', _trunc_pct(plan, ARCHIVE_PERCENT[family]),
                           _key('balance', month, uid, code, 'plan', 'Original'))

    def volumes():
        for month in MONTHS:
            by_unit = {_unit_id(u['region'], u['channel']): u for u in data[month]}
            for uid, _, _ in unit_ids:
                u = by_unit[uid]
                yield (month, uid, u['plan_volume'], u['actual_volume'], _key('payment_volume', month, uid))

    def rows(items):
        return _Rows(lambda: iter(items), len(items))

    return {
        P + 'period': ('period string,year long,month long,closed long,sourcekey string',
                       rows([(m, int(m[:4]), int(m[5:]), 1, _key('period', m)) for m in MONTHS])),
        P + 'unit': ('unitid string,region string,channel string,sourcekey string',
                     rows([(uid, r, c, _key('unit', uid)) for uid, r, c in unit_ids])),
        P + 'account': ('code string,name string,family string,sourcekey string',
                        rows([(c, n, f, _key('account', c)) for c, n, f in accounts])),
        P + 'budgetversion': ('version string,description string,archived long,sourcekey string',
                              rows([('Approved', 'Approved plan used for the official result', 0, _key('budgetversion', 'Approved')),
                                    ('Original', 'Archived comparison, separate from the official result', 1, _key('budgetversion', 'Original'))])),
        P + 'close_revision': ('period string,revision long,status string,closestamp string,sourcekey string',
                               rows([(m, _revision(m), 'closed', _stamp(m, _revision(m)), _key('close_revision', m)) for m in MONTHS])),
        P + 'payment_volume': ('period string,unitid string,plan_volume_cents long,actual_volume_cents long,sourcekey string',
                               _Rows(volumes, len(MONTHS) * 16)),
        P + 'balance': ('period string,unitid string,code string,scenario string,version string,amount_cents long,sourcekey string',
                        _Rows(balances, len(MONTHS) * 16 * 36 * 3)),
        P + 'decision': (DECISION_SCHEMA, rows(_decision(data))),
    }
