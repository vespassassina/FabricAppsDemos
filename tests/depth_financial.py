"""Domain proofs for the D43 financial and commercial generators (01, 12, 06).

Run: python -B tests/depth_financial.py
Standard library only. Node is used once to read the local D42 reference.
"""
import datetime as dt
import importlib.util
import json
import math
import os
import re
import subprocess
import sys
import unittest

sys.dont_write_bytecode = True
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GEN = os.path.join(ROOT, 'fabric', 'generators')
DECISION_SCHEMA = ('ordinal long,period string,segment string,entity string,metric string,'
                   'unit string,baseline double,scenario double,evidence string,sourcekey string')
TYPES = {'string': str, 'long': int, 'double': float}
_CACHE = {}


def load(xx):
    if xx not in _CACHE:
        path = os.path.join(GEN, f'depth_{xx}.py')
        spec = importlib.util.spec_from_file_location(f'depth_{xx}_under_test', path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        raw = mod.generate()
        # generate() keys are unprefixed (scripts/depth_seed.py adds depth_v1_). The tests address
        # tables by their physical name, so alias here; test_tables_follow_contract checks the raw keys.
        tables = {f'depth_v1_{xx}_{name}': (schema, list(rows)) for name, (schema, rows) in raw.items()}
        _CACHE[xx] = (mod, raw, tables)
    return _CACHE[xx]


def cols(schema):
    return [tuple(part.split(' ')) for part in schema.split(',')]


def index(tables, name):
    schema, rows = tables[name]
    names = [c[0] for c in cols(schema)]
    return [dict(zip(names, r)) for r in rows]


class Contract:
    """Shared D43 shape checks; subclasses set XX."""
    XX = None

    @classmethod
    def setUpClass(cls):
        cls.mod, cls.raw, cls.t = load(cls.XX)

    def test_tables_follow_contract(self):
        self.assertGreaterEqual(len(self.t), 8)
        for raw_name in self.raw:
            self.assertRegex(raw_name, r'^[a-z][a-z0-9_]*$')
            self.assertFalse(raw_name.startswith('depth_v1_'), raw_name)
        self.assertIn('decision', self.raw)
        for name, (schema, rows) in self.t.items():
            spec = cols(schema)
            for field, kind in spec:
                self.assertRegex(field, r'^[a-z][a-z0-9_]*$')
                self.assertIn(kind, TYPES)
            self.assertEqual(spec[-1], ('sourcekey', 'string'), name)
            self.assertTrue(rows, name)
            for row in rows:
                self.assertIsInstance(row, tuple)
                self.assertEqual(len(row), len(spec), name)
                for value, (field, kind) in zip(row, spec):
                    if value is None:
                        continue
                    self.assertIs(type(value), TYPES[kind], f'{name}.{field}={value!r}')
                    if kind == 'double':
                        self.assertTrue(math.isfinite(value))

    def test_source_keys_are_unique_and_prefixed(self):
        seen = set()
        for name, (schema, rows) in self.t.items():
            if name.endswith('_decision'):
                continue  # the projection cites rows of the other tables
            for row in rows:
                key = row[-1]
                self.assertTrue(key.startswith(name[len(f'depth_v1_{self.XX}_'):] + ':'), key)
                self.assertNotIn(key, seen)
                seen.add(key)

    def test_decision_projection_contract(self):
        schema, rows = self.t[f'depth_v1_{self.XX}_decision']
        self.assertEqual(schema, DECISION_SCHEMA)
        self.assertTrue(6 <= len(rows) <= 500, len(rows))
        keys = {r[-1] for _, (_, rs) in self.t.items() for r in rs}
        ordinals = [r[0] for r in rows]
        self.assertEqual(len(set(ordinals)), len(ordinals))
        self.assertTrue(all(o > 0 for o in ordinals))
        for r in rows:
            for i in (1, 2, 3, 4, 5, 8, 9):
                self.assertTrue(r[i].strip() and len(r[i]) <= 512, (i, r))
            for i in (6, 7):
                self.assertTrue(r[i] is None or math.isfinite(r[i]))
            self.assertIn(r[9], keys)
        groups = {}
        for r in rows:
            groups.setdefault((r[4], r[5], r[1], r[2]), []).append(r[0])
        flat = [o for g in groups.values() for o in g]
        self.assertEqual(flat, sorted(flat), 'groups must be contiguous in ordinal order')
        self.assertEqual(len({(r[4], r[5], r[1], r[2], r[3]) for r in rows}), len(rows))

    def test_deterministic(self):
        again = {n: (s, list(r)) for n, (s, r) in self.mod.generate().items()}
        self.assertEqual(again, {n: (s, list(r)) for n, (s, r) in self.raw.items()})

    def test_standalone_and_offline(self):
        with open(os.path.join(GEN, f'depth_{self.XX}.py'), encoding='utf-8') as f:
            text = f.read()
        for banned in (r'\bimport\s+(os|sys|socket|random|time|urllib|http|subprocess|pyspark|requests)\b',
                       r'\bfrom\s+(os|sys|socket|random|time|urllib|pyspark)\b', r'\bopen\(', r'datetime\.now',
                       r'\.today\(', r'\butcnow\b'):
            self.assertIsNone(re.search(banned, text), banned)


def first_rows(tables, name):
    return index(tables, name)


class Executive01(Contract, unittest.TestCase):
    XX = '01'

    def test_scale(self):
        self.assertEqual(len(self.t['depth_v1_01_period'][1]), 24)
        self.assertEqual(len(self.t['depth_v1_01_unit'][1]), 16)
        self.assertEqual(len(self.t['depth_v1_01_account'][1]), 36)
        units = index(self.t, 'depth_v1_01_unit')
        self.assertEqual({u['region'] for u in units}, {'North', 'South', 'East', 'West'})
        self.assertEqual(len({u['channel'] for u in units}), 4)
        self.assertEqual(len(self.t['depth_v1_01_payment_volume'][1]), 24 * 16)
        self.assertEqual(len(self.t['depth_v1_01_balance'][1]), 24 * 16 * 36 * 3)
        self.assertEqual(len(self.t['depth_v1_01_close_revision'][1]), 24)
        self.assertEqual(index(self.t, 'depth_v1_01_period')[0]['period'], '2024-12')
        self.assertEqual(index(self.t, 'depth_v1_01_period')[-1]['period'], '2026-11')

    def test_one_signed_balance_per_grain_and_volume_not_on_accounts(self):
        bal = index(self.t, 'depth_v1_01_balance')
        grain = {(b['period'], b['unitid'], b['code'], b['scenario'], b['version']) for b in bal}
        self.assertEqual(len(grain), len(bal))
        self.assertNotIn('volume', ' '.join(c[0] for c in cols(self.t['depth_v1_01_balance'][0])))
        vol = index(self.t, 'depth_v1_01_payment_volume')
        self.assertEqual(len({(v['period'], v['unitid']) for v in vol}), len(vol))

    def test_matches_d42_reference_exactly(self):
        script = ("import { localIndustry } from './src/industry-data.mjs';"
                  "const d = await localIndustry('01'); const out = {};"
                  "for (const m of d.closedMonths) { const l = await d.ledger(m,'All','All','Month');"
                  "out[m] = { units: l.units.map(u=>[u.region,u.channel,u.planCents,u.actualCents,u.planVolumeCents,u.actualVolumeCents]),"
                  "accounts: l.accounts.map(a=>[a.code,a.planCents,a.actualCents]) }; }"
                  "console.log(JSON.stringify(out));")
        done = subprocess.run(['node', '--input-type=module', '-e', script], cwd=ROOT, capture_output=True,
                              text=True, check=True)
        ref = json.loads(done.stdout)
        units = {u['unitid']: u for u in index(self.t, 'depth_v1_01_unit')}
        vol = {(v['period'], v['unitid']): v for v in index(self.t, 'depth_v1_01_payment_volume')}
        got_u, got_a = {}, {}
        for b in index(self.t, 'depth_v1_01_balance'):
            if b['version'] != 'Approved':
                continue
            u = units[b['unitid']]
            side = 0 if b['scenario'] == 'plan' else 1
            got_u.setdefault((b['period'], u['region'], u['channel']), [0, 0])[side] += b['amount_cents']
            got_a.setdefault((b['period'], b['code']), [0, 0])[side] += b['amount_cents']
        self.assertEqual(len(ref), 24)
        for month, r in ref.items():
            for region, channel, plan, actual, pvol, avol in r['units']:
                self.assertEqual(got_u[(month, region, channel)], [plan, actual], (month, region, channel))
                v = vol[(month, f'{region}-{channel}'.upper())]
                self.assertEqual((v['plan_volume_cents'], v['actual_volume_cents']), (pvol, avol))
            for code, plan, actual in r['accounts']:
                self.assertEqual(got_a[(month, code)], [plan, actual], (month, code))

    def test_november_reversal_and_one_off(self):
        bal = index(self.t, 'depth_v1_01_balance')
        nov = [b for b in bal if b['period'] == '2026-11' and b['version'] == 'Approved']
        plan = sum(b['amount_cents'] for b in nov if b['scenario'] == 'plan')
        actual = sum(b['amount_cents'] for b in nov if b['scenario'] == 'actual')
        self.assertEqual(actual, 2281288)
        self.assertEqual(actual - plan, -83712)
        one_off = [b for b in nov if b['code'] == '6490' and b['scenario'] == 'actual' and b['amount_cents'] != 0]
        self.assertEqual([(b['unitid'], b['amount_cents']) for b in one_off], [('EAST-PARTNER', -35750)])
        vol = [v for v in index(self.t, 'depth_v1_01_payment_volume') if v['period'] == '2026-11']
        self.assertGreater(sum(v['actual_volume_cents'] for v in vol), sum(v['plan_volume_cents'] for v in vol))
        units = {u['unitid']: u['channel'] for u in index(self.t, 'depth_v1_01_unit')}
        accounts = {a['code']: a['family'] for a in index(self.t, 'depth_v1_01_account')}

        def yield_bps(side):
            net = sum(b['amount_cents'] for b in nov if b['scenario'] == side and accounts[b['code']] in ('Fees', 'Rebates'))
            return net / sum(v[f'{side}_volume_cents'] for v in vol)
        self.assertLess(yield_bps('actual'), yield_bps('plan'))
        low = {'Online', 'Partner'}
        share = lambda side: (sum(v[f'{side}_volume_cents'] for v in vol if units[v['unitid']] in low)
                              / sum(v[f'{side}_volume_cents'] for v in vol))
        self.assertGreater(share('actual'), share('plan'))

    def test_archived_version_is_separate_and_truncated(self):
        bal = index(self.t, 'depth_v1_01_balance')
        accounts = {a['code']: a['family'] for a in index(self.t, 'depth_v1_01_account')}
        pct = {'Income': 96, 'Fees': 97, 'Rebates': 104, 'Payroll': 98, 'Operating': 103, 'Costs': 95}
        approved = {(b['period'], b['unitid'], b['code']): b['amount_cents']
                    for b in bal if b['scenario'] == 'plan' and b['version'] == 'Approved'}
        archived = [b for b in bal if b['version'] == 'Original']
        self.assertEqual(len(archived), 24 * 16 * 36)
        self.assertTrue(all(b['scenario'] == 'plan' for b in archived))
        for b in archived[:2000]:
            base = approved[(b['period'], b['unitid'], b['code'])]
            self.assertEqual(b['amount_cents'], int(base * pct[accounts[b['code']]] / 100))
        self.assertEqual({r['version'] for r in index(self.t, 'depth_v1_01_budgetversion')}, {'Approved', 'Original'})

    def test_every_month_is_closed_with_revision(self):
        revs = index(self.t, 'depth_v1_01_close_revision')
        self.assertTrue(all(r['status'] == 'closed' and r['revision'] >= 1 for r in revs))
        self.assertEqual(len({r['closestamp'] for r in revs}), 24)

    def test_decision_leads_with_regional_contribution_gap(self):
        rows = index(self.t, 'depth_v1_01_decision')
        head = rows[0]
        self.assertEqual((head['metric'], head['unit'], head['period']), ('contribution', 'EUR', '2026-11'))
        first = [r for r in rows if (r['metric'], r['unit'], r['period'], r['segment']) ==
                 (head['metric'], head['unit'], head['period'], head['segment'])]
        self.assertEqual({r['entity'] for r in first}, {'North', 'South', 'East', 'West'})
        east = next(r for r in rows if r['metric'] == 'contribution' and r['period'] == '2026-11' and r['entity'] == 'East' and r['segment'] == head['segment'])
        self.assertIn('one-off', east['evidence'].lower())
        self.assertEqual(round(sum(r['scenario'] - r['baseline'] for r in first), 2), -837.12)
        units = {(r['metric'], r['unit']) for r in rows}
        self.assertTrue({('contribution', 'EUR'), ('net_fee_yield', 'bps'), ('payment_volume', 'EUR')} <= units)
        for r in rows:
            if r['metric'] == 'net_fee_yield':
                self.assertTrue(0 < r['baseline'] < 1000 and 0 < r['scenario'] < 1000)


class Retail12(Contract, unittest.TestCase):
    XX = '12'

    def test_scale(self):
        self.assertEqual(len(self.t['depth_v1_12_order'][1]), 50000)
        self.assertEqual(len(self.t['depth_v1_12_product'][1]), 300)
        self.assertEqual(len(self.t['depth_v1_12_channel'][1]), 3)
        orders = index(self.t, 'depth_v1_12_order')
        self.assertEqual(len({o['salesmonth'] for o in orders}), 12)
        self.assertEqual({o['channel'] for o in orders}, {c['channel'] for c in index(self.t, 'depth_v1_12_channel')})
        self.assertGreaterEqual(len(self.t['depth_v1_12_order_line'][1]), 100000)

    def setUp(self):
        t = self.t
        if not hasattr(self.__class__, 'ix'):
            ix = {n: index(t, n) for n in t if not n.endswith('decision')}
            self.__class__.ix = ix
            self.__class__.lines = {(l['orderid'], l['lineno']): l for l in ix['depth_v1_12_order_line']}
            self.__class__.orders = {o['orderid']: o for o in ix['depth_v1_12_order']}

    def test_foreign_keys_resolve(self):
        ix, lines, orders = self.ix, self.lines, self.orders
        products = {p['productid'] for p in ix['depth_v1_12_product']}
        promos = {p['promoid'] for p in ix['depth_v1_12_promotion']} | {'NONE'}
        vint = {(v['productid'], v['vintage']) for v in ix['depth_v1_12_cost_vintage']}
        for l in ix['depth_v1_12_order_line']:
            self.assertIn(l['orderid'], orders)
            self.assertIn(l['productid'], products)
            self.assertIn((l['productid'], l['costvintage']), vint)
        self.assertTrue(all(o['promoid'] in promos for o in orders.values()))
        for name in ('return_line', 'refund', 'recovery_value', 'discount_allocation'):
            for r in ix[f'depth_v1_12_{name}']:
                self.assertIn((r['orderid'], r['lineno']), lines)

    def test_line_allocations_reconcile_in_cents(self):
        ix = self.ix
        by_order = {}
        for l in ix['depth_v1_12_order_line']:
            self.assertEqual(l['gross_cents'], l['qty'] * l['unit_price_cents'])
            self.assertEqual(l['net_cents'], l['gross_cents'] - l['discount_cents'])
            self.assertTrue(0 <= l['discount_cents'] <= l['gross_cents'])
            self.assertGreaterEqual(l['fulfilment_cents'], 0)
            by_order.setdefault(l['orderid'], []).append(l)
        charges = {}
        for s in ix['depth_v1_12_shipment_charge']:
            charges[s['orderid']] = charges.get(s['orderid'], 0) + s['fulfilment_cents']
        self.assertEqual(set(charges), set(self.orders))
        for oid, ls in by_order.items():
            self.assertEqual(sum(l['fulfilment_cents'] for l in ls), charges[oid], oid)
        alloc = {}
        for a in ix['depth_v1_12_discount_allocation']:
            alloc[(a['orderid'], a['lineno'])] = a['discount_cents']
            self.assertGreater(a['discount_cents'], 0)
        for key, l in self.lines.items():
            self.assertEqual(alloc.get(key, 0), l['discount_cents'])

    def test_split_shipments_exist(self):
        counts = {}
        for s in self.ix['depth_v1_12_shipment_charge']:
            counts[s['orderid']] = counts.get(s['orderid'], 0) + 1
        self.assertGreater(sum(1 for c in counts.values() if c > 1), 1000)

    def test_returns_never_exceed_sold_and_refunds_are_partial_or_full(self):
        ix = self.ix
        returned = {}
        for r in ix['depth_v1_12_return_line']:
            returned[(r['orderid'], r['lineno'])] = returned.get((r['orderid'], r['lineno']), 0) + r['returned_qty']
            self.assertGreater(r['returned_qty'], 0)
            sold = self.lines[(r['orderid'], r['lineno'])]['qty']
            o = self.orders[r['orderid']]
            gap = (dt.date.fromisoformat(r['returndate']) - dt.date.fromisoformat(o['orderdate'])).days
            self.assertTrue(1 <= gap <= 30)
        for key, q in returned.items():
            self.assertLessEqual(q, self.lines[key]['qty'])
        refunds = {(r['orderid'], r['lineno'], r['returnno']): r['refund_cents'] for r in ix['depth_v1_12_refund']}
        rets = {(r['orderid'], r['lineno'], r['returnno']): r for r in ix['depth_v1_12_return_line']}
        self.assertEqual(set(refunds), set(rets))
        partial = 0
        for key, cents in refunds.items():
            l = self.lines[key[:2]]
            ceiling = l['net_cents'] * rets[key]['returned_qty'] // l['qty']
            self.assertTrue(0 <= cents <= ceiling + 1)
            partial += cents < ceiling and ceiling > 0
        self.assertGreater(partial, 100)
        cost = {(v['productid'], v['vintage']): v['unit_cost_cents'] for v in ix['depth_v1_12_cost_vintage']}
        for r in ix['depth_v1_12_recovery_value']:
            l = self.lines[(r['orderid'], r['lineno'])]
            q = next(x for x in [rets[(r['orderid'], r['lineno'], r['returnno'])]])['returned_qty']
            self.assertTrue(0 <= r['recovered_cents'] <= q * cost[(l['productid'], l['costvintage'])])

    def test_maturity_is_labelled(self):
        orders = self.orders.values()
        self.assertTrue(all(0 < o['followup_days'] <= 30 for o in orders))
        self.assertTrue(all((o['mature'] == 1) == (o['followup_days'] == 30) for o in orders))
        immature = sum(1 for o in orders if not o['mature'])
        self.assertTrue(500 < immature < 10000)
        self.assertTrue(all(o['mature'] == 1 for o in orders if o['orderdate'] < '2026-10-01'))

    def test_fully_discounted_baskets_have_no_infinite_margin(self):
        free = {}
        for l in self.ix['depth_v1_12_order_line']:
            free.setdefault(l['orderid'], []).append(l)
        zero = [oid for oid, ls in free.items() if sum(l['net_cents'] for l in ls) == 0]
        self.assertGreater(len(zero), 20)
        decision = index(self.t, 'depth_v1_12_decision')
        for r in decision:
            if r['unit'] == 'percent':
                self.assertTrue(r['baseline'] is None or abs(r['baseline']) < 1000)

    def test_decision_exposes_margin_loss_after_returns(self):
        rows = index(self.t, 'depth_v1_12_decision')
        head = rows[0]
        self.assertEqual((head['metric'], head['unit']), ('contribution', 'EUR'))
        group = [r for r in rows if (r['metric'], r['period'], r['segment']) == (head['metric'], head['period'], head['segment'])]
        self.assertGreaterEqual(len(group), 10)
        self.assertEqual(head['entity'], 'Spring Flash 40')
        self.assertLess(head['scenario'], head['baseline'])
        self.assertLess(head['scenario'], 0)
        # best selling campaign by mature orders is the one that destroys contribution
        counts = {}
        promo = {p['promoid']: p['name'] for p in index(self.t, 'depth_v1_12_promotion')}
        for o in self.orders.values():
            if o['promoid'] != 'NONE' and o['mature']:
                counts[promo[o['promoid']]] = counts.get(promo[o['promoid']], 0) + 1
        self.assertEqual(max(counts, key=counts.get), head['entity'])
        self.assertIn('returns', head['evidence'])
        self.assertTrue(any(r['segment'].startswith('immature') for r in rows))
        self.assertTrue(any(r['metric'] == 'contribution' and 'threshold' in r['segment'] for r in rows))

    def test_decision_matches_line_ledger(self):
        ix = self.ix
        cost = {(v['productid'], v['vintage']): v['unit_cost_cents'] for v in ix['depth_v1_12_cost_vintage']}
        refund, recov = {}, {}
        for r in ix['depth_v1_12_refund']:
            refund[r['orderid']] = refund.get(r['orderid'], 0) + r['refund_cents']
        for r in ix['depth_v1_12_recovery_value']:
            recov[r['orderid']] = recov.get(r['orderid'], 0) + r['recovered_cents']
        head = index(self.t, 'depth_v1_12_decision')[0]
        promo = {p['promoid']: p['name'] for p in index(self.t, 'depth_v1_12_promotion')}
        base = after = 0
        for l in ix['depth_v1_12_order_line']:
            o = self.orders[l['orderid']]
            if o['mature'] and promo.get(o['promoid']) == head['entity']:
                base += l['net_cents'] - l['qty'] * cost[(l['productid'], l['costvintage'])]
        for oid, o in self.orders.items():
            if o['mature'] and promo.get(o['promoid']) == head['entity']:
                after += o['shipping_fee_cents'] + recov.get(oid, 0) - refund.get(oid, 0)
        after += base - sum(l['fulfilment_cents'] for l in ix['depth_v1_12_order_line']
                            if self.orders[l['orderid']]['mature'] and promo.get(self.orders[l['orderid']]['promoid']) == head['entity'])
        self.assertAlmostEqual(head['baseline'], base / 100)
        self.assertAlmostEqual(head['scenario'], after / 100)


def bdays(start, end):
    d = start
    while d <= end:
        if d.weekday() < 5:
            yield d
        d += dt.timedelta(days=1)


class Commodity06(Contract, unittest.TestCase):
    XX = '06'
    A, B = '2026-11-30', '2026-12-18'

    def ix(self, name):
        key = ('ix', name)
        if key not in _CACHE:
            _CACHE[key] = index(self.t, f'depth_v1_06_{name}')
        return _CACHE[key]

    def test_scale_and_calendar(self):
        self.assertEqual(len(self.ix('contract')), 600)
        self.assertEqual(len(self.ix('commodity')), 3)
        self.assertGreaterEqual(len({c['supplierid'] for c in self.ix('contract')}), 10)
        closes = sorted({f['closedate'] for f in self.ix('fx_fixing')})
        expected = [d.isoformat() for d in bdays(dt.date(2025, 1, 1), dt.date(2026, 12, 18))]
        self.assertEqual(closes, expected)
        self.assertEqual(len({c[:7] for c in closes}), 24)
        self.assertEqual(len(self.ix('forward_curve_point')), (len(closes) * 3 * 12) - 1)

    def test_curve_has_twelve_months_per_close_and_one_missing_point(self):
        per = {}
        for p in self.ix('forward_curve_point'):
            self.assertGreater(p['price_usd_cents_per_tonne'], 0)
            per.setdefault((p['closedate'], p['commodity']), []).append(p['deliverymonth'])
        short = [k for k, v in per.items() if len(v) != 12]
        self.assertEqual(short, [('2026-08-31', 'sugar')])
        self.assertNotIn('2027-01', per[('2026-08-31', 'sugar')])

    def test_fx_direction_is_explicit(self):
        for f in self.ix('fx_fixing'):
            self.assertEqual((f['pair'], f['quote_direction']), ('EURUSD', 'USD per 1 EUR'))
            self.assertTrue(900000 < f['rate_e6'] < 1500000)
            self.assertTrue(f['observed_at'].endswith('Z'))

    def test_contracts_lines_schedule_receipts_link(self):
        contracts = {c['contractid']: c for c in self.ix('contract')}
        lines = {(l['contractid'], l['lineno']): l for l in self.ix('contract_line')}
        self.assertGreaterEqual(len(lines), 900)
        self.assertEqual({k[0] for k in lines}, set(contracts))
        sched = {(s['contractid'], s['lineno']): s for s in self.ix('delivery_schedule')}
        self.assertEqual(set(sched), set(lines))
        got = {}
        for r in self.ix('receipt'):
            key = (r['contractid'], r['lineno'])
            got[key] = got.get(key, 0) + r['received_kg']
            self.assertLessEqual(r['receiptdate'], self.B)
            self.assertGreaterEqual(r['receiptdate'], sched[key]['planned_date'])
        for key, kg in got.items():
            self.assertLessEqual(kg, lines[key]['quantity_kg'])
        fix = {(f['contractid'], f['lineno']): f for f in self.ix('price_fixing')}
        self.assertEqual(set(fix), set(lines))
        for key, line in lines.items():
            self.assertEqual(line['contract_price_usd_cents_per_tonne'], fix[key]['fixing_price_usd_cents_per_tonne'])
            self.assertEqual(sched[key]['planned_kg'], line['quantity_kg'])
            self.assertEqual(line['deliverymonth'], sched[key]['planned_date'][:7])
        self.assertTrue(any(kg < lines[k]['quantity_kg'] for k, kg in got.items()))  # partly delivered
        self.assertTrue(any(kg == lines[k]['quantity_kg'] for k, kg in got.items()))
        self.assertTrue(any(k not in got for k in lines))

    def valuation(self, close):
        return [v for v in self.ix('valuation_vintage') if v['closedate'] == close]

    def test_valuation_rows_trace_to_curve_and_fx(self):
        curve = {(p['closedate'], p['commodity'], p['deliverymonth']): p['price_usd_cents_per_tonne'] for p in self.ix('forward_curve_point')}
        fx = {f['closedate']: f['rate_e6'] for f in self.ix('fx_fixing')}
        for v in self.valuation(self.B):
            self.assertGreater(v['open_kg'], 0)
            self.assertEqual(v['status'], 'complete')
            price = curve[(self.B, v['commodity'], v['deliverymonth'])]
            self.assertEqual(v['curve_price_usd_cents_per_tonne'], price)
            self.assertEqual(v['fx_e6'], fx[self.B])
            expected = v['open_kg'] * price * 1000 / v['fx_e6']
            self.assertLessEqual(abs(v['mark_eur_cents'] - expected), 0.5 + 1e-6)

    def test_missing_curve_blocks_marks_and_is_not_zero(self):
        blocked = [v for v in self.valuation('2026-08-31') if v['status'] == 'blocked_missing_curve']
        self.assertGreater(len(blocked), 0)
        for v in blocked:
            self.assertEqual((v['commodity'], v['deliverymonth']), ('sugar', '2027-01'))
            self.assertIsNone(v['mark_eur_cents'])
            self.assertIsNone(v['mtm_eur_cents'])

    def test_delivered_commitment_leaves_open_exposure_without_profit(self):
        names = [c[0] for c in cols(self.t['depth_v1_06_valuation_vintage'][0])]
        self.assertFalse([n for n in names if 'profit' in n or 'realised' in n])
        lines = {(l['contractid'], l['lineno']): l for l in self.ix('contract_line')}
        recv = {}
        for r in self.ix('receipt'):
            recv[(r['contractid'], r['lineno'])] = recv.get((r['contractid'], r['lineno']), 0) + r['received_kg']
        done = {k for k, kg in recv.items() if kg == lines[k]['quantity_kg']}
        opened = {(v['contractid'], v['lineno']) for v in self.valuation(self.B)}
        self.assertTrue(done and not (done & opened))

    def test_open_kg_never_negative_and_matches_receipts(self):
        lines = {(l['contractid'], l['lineno']): l for l in self.ix('contract_line')}
        contracts = {c['contractid']: c['signdate'] for c in self.ix('contract')}
        recv = {}
        for r in self.ix('receipt'):
            if r['receiptdate'] <= self.B:
                recv[(r['contractid'], r['lineno'])] = recv.get((r['contractid'], r['lineno']), 0) + r['received_kg']
        want = {k: l['quantity_kg'] - recv.get(k, 0) for k, l in lines.items() if contracts[k[0]] <= self.B}
        want = {k: v for k, v in want.items() if v > 0}
        got = {(v['contractid'], v['lineno']): v['open_kg'] for v in self.valuation(self.B)}
        self.assertEqual(got, want)

    def test_decision_attribution_closes_the_bridge(self):
        rows = self.ix('decision')
        head = rows[0]
        self.assertEqual((head['metric'], head['unit']), ('mark', 'EUR'))
        self.assertIn(self.B, head['period'])
        self.assertIn(self.A, head['period'])
        by = {}
        for r in rows:
            if r['period'] == head['period'] and r['entity'] in ('cocoa', 'coffee', 'sugar') and r['metric'].startswith('mark'):
                by.setdefault(r['entity'], {})[r['metric']] = r
        self.assertEqual(set(by), {'cocoa', 'coffee', 'sugar'})
        for name, m in by.items():
            parts = ['mark_price', 'mark_fx', 'mark_volume', 'mark_new', 'mark_rounding']
            self.assertTrue(all(p in m for p in parts), (name, sorted(m)))
            total = m['mark']['baseline'] + sum(m[p]['scenario'] for p in parts)
            self.assertAlmostEqual(total, m['mark']['scenario'], places=2)
            self.assertLessEqual(abs(m['mark_rounding']['scenario']), 5.0)
            self.assertTrue(all(m[p]['baseline'] == 0.0 for p in parts))
        cocoa = by['cocoa']
        self.assertGreater(cocoa['mark_price']['scenario'], 0)
        self.assertLess(cocoa['mark_fx']['scenario'], 0)
        self.assertLess(cocoa['mark_volume']['scenario'], 0)
        self.assertLess(cocoa['mark']['scenario'], cocoa['mark']['baseline'])
        self.assertIn('delivered', cocoa['mark_volume']['evidence'])
        self.assertIn('not realised', cocoa['mark_volume']['evidence'])

    def test_decision_matches_valuation_vintages(self):
        rows = self.ix('decision')
        head = rows[0]
        for r in rows:
            if r['metric'] == 'mark' and r['period'] == head['period']:
                for close, field in ((self.A, 'baseline'), (self.B, 'scenario')):
                    total = sum(v['mark_eur_cents'] for v in self.valuation(close) if v['commodity'] == r['entity'])
                    self.assertAlmostEqual(r[field], total / 100)

    def test_decision_units_stay_separate_and_cover_uses_demand(self):
        rows = self.ix('decision')
        units = {}
        for r in rows:
            units.setdefault(r['metric'], set()).add(r['unit'])
        self.assertTrue(all(len(u) == 1 for u in units.values()), units)
        self.assertEqual(units['cover'], {'percent'})
        self.assertEqual(units['open_quantity'], {'tonne'})
        self.assertEqual(units['eurusd'], {'USD per EUR'})
        cover = [r for r in rows if r['metric'] == 'cover']
        self.assertEqual(len(cover), 36)
        demand = {(d['vintage'], d['commodity'], d['deliverymonth']): d['demand_kg'] for d in self.ix('demand_plan')}
        self.assertEqual(len({k[0] for k in demand}), 2)
        stress = {r['segment'] for r in rows if r['metric'] == 'mark' and 'stress' in r['segment']}
        self.assertEqual(len(stress), 2)
        self.assertTrue(any('price' in s for s in stress) and any('FX' in s for s in stress))


if __name__ == '__main__':
    unittest.main(verbosity=1)
