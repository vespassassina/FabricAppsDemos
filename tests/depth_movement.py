"""
Domain proofs for the D43 depth generators 05, 08 and 09.

Run: python -B tests/depth_movement.py
Standard library only. Heavy passes over the lazy tables run once and are
cached, so the whole file takes tens of seconds, not minutes.
"""
import importlib.util
import inspect
import math
import os
import unittest
from datetime import datetime, timezone
from itertools import islice

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREFIX = ""
DECISION_FIELDS = ["ordinal", "period", "segment", "entity", "metric", "unit", "baseline",
                   "scenario", "evidence", "sourcekey"]
_CACHE = {}


def load(n):
    if n not in _CACHE:
        path = os.path.join(ROOT, "fabric", "generators", "depth_%s.py" % n)
        spec = importlib.util.spec_from_file_location("depth_" + n, path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        _CACHE[n] = (mod, mod.generate())
    return _CACHE[n]


def parse_ddl(ddl):
    out = []
    for part in ddl.split(","):
        name, typ = part.split(" ")
        out.append((name, typ))
    return out


def minutes(s):
    return int(datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp()) // 60


def check_value(testcase, where, value, typ):
    if value is None:
        return
    if typ == "string":
        testcase.assertIs(type(value), str, where)
    elif typ == "long":
        testcase.assertIs(type(value), int, where)
    elif typ == "double":
        testcase.assertIs(type(value), float, where)
        testcase.assertTrue(math.isfinite(value), where)
    else:
        testcase.fail("unsupported ddl type %s" % typ)


class Contract(object):
    """Shared structural checks; subclasses set N and LAZY."""
    N = None
    LAZY = ()

    def setUp(self):
        self.mod, self.tables = load(self.N)

    def rows(self, name):
        return self.tables[PREFIX + name][1]

    def test_table_names_and_ddl(self):
        self.assertIn(PREFIX + "decision", self.tables)
        for name, (ddl, rows) in self.tables.items():
            self.assertRegex(name, r"^[a-z][a-z0-9_]*$")
            self.assertFalse(name.startswith("depth_v1_"), "seed script adds the prefix")
            for field, typ in parse_ddl(ddl):
                self.assertRegex(field, r"^[a-z][a-z0-9_]*$")
                self.assertIn(typ, ("string", "long", "double"))

    def test_rows_match_ddl_with_floats(self):
        for name, (ddl, rows) in self.mod.generate().items():
            schema = parse_ddl(ddl)
            sample = islice(rows, 3000)
            for row in sample:
                self.assertIs(type(row), tuple, name)
                self.assertEqual(len(row), len(schema), name)
                for (field, typ), v in zip(schema, row):
                    check_value(self, "%s.%s" % (name, field), v, typ)

    def test_large_tables_are_lazy_pure_iterators(self):
        for name in self.LAZY:
            rows = self.rows(name)
            self.assertTrue(inspect.isgenerator(rows), name)
            self.assertIs(iter(rows), rows)
        for name, (ddl, rows) in self.tables.items():
            if name[len(PREFIX):] not in self.LAZY:
                self.assertIsInstance(rows, list, name)

    def test_deterministic(self):
        again, third = self.mod.generate(), self.mod.generate()
        self.assertEqual(sorted(again), sorted(self.tables))
        for name, (ddl, rows) in self.tables.items():
            self.assertEqual(again[name][0], ddl)
            if name[len(PREFIX):] in self.LAZY:
                self.assertEqual(list(islice(again[name][1], 500)), list(islice(third[name][1], 500)))
            else:
                self.assertEqual(again[name][1], rows, name)

    def test_decision_contract(self):
        ddl, rows = self.tables[PREFIX + "decision"]
        self.assertEqual([f for f, _ in parse_ddl(ddl)], DECISION_FIELDS)
        self.assertTrue(6 <= len(rows) <= 500, len(rows))
        ordinals = [r[0] for r in rows]
        self.assertEqual(len(set(ordinals)), len(ordinals))
        self.assertTrue(all(o > 0 for o in ordinals))
        for r in rows:
            for i in (1, 2, 3, 4, 5, 8, 9):
                self.assertTrue(r[i].strip() and len(r[i]) <= 512, r)
            for i in (6, 7):
                self.assertTrue(r[i] is None or (type(r[i]) is float and math.isfinite(r[i])), r)
            self.assertIsNotNone(r[6], r)

    def test_decision_groups_are_contiguous_and_unit_pure(self):
        rows = self.rows("decision")
        seen, last = set(), None
        units = {}
        for r in rows:
            key = (r[4], r[5], r[1], r[2])
            if key != last:
                self.assertNotIn(key, seen, "group split: %r" % (key,))
                seen.add(key)
                last = key
            units.setdefault(r[4], set()).add(r[5])
        for metric, u in units.items():
            self.assertEqual(len(u), 1, metric)
        # entities are unique inside a group
        groups = {}
        for r in rows:
            groups.setdefault((r[4], r[5], r[1], r[2]), []).append(r[3])
        for k, v in groups.items():
            self.assertEqual(len(v), len(set(v)), k)

    def test_source_keys_identify_real_rows(self):
        keyed = {}
        for name, (ddl, rows) in self.tables.items():
            short = name[len(PREFIX):]
            if short not in self.LAZY and short != "decision":
                keyed[short] = set(r[0] for r in rows)
        for r in self.rows("decision"):
            table, _, key = r[9].partition(":")
            self.assertIn(table, keyed, r[9])
            self.assertIn(key, keyed[table], r[9])


# --------------------------------------------------------------------- 05
class Logistics(Contract, unittest.TestCase):
    N = "05"

    def test_scale(self):
        self.assertEqual(len(self.rows("shipment")), 4000)
        self.assertEqual(len(self.rows("hub")), 30)
        ship_days = set(r[6][:10] for r in self.rows("shipment"))
        self.assertGreaterEqual(len(ship_days), 85)
        counts = set(r[7] for r in self.rows("shipment"))
        self.assertEqual(counts, {1, 2, 3, 4})
        self.assertGreater(len(self.rows("milestone")), 20000)
        self.assertGreater(len(self.rows("eta_revision")), 4000)

    def test_legs_chain_and_match_counts(self):
        legs = {}
        for r in self.rows("leg"):
            legs.setdefault(r[1], []).append(r)
        for s in self.rows("shipment"):
            ls = sorted(legs[s[0]], key=lambda r: r[2])
            self.assertEqual([r[2] for r in ls], list(range(1, s[7] + 1)))
            self.assertEqual(ls[0][3], s[1])
            self.assertEqual(ls[-1][4], s[2])
            for a, b in zip(ls, ls[1:]):
                self.assertEqual(a[4], b[3])
                self.assertGreater(minutes(b[8]), minutes(a[9]))

    def test_on_time_reconciles_to_eligible_delivered(self):
        ship = {r[0]: r for r in self.rows("shipment")}
        eligible = 0
        for p in self.rows("promise"):
            delivered = ship[p[0]][5] == "delivered"
            self.assertEqual(p[4], 1 if delivered else 0)
            if delivered:
                eligible += 1
                self.assertIn(p[5], (0, 1))
                self.assertEqual(p[5], 1 if minutes(p[3]) <= minutes(p[2]) else 0)
            else:
                self.assertIsNone(p[3])
                self.assertIsNone(p[5], "no on-time status without delivery")
        self.assertGreater(eligible, 3000)
        statuses = set(s[5] for s in ship.values())
        self.assertEqual(statuses, {"delivered", "in_transit", "cancelled"})
        # decision on-time rate equals the rate recomputed from promises
        prom = {p[0]: p for p in self.rows("promise")}
        for r in self.rows("decision"):
            if r[4] != "on_time_rate":
                continue
            ck = r[9].split(":")[1]
            e = [prom[k] for k, s in ship.items()
                 if s[3] == ck and prom[k][4] == 1 and (r[1].endswith("11-29") or s[6] <= "2026-10-16T00:00:00Z")]
            self.assertAlmostEqual(r[6], 100.0 * sum(p[5] for p in e) / len(e), places=9)

    def test_unknown_etas_stay_unknown(self):
        ship = {r[0]: r for r in self.rows("shipment")}
        unknown = [r for r in self.rows("eta_revision") if r[3] is None]
        self.assertGreater(len(unknown), 10)
        for r in unknown:
            self.assertEqual(ship[r[0]][5], "in_transit")
            self.assertEqual(r[4], "feed_lost")
        # an unknown ETA is not counted late or on time anywhere
        prom = {p[0]: p for p in self.rows("promise")}
        for r in unknown:
            self.assertIsNone(prom[r[0]][5])

    def test_cancellations_antimeridian_and_missed_transfer(self):
        ship = self.rows("shipment")
        self.assertGreater(sum(1 for s in ship if s[5] == "cancelled"), 40)
        anti = [s for s in ship if s[8] == 1]
        self.assertGreaterEqual(len(anti), 5)
        hubs = {h[0]: h for h in self.rows("hub")}
        for s in anti:
            self.assertGreater(abs(hubs[s[1]][4] - hubs[s[2]][4]), 180.0)
        cw = self.rows("connection_window")
        self.assertGreater(sum(1 for w in cw if w[10] == 1), 20)
        for w in cw:
            if w[10] == 1:
                self.assertGreater(w[9], 0)
                self.assertLess(w[8], w[6])
            elif w[10] == 0:
                self.assertLessEqual(w[9], 0)
            else:
                self.assertIsNone(w[9])

    def test_reveal_pair_same_hub_only_one_misses(self):
        cw = {w[1]: w for w in self.rows("connection_window")}
        leg = {l[0]: l for l in self.rows("leg")}
        a, b = cw["S00011"], cw["S00012"]
        self.assertEqual(a[2], b[2])
        self.assertEqual((a[10], b[10]), (1, 0))

        def late(w):
            l = leg[w[3]]
            return minutes(l[11]) - minutes(l[9])
        self.assertGreater(late(b), late(a), "the missed one is not the most delayed")
        self.assertLess(a[7], b[7])

    def test_reference_cut_is_separate_six_with_one_unknown(self):
        ref = self.rows("reference_shipment")
        self.assertEqual(len(ref), 6)
        self.assertEqual(sum(1 for r in ref if r[4] is None), 1)
        self.assertEqual(sum(r[5] for r in ref), 5)
        ship_keys = set(s[0] for s in self.rows("shipment"))
        self.assertFalse(set(r[0] for r in ref) & ship_keys)

    def test_charges_are_integer_minor_units_and_projection_converts_once(self):
        ch = self.rows("freight_charge")
        legs = set(l[0] for l in self.rows("leg"))
        for c in ch:
            self.assertIs(type(c[3]), int)
            self.assertGreater(c[3], 0)
            self.assertIn(c[2], legs)
        carriers = {c[0]: c for c in self.rows("carrier")}
        ship = {s[0]: s for s in self.rows("shipment")}
        cw = [w for w in self.rows("connection_window") if w[10] == 1 and w[9] <= 120]
        hubs = {h[0]: h[1] for h in self.rows("hub")}
        for r in self.rows("decision"):
            if r[4] == "extra_cost":
                hk = r[9].split(":")[1]
                end_iso = r[1].split("/")[1] + "T23:59:59Z"
                cut_rows = [w for w in cw if w[2] == hk and (r[1].endswith("11-29") or ship[w[1]][6] <= "2026-10-16T00:00:00Z")]
                _ = end_iso
                want = sum(w[9] * carriers[w[5]][3] // 60 for w in cut_rows) / 100.0
                self.assertAlmostEqual(r[7], want, places=9)

    def test_first_decision_group_is_most_useful(self):
        d = self.rows("decision")
        self.assertEqual(d[0][4], "missed_connections")
        first_period = d[0][1]
        group = [r for r in d if r[4] == "missed_connections" and r[1] == first_period]
        base = [r[6] for r in group]
        self.assertEqual(base, sorted(base, reverse=True))
        for r in group:
            self.assertLessEqual(r[7], r[6])
        self.assertIn("hold", d[0][8].lower())


# --------------------------------------------------------------------- 08
_HB = {}


def heartbeat_pass():
    """One pass over every heartbeat: counts, ordering and last reading."""
    if "done" in _HB:
        return _HB
    mod, _ = load("08")
    tables = mod.generate()
    last = {}
    first = {}
    count = {}
    idle_plugged = 0
    bad_order = 0
    soc_out = 0
    for vk, ts, soc, plugged, kw, state in tables[PREFIX + "heartbeat"][1]:
        c = count.get(vk, 0)
        if c:
            if ts <= last[vk][0]:
                bad_order += 1
        else:
            first[vk] = ts
        count[vk] = c + 1
        last[vk] = (ts, soc, plugged, kw, state)
        if plugged == 1 and kw == 0.0:
            idle_plugged += 1
        if soc is not None and not 0.0 <= soc <= 100.0:
            soc_out += 1
    _HB.update(done=True, last=last, first=first, count=count, idle_plugged=idle_plugged,
               bad_order=bad_order, soc_out=soc_out)
    return _HB


class Fleet(Contract, unittest.TestCase):
    N = "08"
    LAZY = ("heartbeat",)

    def test_scale(self):
        self.assertEqual(len(self.rows("vehicle")), 180)
        self.assertEqual(len(self.rows("depot")), 6)
        self.assertEqual(len(self.rows("charger")), 40)
        self.assertGreater(len(self.rows("booking")), 1500)
        self.assertGreater(len(self.rows("trip")), 1200)
        self.assertGreater(len(self.rows("charge_session")), 800)
        self.assertGreater(len(self.rows("maintenance_hold")), 8)
        self.assertGreater(len(self.rows("transfer")), 15)
        self.assertEqual(len(self.rows("readiness")), 180)

    def test_heartbeat_volume_gaps_and_order(self):
        h = heartbeat_pass()
        total = sum(h["count"].values())
        self.assertLessEqual(total, 3628800)
        self.assertGreater(total, 3300000, "gaps remove some, not most, observations")
        self.assertLess(total, 3628800, "gaps exist")
        self.assertEqual(len(h["count"]), 180)
        self.assertEqual(h["bad_order"], 0)
        self.assertEqual(h["soc_out"], 0)
        self.assertGreater(h["idle_plugged"], 0, "plugged-in but not drawing exists")

    def test_no_overlap_per_vehicle_charger_and_booking_counted_once(self):
        bookings = [b for b in self.rows("booking") if b[1] is not None]
        keys = [b[0] for b in self.rows("booking")]
        self.assertEqual(len(keys), len(set(keys)))
        per = {}
        for b in bookings:
            per.setdefault(b[1], []).append((minutes(b[3]), minutes(b[4]), b[0]))
        for v, spans in per.items():
            spans.sort()
            for a, b in zip(spans, spans[1:]):
                self.assertLessEqual(a[1], b[0], "%s overlaps" % v)
        for table, col, a, b in (("charge_session", 2, 3, 4),):
            per = {}
            for s in self.rows(table):
                end = minutes(s[b]) if s[b] else 10 ** 9
                per.setdefault(s[col], []).append((minutes(s[a]), end))
            for c, spans in per.items():
                spans.sort()
                for x, y in zip(spans, spans[1:]):
                    self.assertLessEqual(x[1], y[0], "charger %s double booked" % c)
        per = {}
        for s in self.rows("charge_session"):
            end = minutes(s[4]) if s[4] else 10 ** 9
            per.setdefault(s[1], []).append((minutes(s[3]), end))
        for v, spans in per.items():
            spans.sort()
            for x, y in zip(spans, spans[1:]):
                self.assertLessEqual(x[1], y[0], "vehicle %s in two sessions" % v)
        trips = {t[1]: t for t in self.rows("trip")}
        self.assertEqual(len(trips), len(self.rows("trip")))

    def test_readiness_reasons_follow_the_facts(self):
        h = heartbeat_pass()
        cut = minutes(self.rows("readiness")[0][2])
        open_vehicles = set(s[1] for s in self.rows("charge_session") if s[4] is None)
        holds = {}
        for m in self.rows("maintenance_hold"):
            holds.setdefault(m[1], []).append((minutes(m[2]), minutes(m[3])))
        reasons = set()
        for r in self.rows("readiness"):
            vk, dk, asof, soc, seen, eligible, reason = r
            reasons.add(reason)
            last = h["last"][vk]
            self.assertEqual(seen, last[0])
            self.assertEqual(soc, last[1])
            stale = cut - minutes(last[0]) > 30
            if stale:
                self.assertEqual((eligible, reason), (0, "stale_telemetry"))
            if reason == "ready":
                self.assertEqual(eligible, 1)
                self.assertFalse(stale)
                self.assertNotIn(vk, open_vehicles)
                self.assertGreaterEqual(soc, 50.0)
            else:
                self.assertEqual(eligible, 0)
            if vk in open_vehicles and not stale:
                self.assertIn(reason, ("open_session", "in_transfer", "maintenance_hold"))
        self.assertTrue({"ready", "stale_telemetry", "open_session", "low_battery",
                         "maintenance_hold", "in_transfer"} <= reasons, reasons)
        plugged_idle = [v for v, l in h["last"].items() if l[2] == 1 and l[3] == 0.0]
        for v in plugged_idle:
            self.assertEqual(
                [r for r in self.rows("readiness") if r[0] == v][0][5], 0,
                "plugged-in but idle car is not ready")

    def test_stale_readings_remain_unknown(self):
        stale = [r for r in self.rows("readiness") if r[6] == "stale_telemetry"]
        self.assertGreaterEqual(len(stale), 3)
        for r in stale:
            self.assertEqual(r[5], 0)

    def test_reveal_enough_parked_not_enough_eligible(self):
        d = self.rows("decision")
        by = {}
        for r in d:
            if r[4] in ("pickups_due", "parked_cars", "eligible_cars"):
                by.setdefault(r[3], {})[r[4]] = r
        hit = [e for e, m in by.items()
               if m["parked_cars"][6] >= m["pickups_due"][6] > m["eligible_cars"][6]]
        self.assertTrue(hit, by)
        due = {}
        for b in self.rows("booking"):
            if b[5] == "reserved":
                due[b[2]] = due.get(b[2], 0) + 1
        depots = {x[0]: x[1] for x in self.rows("depot")}
        for e, m in by.items():
            key = [k for k, n in depots.items() if n == e][0]
            self.assertEqual(m["pickups_due"][6], float(due.get(key, 0)))
            self.assertEqual(m["pickups_due"][6], m["pickups_due"][7])
            self.assertEqual(m["eligible_cars"][6], float(sum(
                1 for r in self.rows("readiness") if r[1] == key and r[5] == 1)))
            self.assertGreaterEqual(m["eligible_cars"][7], m["eligible_cars"][6])
        total_due = sum(m["pickups_due"][6] for m in by.values())
        self.assertEqual(total_due, float(sum(due.values())), "each pickup counted once")

    def test_shortfall_slots_first_group_is_worst(self):
        d = self.rows("decision")
        self.assertEqual(d[0][4], "shortfall")
        short = [r for r in d if r[4] == "shortfall"]
        self.assertEqual(len(set(r[1] for r in short)), 12)
        first = max(r[6] for r in short if r[1] == d[0][1])
        self.assertEqual(first, max(r[6] for r in short))
        for r in short:
            self.assertGreaterEqual(r[6], r[7])


# --------------------------------------------------------------------- 09
_ROOMS = {}


def room_pass():
    if "done" in _ROOMS:
        return _ROOMS
    mod, _ = load("09")
    tables = mod.generate()
    count, last, sensors, unknown, remap_sensors = {}, {}, {}, 0, set()
    bad = 0
    total = 0
    for room, ts, sensor, occ in tables[PREFIX + "occupancy_reading"][1]:
        total += 1
        if room in last and ts <= last[room]:
            bad += 1
        last[room] = ts
        count[room] = count.get(room, 0) + 1
        sensors.setdefault(room, set()).add(sensor)
        if occ is None:
            unknown += 1
    _ROOMS.update(done=True, count=count, sensors=sensors, unknown=unknown, bad=bad, total=total)
    return _ROOMS


class Building(Contract, unittest.TestCase):
    N = "09"
    LAZY = ("occupancy_reading", "meter_interval")

    def test_scale(self):
        self.assertEqual(len(self.rows("building")), 2)
        floors = set((r[2], r[3]) for r in self.rows("space_version"))
        self.assertEqual(len(floors), 10)
        current = [r for r in self.rows("space_version") if r[7] is None]
        self.assertEqual(len(current), 120)
        self.assertGreater(len(self.rows("space_version")), 120, "a remapped room has two versions")

    def test_room_interval_volume(self):
        p = room_pass()
        self.assertEqual(p["total"], 345600)
        self.assertEqual(len(p["count"]), 120)
        self.assertEqual(set(p["count"].values()), {2880})
        self.assertEqual(p["bad"], 0)
        self.assertGreater(p["unknown"], 1000, "unknown occupancy is stored, not vacant")

    def test_room_remap_moves_zone_and_sensor_without_gap_in_keys(self):
        sv = {}
        for r in self.rows("space_version"):
            sv.setdefault(r[0], []).append(r)
        remapped = [k for k, v in sv.items() if len(v) > 1]
        self.assertEqual(len(remapped), 1)
        v1, v2 = sorted(sv[remapped[0]], key=lambda r: r[1])
        self.assertNotEqual(v1[4], v2[4])
        self.assertEqual(v1[7], v2[6])
        self.assertEqual(len(room_pass()["sensors"][remapped[0]]), 2)
        sa = [r for r in self.rows("sensor_assignment") if r[1] == remapped[0]]
        self.assertEqual(len(sa), 2)

    def test_meter_energy_counted_once_with_resets(self):
        mod, _ = load("09")
        tables = mod.generate()
        prev, resets, n, total_by = {}, {}, 0, {}
        for meter, ts, reg, kwh, reset in tables[PREFIX + "meter_interval"][1]:
            n += 1
            if meter in prev:
                if reset == 1:
                    resets[meter] = resets.get(meter, 0) + 1
                    self.assertLess(reg, prev[meter])
                elif kwh is not None:
                    self.assertAlmostEqual(reg, prev[meter] + kwh, places=3)
            prev[meter] = reg
            total_by[meter] = total_by.get(meter, 0) + 1
        self.assertEqual(n, 14 * 2880)
        self.assertEqual(set(total_by.values()), {2880})
        self.assertGreaterEqual(len(resets), 2)

    def test_allocations_sum_to_100_with_explicit_unallocated(self):
        by = {}
        for e, z, pct in self.rows("serves_zone"):
            by.setdefault(e, []).append((z, pct))
        self.assertEqual(len(by), 4)
        for e, zs in by.items():
            self.assertEqual(sum(p for _, p in zs), 100, e)
            self.assertIn("UNALLOCATED", [z for z, _ in zs])
        floors = set(z.split("-")[1] for z, _ in by["AHU-B1-2"] if z != "UNALLOCATED")
        self.assertGreaterEqual(len(floors), 2, "shared air handler serves several floors")
        self.assertEqual(len(self.rows("tariff")), 2)
        for t in self.rows("tariff"):
            self.assertIs(type(t[4]), int)

    def test_shared_load_claims_only_the_attributable_share(self):
        mod, tables = load("09")
        d = {(r[3], r[4]): r for r in self.rows("decision") if r[1] == "2026-11-15/2026-12-14"}
        kwh1, kwh2 = d[("AHU-B1-1", "afterhours_kwh")], d[("AHU-B1-2", "afterhours_kwh")]
        frac1 = (kwh1[6] - kwh1[7]) / kwh1[6]
        frac2 = (kwh2[6] - kwh2[7]) / kwh2[6]
        self.assertGreater(frac1, 0.0)
        self.assertLess(frac2, frac1)
        self.assertIn("shared", kwh2[8].lower())
        self.assertIn("unallocated", kwh2[8].lower())
        for (entity, metric), r in d.items():
            if metric == "afterhours_cost":
                self.assertEqual(r[5], "EUR")
                self.assertLessEqual(r[7], r[6] + 1e-9)
            if metric == "afterhours_kwh":
                self.assertEqual(r[5], "kWh")

    def test_decision_energy_matches_meter_rows(self):
        mod, _ = load("09")
        tables = mod.generate()
        bld = {r[0]: r for r in self.rows("building")}
        meters = {r[0]: r for r in self.rows("meter")}
        sums_full, sums_half = {}, {}
        half_cut = minutes("2026-11-30T00:00:00Z")
        for meter, ts, reg, kwh, reset in tables[PREFIX + "meter_interval"][1]:
            if kwh is None:
                continue
            off = bld[meters[meter][2]][3]
            m_utc = minutes(ts)
            local = m_utc + off
            dow = (local // 1440 + 3) % 7  # 1970-01-01 was a Thursday; Monday is 0
            mod_ = local % 1440
            after = dow >= 5 or not (7 * 60 <= mod_ < 19 * 60)
            if after:
                sums_full[meter] = sums_full.get(meter, 0.0) + kwh
                if m_utc < half_cut:
                    sums_half[meter] = sums_half.get(meter, 0.0) + kwh
        seen = 0
        for r in self.rows("decision"):
            if r[4] == "afterhours_kwh":
                seen += 1
                target = sums_full if r[1] == "2026-11-15/2026-12-14" else sums_half
                self.assertAlmostEqual(r[6], target[r[9].split(":")[1]], places=3)
        self.assertEqual(seen, 28)

    def test_unknown_occupancy_is_not_vacant_in_projection(self):
        ms = [r for r in self.rows("decision") if r[4] == "unknown_occupancy_share"]
        self.assertGreaterEqual(len(ms), 10)
        self.assertTrue(any(r[6] > 0.0 for r in ms))
        for r in ms:
            self.assertEqual(r[5], "percent")
            self.assertTrue(0.0 <= r[6] <= 100.0)


if __name__ == "__main__":
    unittest.main(verbosity=1)
