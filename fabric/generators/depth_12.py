"""Expanded synthetic snapshot for 12 Retail Profitability (D43, depth_v1_ tables).

Standalone standard library module. 50,000 orders over 12 completed sales months
(2025-11 to 2026-10) across 300 products and three channels, observed with a 30 day
return follow-up that ends at the reporting cut 2026-11-15. Orders placed after
2026-10-16 have fewer than 30 observed days and stay labelled immature.
Money is integer cents in every fact; the decision projection converts to EUR once.
Every order is a pure function of its index, so tables stream lazily.
"""
import datetime as dt

P = ''
DECISION_SCHEMA = ('ordinal long,period string,segment string,entity string,metric string,'
                   'unit string,baseline double,scenario double,evidence string,sourcekey string')

ORDERS = 50000
PRODUCTS = 300
START = dt.date(2025, 11, 1).toordinal()
DAYS = 365
CUT = dt.date(2026, 11, 15).toordinal()
FOLLOW_UP = 30
M64 = (1 << 64) - 1

CHANNELS = [('web', 'Web shop'), ('app', 'Mobile app'), ('marketplace', 'Marketplace')]
CHANNEL_BASE_FULFILMENT = {'web': 480, 'app': 480, 'marketplace': 620}
CATEGORIES = ['Home', 'Kitchen', 'Garden', 'Toys', 'Sport', 'Beauty', 'Books', 'Electronics', 'Fashion', 'Pet']
CATEGORY_RETURN_PCT = [6, 8, 10, 7, 9, 12, 5, 8, 11, 6]
CATEGORY_PRICE = [3200, 2400, 4800, 2200, 5600, 1800, 1500, 9500, 4200, 2600]
VINTAGES = [('cv2025h2', '2025-11-01', 100), ('cv2026h1', '2026-01-01', 103), ('cv2026h2', '2026-07-01', 107)]
THRESHOLD_NOW, THRESHOLD_ALT, SHIPPING_FEE = 5000, 3000, 499
REASONS = ['Changed mind', 'Damaged in transit', 'Wrong size', 'Not as described']
# id, name, kind, discount %, start, end, uptake %, channel limit, return % override
PROMOS = [
    ('PR01', 'Winter Warm-up', 'percent', 15, '2025-11-01', '2025-11-18', 25, None, None),
    ('PR02', 'Black Friday Week', 'percent', 30, '2025-11-24', '2025-11-30', 45, None, None),
    ('PR03', 'Holiday Gifting', 'percent', 20, '2025-12-01', '2025-12-20', 30, None, None),
    ('PR04', 'January Clearance', 'percent', 35, '2026-01-05', '2026-01-25', 40, None, 14),
    ('PR05', 'Loyalty Weekend', 'percent', 25, '2026-02-13', '2026-02-15', 35, None, None),
    ('PR06', 'Spring Starter', 'percent', 15, '2026-03-10', '2026-03-30', 25, None, None),
    ('PR07', 'Spring Flash 40', 'percent', 40, '2026-04-06', '2026-04-19', 80, None, 40),
    ('PR08', 'Summer Kickoff', 'percent', 20, '2026-06-01', '2026-06-21', 30, None, None),
    ('PR11', 'Sample Box', 'gift', 100, '2026-07-06', '2026-07-19', 12, None, None),
    ('PR09', 'Back to School', 'percent', 25, '2026-08-17', '2026-08-30', 35, None, None),
    ('PR10', 'Marketplace Mega', 'percent', 30, '2026-09-07', '2026-09-20', 60, 'marketplace', None),
    ('PR12', 'Autumn Basket Deal', 'percent', 30, '2026-10-05', '2026-10-30', 45, None, None),
]
FREE_SHIPPING_PROMO = 'PR07'
PROMO_WINDOWS = [(p[0], dt.date.fromisoformat(p[4]).toordinal(), dt.date.fromisoformat(p[5]).toordinal(), p) for p in PROMOS]
PROMO_NAME = {p[0]: p[1] for p in PROMOS}
PROMO_NAME['NONE'] = 'No promotion'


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


