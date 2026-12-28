"""Expanded synthetic snapshot for 06 Commodity Purchasing and MTM (D43, depth_v1_ tables).

Standalone standard library module. 24 months of business-day closes (2025-01-01 to
2026-12-18), three commodities, 600 physical purchase contracts, a 12 month forward
curve per close and daily EURUSD fixings. Quantities are kilograms and prices are USD
cents per tonne. FX is stored as USD per 1 EUR times 1,000,000 (an explicit direction),
so EUR cents = kg x price x 1000 / rate. Every EUR amount is integer cents, rounded half
away from zero once per valuation line; bridge residuals are reported as rounding.
"The mark" is the EUR market value of open contracted tonnes. A delivered line leaves
open exposure and is never treated as realised profit. A missing curve point blocks the
affected marks instead of valuing them at zero.
"""
import datetime as dt

DECISION_SCHEMA = ('ordinal long,period string,segment string,entity string,metric string,'
                   'unit string,baseline double,scenario double,evidence string,sourcekey string')
M64 = (1 << 64) - 1
FIRST, LAST = dt.date(2025, 1, 1), dt.date(2026, 12, 18)
OPENING = dt.date(2026, 11, 30)
COMMODITIES = [('cocoa', 'Cocoa beans', 850000, 80, 30), ('coffee', 'Arabica coffee', 420000, 60, -20),
               ('sugar', 'Raw sugar', 62000, 40, 15)]  # code, name, start price, daily noise bps, curve slope bps/month
MISSING = ('2026-08-31', 'sugar', '2027-01')
FX_START = 1080000
CONTRACTS = 600
SUPPLIERS = 20
EFFECTS = ['price', 'fx', 'volume', 'new', 'rounding']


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


def _mix(x):
    x = (x + 0x9E3779B97F4A7C15) & M64
    x = ((x ^ (x >> 30)) * 0xBF58476D1CE4E5B9) & M64
    x = ((x ^ (x >> 27)) * 0x94D049BB133111EB) & M64
    return x ^ (x >> 31)


def _u(*key):
    h = 0x5EED
    for k in key:
        h = _mix((h ^ k) & M64)
    return h >> 11


def _div(n, d):
    """Integer division rounding half away from zero."""
    q, r = divmod(abs(n), abs(d))
    if 2 * r >= abs(d):
        q += 1
    return q if (n < 0) == (d < 0) or q == 0 else -q


def _key(table, *parts):
    return f'{table}:' + '|'.join(str(p) for p in parts)


def _add_month(ym, k):
    y, m = int(ym[:4]), int(ym[5:])
    m += k
    y += (m - 1) // 12
    m = (m - 1) % 12 + 1
    return f'{y}-{m:02d}'


def _next_bd(d):
    while d.weekday() >= 5:
        d += dt.timedelta(days=1)
    return d


def _add_bd(d, n):
    while n > 0:
        d += dt.timedelta(days=1)
        if d.weekday() < 5:
            n -= 1
    return d


