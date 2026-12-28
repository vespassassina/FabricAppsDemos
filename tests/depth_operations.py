"""Domain proofs for the expanded operations snapshots (experiences 03, 04, 15).

Run: python -B tests/depth_operations.py
Every expectation is recomputed here from the generated tables, not from the
generators' own helper functions.
"""
import ast
import importlib.util
import math
import os
import unittest
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GEN = os.path.join(ROOT, "fabric", "generators")
DECISION_SCHEMA = (
    "ordinal long,period string,segment string,entity string,metric string,"
    "unit string,baseline double,scenario double,evidence string,sourcekey string"
)
TYPES = {"string": str, "long": int, "double": float}
ALLOWED_IMPORTS = {"datetime", "functools", "math"}
_CACHE = {}


def load(xx):
    """Generate once per module and materialise every table as a list."""
    if xx in _CACHE:
        return _CACHE[xx]
    path = os.path.join(GEN, "depth_%s.py" % xx)
    spec = importlib.util.spec_from_file_location("depth_" + xx, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    raw = mod.generate()
    out = {}
    for name, (schema, rows) in raw.items():
        cols = [c.split(" ") for c in schema.split(",")]
        out[name] = {"schema": schema, "raw": rows, "cols": cols, "rows": list(rows)}
    _CACHE[xx] = out
    return out


def dicts(t):
    names = [c[0] for c in t["cols"]]
    return [dict(zip(names, r)) for r in t["rows"]]


def epoch(s):
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp()


def union_minutes(intervals):
    total, end = 0.0, None
    for a, b in sorted(intervals):
        if end is None or a > end:
            total += b - a
            end = b
        elif b > end:
            total += b - end
            end = b
    return total / 60.0


class Contract(object):
    """Shape checks shared by the three modules."""
    xx = None

    @classmethod
    def setUpClass(cls):
        cls.t = load(cls.xx)

    def table(self, suffix):
        return self.t[suffix]

    def test_standalone_source(self):
        with open(os.path.join(GEN, "depth_%s.py" % self.xx), encoding="utf-8") as fh:
            src = fh.read()
        tree = ast.parse(src)
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                mods = {a.name.split(".")[0] for a in node.names}
            elif isinstance(node, ast.ImportFrom):
                mods = {(node.module or "").split(".")[0]}
            else:
                continue
            self.assertTrue(mods <= ALLOWED_IMPORTS, mods)
        for banned in ("open(", ".now(", ".today(", "random", "socket", "os."):
            self.assertNotIn(banned, src)

    def test_tables_typed_and_prefixed(self):
        self.assertGreaterEqual(len(self.t), 8)
        for name, t in self.t.items():
            self.assertRegex(name, r"^[a-z][a-z0-9_]*$")
            self.assertFalse(name.startswith("depth_v1_"), "keys are unprefixed; depth_seed.prepare adds it")
            for n, typ in t["cols"]:
                self.assertRegex(n, r"^[a-z][a-z0-9_]*$")
                self.assertIn(typ, TYPES)
            self.assertGreater(len(t["rows"]), 0, name)
            for r in t["rows"]:
                self.assertIsInstance(r, tuple)
                self.assertEqual(len(r), len(t["cols"]), name)
                for v, (n, typ) in zip(r, t["cols"]):
                    if v is None:
                        continue
                    self.assertIs(type(v), TYPES[typ], "%s.%s=%r" % (name, n, v))
                    if typ == "double":
                        self.assertTrue(math.isfinite(v))

    def test_decision_contract(self):
        d = self.table("decision")
        self.assertEqual(d["schema"], DECISION_SCHEMA)
        rows = dicts(d)
        self.assertTrue(6 <= len(rows) <= 500)
        ords = [r["ordinal"] for r in rows]
        self.assertEqual(len(set(ords)), len(ords))
        self.assertTrue(all(o > 0 for o in ords))
        self.assertEqual(ords, sorted(ords))
        keys = {}
        for name, t in self.t.items():
            keys[name] = None
        for r in rows:
            for f in ("period", "segment", "entity", "metric", "unit", "evidence", "sourcekey"):
                self.assertTrue(r[f].strip() and len(r[f]) <= 512, (f, r))
            for f in ("baseline", "scenario"):
                self.assertTrue(r[f] is None or math.isfinite(r[f]))
            tname, key = r["sourcekey"].split(":", 1)
            self.assertIn(tname, self.t)
            if keys[tname] is None:
                keys[tname] = {row[0] for row in self.t[tname]["rows"]}
            self.assertIn(key, keys[tname], r["sourcekey"])

    def test_deterministic(self):
        spec = importlib.util.spec_from_file_location(
            "again", os.path.join(GEN, "depth_%s.py" % self.xx))
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        again = m.generate()
        self.assertEqual(set(again), set(self.t))
        for name, (schema, rows) in again.items():
            self.assertEqual(schema, self.t[name]["schema"])
            mine = self.t[name]["rows"]
            if len(mine) > 20000:
                self.assertEqual(len(rows), len(mine))
                it = iter(rows)
                self.assertEqual([next(it) for _ in range(500)], mine[:500])
            else:
                self.assertEqual(list(rows), mine)

    def test_large_tables_lazy_and_reiterable(self):
        big = [n for n, t in self.t.items() if len(t["rows"]) > 20000]
        if not big:
            self.skipTest("no table above 20,000 rows in this experience")
        for n in big:
            raw = self.t[n]["raw"]
            self.assertNotIsInstance(raw, (list, tuple))
            self.assertEqual(len(raw), len(self.t[n]["rows"]))
            self.assertEqual(next(iter(raw)), next(iter(raw)))

    def test_unique_first_column(self):
        for name, t in self.t.items():
            if name == "decision":
                continue
            ids = [r[0] for r in t["rows"]]
            self.assertEqual(len(ids), len(set(ids)), name)


class Test03(Contract, unittest.TestCase):
    xx = "03"

    def test_scale(self):
        self.assertEqual(len({r[1] for r in self.table("asset")["rows"]}), 4)
        self.assertEqual(len(self.table("asset")["rows"]), 80)
        self.assertEqual(len(self.table("stop_interval")["rows"]), 120)
        events = sum(len(self.table(n)["rows"])
                     for n in ("signal_reading", "alarm", "stop_interval", "inspection"))
        self.assertTrue(58000 <= events <= 62000, events)
        runs = dicts(self.table("production_run"))
        first = min(epoch(r["start_ts"]) for r in runs)
        last = max(epoch(r["end_ts"]) for r in runs)
        self.assertAlmostEqual((last - first) / 86400.0, 90.0, delta=0.01)

    def test_links(self):
        assets = {r["asset_id"]: r for r in dicts(self.table("asset"))}
        runs = {r["run_id"]: r for r in dicts(self.table("production_run"))}
        lots = {r[0] for r in self.table("material_lot")["rows"]}
        for r in runs.values():
            self.assertIn(r["lot_id"], lots)
            self.assertEqual(assets[r["monitored_asset_id"]]["line_id"], r["line_id"])
        stops = {r["stop_id"]: r for r in dicts(self.table("stop_interval"))}
        for s in stops.values():
            self.assertEqual(assets[s["asset_id"]]["line_id"], s["line_id"])
            self.assertEqual(runs[s["run_id"]]["line_id"], s["line_id"])
        for r in dicts(self.table("inspection")) + dicts(self.table("hypothesis_evidence")):
            self.assertIn(r["stop_id"], stops)
        for r in dicts(self.table("signal_reading"))[:5000]:
            self.assertIn(r["run_id"], runs)

    def test_event_time_and_first_known_time(self):
        for tname, ev, fk in (("signal_reading", "event_ts", "first_known_ts"),
                              ("alarm", "raised_ts", "first_known_ts"),
                              ("inspection", "inspected_ts", "first_known_ts")):
            rows = dicts(self.table(tname))
            self.assertTrue(all(epoch(r[fk]) >= epoch(r[ev]) for r in rows), tname)
        late = [r for r in dicts(self.table("signal_reading"))
                if epoch(r["first_known_ts"]) - epoch(r["event_ts"]) > 3600]
        self.assertGreater(len(late), 100)

    def test_overlapping_stops_count_once_per_line(self):
        stops = dicts(self.table("stop_interval"))
        overlaps = 0
        for line in {s["line_id"] for s in stops}:
            iv = sorted((epoch(s["start_ts"]), epoch(s["end_ts"]))
                        for s in stops if s["line_id"] == line)
            overlaps += sum(1 for a, b in zip(iv, iv[1:]) if b[0] < a[1])
        self.assertGreaterEqual(overlaps, 8)
        dec = [r for r in dicts(self.table("decision")) if r["metric"] == "Downtime minutes"]
        self.assertTrue(dec)
        some_difference = False
        for r in dec:
            sel = [s for s in stops if s["line_id"] == r["entity"]
                   and s["start_ts"][:7] == r["period"]]
            iv = [(epoch(s["start_ts"]), epoch(s["end_ts"])) for s in sel]
            self.assertAlmostEqual(r["baseline"], union_minutes(iv), places=6)
            self.assertAlmostEqual(r["scenario"], sum(b - a for a, b in iv) / 60.0, places=6)
            self.assertLessEqual(r["baseline"], r["scenario"])
            some_difference |= r["baseline"] < r["scenario"]
        self.assertTrue(some_difference)

    def test_late_inspection_absent_at_original_cutoff(self):
        stops = {s["stop_id"]: s for s in dicts(self.table("stop_interval"))}
        insp = dicts(self.table("inspection"))
        late = [i for i in insp
                if epoch(i["first_known_ts"]) > epoch(stops[i["stop_id"]]["original_cutoff_ts"])]
        self.assertGreaterEqual(len(late), 10)
        for r in dicts(self.table("decision")):
            if r["metric"] != "Inspections available":
                continue
            mine = [i for i in insp if stops[i["stop_id"]]["line_id"] == r["entity"]]
            known = [i for i in mine
                     if epoch(i["first_known_ts"]) <= epoch(stops[i["stop_id"]]["original_cutoff_ts"])]
            self.assertEqual(r["baseline"], float(len(known)))
            self.assertEqual(r["scenario"], float(len(mine)))
        self.assertTrue(any(r["baseline"] < r["scenario"] for r in dicts(self.table("decision"))
                            if r["metric"] == "Inspections available"))

    def test_second_signal_separates_spike_runs(self):
        stops = dicts(self.table("stop_interval"))
        bearing = {s["run_id"] for s in stops if s["cause_code"] == "bearing_seizure"}
        self.assertEqual(len(bearing), 12)
        peaks = {}
        for r in dicts(self.table("signal_reading")):
            if r["asset_id"] == "a-028":
                k = (r["run_id"], r["signal_name"])
                peaks[k] = max(peaks.get(k, -1e9), r["value"])
        stopped = {s["run_id"] for s in stops}
        healthy_hot = {run for (run, sig), v in peaks.items()
                       if sig == "temperature" and v > 85 and run not in stopped}
        self.assertGreaterEqual(len(healthy_hot), 3)
        t_b = sum(peaks[(r, "temperature")] for r in bearing) / len(bearing)
        t_h = sum(peaks[(r, "temperature")] for r in healthy_hot) / len(healthy_hot)
        v_b = sum(peaks[(r, "vibration")] for r in bearing) / len(bearing)
        v_h = sum(peaks[(r, "vibration")] for r in healthy_hot) / len(healthy_hot)
        self.assertLess(abs(t_b - t_h), 3.0)
        self.assertGreater(v_b - v_h, 2.0)
        dec = {r["metric"]: r for r in dicts(self.table("decision"))}
        self.assertAlmostEqual(dec["Peak temperature before stop"]["scenario"], t_b, places=6)
        self.assertAlmostEqual(dec["Peak temperature before stop"]["baseline"], t_h, places=6)
        self.assertAlmostEqual(dec["Peak vibration before stop"]["scenario"], v_b, places=6)
        self.assertEqual(dicts(self.table("decision"))[0]["metric"], "Peak vibration before stop")

    def test_correlation_never_confirmed_without_assessment(self):
        ev = dicts(self.table("hypothesis_evidence"))
        stops = {s["stop_id"]: s for s in dicts(self.table("stop_interval"))}
        self.assertTrue(any(e["assessment"] == "confirmed" for e in ev))
        for e in ev:
            self.assertIn(e["assessment"], ("unassessed", "confirmed", "rejected"))
            self.assertEqual(e["assessed_by"] is not None, e["assessment"] != "unassessed")
        open_ids = [s["stop_id"] for s in stops.values() if s["case_status"] == "open"]
        self.assertEqual(len(open_ids), 1)
        self.assertTrue(all(e["assessment"] == "unassessed" for e in ev if e["stop_id"] in open_ids))
        self.assertFalse([i for i in dicts(self.table("inspection")) if i["stop_id"] in open_ids])
        for r in dicts(self.table("decision")):
            if r["metric"] == "Explicitly assessed as confirmed":
                n = sum(1 for e in ev if e["hypothesis"] == r["entity"] and e["assessment"] == "confirmed")
                self.assertEqual(r["scenario"], float(n))
                self.assertEqual(r["baseline"], 0.0)

    def test_contradicting_evidence_known_later(self):
        stops = {s["stop_id"]: s for s in dicts(self.table("stop_interval"))}
        ev = dicts(self.table("hypothesis_evidence"))
        for r in dicts(self.table("decision")):
            if r["metric"] != "Contradicting evidence known":
                continue
            mine = [e for e in ev if e["hypothesis"] == r["entity"] and e["direction"] == "contradicts"]
            at_cut = [e for e in mine
                      if epoch(e["first_known_ts"]) <= epoch(stops[e["stop_id"]]["original_cutoff_ts"])]
            self.assertEqual(r["baseline"], float(len(at_cut)))
            self.assertEqual(r["scenario"], float(len(mine)))
        h1 = [r for r in dicts(self.table("decision"))
              if r["metric"] == "Contradicting evidence known" and r["entity"] == "H1 drive overheating"][0]
        self.assertEqual(h1["baseline"], 0.0)
        self.assertGreater(h1["scenario"], 0.0)

    def test_money_converted_once(self):
        stops = dicts(self.table("stop_interval"))
        self.assertTrue(all(type(s["cost_minor"]) is int for s in stops))
        for r in dicts(self.table("decision")):
            if r["metric"] != "Stop cost":
                continue
            mine = [s for s in stops if s["line_id"] == r["entity"]]
            self.assertAlmostEqual(r["scenario"], sum(s["cost_minor"] for s in mine) / 100.0)
            self.assertAlmostEqual(
                r["baseline"], sum(s["cost_minor"] for s in mine if s["case_status"] == "closed") / 100.0)
            self.assertEqual(r["unit"], "EUR")


class Test04(Contract, unittest.TestCase):
    xx = "04"
    TARGET = ("2026-12-20", "B")

    def shift_rows(self):
        return dicts(self.table("shift_result"))

    def test_scale(self):
        cal = dicts(self.table("shift_calendar"))
        self.assertEqual(len(cal), 6 * 3 * 28)
        self.assertEqual(len({c["line_id"] for c in cal}), 6)
        self.assertEqual(len({c["shift_date"] for c in cal}), 28)
        ctr = self.table("replay_counter_reading")["rows"]
        keys = {r[1] for r in ctr}
        self.assertEqual(len(keys), 6 * 7 * 8640)
        self.assertGreater(len(ctr), len(keys))
        # one heartbeat a minute, minus the 360 minutes line-d lost telemetry
        self.assertEqual(len(self.table("replay_device_heartbeat")["rows"]), 6 * 7 * 1440 - 360)

    def test_replay_never_live(self):
        man = dicts(self.table("replay_manifest"))
        self.assertEqual(len(man), 1)
        self.assertEqual(man[0]["mode"], "replay")
        self.assertEqual(man[0]["is_live"], 0)
        self.assertEqual(man[0]["interval_seconds"], 10)
        self.assertTrue(all(r[2] == man[0]["replay_id"] for r in self.table("replay_counter_reading")["rows"][:2000]))
        live_names = [n for n in self.t if "live" in n]
        self.assertEqual(live_names, ["live_test_event"])
        lt = dicts(self.table("live_test_event"))
        self.assertTrue(lt and all(r["channel"] == "test" for r in lt))
        replay_keys = {r[1] for r in self.table("replay_counter_reading")["rows"]}
        self.assertFalse(replay_keys & {r["test_event_id"] for r in lt})
        for r in dicts(self.table("decision")):
            self.assertIn("not live", r["evidence"].lower())
            self.assertIn("replay", r["evidence"].lower())

    def test_duplicates_share_event_key(self):
        seen = {}
        dup = 0
        for r in self.table("replay_counter_reading")["rows"]:
            if r[1] in seen:
                dup += 1
                self.assertEqual(seen[r[1]], r[2:])
            seen[r[1]] = r[2:]
        self.assertGreater(dup, 100)

    def test_ten_second_cadence(self):
        ctr = [r for r in self.table("replay_counter_reading")["rows"]
               if r[3] == "line-a" and r[1]]
        ts = sorted({epoch(r[5]) for r in ctr})
        self.assertEqual(len(ts), 7 * 8640)
        self.assertTrue(all(b - a == 10 for a, b in zip(ts, ts[1:])))
        self.assertEqual(ts[-1] - ts[0], 7 * 86400 - 10)

    def target(self, line):
        return [s for s in self.shift_rows()
                if (s["shift_date"], s["shift_code"]) == self.TARGET and s["line_id"] == line][0]

    def test_zero_is_not_missing(self):
        c, d = self.target("line-c"), self.target("line-d")
        self.assertIsInstance(c["total_units"], int)
        self.assertIsNone(d["total_units"])
        self.assertIsNone(d["good_units"])
        self.assertEqual(d["telemetry_status"], "lost")
        self.assertEqual(c["telemetry_status"], "ok")
        ctr = self.table("replay_counter_reading")["rows"]
        sid_c, sid_d = c["shift_id"], d["shift_id"]
        rc = sorted({r[5]: r[6] for r in ctr if r[4] == sid_c}.items())
        rd = sorted({r[5]: r[6] for r in ctr if r[4] == sid_d}.items())
        run = best = 0
        for a, b in zip(rc, rc[1:]):
            run = run + 1 if a[1] == b[1] else 0
            best = max(best, run)
        self.assertGreater(best, 1000)  # 170 flat minutes at ten seconds, zero not missing
        self.assertTrue(all(v is not None for _, v in rc))
        missing = [v for t, v in rd if v is None]
        self.assertGreaterEqual(len(missing), 120 * 6)
        self.assertTrue(all(v is None for t, v in rd[120 * 6:]))
        self.assertTrue(all(v is not None for t, v in rd[:120 * 6]))
        hb = dicts(self.table("replay_device_heartbeat"))
        cal = {x["shift_id"]: x for x in dicts(self.table("shift_calendar"))}
        def beats(line, sid):
            lo = epoch(cal[sid]["start_ts"]); hi = epoch(cal[sid]["end_ts"])
            return sum(1 for h in hb if h["line_id"] == line and lo <= epoch(h["event_ts"]) < hi)
        self.assertEqual(beats("line-c", sid_c), 480)
        self.assertEqual(beats("line-d", sid_d), 120)
        dec = {(r["entity"], r["metric"]): r for r in dicts(self.table("decision"))
               if r["period"] == self.TARGET[0]}
        good_d = dec[("line-d", "Good units")]
        self.assertIsNone(good_d["scenario"])
        self.assertIsNotNone(dec[("line-c", "Good units")]["scenario"])
        self.assertEqual(dec[("line-d", "Heartbeat coverage")]["scenario"], 25.0)
        self.assertEqual(dec[("line-c", "Heartbeat coverage")]["scenario"], 100.0)

    def test_breaks_and_changeover_inside_planned_time(self):
        cal = {c["shift_id"]: c for c in dicts(self.table("shift_calendar"))}
        saw_changeover = False
        for s in self.shift_rows():
            c = cal[s["shift_id"]]
            self.assertEqual(epoch(c["end_ts"]) - epoch(c["start_ts"]), 8 * 3600)
            self.assertEqual(s["planned_minutes"], 480 - s["break_minutes"])
            self.assertGreater(s["break_minutes"], 0)
            if s["operating_minutes"] is not None:
                self.assertEqual(s["planned_minutes"],
                                 s["operating_minutes"] + s["changeover_minutes"] + s["stop_minutes"])
            saw_changeover |= s["changeover_minutes"] > 0
        self.assertTrue(saw_changeover)
        dt = dicts(self.table("downtime_reason"))
        by = {}
        for d in dt:
            by[d["shift_id"]] = by.get(d["shift_id"], 0) + d["minutes"]
        for s in self.shift_rows():
            if s["stop_minutes"] is not None:
                self.assertEqual(by.get(s["shift_id"], 0), s["stop_minutes"])
            else:
                self.assertNotIn(s["shift_id"], by)

    def test_oee_from_components_and_loss_identity(self):
        rows = [s for s in self.shift_rows() if s["total_units"] is not None]
        for s in rows:
            a = s["operating_minutes"] / s["planned_minutes"]
            p = s["total_units"] * s["ideal_seconds"] / (s["operating_minutes"] * 60.0)
            q = s["good_units"] / s["total_units"]
            self.assertAlmostEqual(a * p * q, s["good_units"] * s["ideal_seconds"] / (s["planned_minutes"] * 60.0), places=9)
            self.assertEqual(s["good_units"], s["total_units"] - s["rejected_units"])
            self.assertLessEqual(p, 1.0)
        dec = {(r["entity"], r["metric"]): r for r in dicts(self.table("decision"))
               if r["period"] == self.TARGET[0]}
        for line in ("line-a", "line-b", "line-c", "line-e", "line-f"):
            plan = dec[(line, "Good units")]["baseline"]
            good = dec[(line, "Good units")]["scenario"]
            parts = sum(dec[(line, m)]["scenario"] for m in
                        ("Availability loss", "Speed loss", "Quality loss"))
            self.assertAlmostEqual(plan - good, parts, places=6)
        self.assertIsNone(dec[("line-d", "Availability loss")]["scenario"])
        # OEE row is recomputed from summed components, not an average of percentages
        for line in ("line-a", "line-b", "line-e"):
            prior = [s for s in self.shift_rows() if s["line_id"] == line and s["shift_code"] == "B"
                     and s["shift_date"] != self.TARGET[0] and s["total_units"] is not None]
            comp = (sum(s["good_units"] * s["ideal_seconds"] for s in prior)
                    / sum(s["planned_minutes"] * 60.0 for s in prior))
            parts = [(s["operating_minutes"] / s["planned_minutes"],
                      s["total_units"] * s["ideal_seconds"] / (s["operating_minutes"] * 60.0),
                      s["good_units"] / s["total_units"]) for s in prior]
            mean = [sum(p[j] for p in parts) / len(parts) for j in range(3)]
            avg = mean[0] * mean[1] * mean[2]  # the wrong way: averaging component percentages
            r = dec[(line, "OEE")]
            self.assertAlmostEqual(r["baseline"], comp * 100.0, places=6)
            self.assertNotAlmostEqual(r["baseline"], avg * 100.0, places=9)

    def test_counters_match_shift_totals_and_quality(self):
        ctr = self.table("replay_counter_reading")["rows"]
        last = {}
        for r in ctr:
            if r[6] is not None:
                last[r[4]] = max(last.get(r[4], -1), r[6])
        checks = {}
        for q in dicts(self.table("quality_check")):
            if q["rejected_units"] is not None:
                checks[q["shift_id"]] = checks.get(q["shift_id"], 0) + q["rejected_units"]
        seen = 0
        for s in self.shift_rows():
            if s["total_units"] is not None:
                self.assertEqual(checks[s["shift_id"]], s["rejected_units"])
            if s["shift_id"] in last and s["telemetry_status"] == "ok":
                self.assertEqual(last[s["shift_id"]], s["total_units"])
                seen += 1
        self.assertEqual(seen, 6 * 21 - 1)

    def test_first_row_is_the_reveal(self):
        first = dicts(self.table("decision"))[0]
        self.assertEqual((first["entity"], first["metric"]), ("line-c", "Good units"))


class Test15(Contract, unittest.TestCase):
    xx = "15"
    TARGET = ("line-1", "2026-12-20", "B")

    def hours(self, rev=None):
        return dicts(self.table("hourly_count"))

    def latest(self):
        best = {}
        for h in self.hours():
            k = (h["line_id"], h["shift_date"], h["shift_code"], h["hour_index"])
            if k not in best or h["revision"] > best[k]["revision"]:
                best[k] = h
        return best

    def scrap(self):
        out = {}
        for q in dicts(self.table("quality_disposition")):
            k = (q["line_id"], q["shift_date"], q["shift_code"], q["hour_index"])
            out[k] = out.get(k, 0) + q["units"]
        return out

    def plans(self):
        best = {}
        for p in dicts(self.table("shift_plan_version")):
            k = (p["line_id"], p["shift_date"], p["shift_code"], p["hour_index"])
            if k not in best or p["version"] > best[k]["version"]:
                best[k] = p
        return best

    def shift_numbers(self):
        latest, scrap, plans = self.latest(), self.scrap(), self.plans()
        res = {}
        for k, p in plans.items():
            g = latest[k]["units_produced"] - scrap.get(k, 0)
            sk = k[:3]
            r = res.setdefault(sk, {"plan": 0, "good": 0, "gross": 0})
            r["plan"] += p["planned_units"]
            r["good"] += g
            r["gross"] += max(0, p["planned_units"] - g)
        return res

    def test_scale(self):
        v1 = [p for p in dicts(self.table("shift_plan_version")) if p["version"] == 1]
        self.assertEqual(len(v1), 4 * 3 * 84 * 8)
        self.assertEqual(len({p["shift_date"] for p in v1}), 84)
        self.assertEqual(len({(p["line_id"], p["shift_date"], p["shift_code"], p["hour_index"]) for p in v1}), 8064)
        self.assertEqual(len(self.latest()), 8064)
        self.assertEqual(len(dicts(self.table("work_order"))), 4 * 3 * 84)

    def test_cross_midnight_and_late_corrections(self):
        hours = self.hours()
        night = [h for h in hours if h["shift_code"] == "C" and h["revision"] == 1]
        self.assertTrue(any(h["hour_start_ts"][:10] != h["shift_date"] for h in night))
        self.assertEqual(sum(1 for h in night if h["hour_start_ts"][:10] != h["shift_date"]), 4 * 84 * 6)
        corr = [h for h in hours if h["revision"] == 2]
        self.assertGreater(len(corr), 100)
        first = {(h["line_id"], h["shift_date"], h["shift_code"], h["hour_index"]): h for h in hours if h["revision"] == 1}
        for c in corr:
            o = first[(c["line_id"], c["shift_date"], c["shift_code"], c["hour_index"])]
            self.assertGreater(epoch(c["first_known_ts"]), epoch(o["first_known_ts"]) + 3600)
            self.assertNotEqual(c["units_produced"], o["units_produced"])

    def test_reference_gap_and_k104(self):
        n = self.shift_numbers()[self.TARGET]
        self.assertEqual((n["plan"], n["good"], n["plan"] - n["good"], n["gross"]), (480, 452, 28, 35))
        cards = {c["card_id"]: c for c in dicts(self.table("action_card"))}
        k = cards["K-104"]
        self.assertEqual((k["line_id"], k["shift_date"], k["shift_code"]), self.TARGET)
        self.assertEqual(k["status"], "open")
        latest = self.latest()
        good = [latest[(self.TARGET + (i,))]["units_produced"] - self.scrap().get(self.TARGET + (i,), 0)
                for i in range(8)]
        later_beats = [i for i, g in enumerate(good) if g > 60]
        self.assertTrue(later_beats and later_beats[-1] > good.index(min(good)))

    def test_loss_pareto_equals_gross_missed(self):
        loss = {}
        for l in dicts(self.table("loss_reason")):
            sk = (l["line_id"], l["shift_date"], l["shift_code"])
            loss[sk] = loss.get(sk, 0) + l["lost_units"]
        nums = self.shift_numbers()
        for sk, v in nums.items():
            self.assertEqual(loss.get(sk, 0), v["gross"], sk)
        by_reason = {}
        for l in dicts(self.table("loss_reason")):
            if (l["line_id"], l["shift_date"], l["shift_code"]) == self.TARGET:
                by_reason[l["reason_code"]] = by_reason.get(l["reason_code"], 0) + l["lost_units"]
        self.assertEqual(max(by_reason, key=by_reason.get), "material_shortage")
        self.assertEqual(by_reason["material_shortage"], 20)

    def test_capacity_and_work_orders(self):
        plans = self.plans()
        wo = {w["work_order_id"]: w for w in dicts(self.table("work_order"))}
        for k, h in self.latest().items():
            self.assertLessEqual(h["units_produced"], plans[k]["capacity_units"])
            self.assertIn(h["work_order_id"], wo)
            self.assertEqual(wo[h["work_order_id"]]["line_id"], k[0])
        self.assertTrue(all(type(w["unit_cost_minor"]) is int and w["unit_cost_minor"] > 0 for w in wo.values()))

    def test_actions_separate_from_production(self):
        for name in ("action_card", "status_event"):
            cols = [c[0] for c in self.table(name)["cols"]]
            self.assertFalse([c for c in cols if "unit" in c or "count" in c], name)
        cards = {c["card_id"]: c for c in dicts(self.table("action_card"))}
        last = {}
        for e in sorted(dicts(self.table("status_event")), key=lambda e: (e["card_id"], e["event_ts"])):
            self.assertIn(e["card_id"], cards)
            if e["card_id"] in last:
                self.assertEqual(e["from_status"], last[e["card_id"]])
            last[e["card_id"]] = e["to_status"]
        for cid, c in cards.items():
            self.assertEqual(last.get(cid, "open"), c["status"], cid)
        self.assertEqual(sum(1 for c in cards.values() if c["status"] == "open") > 0, True)

    def test_handover_matches_numbers_and_cards(self):
        nums = self.shift_numbers()
        open_cards = {}
        for c in dicts(self.table("action_card")):
            if c["status"] != "done":
                sk = (c["line_id"], c["shift_date"], c["shift_code"])
                open_cards[sk] = open_cards.get(sk, 0) + 1
        ho = dicts(self.table("handover"))
        self.assertEqual(len(ho), 4 * 3 * 84)
        for h in ho:
            sk = (h["line_id"], h["shift_date"], h["shift_code"])
            self.assertEqual(h["gross_missed_units"], nums[sk]["gross"])
            self.assertEqual(h["net_shortfall_units"], nums[sk]["plan"] - nums[sk]["good"])
            self.assertEqual(h["unresolved_cards"], open_cards.get(sk, 0))

    def test_recovery_scenario_within_capacity(self):
        dec = {(r["entity"], r["metric"]): r for r in dicts(self.table("decision"))}
        first = dicts(self.table("decision"))[0]
        self.assertEqual((first["entity"], first["metric"]), ("line-1", "Net shift shortfall"))
        self.assertEqual(first["baseline"], 28.0)
        # hours 1-3 as recorded (153) then 5 hours at 64 units, capacity 72
        self.assertEqual(first["scenario"], 480.0 - (153 + 5 * 64))
        self.assertIn("64", first["evidence"])
        self.assertIn("capacity", first["evidence"])
        for line in ("line-2", "line-3", "line-4"):
            self.assertIn((line, "Net shift shortfall"), dec)
        g = dec[("line-1", "Gross missed units")]
        self.assertEqual(g["baseline"], 35.0)
        wo = {w["line_id"]: w["unit_cost_minor"] for w in dicts(self.table("work_order"))
              if w["shift_date"] == self.TARGET[1] and w["shift_code"] == "B"}
        v = dec[("line-1", "Net shortfall value")]
        self.assertAlmostEqual(v["baseline"], 28 * wo["line-1"] / 100.0)
        self.assertEqual(v["unit"], "EUR")

    def test_weekly_rows_show_corrections(self):
        rows = [r for r in dicts(self.table("decision")) if r["metric"] == "Weekly net shortfall"]
        self.assertEqual(len(rows), 4 * 12)
        self.assertTrue(any(r["baseline"] != r["scenario"] for r in rows))


if __name__ == "__main__":
    unittest.main(verbosity=1)
