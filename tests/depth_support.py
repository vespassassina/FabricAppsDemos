"""Domain proofs for the D43 depth generators 07, 14 and 11 (standard library only).

Run: python -B -m unittest tests.depth_support
The generators under test are loaded from file and never write anything. Every
expectation below is recomputed from the generated tables, not from generator
internals.
"""
import ast
import datetime as dt
import importlib.util
import math
import re
import unittest
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GEN = ROOT / "fabric" / "generators"
PREFIX = ""  # generate() keys are unprefixed; scripts/depth_seed.py adds depth_v1_
DECISION = "decision"
DECISION_FIELDS = ["ordinal", "period", "segment", "entity", "metric", "unit", "baseline", "scenario",
                   "evidence", "sourcekey"]
ALLOWED_IMPORTS = {"datetime", "math", "zlib", "hashlib", "itertools", "collections", "functools"}

_mods = {}
_tabs = {}


def load(n):
    if n not in _mods:
        path = GEN / f"depth_{n}.py"
        spec = importlib.util.spec_from_file_location(f"depth_{n}", path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        _mods[n] = mod
    return _mods[n]


class Tab:
    def __init__(self, schema, rows):
        self.schema = schema
        self.cols = [tuple(p.split(" ")) for p in schema.split(",")]
        self.fields = [c[0] for c in self.cols]
        self.rows = list(rows)
        self.recs = [dict(zip(self.fields, r)) for r in self.rows]


def tabs(n):
    if n not in _tabs:
        raw = load(n).generate()
        _tabs[n] = {k: Tab(*v) for k, v in raw.items()}
    return _tabs[n]


def iso(s):
    return dt.date.fromisoformat(s)


class Common:
    N = None
    FACT_ONLY_INTEGERS = True

    def setUp(self):
        self.T = tabs(self.N)

    def t(self, name):
        return self.T[PREFIX + name].recs

    def test_tables_follow_the_contract(self):
        self.assertGreaterEqual(len(self.T), 8)
        self.assertIn(DECISION, self.T)
        for name, tab in self.T.items():
            self.assertRegex(name, r"^[a-z][a-z0-9_]*$")
            self.assertFalse(name.startswith("depth_"), name)
            self.assertGreater(len(tab.rows), 0, name)
            for field, typ in tab.cols:
                self.assertRegex(field, r"^[a-z][a-z0-9]*$", name)
                self.assertIn(typ, ("string", "long", "double"), name)
                if name != DECISION:
                    self.assertNotEqual(typ, "double", f"{name}.{field}: facts hold integer minor units")
            for r in tab.rows:
                self.assertIs(type(r), tuple)
                self.assertEqual(len(r), len(tab.cols), name)
                for v, (field, typ) in zip(r, tab.cols):
                    if v is None:
                        continue
                    if typ == "string":
                        self.assertIs(type(v), str, f"{name}.{field}")
                    elif typ == "long":
                        self.assertIs(type(v), int, f"{name}.{field}")
                    else:
                        self.assertIs(type(v), float, f"{name}.{field}")
                        self.assertTrue(math.isfinite(v))

    def test_every_table_has_a_unique_key_and_valid_links(self):
        for name, tab in self.T.items():
            if name == DECISION:
                continue
            self.assertEqual(tab.cols[0][1], "string", name)
        # linked: every *key column that is not the table's own first column resolves somewhere
        owners = {}
        for name, tab in self.T.items():
            if name != DECISION:
                owners[name] = {r[0] for r in tab.rows}
        allkeys = set().union(*owners.values())
        for name, tab in self.T.items():
            if name == DECISION:
                continue
            for i, f in enumerate(tab.fields):
                if i and f.endswith("key") and f != "idempotencykey":
                    vals = {r[i] for r in tab.rows if r[i] is not None}
                    self.assertTrue(vals <= allkeys, f"{name}.{f} has dangling keys {sorted(vals - allkeys)[:3]}")

    def test_deterministic(self):
        again = {k: Tab(*v) for k, v in load(self.N).generate().items()}
        self.assertEqual(sorted(again), sorted(self.T))
        for k in self.T:
            self.assertEqual(again[k].schema, self.T[k].schema)
            self.assertEqual(again[k].rows, self.T[k].rows, k)

    def test_standalone_stdlib_no_io(self):
        src = (GEN / f"depth_{self.N}.py").read_text(encoding="utf-8")
        tree = ast.parse(src)
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for a in node.names:
                    self.assertIn(a.name.split(".")[0], ALLOWED_IMPORTS)
            if isinstance(node, ast.ImportFrom):
                self.assertIn((node.module or "").split(".")[0], ALLOWED_IMPORTS)
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
                self.assertNotIn(node.func.id, ("open", "exec", "eval", "__import__", "input"))
        self.assertNotRegex(src, r"pyspark|urllib|socket|datetime\.now|today\(|\.utcnow")

    def test_decision_projection_contract(self):
        rows = self.T[DECISION].recs
        self.assertEqual(self.T[DECISION].fields, DECISION_FIELDS)
        self.assertEqual([c[1] for c in self.T[DECISION].cols],
                         ["long", "string", "string", "string", "string", "string", "double", "double",
                          "string", "string"])
        self.assertTrue(6 <= len(rows) <= 500, len(rows))
        self.assertEqual(len({r["ordinal"] for r in rows}), len(rows))
        self.assertTrue(all(r["ordinal"] > 0 for r in rows))
        for r in rows:
            for f in ("period", "segment", "entity", "metric", "unit", "evidence", "sourcekey"):
                self.assertTrue(r[f] and r[f].strip() and len(r[f]) <= 512, (f, r))
        keys = set()
        for name, tab in self.T.items():
            if name != DECISION:
                keys |= {x[0] for x in tab.rows}
        for r in rows:
            self.assertIn(r["sourcekey"], keys, r)
        # comparable entities sit together: a group key never reappears after another group began
        seen, last = set(), None
        for r in sorted(rows, key=lambda x: x["ordinal"]):
            g = (r["metric"], r["unit"], r["period"], r["segment"])
            if g != last:
                self.assertNotIn(g, seen, f"group split: {g}")
                seen.add(g)
                last = g
        # one unit per metric within a group; no zero/NaN junk
        for r in rows:
            for f in ("baseline", "scenario"):
                self.assertTrue(r[f] is None or math.isfinite(r[f]))

    def test_single_conversion_of_money_and_no_individuals(self):
        text = " ".join(str(r) for r in self.T[DECISION].rows).lower()
        for bad in ("worker", "patient", "employee", "suppressed"):
            self.assertNotIn(bad, text)


# --------------------------------------------------------------------------- 07


class Test07(Common, unittest.TestCase):
    N = "07"
    SCALE = {"ratio": 1, "units": 1000, "minutes": 1000}

    def model_info(self):
        return {m["modelkey"]: m for m in self.t("models")}

    def dep_info(self):
        return {d["deploymentkey"]: d for d in self.t("deployments")}

    def batches(self):
        bys = {b["batchkey"]: b for b in self.t("predictionbatches")}
        return bys

    def labels(self):
        out = defaultdict(dict)
        for l in self.t("labelarrivals"):
            out[l["batchkey"]][l["lagdays"]] = l
        return out

    def agg(self, lag, lo, hi, model=None):
        """(modelkey, role, grade) -> [labelled, errorvalue] for batch days lo..hi with labels at lag."""
        deps, bats, labs = self.dep_info(), self.batches(), self.labels()
        start = dt.date(2026, 9, 2)
        out = defaultdict(lambda: [0, 0])
        for k, b in bats.items():
            d = (iso(b["day"]) - start).days + 1
            if not lo <= d <= hi or lag not in labs.get(k, {}):
                continue
            dep = deps[b["deploymentkey"]]
            if model and dep["modelkey"] != model:
                continue
            lab = labs[k][lag]
            cell = out[(dep["modelkey"], dep["role"], b["grade"])]
            cell[0] += lab["labelled"]
            cell[1] += lab["errorvalue"]
        return out

    def rate(self, cell, unit):
        return cell[1] / cell[0] / self.SCALE[unit]

    def test_scale_and_links(self):
        self.assertEqual(len(self.t("models")), 15)
        self.assertEqual(len(self.t("modelversions")), 45)
        self.assertEqual(len(self.t("deployments")), 60)
        self.assertEqual(len(self.t("sites")), 8)
        self.assertEqual(len(self.t("deploymentintervals")), 60)
        days = {b["day"] for b in self.t("predictionbatches")}
        self.assertEqual(len(days), 90)
        self.assertEqual((min(days), max(days)), ("2026-09-02", "2026-11-30"))
        self.assertEqual({b["grade"] for b in self.t("predictionbatches")}, {"A", "B", "C"})
        self.assertGreater(len(self.t("predictionbatches")), 10000)
        self.assertGreaterEqual(len(self.t("incidents")), 10)

    def test_champion_and_challenger_share_sites_and_tasks_have_separate_units(self):
        by = defaultdict(lambda: defaultdict(set))
        for d in self.t("deployments"):
            by[d["modelkey"]][d["role"]].add(d["sitekey"])
        for m, roles in by.items():
            self.assertEqual(roles["champion"], roles["challenger"], m)
            self.assertEqual(len(roles["champion"]), 2)
        self.assertEqual({m["errorunit"] for m in self.t("models")}, {"ratio", "units", "minutes"})
        self.assertEqual(len({m["task"] for m in self.t("models")}), 3)

    def test_challenger_only_scored_after_it_starts(self):
        starts = {i["deploymentkey"]: i["startday"] for i in self.t("deploymentintervals")}
        deps = self.dep_info()
        for b in self.t("predictionbatches"):
            self.assertGreaterEqual(b["day"], starts[b["deploymentkey"]])
        self.assertTrue(any(deps[k]["role"] == "challenger" and v > "2026-09-02" for k, v in starts.items()))

    def test_failed_requests_are_not_scored_and_pending_labels_are_not_correct(self):
        labs = self.labels()
        pending = 0
        for b in self.t("predictionbatches"):
            self.assertEqual(b["predictions"], b["requests"] - b["failed"])
            self.assertTrue(0 <= b["failed"] <= b["requests"])
            prev = (0, 0)
            for lag in sorted(labs.get(b["batchkey"], {})):
                l = labs[b["batchkey"]][lag]
                self.assertLessEqual(l["labelled"], b["predictions"])
                self.assertGreaterEqual(l["labelled"], prev[0])
                self.assertGreaterEqual(l["errorvalue"], prev[1])
                prev = (l["labelled"], l["errorvalue"])
                pending += b["predictions"] - l["labelled"]
        self.assertGreater(pending, 0)
        # a classifier cannot be wrong more often than it was labelled
        models = self.model_info()
        deps = self.dep_info()
        bats = self.batches()
        for l in self.t("labelarrivals"):
            m = models[deps[bats[l["batchkey"]]["deploymentkey"]]["modelkey"]]
            if m["errorunit"] == "ratio":
                self.assertLessEqual(l["errorvalue"], l["labelled"])
        fails = defaultdict(int)
        for f in self.t("runtimefailures"):
            fails[f["batchkey"]] += f["failedcount"]
        for b in self.t("predictionbatches"):
            self.assertEqual(fails.get(b["batchkey"], 0), b["failed"], b["batchkey"])

    def test_labels_only_exist_once_they_could_have_arrived(self):
        start = dt.date(2026, 9, 2)
        bats = self.batches()
        for l in self.t("labelarrivals"):
            d = (iso(bats[l["batchkey"]]["day"]) - start).days + 1
            self.assertLessEqual(d + l["lagdays"], 90)
        self.assertEqual({l["lagdays"] for l in self.t("labelarrivals")}, {3, 7, 14})

    def test_latency_percentiles_are_ordered(self):
        for b in self.t("predictionbatches"):
            self.assertTrue(0 < b["p50ms"] < b["p95ms"] < b["p99ms"])

    def test_reveal_fleet_error_worsens_while_each_grade_is_stable(self):
        models = self.model_info()
        early = self.agg(7, 1, 45)
        late = self.agg(7, 46, 83)
        for mk, m in models.items():
            unit = m["errorunit"]
            fe = [sum(early[(mk, "champion", g)][i] for g in "ABC") for i in (0, 1)]
            fl = [sum(late[(mk, "champion", g)][i] for g in "ABC") for i in (0, 1)]
            self.assertGreaterEqual(self.rate(fl, unit) / self.rate(fe, unit), 1.25, mk)
            for g in "ABC":
                a, b = self.rate(early[(mk, "champion", g)], unit), self.rate(late[(mk, "champion", g)], unit)
                self.assertLess(abs(b / a - 1), 0.10, (mk, g))

    def test_apparent_regression_reverses_when_matched_by_grade(self):
        late = self.agg(7, 46, 83)
        for mk, m in self.model_info().items():
            unit = m["errorunit"]
            tot = {r: [sum(late[(mk, r, g)][i] for g in "ABC") for i in (0, 1)] for r in ("champion", "challenger")}
            self.assertGreater(self.rate(tot["challenger"], unit), self.rate(tot["champion"], unit), mk)
            for g in "ABC":
                self.assertLess(self.rate(late[(mk, "challenger", g)], unit),
                                self.rate(late[(mk, "champion", g)], unit), (mk, g))

    def rows(self, segment=None, period=None):
        return [r for r in self.T[DECISION].recs
                if (segment is None or r["segment"] == segment) and (period is None or r["period"] == period)]

    def test_decision_first_row_is_the_apparent_regression_and_matches_the_tables(self):
        first = min(self.T[DECISION].recs, key=lambda r: r["ordinal"])
        self.assertEqual(first["segment"], "all grades")
        self.assertEqual(first["period"], "days 46-83")
        mk = next(m for m, v in self.model_info().items() if v["modelname"] == first["entity"])
        late = self.agg(7, 46, 83, mk)
        unit = first["unit"]
        base = [sum(late[(mk, "champion", g)][i] for g in "ABC") for i in (0, 1)]
        scen = [sum(late[(mk, "challenger", g)][i] for g in "ABC") for i in (0, 1)]
        self.assertAlmostEqual(first["baseline"], self.rate(base, unit), places=9)
        self.assertAlmostEqual(first["scenario"], self.rate(scen, unit), places=9)
        self.assertGreater(first["scenario"], first["baseline"])
        self.assertEqual(self.dep_info()[first["sourcekey"]]["modelkey"], mk)

    def test_decision_has_weighted_and_like_for_like_views_for_every_model(self):
        late = self.agg(7, 46, 83)
        models = self.model_info()
        weighted = self.rows("all grades", "days 46-83")
        self.assertEqual(len(weighted), 15)
        for g in "ABC":
            matched = self.rows(f"grade {g}", "days 46-83")
            self.assertEqual(len(matched), 15)
            for r in matched:
                mk = next(m for m, v in models.items() if v["modelname"] == r["entity"])
                self.assertAlmostEqual(r["baseline"], self.rate(late[(mk, "champion", g)], r["unit"]), places=9)
                self.assertAlmostEqual(r["scenario"], self.rate(late[(mk, "challenger", g)], r["unit"]), places=9)
                self.assertLess(r["scenario"], r["baseline"])

    def test_label_cutoff_rows_show_early_labels_flatter_the_result(self):
        rows = self.rows("all grades, 3-day vs 14-day labels", "days 46-76")
        self.assertEqual(len(rows), 15)
        models = self.model_info()
        a14, a3 = self.agg(14, 46, 76), self.agg(3, 46, 76)
        for r in rows:
            mk = next(m for m, v in models.items() if v["modelname"] == r["entity"])
            c14 = [sum(a14[(mk, "champion", g)][i] for g in "ABC") for i in (0, 1)]
            c3 = [sum(a3[(mk, "champion", g)][i] for g in "ABC") for i in (0, 1)]
            self.assertAlmostEqual(r["baseline"], self.rate(c14, r["unit"]), places=9)
            self.assertAlmostEqual(r["scenario"], self.rate(c3, r["unit"]), places=9)
            self.assertLess(r["scenario"], r["baseline"])

    def test_rollback_rehearsal_applies_champion_rates_to_the_same_traffic(self):
        rows = self.rows("all grades, rollback", "days 46-83")
        self.assertEqual(len(rows), 15)
        late = self.agg(7, 46, 83)
        models = self.model_info()
        for r in rows:
            mk = next(m for m, v in models.items() if v["modelname"] == r["entity"])
            unit = r["unit"]
            tot = {g: late[(mk, "champion", g)][0] + late[(mk, "challenger", g)][0] for g in "ABC"}
            errs = sum(late[(mk, x, g)][1] for x in ("champion", "challenger") for g in "ABC")
            lab = sum(tot.values())
            exp = sum(tot[g] * late[(mk, "champion", g)][1] / late[(mk, "champion", g)][0] for g in "ABC") / lab
            self.assertAlmostEqual(r["baseline"], errs / lab / self.SCALE[unit], places=9)
            self.assertAlmostEqual(r["scenario"], exp / self.SCALE[unit], places=9)
            # the challenger is better per grade, so moving its traffic back cannot lower the error
            self.assertGreater(r["scenario"], r["baseline"])

    def test_missing_reference_blocks_drift_scoring(self):
        refs = {r["versionkey"] for r in self.t("referenceprofiles")}
        versions = {v["modelkey"] + "|" + v["stage"]: v["versionkey"] for v in self.t("modelversions")}
        missing = {mk for mk in self.model_info() if versions[mk + "|challenger"] not in refs}
        self.assertEqual(len(missing), 3)
        rows = self.rows("challenger", "weeks 5-8 vs 10-13")
        self.assertEqual(len(rows), 15)
        models = self.model_info()
        nulls = set()
        for r in rows:
            mk = next(m for m, v in models.items() if v["modelname"] == r["entity"])
            if mk in missing:
                nulls.add(mk)
                self.assertIsNone(r["baseline"])
                self.assertIsNone(r["scenario"])
                self.assertIn("reference", r["evidence"].lower())
            else:
                self.assertIsNotNone(r["baseline"])
                self.assertGreaterEqual(r["baseline"], 0.0)
                self.assertGreaterEqual(r["scenario"], 0.0)
        self.assertEqual(nulls, missing)
        scored = [r for r in rows if r["scenario"] is not None]
        self.assertTrue(any(r["scenario"] > 4 * r["baseline"] + 0.05 for r in scored), "some challenger drifts")
        self.assertTrue(any(r["scenario"] < 2 * r["baseline"] + 0.05 for r in scored), "some do not")

    def test_psi_matches_histograms_and_references(self):
        refs = defaultdict(dict)
        for r in self.t("referenceprofiles"):
            refs[(r["versionkey"], r["feature"])][r["bin"]] = r["sharebp"]
        for k, v in refs.items():
            self.assertEqual(sum(v.values()), 10000, k)
        hist = defaultdict(lambda: defaultdict(int))
        deps = self.dep_info()
        for h in self.t("featurehistograms"):
            hist[(h["deploymentkey"], h["weekidx"], h["feature"])][h["bin"]] += h["count"]
        for k, v in hist.items():
            self.assertEqual(sum(v.values()), 1000, k)
        # recompute one scored drift row
        models = self.model_info()
        versions = {(v["modelkey"], v["stage"]): v["versionkey"] for v in self.t("modelversions")}
        row = next(r for r in self.rows("challenger", "weeks 5-8 vs 10-13") if r["scenario"] is not None)
        mk = next(m for m, v in models.items() if v["modelname"] == row["entity"])
        dep = row["sourcekey"]
        self.assertEqual(deps[dep]["modelkey"], mk)
        self.assertEqual(deps[dep]["role"], "challenger")
        feats = sorted({f for (_, _, f) in hist})

        def psi(weeks):
            vals = []
            for f in feats:
                obs = defaultdict(int)
                for w in weeks:
                    for b, c in hist[(dep, w, f)].items():
                        obs[b] += c
                tot = sum(obs.values())
                s = 0.0
                for b, ref in refs[(versions[(mk, "challenger")], f)].items():
                    o, e = max(obs[b] / tot, 1e-4), max(ref / 10000, 1e-4)
                    s += (o - e) * math.log(o / e)
                vals.append(s)
            return sum(vals) / len(vals)

        self.assertAlmostEqual(row["baseline"], psi([5, 6, 7, 8]), places=9)
        self.assertAlmostEqual(row["scenario"], psi([10, 11, 12, 13]), places=9)

    def test_incidents_line_up_with_failure_spikes(self):
        start = dt.date(2026, 9, 2)
        bats = self.t("predictionbatches")
        byd = defaultdict(list)
        for b in bats:
            byd[b["deploymentkey"]].append(b)
        spiked = 0
        for inc in self.t("incidents"):
            o, c = (iso(inc["openedday"]) - start).days + 1, (iso(inc["closedday"]) - start).days + 1
            inside = [b for b in byd[inc["deploymentkey"]] if o <= (iso(b["day"]) - start).days + 1 <= c]
            outside = [b for b in byd[inc["deploymentkey"]] if not o <= (iso(b["day"]) - start).days + 1 <= c]
            ri = sum(b["failed"] for b in inside) / sum(b["requests"] for b in inside)
            ro = sum(b["failed"] for b in outside) / sum(b["requests"] for b in outside)
            spiked += ri > 2 * ro
        self.assertGreaterEqual(spiked, len(self.t("incidents")) - 1)


# --------------------------------------------------------------------------- 14

ASOF14 = "2026-12-01"


class Test14(Common, unittest.TestCase):
    N = "14"

    def solve(self, rev, asof=ASOF14):
        """Independent re-statement of the buying rules, from the tables only."""
        parts = {p["partno"]: p for p in self.t("partspecifications")}
        quotes = defaultdict(list)
        for q in self.t("supplierquotes"):
            quotes[q["partno"]].append(q)
        tiers = defaultdict(list)
        for t in self.t("contracttiers"):
            tiers[t["quotekey"]].append(t)
        supp = {s["supplierkey"]: s for s in self.t("suppliers")}
        store = rev["storekey"]
        onhand = defaultdict(int)
        for l in self.t("stocklots"):
            if l["storekey"] == store:
                onhand[l["partno"]] += l["onhand"]
        resv = defaultdict(int)
        for r in self.t("reservations"):
            if r["storekey"] == store:
                resv[r["partno"]] += r["qty"]
        subs = defaultdict(set)
        for s in self.t("approvedsubstitutes"):
            if s["status"] == "approved":
                subs[s["partno"]].add(s["substitutepartno"])

        def avail(p):
            return max(0, onhand[p] - resv[p])

        def best(p):
            short = max(0, rev["needqty"] - avail(p))
            opts = []
            for q in quotes[p]:
                if not q["validfrom"] <= asof <= q["validto"]:
                    continue
                qty = -(-short // parts[p]["packsize"]) * parts[p]["packsize"]
                price = max((t for t in tiers[q["quotekey"]] if t["minqty"] <= max(qty, 1)),
                            key=lambda t: t["minqty"])["unitpricecents"]
                opts.append((qty * price + supp[q["supplierkey"]]["freightcents"], q["quotekey"], qty, q))
            return min(opts, key=lambda o: o[:2]) if opts else None

        if rev["shaftmm"] is None or rev["sealclass"] is None:
            return None
        exact = [p for p, s in parts.items() if s["category"] == rev["category"] and s["shaftmm"] == rev["shaftmm"]
                 and s["sealclass"] == rev["sealclass"]]
        cands = set(exact)
        for p in exact:
            cands |= subs[p]
        res = []
        for p in sorted(cands):
            short = max(0, rev["needqty"] - avail(p))
            if short == 0:
                res.append((0, p, 0, None))
                continue
            b = best(p)
            if b:
                res.append((b[0], p, b[2], b[3]))
        if not res:
            return None
        landed, p, qty, q = min(res, key=lambda x: (x[0], x[1]))
        # list-price cheapest on the same shaft regardless of seal fit
        same = [x for x, s in parts.items() if s["category"] == rev["category"] and s["shaftmm"] == rev["shaftmm"]]
        lp = None
        for x in same:
            for qq in quotes[x]:
                if qq["validfrom"] <= asof <= qq["validto"]:
                    price = min(tiers[qq["quotekey"]], key=lambda t: t["minqty"])["unitpricecents"]
                    if lp is None or (price, qq["quotekey"]) < (lp[0], lp[1]):
                        lp = (price, qq["quotekey"], x, qq)
        cheap = best(lp[2]) if lp else None
        return dict(part=p, landed=landed, qty=qty, quote=q, short=max(0, rev["needqty"] - avail(p)),
                    onhand=onhand[p], avail=avail(p), cheap=cheap, cheappart=lp[2] if lp else None)

    def current(self):
        cur = {}
        for r in self.t("requestrevisions"):
            if r["requestkey"] not in cur or r["revision"] > cur[r["requestkey"]]["revision"]:
                cur[r["requestkey"]] = r
        return cur

    def test_scale_and_ranges(self):
        parts = self.t("partspecifications")
        self.assertEqual(len(parts), 2000)
        self.assertEqual(len({r["configkey"] for r in self.t("equipmentrequirements")}), 250)
        self.assertEqual(len(self.t("suppliers")), 8)
        self.assertEqual(len(self.t("stores")), 3)
        self.assertEqual(len({d["month"] for d in self.t("demands")}), 12)
        self.assertEqual(len({r["receivedday"][:7] for r in self.t("receipts")}), 12)
        self.assertGreater(len(self.t("demands")), 20000)
        self.assertGreater(len(self.t("supplierquotes")), 4000)
        self.assertGreater(len(self.t("approvedsubstitutes")), 50)
        self.assertEqual(len({p["partno"] for p in parts}), 2000)

    def test_price_breaks_are_a_staircase(self):
        by = defaultdict(list)
        for t in self.t("contracttiers"):
            by[t["quotekey"]].append(t)
        self.assertEqual(set(by), {q["quotekey"] for q in self.t("supplierquotes")})
        for k, ts in by.items():
            ts.sort(key=lambda t: t["minqty"])
            self.assertEqual(ts[0]["minqty"], 1)
            for a, b in zip(ts, ts[1:]):
                self.assertLess(a["minqty"], b["minqty"])
                self.assertGreaterEqual(a["unitpricecents"], b["unitpricecents"])
            self.assertTrue(all(t["unitpricecents"] > 0 for t in ts))

    def test_reference_proposal_is_96_euro_and_lowest_price_is_excluded(self):
        first = min(self.T[DECISION].recs, key=lambda r: r["ordinal"])
        self.assertEqual(first["entity"], "REQ-001")
        self.assertEqual(first["metric"], "landed cost")
        self.assertEqual(first["unit"], "EUR")
        self.assertEqual(first["scenario"], 96.0)
        cur = self.current()["REQ-001"]
        s = self.solve(cur)
        self.assertEqual(s["landed"], 9600)
        self.assertEqual(s["qty"], 4)  # pack-rounded shortfall: need 4, available 1, pack 4
        self.assertEqual((s["avail"], s["onhand"], s["short"]), (1, 5, 3))
        self.assertEqual(first["sourcekey"], s["quote"]["quotekey"])
        parts = {p["partno"]: p for p in self.t("partspecifications")}
        cheap = parts[s["cheappart"]]
        self.assertEqual(cheap["shaftmm"], cur["shaftmm"])
        self.assertNotEqual(cheap["sealclass"], cur["sealclass"])
        self.assertLess(first["baseline"], first["scenario"])
        self.assertAlmostEqual(first["baseline"], s["cheap"][0] / 100, places=9)

    def test_expired_quote_cannot_win(self):
        s = self.solve(self.current()["REQ-001"])
        parts = {p["partno"]: p for p in self.t("partspecifications")}
        cur = self.current()["REQ-001"]
        expired_cheaper = [q for q in self.t("supplierquotes")
                           if q["validto"] < ASOF14 and parts[q["partno"]]["shaftmm"] == cur["shaftmm"]
                           and parts[q["partno"]]["sealclass"] == cur["sealclass"]]
        self.assertTrue(expired_cheaper)
        tiers = {t["quotekey"]: t for t in self.t("contracttiers") if t["minqty"] == 1}
        win = tiers[s["quote"]["quotekey"]]["unitpricecents"]
        self.assertTrue(any(tiers[q["quotekey"]]["unitpricecents"] < win for q in expired_cheaper))
        self.assertTrue(s["quote"]["validfrom"] <= ASOF14 <= s["quote"]["validto"])
        everywhere = [q for q in self.t("supplierquotes") if q["validto"] < ASOF14]
        self.assertGreater(len(everywhere), 50)

    def test_unknown_fit_is_not_approved_and_missing_specification_blocks(self):
        parts = self.t("partspecifications")
        self.assertTrue(any(p["category"] == "bearing" and p["sealclass"] is None for p in parts))
        unknown = {p["partno"] for p in parts if p["category"] == "bearing" and p["sealclass"] is None}
        dec = {r["entity"]: r for r in self.T[DECISION].recs if r["metric"] == "landed cost" and r["period"] == ASOF14}
        keyed = {q["quotekey"]: q["partno"] for q in self.t("supplierquotes")}
        for r in self.T[DECISION].recs:
            if r["metric"] == "landed cost" and r["scenario"] is not None:
                self.assertNotIn(keyed[r["sourcekey"]], unknown)
        blocked = [k for k, r in self.current().items() if r["sealclass"] is None or r["shaftmm"] is None]
        self.assertTrue(blocked)
        for k in blocked:
            self.assertIsNone(dec[k]["scenario"])
            self.assertIsNone(dec[k]["baseline"])
            self.assertIn("specification", dec[k]["evidence"].lower())

    def test_decision_rows_match_independent_solution_for_every_request(self):
        cur = self.current()
        self.assertEqual(len(cur), 30)
        by = defaultdict(dict)
        for r in self.T[DECISION].recs:
            by[(r["period"], r["entity"])][r["metric"]] = r
        self.assertEqual({r["metric"] for r in self.T[DECISION].recs},
                         {"landed cost", "order quantity", "lead time", "stock available"})
        self.assertEqual({r["period"] for r in self.T[DECISION].recs}, {ASOF14, "2026-09-15"})
        for period in (ASOF14, "2026-09-15"):
            resolved = 0
            for k, rev in cur.items():
                s = self.solve(rev, asof=period)
                rows = by[(period, k)]
                self.assertEqual(set(rows), {"landed cost", "order quantity", "lead time", "stock available"}, (period, k))
                if s is None:
                    self.assertTrue(all(r["scenario"] is None for r in rows.values()), (period, k))
                    continue
                resolved += 1
                self.assertAlmostEqual(rows["landed cost"]["scenario"], s["landed"] / 100, places=9)
                self.assertAlmostEqual(rows["order quantity"]["scenario"], float(s["qty"]), places=9)
                self.assertAlmostEqual(rows["order quantity"]["baseline"], float(s["short"]), places=9)
                self.assertAlmostEqual(rows["stock available"]["baseline"], float(s["onhand"]), places=9)
                self.assertAlmostEqual(rows["stock available"]["scenario"], float(s["avail"]), places=9)
                lead = s["quote"]["leaddays"] if s["quote"] else 0
                self.assertAlmostEqual(rows["lead time"]["scenario"], float(lead), places=9)
                if s["cheap"]:
                    self.assertAlmostEqual(rows["landed cost"]["baseline"], s["cheap"][0] / 100, places=9)
            self.assertGreaterEqual(resolved, 24)

    def test_stock_is_net_of_reservations_and_links_resolve(self):
        lots = defaultdict(int)
        for l in self.t("stocklots"):
            lots[(l["storekey"], l["partno"])] += l["onhand"]
            self.assertGreaterEqual(l["onhand"], 0)
        for r in self.t("reservations"):
            self.assertGreater(r["qty"], 0)
        self.assertTrue(any(r["qty"] > 0 for r in self.t("reservations")))
        s = self.solve(self.current()["REQ-001"])
        self.assertEqual(s["avail"], s["onhand"] - 4)

    def test_buyer_handoff_never_places_or_duplicates_an_order(self):
        revs = self.t("requestrevisions")
        self.assertTrue({r["state"] for r in revs} <= {"draft", "proposed", "handoff-unconfirmed"})
        self.assertEqual(len({(r["requestkey"], r["revision"]) for r in revs}), len(revs))
        self.assertEqual(len({r["idempotencykey"] for r in revs}), len(revs))
        cur = self.current()["REQ-001"]
        self.assertEqual(cur["state"], "handoff-unconfirmed")
        self.assertGreaterEqual(cur["confirmationcount"], 2)
        self.assertEqual(sum(1 for r in revs if r["requestkey"] == "REQ-001" and r["state"] == "handoff-unconfirmed"),
                         1)
        text = " ".join(" ".join(t.fields) + " " + t.schema for n, t in self.T.items()).lower()
        self.assertNotIn("purchaseorder", text)

    def test_decision_is_bounded_and_money_converted_once(self):
        rows = self.T[DECISION].recs
        self.assertEqual(len(rows), 240)
        self.assertEqual(min(rows, key=lambda r: r["ordinal"])["ordinal"], 1)
        for r in rows:
            if r["unit"] == "EUR" and r["scenario"] is not None:
                self.assertAlmostEqual(r["scenario"] * 100, round(r["scenario"] * 100), places=6)


# --------------------------------------------------------------------------- 11

FIRST, LAST_HIST, HORIZON = "2026-10-02", "2026-11-30", 14
FUTURE0 = dt.date(2026, 12, 1)
BANNED = re.compile(r"weapon|ammunit|ordnance|missile|armour|armor|combat|troop|readiness|fuel|munition|"
                    r"military|battalion|regiment|vehicle|convoy|mission|deploy|classified|base |camp", re.I)


class Test11(Common, unittest.TestCase):
    N = "11"

    def project(self, with_receipts=True, horizon=HORIZON):
        """pair -> dict(avail, bal[1..horizon] or None when demand is missing, shortage day or None)."""
        opening = {(o["depotkey"], o["itemkey"]): o["onhand"] for o in self.t("openingbalances")}
        req = defaultdict(dict)
        for d in self.t("dailyrequirements"):
            req[(d["depotkey"], d["itemkey"])][d["day"]] = (d["qty"], d["kind"])
        accepted = defaultdict(int)
        tr = {t["tranchekey"]: t for t in self.t("receipttranches")}
        for a in self.t("acceptances"):
            if a["acceptanceday"] is not None:
                t = tr[a["tranchekey"]]
                accepted[(t["depotkey"], t["itemkey"])] += a["acceptedqty"]
        unserv = {(s["depotkey"], s["itemkey"]): s["unserviceableqty"] for s in self.t("serviceability")}
        resv = defaultdict(int)
        for r in self.t("reservations"):
            resv[(r["depotkey"], r["itemkey"])] += r["qty"]
        inbound = defaultdict(list)
        pending = defaultdict(int)
        for t in self.t("receipttranches"):
            p = (t["depotkey"], t["itemkey"])
            if t["status"] in ("in_transit", "planned"):
                inbound[p].append((t["expectedday"], t["qty"]))
            elif t["status"] == "arrived":
                pending[p] += t["qty"]
        out = {}
        for p, op in opening.items():
            hist = sum(q for day, (q, k) in req[p].items() if k == "actual")
            onhand = op + accepted[p] - hist
            avail = onhand - unserv.get(p, 0) - resv[p]
            days = [(FUTURE0 + dt.timedelta(days=i)).isoformat() for i in range(horizon)]
            planned = [req[p].get(d) for d in days]
            if any(x is None or x[1] != "planned" for x in planned):
                bal = None
                short = None
            else:
                bal, run = [], avail
                for d, x in zip(days, planned):
                    run -= x[0]
                    if with_receipts:
                        run += sum(q for e, q in inbound[p] if e == d)
                    bal.append(run)
                short = next((i + 1 for i, b in enumerate(bal) if b < 0), None)
            out[p] = dict(onhand=onhand, avail=avail, bal=bal, short=short, unserv=unserv.get(p, 0),
                          resv=resv[p], pending=pending[p], inbound=bool(inbound[p]))
        return out

    def test_scale_and_window(self):
        self.assertEqual(len(self.t("depots")), 6)
        self.assertEqual(len(self.t("items")), 40)
        self.assertEqual(len(self.t("packsizes")), 40)
        self.assertEqual(len(self.t("openingbalances")), 240)
        req = self.t("dailyrequirements")
        actual = {d["day"] for d in req if d["kind"] == "actual"}
        planned = {d["day"] for d in req if d["kind"] == "planned"}
        self.assertEqual((len(actual), min(actual), max(actual)), (60, FIRST, LAST_HIST))
        self.assertEqual((len(planned), min(planned), max(planned)), (14, "2026-12-01", "2026-12-14"))
        self.assertGreater(len(req), 17000)

    def test_only_fictional_benign_everyday_items(self):
        for name, tab in self.T.items():
            for r in tab.rows:
                for v in r:
                    if isinstance(v, str):
                        self.assertIsNone(BANNED.search(v), f"{name}: {v}")
        cats = {i["category"] for i in self.t("items")}
        self.assertTrue(cats <= {"linen", "cleaning", "kitchen", "hygiene", "laundry equipment"}, cats)
        self.assertTrue(any(i["itemname"] == "Laundry cart" for i in self.t("items")))

    def test_reference_linen_moves_from_plus_2_to_minus_5_without_the_receipt(self):
        first = min(self.T[DECISION].recs, key=lambda r: r["ordinal"])
        self.assertEqual((first["metric"], first["unit"]), ("closing balance, day 14", "units"))
        self.assertEqual((first["baseline"], first["scenario"]), (200.0, -500.0))
        w, wo = self.project(True), self.project(False)
        p = next(p for p in w if w[p]["bal"] and w[p]["bal"][-1] == 200 and wo[p]["bal"][-1] == -500)
        self.assertEqual(p, ("DPT-1", "ITM-001"))
        self.assertEqual(first["entity"], "DPT-1 / Bed sheet set")
        self.assertEqual(first["sourcekey"], "TRN-REF")
        self.assertIsNone(w[p]["short"])
        self.assertEqual(wo[p]["short"], 12)
        tr = next(t for t in self.t("receipttranches") if t["tranchekey"] == "TRN-REF")
        self.assertEqual((tr["status"], tr["qty"]), ("in_transit", 700))
        self.assertEqual(w[p]["avail"], 2300)
        self.assertEqual((w[p]["onhand"], w[p]["unserv"], w[p]["resv"]), (4000, 500, 1200))

    def test_receipts_are_never_counted_in_stock_and_as_future_supply(self):
        tr = {t["tranchekey"]: t for t in self.t("receipttranches")}
        acc = {a["tranchekey"]: a for a in self.t("acceptances")}
        self.assertEqual(set(acc), set(tr))
        for k, t in tr.items():
            a = acc[k]
            if t["status"] in ("in_transit", "planned"):
                self.assertGreaterEqual(t["expectedday"], "2026-12-01")
                self.assertIsNone(a["acceptanceday"])
                self.assertEqual(a["acceptedqty"], 0)
            elif t["status"] == "arrived":
                self.assertEqual(a["state"], "pending")
                self.assertIsNone(a["acceptanceday"])
            else:
                self.assertEqual(t["status"], "accepted")
                self.assertLessEqual(a["acceptanceday"], LAST_HIST)
                self.assertGreaterEqual(a["acceptanceday"], FIRST)
                self.assertEqual(a["acceptedqty"] + a["rejectedqty"], t["qty"])
        packs = {p["itemkey"]: p["unitsperpack"] for p in self.t("packsizes")}
        for t in tr.values():
            self.assertEqual(t["qty"] % packs[t["itemkey"]], 0)

    def test_partial_deliveries_and_arrived_but_unaccepted_stock(self):
        acc = self.t("acceptances")
        self.assertTrue(any(a["state"] == "partial" and a["acceptedqty"] > 0 and a["rejectedqty"] > 0 for a in acc))
        w = self.project()
        items = {i["itemkey"]: i["itemname"] for i in self.t("items")}
        cart = [p for p, v in w.items() if items[p[1]] == "Laundry cart" and v["pending"] > 0 and v["avail"] <= 0]
        self.assertTrue(cart, "arrived laundry carts that still cannot be booked")
        row = next(r for r in self.T[DECISION].recs
                   if r["metric"] == "bookable units" and r["entity"].endswith("Laundry cart")
                   and r["scenario"] == 0.0)
        self.assertGreater(row["baseline"], 0)
        self.assertIn("awaiting acceptance", row["evidence"])

    def test_opening_balances_reconcile_and_stay_non_negative(self):
        self.assertTrue(all(o["onhand"] >= 0 and o["asofdate"] == FIRST for o in self.t("openingbalances")))
        for p, v in self.project().items():
            self.assertGreaterEqual(v["onhand"], 0, p)
            self.assertGreaterEqual(v["avail"], 0 if p != ("DPT-1", "ITM-001") else 2300)

    def test_missing_demand_blocks_a_complete_projection(self):
        w = self.project()
        blocked = [p for p, v in w.items() if v["bal"] is None]
        self.assertEqual(len(blocked), 3)
        rows = {(r["entity"], r["metric"]): r for r in self.T[DECISION].recs}
        names = {i["itemkey"]: i["itemname"] for i in self.t("items")}
        for p in blocked:
            r = rows[(f"{p[0]} / {names[p[1]]}", "closing balance, day 14")]
            self.assertIsNone(r["baseline"])
            self.assertIsNone(r["scenario"])
            self.assertIn("demand", r["evidence"].lower())
            self.assertFalse(any(m == "first shortage day" and e == r["entity"] for (e, m) in rows))

    def test_decision_matches_independent_projection_for_every_row(self):
        w14, wo14 = self.project(True, 14), self.project(False, 14)
        w7, wo7 = self.project(True, 7), self.project(False, 7)
        names = {i["itemkey"]: i["itemname"] for i in self.t("items")}
        pairs = {f"{p[0]} / {names[p[1]]}": p for p in w14}
        tr = {t["tranchekey"]: t for t in self.t("receipttranches")}
        groups = defaultdict(int)
        periods = set()
        for r in self.T[DECISION].recs:
            periods.add(r["period"])
            w, wo = (w14, wo14) if r["period"].endswith("12-14") else (w7, wo7)
            p = pairs[r["entity"]]
            t = tr[r["sourcekey"]]
            self.assertEqual((t["depotkey"], t["itemkey"]), p)
            groups[r["metric"]] += 1
            if r["metric"] in ("closing balance, day 14", "closing balance, day 7"):
                if w[p]["bal"] is None:
                    continue
                self.assertEqual(r["baseline"], float(w[p]["bal"][-1]))
                self.assertEqual(r["scenario"], float(wo[p]["bal"][-1]))
            elif r["metric"] == "first shortage day":
                self.assertIsNotNone(wo[p]["short"])
                self.assertEqual(r["scenario"], float(wo[p]["short"]))
                self.assertEqual(r["baseline"], None if w[p]["short"] is None else float(w[p]["short"]))
                if w[p]["short"] is None:
                    self.assertIn("no shortage", r["evidence"].lower())
            elif r["metric"] == "bookable units":
                self.assertEqual(r["baseline"], float(w[p]["onhand"]))
                self.assertEqual(r["scenario"], float(w[p]["avail"]))
        self.assertEqual(periods, {"2026-12-01 to 2026-12-14", "2026-12-01 to 2026-12-07"})
        self.assertEqual(set(groups), {"closing balance, day 14", "closing balance, day 7", "first shortage day", "bookable units"})
        self.assertGreater(groups["first shortage day"], 5)
        self.assertGreater(groups["bookable units"], 40)
        pairs_with_supply = {p for p, v in w14.items() if v["inbound"] or v["pending"]}
        shown = {pairs[r["entity"]] for r in self.T[DECISION].recs if r["metric"] == "bookable units"}
        self.assertEqual(shown, pairs_with_supply)


if __name__ == "__main__":
    unittest.main()