def _build():
    days = []
    d = FIRST
    while d <= LAST:
        if d.weekday() < 5:
            days.append(d)
        d += dt.timedelta(days=1)
    iso = [x.isoformat() for x in days]
    spots = {c[0]: [] for c in COMMODITIES}
    fx = []
    for t, day in enumerate(days):
        in_window = OPENING < day <= LAST
        for ci, (code, _, start, noise, _) in enumerate(COMMODITIES):
            prev = spots[code][-1] if t else start
            if code == 'cocoa' and in_window:
                bps = 20 + (_u(ci, t) % 11) - 5
            else:
                bps = (_u(ci, t) % (2 * noise + 1)) - noise
            spots[code].append(prev * (10000 + bps) // 10000)
        prev = fx[-1] if t else FX_START
        bps = 25 + (_u(9, t) % 11) - 5 if in_window else (_u(9, t) % 41) - 20
        fx.append(prev * (10000 + bps) // 10000)
    slope = {c[0]: c[4] for c in COMMODITIES}

    def price(t, code, ci, month):
        k = (int(month[:4]) - int(iso[t][:4])) * 12 + int(month[5:]) - int(iso[t][5:7])
        wobble = (_u(ci, 500, int(month[5:])) % 41) - 20
        return spots[code][t] * (10000 + slope[code] * k + wobble) // 10000

    # contracts and lines
    contracts, lines = [], []
    for i in range(CONTRACTS):
        ci = i % 10
        ci = 0 if ci < 4 else 1 if ci < 7 else 2
        code = COMMODITIES[ci][0]
        supplier = f'S{ci * 6 + _u(i, 2) % 7 + 1:02d}'
        t = _u(i, 3) % len(days)
        cid = f'C{i + 1:04d}'
        contracts.append((cid, supplier, code, iso[t]))
        sign_month = iso[t][:7]
        for ln in range(1 + _u(i, 4) % 3):
            dm = _add_month(sign_month, 1 + _u(i, 10 + ln) % 9)
            kg = (10 + _u(i, 20 + ln) % 41) * 1000
            k_price = price(t, code, ci, dm) * (9700 + _u(i, 30 + ln) % 601) // 10000
            planned = _next_bd(dt.date(int(dm[:4]), int(dm[5:]), 5 + _u(i, 40 + ln) % 18))
            first_date = _add_bd(planned, _u(i, 50 + ln) % 4)
            receipts = []
            if _u(i, 60 + ln) % 100 < 30:
                part = kg * (50 + _u(i, 70 + ln) % 21) // 100
                second = _add_bd(first_date, 1 + _u(i, 80 + ln) % 3)
                if second.isoformat()[:7] != dm:
                    second = first_date
                receipts = [(first_date, part), (second, kg - part)]
            else:
                receipts = [(first_date, kg)]
            receipts = [(r.isoformat(), q) for r, q in receipts if r <= LAST]
            lines.append({'cid': cid, 'ln': ln + 1, 'code': code, 'ci': ci, 'dm': dm, 'kg': kg, 'k': k_price,
                          'sign': iso[t], 'planned': planned.isoformat(), 'receipts': receipts})
    # curve points
    def curve_points():
        for t, day in enumerate(iso):
            for ci, (code, *_rest) in enumerate(COMMODITIES):
                for k in range(12):
                    month = _add_month(day[:7], k)
                    if (day, code, month) == MISSING:
                        continue
                    yield (day, code, month, price(t, code, ci, month), day + 'T16:30:00Z', _key('forward_curve_point', day, code, month))

    curve = {(r[0], r[1], r[2]): r[3] for r in curve_points()}
    fx_by = dict(zip(iso, fx))
    # month-end closes
    closes = [max(x for x in iso if x[:7] == m) for m in sorted({x[:7] for x in iso})]
    valuations = []
    for close in closes:
        rate = fx_by[close]
        for l in lines:
            if l['sign'] > close:
                continue
            received = sum(q for r, q in l['receipts'] if r <= close)
            open_kg = l['kg'] - received
            if open_kg <= 0:
                continue
            p = curve.get((close, l['code'], l['dm']))
            blocked = p is None
            valuations.append({
                'close': close, 'cid': l['cid'], 'ln': l['ln'], 'code': l['code'], 'dm': l['dm'], 'kg': open_kg, 'p': p, 'fx': rate,
                'mark': None if blocked else _div(open_kg * p * 1000, rate),
                'mtm': None if blocked else _div(open_kg * (p - l['k']) * 1000, rate),
                'status': 'blocked_missing_curve' if blocked else 'complete',
                'key': _key('valuation_vintage', close, l['cid'], l['ln'])})
    return {'iso': iso, 'fx': fx_by, 'contracts': contracts, 'lines': lines, 'curve': curve, 'curve_points': curve_points,
            'closes': closes, 'valuations': valuations}


def _decision(b):
    A, B = OPENING.isoformat(), LAST.isoformat()
    period = f'{B} vs {A}'
    vals = {}
    for v in b['valuations']:
        vals.setdefault(v['close'], {})[(v['cid'], v['ln'])] = v
    va, vb = vals[A], vals[B]
    fa, fb = b['fx'][A], b['fx'][B]
    curve = b['curve']
    groups = []

    def total(rows, code, field):
        mine = [v for v in rows if v['code'] == code]
        return None if any(v['mark'] is None for v in mine) else sum(v[field] for v in mine)

    marks, eff, keys, qty = {}, {}, {}, {}
    for code, *_ in COMMODITIES:
        ra = [v for v in va.values() if v['code'] == code]
        rb = [v for v in vb.values() if v['code'] == code]
        v0, v1 = total(ra, code, 'mark'), total(rb, code, 'mark')
        marks[code] = (v0, v1)
        qty[code] = (sum(v['kg'] for v in ra), sum(v['kg'] for v in rb))
        best = max(rb, key=lambda v: v['mark'] or 0)['key'] if rb else max(ra, key=lambda v: v['mark'] or 0)['key']
        keys[code] = {e: (-1, best) for e in EFFECTS}
        e = dict.fromkeys(EFFECTS, 0)

        def note(kind, amount, key):
            e[kind] += amount
            if abs(amount) > keys[code][kind][0]:
                keys[code][kind] = (abs(amount), key)
        for lk in sorted({(v['cid'], v['ln']) for v in ra + rb}):  # set order varies with string hashing
            a, bb = va.get(lk), vb.get(lk)
            if a is not None and bb is None:
                note('volume', _div(-a['kg'] * a['p'] * 1000, fa), a['key'])
            elif a is not None:
                note('volume', _div((bb['kg'] - a['kg']) * a['p'] * 1000, fa), bb['key'])
            if bb is not None:
                p0 = a['p'] if a is not None else curve[(A, code, bb['dm'])]
                if a is None:
                    note('new', _div(bb['kg'] * p0 * 1000, fa), bb['key'])
                note('price', _div(bb['kg'] * (bb['p'] - p0) * 1000, fa), bb['key'])
                note('fx', _div(bb['kg'] * bb['p'] * 1000 * (fa - fb), fa * fb), bb['key'])
        e['rounding'] = v1 - v0 - sum(e[k] for k in ('price', 'fx', 'volume', 'new'))
        eff[code] = e

    def stress(code, price_mult, fx_mult):
        return sum(_div(v['kg'] * (v['p'] * price_mult // 100) * 1000, v['fx'] * fx_mult // 100)
                   for v in vb.values() if v['code'] == code)

    codes = [c[0] for c in COMMODITIES]
    eur = lambda cents: None if cents is None else cents / 100.0
    pick = lambda code: max((v for v in vb.values() if v['code'] == code), key=lambda v: v['mark'])['key']
    rows = [(eur(marks[c][1]) - eur(marks[c][0]) if None not in marks[c] else 0.0,
             (period, 'all delivery months', c, 'mark', 'EUR', eur(marks[c][0]), eur(marks[c][1]),
              'EUR market value of open contracted tonnes at the closing curve and EURUSD fixing against the opening close. '
              'Open tonnes fall as deliveries arrive and EURUSD is quoted as USD per 1 EUR, so a firmer euro lowers the EUR mark.',
              pick(c))) for c in codes]
    groups.append([r for _, r in sorted(rows, key=lambda r: r[0])])
    texts = {
        'price': 'Price effect: closing curve minus opening curve on tonnes still open, at the opening EURUSD fixing.',
        'fx': 'FX effect: EURUSD move between the closes on the closing USD value of open tonnes. EURUSD is USD per 1 EUR; a higher rate lowers EUR value.',
        'volume': 'Volume effect: tonnes delivered or reduced since the opening close, valued at opening price and FX. '
                  'Delivered tonnes leave open exposure; this is not realised profit.',
        'new': 'New commitments: contracts signed after the opening close, valued at the opening curve and FX.',
        'rounding': 'Rounding: residual of half-away-from-zero cent rounding per valuation line; opening mark plus effects equals closing mark.'}
    for kind in EFFECTS:
        groups.append([(period, 'all delivery months', c, f'mark_{kind}', 'EUR', 0.0, eur(eff[c][kind]), texts[kind], keys[c][kind][1])
                       for c in codes])
    groups.append([(period, 'all delivery months', c, 'open_quantity', 'tonne', qty[c][0] / 1000.0, qty[c][1] / 1000.0,
                    'Open contracted tonnes after receipts up to each close. Futures and inventory are not added to the physical book.', pick(c))
                   for c in codes])
    groups.append([(period, 'EURUSD', 'EURUSD', 'eurusd', 'USD per EUR', fa / 1e6, fb / 1e6,
                    'Closing EURUSD fixing against the opening fixing, quoted as USD per 1 EUR.', _key('fx_fixing', B, 'EURUSD'))])
    groups.append([(period, 'delivery month 2027-06', c, 'forward_price', 'USD per tonne', curve[(A, c, '2027-06')] / 100.0,
                    curve[(B, c, '2027-06')] / 100.0, 'Forward curve price for the 2027-06 delivery month at the two closes, in USD per tonne.',
                    _key('forward_curve_point', B, c, '2027-06')) for c in codes])
    # demand and cover
    open_b = {}
    for v in vb.values():
        open_b[(v['code'], v['dm'])] = open_b.get((v['code'], v['dm']), 0) + v['kg']
    demand = {}
    for ci, c in enumerate(codes):
        for k in range(12):
            dm = _add_month('2026-12', k)
            d1 = (open_b.get((c, dm), 0) + 20000 + _u(ci, 900 + k) % 60000) * (70 + _u(ci, 950 + k) % 91) // 100
            d2 = d1 * (90 + _u(ci, 990 + k) % 26) // 100
            demand[('dp-' + A, c, dm)], demand[('dp-' + B, c, dm)] = d1, d2
    for c in codes:
        groups.append([(B, c, _add_month('2026-12', k), 'cover', 'percent',
                        100.0 * open_b.get((c, _add_month('2026-12', k)), 0) / demand[('dp-' + A, c, _add_month('2026-12', k))],
                        100.0 * open_b.get((c, _add_month('2026-12', k)), 0) / demand[('dp-' + B, c, _add_month('2026-12', k))],
                        'Physical cover is open contracted tonnes over planned demand for the delivery month. Baseline uses the '
                        f'{A} demand plan and scenario the revised {B} plan.', _key('demand_plan', 'dp-' + B, c, _add_month('2026-12', k)))
                       for k in range(12)])
    for label, pm, fm in (('price stress +10% (FX unchanged)', 110, 100), ('FX stress +10% USD per EUR (price unchanged)', 100, 110)):
        groups.append([(B, label, c, 'mark', 'EUR', eur(marks[c][1]), eur(stress(c, pm, fm)),
                        'Independent stress on the closing book: one input moves 10% while the other stays at the closing value.', pick(c))
                       for c in codes])
    out = []
    for g in groups:
        for r in g:
            out.append((len(out) + 1, *r))
    return out, demand


def generate():
    b = _build()
    decision, demand = _decision(b)

    def static(items):
        return _Rows(lambda: iter(items), len(items))

    lines = b['lines']
    receipts = lambda: ((l['cid'], l['ln'], n, r, q, _key('receipt', l['cid'], l['ln'], n))
                        for l in lines for n, (r, q) in enumerate(l['receipts'], 1))
    return {
        'commodity': ('commodity string,name string,unit string,price_currency string,price_unit string,sourcekey string',
                      static([(c[0], c[1], 'tonne', 'USD', 'USD cents per tonne', _key('commodity', c[0])) for c in COMMODITIES])),
        'supplier': ('supplierid string,name string,sourcekey string',
                     static([(f'S{n:02d}', f'Supplier {n:02d}', _key('supplier', f'S{n:02d}')) for n in range(1, SUPPLIERS + 1)])),
        'contract': ('contractid string,supplierid string,commodity string,signdate string,currency string,sourcekey string',
                     static([(c[0], c[1], c[2], c[3], 'USD', _key('contract', c[0])) for c in b['contracts']])),
        'contract_line': ('contractid string,lineno long,deliverymonth string,quantity_kg long,'
                          'contract_price_usd_cents_per_tonne long,sourcekey string',
                          static([(l['cid'], l['ln'], l['dm'], l['kg'], l['k'], _key('contract_line', l['cid'], l['ln'])) for l in lines])),
        'delivery_schedule': ('contractid string,lineno long,planned_date string,planned_kg long,sourcekey string',
                              static([(l['cid'], l['ln'], l['planned'], l['kg'], _key('delivery_schedule', l['cid'], l['ln'])) for l in lines])),
        'receipt': ('contractid string,lineno long,receiptno long,receiptdate string,received_kg long,sourcekey string',
                    _Rows(lambda: ((c, n, k, r, q, s) for c, n, k, r, q, s in receipts()))),
        'price_fixing': ('contractid string,lineno long,fixingdate string,fixed_kg long,fixing_price_usd_cents_per_tonne long,sourcekey string',
                         static([(l['cid'], l['ln'], l['sign'], l['kg'], l['k'], _key('price_fixing', l['cid'], l['ln'])) for l in lines])),
        'forward_curve_point': ('closedate string,commodity string,deliverymonth string,price_usd_cents_per_tonne long,'
                                'observed_at string,sourcekey string', _Rows(b['curve_points'])),
        'fx_fixing': ('closedate string,pair string,quote_direction string,rate_e6 long,observed_at string,sourcekey string',
                      static([(d, 'EURUSD', 'USD per 1 EUR', r, d + 'T16:00:00Z', _key('fx_fixing', d, 'EURUSD')) for d, r in b['fx'].items()])),
        'demand_plan': ('vintage string,commodity string,deliverymonth string,demand_kg long,sourcekey string',
                        static([(v, c, m, q, _key('demand_plan', v, c, m)) for (v, c, m), q in demand.items()])),
        'valuation_vintage': ('closedate string,contractid string,lineno long,commodity string,deliverymonth string,open_kg long,'
                              'curve_price_usd_cents_per_tonne long,fx_e6 long,mark_eur_cents long,mtm_eur_cents long,status string,'
                              'sourcekey string',
                              static([(v['close'], v['cid'], v['ln'], v['code'], v['dm'], v['kg'], v['p'], v['fx'], v['mark'], v['mtm'],
                                       v['status'], v['key']) for v in b['valuations']])),
        'decision': (DECISION_SCHEMA, static(decision)),
    }