def _allocate(total, weights):
    """Largest-remainder split of a non-negative integer by integer weights."""
    w = sum(weights)
    parts = [total * x // w for x in weights]
    left = total - sum(parts)
    for _, i in sorted(((total * x % w, i) for i, x in enumerate(weights)), key=lambda p: (-p[0], p[1])):
        if left <= 0:
            break
        parts[i] += 1
        left -= 1
    return parts


def _key(table, *parts):
    return f'{P}{table}:' + '|'.join(str(p) for p in parts)


def _products():
    out = []
    for n in range(PRODUCTS):
        cat = n % 10
        price = CATEGORY_PRICE[cat] + (_u(n, 100) % 24) * 100 + 99
        out.append((f'P{n + 1:04d}', CATEGORIES[cat], cat, price))
    return out


PRODUCT_LIST = _products()


def _unit_cost(n, vintage):
    base = PRODUCT_LIST[n][3] * (45 + _u(n, 101) % 16) // 100
    return base * VINTAGES[vintage][2] // 100


def _vintage_of(day_ordinal):
    iso = dt.date.fromordinal(day_ordinal).isoformat()
    return 2 if iso >= VINTAGES[2][1] else 1 if iso >= VINTAGES[1][1] else 0


def _order(i):
    """One order with its lines, shipments, returns, refunds and recoveries."""
    d = START + i * DAYS // ORDERS
    date = dt.date.fromordinal(d).isoformat()
    r = _u(i, 1) % 100
    channel = 'web' if r < 55 else 'app' if r < 80 else 'marketplace'
    promo = None
    for pid, lo, hi, spec in PROMO_WINDOWS:
        if lo <= d <= hi and (spec[7] is None or spec[7] == channel) and _u(i, 2) % 100 < spec[6]:
            promo = spec
            break
    r = _u(i, 3) % 100
    n_lines = 1 if r < 35 else 2 if r < 65 else 3 if r < 85 else 4 if r < 95 else 5
    used, lines = set(), []
    vint = _vintage_of(d)
    for j in range(n_lines):
        u = _u(i, 10 + j) % 1000000
        idx = u * u * PRODUCTS // 10 ** 12
        while idx in used:
            idx = (idx + 1) % PRODUCTS
        used.add(idx)
        r = _u(i, 30 + j) % 100
        qty = 1 if r < 60 else 2 if r < 90 else 3
        price = PRODUCT_LIST[idx][3]
        lines.append({'no': j + 1, 'idx': idx, 'qty': qty, 'price': price, 'gross': qty * price, 'cost': qty * _unit_cost(idx, vint)})
    gross = sum(l['gross'] for l in lines)
    discount = 0 if promo is None else (gross if promo[2] == 'gift' else gross * promo[3] // 100)
    for l, part in zip(lines, _allocate(discount, [l['gross'] for l in lines]) if discount else [0] * n_lines):
        l['discount'], l['net'] = part, l['gross'] - part
    split = n_lines >= 2 and (_u(i, 4) % 100 < (35 if n_lines >= 3 else 8))
    first = (n_lines + 1) // 2 if split else n_lines
    shipments = [CHANNEL_BASE_FULFILMENT[channel] + 70 * first]
    if split:
        shipments.append(CHANNEL_BASE_FULFILMENT[channel] + 70 * (n_lines - first))
    for l, part in zip(lines, _allocate(sum(shipments), [l['gross'] for l in lines])):
        l['fulfil'] = part
    net = gross - discount
    fee = 0 if net >= THRESHOLD_NOW or (promo and promo[0] == FREE_SHIPPING_PROMO) else SHIPPING_FEE
    alt_fee = 0 if net >= THRESHOLD_ALT or (promo and promo[0] == FREE_SHIPPING_PROMO) else SHIPPING_FEE
    for l in lines:
        l['returns'] = []
        pct = promo[8] if promo and promo[8] else CATEGORY_RETURN_PCT[PRODUCT_LIST[l['idx']][2]]
        if _u(i, 50 + l['no']) % 100 < pct:
            qty_ret = 1 + _u(i, 60 + l['no']) % l['qty']
            ret_date = d + 3 + _u(i, 70 + l['no']) % 27
            if ret_date <= CUT:
                r = _u(i, 80 + l['no']) % 100
                refund_pct = 100 if r < 65 else 85 if r < 90 else 50
                r = _u(i, 90 + l['no']) % 100
                recover_pct = 0 if r < 30 else 40 if r < 65 else 70
                unit_cost = l['cost'] // l['qty']
                l['returns'].append({
                    'no': 1, 'date': dt.date.fromordinal(ret_date).isoformat(), 'qty': qty_ret,
                    'reason': REASONS[_u(i, 95 + l['no']) % 4],
                    'refund': l['net'] * qty_ret // l['qty'] * refund_pct // 100,
                    'recovered': qty_ret * unit_cost * recover_pct // 100})
    return {'id': f'O{i + 1:06d}', 'date': date, 'channel': channel, 'promo': promo[0] if promo else 'NONE',
            'follow': min(FOLLOW_UP, CUT - d), 'fee': fee, 'alt_fee': alt_fee, 'lines': lines, 'shipments': shipments,
            'vint': VINTAGES[vint][0]}


def _orders():
    for i in range(ORDERS):
        yield _order(i)


def _eur(cents):
    return cents / 100.0


def _decision():
    def blank():
        return {'n': 0, 'sold': 0, 'ret': 0, 'net': 0, 'base': 0, 'after': 0, 'alt': 0, 'worst': (-(1 << 60), '')}

    def add(agg, o_key, drop, net, base, after, alt, sold, ret):
        agg['n'] += 1
        agg['sold'] += sold
        agg['ret'] += ret
        agg['net'] += net
        agg['base'] += base
        agg['after'] += after
        agg['alt'] += alt
        agg['worst'] = max(agg['worst'], (drop, o_key))

    promo_mature, promo_immature = {}, {}
    category, channel, month = {}, {}, {}
    for o in _orders():
        key = _key('order', o['id'])
        net = sum(l['net'] for l in o['lines'])
        base = net - sum(l['cost'] for l in o['lines'])
        fulfil = sum(o['shipments'])
        refund = sum(r['refund'] for l in o['lines'] for r in l['returns'])
        recov = sum(r['recovered'] for l in o['lines'] for r in l['returns'])
        after = base + o['fee'] - fulfil - refund + recov
        sold = sum(l['qty'] for l in o['lines'])
        ret = sum(r['qty'] for l in o['lines'] for r in l['returns'])
        drop = base - after
        mature = o['follow'] == FOLLOW_UP
        add((promo_mature if mature else promo_immature).setdefault(o['promo'], blank()),
            key, drop, net, base, after, after - o['fee'] + o['alt_fee'], sold, ret)
        if not mature:
            continue
        add(channel.setdefault(o['channel'], blank()), key, drop, net, base, after, after - o['fee'] + o['alt_fee'], sold, ret)
        add(month.setdefault(o['date'][:7], blank()), key, drop, net, base, after, after - o['fee'] + o['alt_fee'], sold, ret)
        for l in o['lines']:
            l_net = l['net']
            l_base = l_net - l['cost']
            l_ref = sum(r['refund'] for r in l['returns'])
            l_rec = sum(r['recovered'] for r in l['returns'])
            l_after = l_base - l['fulfil'] - l_ref + l_rec
            add(category.setdefault(CATEGORIES[PRODUCT_LIST[l['idx']][2]], blank()),
                _key('order_line', o['id'], l['no']), l_base - l_after, l_net, l_base, l_after, l_after,
                l['qty'], sum(r['qty'] for r in l['returns']))

    groups = []
    period = '2025-11 to 2026-10'

    def contribution(table, segment, name_of, text, p_label=period):
        rows = [(a['after'] - a['base'], (p_label, segment, name_of(k), 'contribution', 'EUR', _eur(a['base']), _eur(a['after']),
                                          text(a), a['worst'][1])) for k, a in table.items()]
        groups.append([r for _, r in sorted(rows, key=lambda r: (r[1][2] == 'No promotion', r[0], r[1][2]))])

    def evidence(a, tail=''):
        pct = 0.0 if a['sold'] == 0 else 100.0 * a['ret'] / a['sold']
        return (f'Baseline is margin after discounts and product cost. Scenario deducts delivery cost net of customer shipping fees '
                f'and refunds, then adds the recovered value of returns. {a["n"]} orders; {a["ret"]} of {a["sold"]} units returned '
                f'({pct:.1f}%). Basket-level source record shown.{tail}')

    mature_seg = 'campaign cohorts with 30 days of follow-up'
    contribution(promo_mature, mature_seg, PROMO_NAME.get, evidence)
    rate_rows = []
    for k, a in promo_mature.items():
        base = a['base'] * 100.0 / a['net'] if a['net'] else None
        scen = a['after'] * 100.0 / a['net'] if a['net'] else None
        rate_rows.append((a['after'] - a['base'], (period, mature_seg, PROMO_NAME[k], 'margin_rate', 'percent', base, scen,
                                                   evidence(a, ' Margin rate is unknown when net sales are zero.') if a['net'] else
                                                   evidence(a, ' Net sales are zero, so the margin rate is unknown, not infinite.'),
                                                   a['worst'][1])))
    groups.append([r for _, r in sorted(rate_rows, key=lambda r: (r[1][2] == 'No promotion', r[0], r[1][2]))])
    return_rate_rows = []
    for k, a in promo_mature.items():
        pct = None if a['sold'] == 0 else 100.0 * a['ret'] / a['sold']
        return_rate_rows.append((-0.0 if pct is None else -pct,
                                 (period, mature_seg, PROMO_NAME[k], 'return_rate', 'percent', 0.0, pct,
                                  evidence(a, ' Baseline assumes zero return leakage; scenario records observed mature unit return rate.'),
                                  a['worst'][1])))
    groups.append([r for _, r in sorted(return_rate_rows, key=lambda r: (r[1][2] == 'No promotion', r[0], r[1][2]))])
    contribution(promo_immature, 'immature cohorts, under 30 days of follow-up', PROMO_NAME.get,
                 lambda a: evidence(a, ' Returns are still arriving, so this cohort is not comparable with mature cohorts.'))
    contribution(category, 'product categories, mature orders', lambda k: k,
                 lambda a: evidence(a, ' Category view excludes customer shipping fees, which belong to the order.'))
    rows = []
    for k, a in channel.items():
        rows.append((a['alt'] - a['after'], (period, 'free-shipping threshold 30 EUR versus 50 EUR, fixed observed baskets', dict(CHANNELS)[k],
                                              'contribution', 'EUR', _eur(a['after']), _eur(a['alt']),
                                              f'Baseline keeps the 50 EUR threshold; scenario lowers it to 30 EUR on the same {a["n"]} observed baskets. '
                                              f'No demand uplift is assumed. Returns and delivery costs are unchanged.', a['worst'][1])))
    groups.append([r for _, r in sorted(rows, key=lambda r: r[0])])
    contribution(month, 'sales months, mature orders', lambda k: k, evidence)
    h2_months = {m_key: a for m_key, a in month.items() if m_key >= '2026-05'}
    contribution(h2_months, 'sales months, mature orders', lambda k: k, evidence, p_label='2026-05 to 2026-10')
    out = []
    for g in groups:
        for row in g:
            out.append((len(out) + 1, *row))
    return out


def generate():
    def rows_of(per_order):
        return _Rows(lambda: (row for o in _orders() for row in per_order(o)))

    def order_rows(o):
        yield (o['id'], o['date'], o['date'][:7], o['channel'], o['promo'], o['follow'],
               1 if o['follow'] == FOLLOW_UP else 0, o['fee'], _key('order', o['id']))

    def line_rows(o):
        for l in o['lines']:
            yield (o['id'], l['no'], PRODUCT_LIST[l['idx']][0], l['qty'], l['price'], l['gross'], l['discount'], l['net'],
                   l['fulfil'], o['vint'], _key('order_line', o['id'], l['no']))

    def alloc_rows(o):
        for l in o['lines']:
            if l['discount'] > 0:
                yield (o['id'], l['no'], o['promo'], l['discount'], _key('discount_allocation', o['id'], l['no']))

    def ship_rows(o):
        for k, cents in enumerate(o['shipments'], 1):
            yield (o['id'], k, cents, _key('shipment_charge', o['id'], k))

    def return_rows(o):
        for l in o['lines']:
            for r in l['returns']:
                yield (o['id'], l['no'], r['no'], r['date'], r['qty'], r['reason'], _key('return_line', o['id'], l['no'], r['no']))

    def refund_rows(o):
        for l in o['lines']:
            for r in l['returns']:
                yield (o['id'], l['no'], r['no'], r['refund'], _key('refund', o['id'], l['no'], r['no']))

    def recovery_rows(o):
        for l in o['lines']:
            for r in l['returns']:
                yield (o['id'], l['no'], r['no'], r['recovered'], _key('recovery_value', o['id'], l['no'], r['no']))

    def static(items):
        return _Rows(lambda: iter(items), len(items))

    decision = _decision()
    return {
        P + 'channel': ('channel string,name string,sourcekey string',
                        static([(c, n, _key('channel', c)) for c, n in CHANNELS])),
        P + 'product': ('productid string,category string,name string,list_price_cents long,sourcekey string',
                        static([(pid, cat, f'{cat} item {n + 1}', price, _key('product', pid))
                                for n, (pid, cat, _, price) in enumerate(PRODUCT_LIST)])),
        P + 'cost_vintage': ('productid string,vintage string,unit_cost_cents long,effective_from string,sourcekey string',
                             static([(PRODUCT_LIST[n][0], v[0], _unit_cost(n, k), v[1], _key('cost_vintage', PRODUCT_LIST[n][0], v[0]))
                                     for n in range(PRODUCTS) for k, v in enumerate(VINTAGES)])),
        P + 'promotion': ('promoid string,name string,kind string,discount_pct long,start_date string,end_date string,sourcekey string',
                          static([(p[0], p[1], p[2], p[3], p[4], p[5], _key('promotion', p[0])) for p in PROMOS])),
        P + 'order': ('orderid string,orderdate string,salesmonth string,channel string,promoid string,followup_days long,'
                      'mature long,shipping_fee_cents long,sourcekey string', _Rows(lambda: (r for o in _orders() for r in order_rows(o)), ORDERS)),
        P + 'order_line': ('orderid string,lineno long,productid string,qty long,unit_price_cents long,gross_cents long,'
                           'discount_cents long,net_cents long,fulfilment_cents long,costvintage string,sourcekey string', rows_of(line_rows)),
        P + 'discount_allocation': ('orderid string,lineno long,promoid string,discount_cents long,sourcekey string', rows_of(alloc_rows)),
        P + 'shipment_charge': ('orderid string,shipmentno long,fulfilment_cents long,sourcekey string', rows_of(ship_rows)),
        P + 'return_line': ('orderid string,lineno long,returnno long,returndate string,returned_qty long,reason string,sourcekey string',
                            rows_of(return_rows)),
        P + 'refund': ('orderid string,lineno long,returnno long,refund_cents long,sourcekey string', rows_of(refund_rows)),
        P + 'recovery_value': ('orderid string,lineno long,returnno long,recovered_cents long,sourcekey string', rows_of(recovery_rows)),
        P + 'decision': (DECISION_SCHEMA, static(decision)),
    }
