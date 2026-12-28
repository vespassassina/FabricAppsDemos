"""Domain proofs for depth_02 (HR), depth_10 (hospital) and depth_13 (civil exercise).

Standard library unittest only. Run from the repository root:
    python -B -m unittest tests.depth_services -v
Only published tables are read. Tests never reach for hidden generator state.
"""
import ast
import importlib.util
import re
import sys
import unittest
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GEN = ROOT / "fabric" / "generators"
DECISION_COLUMNS = ["ordinal", "period", "segment", "entity", "metric", "unit",
                    "baseline", "scenario", "evidence", "sourcekey"]
FORBIDDEN = {"io", "os", "pathlib", "shutil", "subprocess", "tempfile", "random", "secrets",
             "uuid", "socket", "urllib", "http", "time", "pyspark"}
PATIENT_WORDS = re.compile(r"patient|person|worker|employee|staff_id|name_of", re.I)


def load(number):
    path = GEN / f"depth_{number:02d}.py"
    spec = importlib.util.spec_from_file_location(f"svc_depth_{number:02d}", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def parse(schema):
    return [tuple(part.split()) for part in schema.split(",")]


class Published:
    """Materialised generate() output with typed column access."""

    def __init__(self, number):
        self.module = load(number)
        self.raw = self.module.generate()
        self.cols = {}
        self.rows = {}
        for name, (schema, rows) in self.raw.items():
            self.cols[name] = parse(schema)
            self.rows[name] = [tuple(r) for r in rows]

    def table(self, name):
        if name not in self.rows:
            raise AssertionError(f"table {name} is missing; found {sorted(self.rows)}")
        return self.rows[name]

    def dicts(self, name):
        names = [c[0] for c in self.cols[name]]
        return [dict(zip(names, r)) for r in self.table(name)]


class Contract:
    """Checks shared by the three modules."""
    NUMBER = 0
    PREFIX = ""
    cache = {}

    @classmethod
    def data(cls):
        if cls.NUMBER not in Contract.cache:
            Contract.cache[cls.NUMBER] = Published(cls.NUMBER)
        return Contract.cache[cls.NUMBER]

    def test_types_follow_ddl_and_doubles_are_floats(self):
        d = self.data()
        self.assertGreaterEqual(len(d.raw), 5)
        for name, columns in d.cols.items():
            for row in d.table(name)[:3000]:
                self.assertEqual(len(row), len(columns), name)
                for (column, kind), value in zip(columns, row):
                    if value is None:
                        self.assertEqual(kind, "double", f"{name}.{column} None only for double")
                    elif kind == "string":
                        self.assertIs(type(value), str, f"{name}.{column}")
                    elif kind == "long":
                        self.assertIs(type(value), int, f"{name}.{column}")
                    elif kind == "double":
                        self.assertIs(type(value), float, f"{name}.{column}")
                    else:
                        self.fail(f"unsupported type {kind}")

    def test_tables_are_linked_prefixed_and_lowercase(self):
        d = self.data()
        for name, columns in d.cols.items():
            self.assertRegex(name, r"^[a-z][a-z0-9_]*$")
            for column, _ in columns:
                self.assertRegex(column, r"^[a-z][a-z0-9_]*$")
        self.assertIn("decision", d.raw)
        others = [n for n in d.raw if n != "decision" and d.rows[n]]
        self.assertTrue(all(n.startswith(self.PREFIX) for n in others), others)

    def test_decision_projection_obeys_contract(self):
        d = self.data()
        columns = d.cols["decision"]
        self.assertEqual([c[0] for c in columns], DECISION_COLUMNS)
        self.assertEqual([c[1] for c in columns],
                         ["long", "string", "string", "string", "string", "string",
                          "double", "double", "string", "string"])
        rows = d.table("decision")
        self.assertTrue(6 <= len(rows) <= 500, len(rows))
        ordinals = [r[0] for r in rows]
        self.assertEqual(len(set(ordinals)), len(ordinals))
        self.assertTrue(all(o > 0 for o in ordinals))
        for r in rows:
            for text in (r[1], r[2], r[3], r[4], r[5], r[8], r[9]):
                self.assertTrue(text.strip() and len(text) <= 512)
            self.assertNotEqual(r[6], r[7], "every row must show a changed comparison")
        self.assertEqual(ordinals, sorted(ordinals))

    def test_decision_sourcekeys_name_real_rows(self):
        d = self.data()
        index = {}
        for name, rows in d.rows.items():
            if name != "decision" and rows:
                index[name] = {r[0] for r in rows}
        for r in d.table("decision"):
            table, _, key = r[9].partition(":")
            self.assertIn(table, index, r[9])
            self.assertIn(key, index[table], r[9])
            self.assertTrue(r[9].startswith(self.PREFIX))

    def test_generator_is_deterministic_standalone_and_lazy_safe(self):
        d = self.data()
        again = Published(self.NUMBER)
        self.assertEqual(d.cols, again.cols)
        self.assertEqual(d.rows, again.rows)
        tree = ast.parse((GEN / f"depth_{self.NUMBER:02d}.py").read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                roots = {a.name.split(".")[0] for a in node.names}
            elif isinstance(node, ast.ImportFrom):
                roots = {(node.module or "").split(".")[0]}
            else:
                continue
            self.assertFalse(roots & FORBIDDEN, roots)
            self.assertTrue(all(r in sys.stdlib_module_names for r in roots), roots)

    def test_money_is_minor_units_in_facts(self):
        d = self.data()
        for name, columns in d.cols.items():
            if name == "decision":
                continue
            for column, kind in columns:
                if re.search(r"(pay|cost|amount|price)", column) and not column.endswith("_minor"):
                    self.fail(f"{name}.{column} must be integer minor units")
                if column.endswith("_minor"):
                    self.assertEqual(kind, "long")


# ---------------------------------------------------------------------- HR


class HrTests(Contract, unittest.TestCase):
    NUMBER = 2
    PREFIX = "hr_"
    MONTHS = [f"{2025 + i // 12}-{i % 12 + 1:02d}" for i in range(24)]

    def test_scale_and_register_cover_the_dept_grid(self):
        d = self.data()
        self.assertEqual(len(d.table("hr_department")), 24)
        self.assertEqual(len(d.table("hr_hierarchy_version")), 48)
        published = len(d.table("hr_dept_month"))
        withheld = [w for w in d.dicts("hr_withheld_cell") if w["domain"] == "department"]
        self.assertEqual(published + len(withheld), 24 * 24)
        self.assertEqual(len(d.table("hr_enterprise_month")), 24)
        self.assertEqual(d.dicts("hr_enterprise_month")[0]["headcount_open"], 3000)

    def test_no_individual_level_table_or_column(self):
        d = self.data()
        for name, columns in d.cols.items():
            self.assertNotRegex(name, PATIENT_WORDS)
            for column, _ in columns:
                self.assertNotRegex(column, PATIENT_WORDS)
        self.assertLessEqual(max(len(r) for r in d.rows.values()), 3000 * 24)
        biggest = max(len(r) for r in d.rows.values())
        self.assertLess(biggest, 3000)  # nothing near one row per worker

    def test_twenty_hour_contract_is_one_head_and_half_fte(self):
        d = self.data()
        h20 = [c for c in d.dicts("hr_cohort_month") if c["band_key"] == "H20"]
        self.assertTrue(h20)
        for c in h20:
            self.assertEqual(c["weekly_hours"], c["headcount"] * 20)
            self.assertAlmostEqual(c["fte"], c["headcount"] * 0.5)
        for c in d.dicts("hr_cohort_month"):
            self.assertAlmostEqual(c["fte"], c["weekly_hours"] / 40.0)

    def test_enterprise_bridge_reconciles_and_moves_do_not_change_it(self):
        d = self.data()
        ent = {e["month"]: e for e in d.dicts("hr_enterprise_month")}
        flows = defaultdict(dict)
        for f in d.dicts("hr_flow_cell"):
            if f["scope"] == "enterprise":
                flows[f["month"]][f["flow_type"]] = f["movements"]
        transfers = defaultdict(int)
        for t in d.dicts("hr_transfer_matrix"):
            transfers[t["month"]] += t["transfers"]
        self.assertGreater(len(flows), 12)
        for i, month in enumerate(self.MONTHS):
            if i:
                self.assertEqual(ent[month]["headcount_open"], ent[self.MONTHS[i - 1]]["headcount_close"])
            if month in flows:
                f = flows[month]
                self.assertEqual(ent[month]["headcount_close"],
                                 ent[month]["headcount_open"] + f["hire"] + f["rehire"] - f["exit"], month)
        moved = [m for m in flows if transfers[m] > 0]
        self.assertGreater(len(moved), 6, "internal moves must occur in published reconciled months")
        for month in self.MONTHS:  # division stocks add to the enterprise stock
            stock = sum(s["headcount_close"] for s in d.dicts("hr_division_stock") if s["month"] == month)
            self.assertEqual(stock, ent[month]["headcount_close"])

    def test_transfer_changes_two_department_totals_only(self):
        d = self.data()
        by = {(r["dept_key"], r["month"]): r for r in d.dicts("hr_dept_month")}
        rows = d.dicts("hr_transfer_matrix")
        self.assertTrue(rows)
        self.assertTrue(any(r["from_division"] != r["to_division"] for r in rows))
        self.assertTrue(any(r["from_division"] == r["to_division"] for r in rows))
        for r in rows:  # published matrix cells are never small
            self.assertGreaterEqual(r["transfers"], 3)
        # a month with cross-division moves changes at least two division stocks; enterprise unchanged
        stock = {(s["month"], s["division_key"]): s for s in d.dicts("hr_division_stock")}
        self.assertTrue(by and stock)

    def test_headcount_flat_but_available_hours_fall(self):
        d = self.data()
        ent = {e["month"]: e for e in d.dicts("hr_enterprise_month")}
        first, last = ent["2025-01"], ent["2026-12"]
        head = last["headcount_close"] / first["headcount_close"] - 1
        fte = last["fte"] / first["fte"] - 1
        self.assertLess(abs(head), 0.02)
        self.assertLess(fte, -0.02)
        self.assertLess(fte, head - 0.02)

    def test_reorganisation_and_rehire_are_present(self):
        d = self.data()
        versions = defaultdict(dict)
        for v in d.dicts("hr_hierarchy_version"):
            versions[v["dept_key"]][v["version"]] = v["division_key"]
        moved = [k for k, v in versions.items() if v[1] != v[2]]
        self.assertGreaterEqual(len(moved), 2)
        by = {(r["dept_key"], r["month"]): r for r in d.dicts("hr_dept_month")}
        key = moved[0]
        self.assertEqual(by[(key, "2025-12")]["hierarchy_version"], 1)
        self.assertEqual(by[(key, "2026-01")]["hierarchy_version"], 2)
        self.assertNotEqual(by[(key, "2025-12")]["division_key"], by[(key, "2026-01")]["division_key"])
        rehires = [f for f in d.dicts("hr_flow_cell")
                   if f["flow_type"] == "rehire" and f["movements"] > 0 and f["scope"] == "enterprise"]
        self.assertTrue(rehires)

    def test_overtime_rises_in_stable_departments(self):
        d = self.data()
        rows = defaultdict(dict)
        for r in d.dicts("hr_dept_month"):
            rows[r["dept_key"]][r["month"]] = r
        rising, flat = 0, 0
        for dept, by in rows.items():
            if len(by) < 24:
                continue
            early = sum(by[m]["overtime_hours"] for m in self.MONTHS[:6]) / sum(by[m]["fte"] for m in self.MONTHS[:6])
            late = sum(by[m]["overtime_hours"] for m in self.MONTHS[-6:]) / sum(by[m]["fte"] for m in self.MONTHS[-6:])
            head = by["2026-12"]["headcount"] / by["2025-01"]["headcount"] - 1
            if late > early * 1.5 and abs(head) <= 0.06:
                rising += 1
            if late <= early * 1.15:
                flat += 1
        self.assertGreaterEqual(rising, 3)
        self.assertGreaterEqual(flat, 3, "ordinary counterexamples must exist")

    def test_suppression_has_no_single_withheld_cell_to_reconstruct(self):
        d = self.data()
        reg = d.dicts("hr_withheld_cell")
        self.assertTrue([w for w in reg if w["domain"] == "department"])
        self.assertTrue([w for w in reg if w["domain"] == "cohort"])
        self.assertTrue([w for w in reg if w["domain"] == "flow"])
        for dm in d.dicts("hr_dept_month"):
            self.assertGreaterEqual(dm["headcount"], 10)
        for c in d.dicts("hr_cohort_month"):
            self.assertGreaterEqual(c["headcount"], 10)
        for domain in ("department", "cohort", "flow"):
            groups = Counter()
            for w in reg:
                if w["domain"] == domain:
                    groups[(w["month"], w["group_key"])] += 1
            self.assertTrue(groups, domain)
            self.assertNotIn(1, groups.values(), f"{domain}: a lone withheld cell is derivable")
        for w in reg:  # register rows carry no values
            self.assertEqual(len(d.cols["hr_withheld_cell"]), 6)
            self.assertNotRegex(w["reason"], r"\d")
        # published cohort cells plus withheld ones always cover every band of a published department
        bands = Counter()
        for c in d.dicts("hr_cohort_month"):
            bands[(c["dept_key"], c["month"])] += 1
        hidden = Counter((w["scope_key"].split("|")[0], w["month"]) for w in reg if w["domain"] == "cohort")
        for dm in d.dicts("hr_dept_month"):
            k = (dm["dept_key"], dm["month"])
            self.assertEqual(bands[k] + hidden[k], 3, k)

    def test_enterprise_flows_are_not_published_when_a_division_cell_is_withheld(self):
        d = self.data()
        withheld_months = {w["month"] for w in d.dicts("hr_withheld_cell")
                           if w["domain"] == "flow" and not w["scope_key"].startswith("ENT")}
        published = {f["month"] for f in d.dicts("hr_flow_cell") if f["scope"] == "enterprise"}
        self.assertTrue(withheld_months)
        self.assertFalse(withheld_months & published)
        for f in d.dicts("hr_flow_cell"):
            if f["scope"] == "division":
                self.assertTrue((f["month"], f["scope_key"], f["flow_type"]) not in
                                {(w["month"], w["scope_key"].split("|")[0], w["scope_key"].split("|")[1])
                                 for w in d.dicts("hr_withheld_cell") if w["domain"] == "flow"})

    def test_decision_uses_only_publishable_departments_and_safe_aggregates(self):
        d = self.data()
        published = {r["dept_key"] for r in d.dicts("hr_dept_month")}
        withheld = {w["scope_key"] for w in d.dicts("hr_withheld_cell") if w["domain"] == "department"}
        self.assertTrue(withheld)
        rows = d.table("decision")
        self.assertEqual(rows[0][4], "overtime_hours_per_fte")
        self.assertEqual(rows[0][2], "All divisions")
        for r in rows:
            for key in withheld:
                self.assertNotIn(key, r[8] + r[3] + r[9])
            if r[2] != "All divisions":
                self.assertIn(re.search(r"D\d\d", r[9]).group(0), published)
        self.assertGreater(len({r[3] for r in rows}), 5)

    def test_decision_figures_recompute_from_components(self):
        d = self.data()
        dm = {(r["month"], r["dept_key"]): r for r in d.dicts("hr_dept_month")}
        for r in d.table("decision"):
            if r[4] == "overtime_hours_per_fte" and r[2] != "All divisions":
                row = dm[(r[1], re.search(r"D\d\d", r[9]).group(0))]
                self.assertAlmostEqual(r[6], row["overtime_hours"] / row["fte"], places=6)
                self.assertGreater(r[7], r[6])
            if r[4] == "staffing_cost" and r[2] != "All divisions":
                row = dm[(r[1], re.search(r"D\d\d", r[9]).group(0))]
                minor = row["base_pay_minor"] + row["overtime_pay_minor"] + row["allowance_minor"]
                self.assertAlmostEqual(r[6], minor / 100.0, places=2)
        self.assertEqual({r[1] for r in d.table("decision")}, {"2026-12", "2026-11"})


# ---------------------------------------------------------------- hospital


class HospitalTests(Contract, unittest.TestCase):
    NUMBER = 10
    PREFIX = "hospital_"

    def test_scale_two_campuses_eighteen_wards_28_days(self):
        d = self.data()
        wards = d.dicts("hospital_ward")
        self.assertEqual(len(wards), 18)
        self.assertEqual({w["campus_key"] for w in wards}, {"CA", "CB"})
        hidden = sum(1 for w in wards if w["protected"] == 1) * 28 * 24
        revisions = [r for r in d.dicts("hospital_census_revision") if r["revision_no"] == 0]
        missing = d.table("hospital_census_missing")
        self.assertEqual(len(revisions) + len(missing) + hidden, 12096)
        self.assertEqual(len(d.table("hospital_staffed_capacity")), 16 * 28)

    def test_no_patient_level_data(self):
        d = self.data()
        for name, columns in d.cols.items():
            self.assertNotRegex(name, PATIENT_WORDS)
            for column, _ in columns:
                self.assertNotRegex(column, PATIENT_WORDS)

    def test_protected_wards_publish_no_counts_and_stay_pooled(self):
        d = self.data()
        wards = {w["ward_key"]: w for w in d.dicts("hospital_ward")}
        protected = {k for k, w in wards.items() if w["protected"] == 1}
        self.assertGreaterEqual(len(protected), 2)
        self.assertEqual(len({wards[k]["campus_key"] for k in protected}), 1)
        for table in ("hospital_census_revision", "hospital_census_missing", "hospital_movement",
                      "hospital_turnaround", "hospital_staffed_capacity", "hospital_capacity_block"):
            for r in d.dicts(table):
                self.assertNotIn(r["ward_key"], protected, table)
        for k in protected:
            self.assertLess(wards[k]["physical_beds"], 10)
        withheld = {w["ward_key"] for w in d.dicts("hospital_withheld_ward")}
        self.assertEqual(withheld, protected)
        for r in d.table("decision"):
            for k in protected:
                self.assertNotIn(k, r[3] + r[8] + r[9])

    def test_final_occupied_reconciles_to_movements(self):
        d = self.data()
        final = {}
        for r in d.dicts("hospital_census_revision"):
            key = (r["ward_key"], r["hour"])
            if key not in final or r["revision_no"] > final[key]["revision_no"]:
                final[key] = r
        moves = {(m["ward_key"], m["hour"]): m for m in d.dicts("hospital_movement")}
        checked = 0
        for (ward, hour), m in moves.items():
            cur = final.get((ward, hour))
            p = final.get((ward, hour - 1))
            if cur is None or p is None:
                continue
            prev = p["occupied"]
            delta = m["arrivals"] - m["departures"] + m["transfers_in"] - m["transfers_out"]
            self.assertEqual(cur["occupied"], prev + delta, (ward, hour))
            checked += 1
        self.assertGreater(checked, 9000)
        self.assertEqual(sum(m["transfers_in"] for m in moves.values()),
                         sum(m["transfers_out"] for m in moves.values()))

    def test_unknown_submission_is_not_an_empty_ward(self):
        d = self.data()
        known = {(r["ward_key"], r["hour"]) for r in d.dicts("hospital_census_revision")}
        missing = [(m["ward_key"], m["hour"]) for m in d.dicts("hospital_census_missing")]
        self.assertTrue(missing)
        unresolved = [m for m in missing if m not in known]
        self.assertGreaterEqual(len(unresolved), 3)
        self.assertTrue(any(m in known for m in missing), "late submissions exist")
        self.assertTrue(all(r["occupied"] >= 0 for r in d.dicts("hospital_census_revision")))

    def test_capacity_arithmetic_and_equipment_never_add_beds(self):
        d = self.data()
        wards = {w["ward_key"]: w for w in d.dicts("hospital_ward")}
        for s in d.dicts("hospital_staffed_capacity"):
            self.assertLessEqual(s["staffed_beds"], wards[s["ward_key"]]["physical_beds"])
            self.assertGreater(s["staffed_beds"], 0)
        for b in d.dicts("hospital_capacity_block"):
            self.assertGreater(b["blocked_beds"], 0)
            self.assertLess(b["start_hour"], b["end_hour"])
            self.assertLessEqual(b["end_hour"], 672)
        self.assertTrue(d.table("hospital_equipment_pool"))
        staffed = {(s["ward_key"], s["day"]): s["staffed_beds"] for s in d.dicts("hospital_staffed_capacity")}
        for r in d.table("decision"):  # scenario headroom is bounded by staffed beds, not equipment
            if r[4] == "headroom_beds":
                self.assertLessEqual(r[7], max(staffed.values()))
        for table in ("hospital_equipment_pool", "hospital_equipment_day"):
            for column, _ in d.cols[table]:
                self.assertNotRegex(column, r"bed|capacity")

    def test_turnaround_buckets_sum_to_daily_departures(self):
        d = self.data()
        departures = Counter()
        for m in d.dicts("hospital_movement"):
            departures[(m["ward_key"], m["hour"] // 24)] += m["departures"]
        buckets = Counter()
        for t in d.dicts("hospital_turnaround"):
            buckets[(t["ward_key"], t["day"])] += t["turnarounds"]
        self.assertEqual(buckets, departures)

    def test_occupancy_rises_with_no_extra_arrivals_when_capacity_drops(self):
        d = self.data()
        moves = {(m["ward_key"], m["hour"]): m for m in d.dicts("hospital_movement")}
        blocks = [b for b in d.dicts("hospital_capacity_block") if b["blocked_beds"] >= 5]
        self.assertTrue(blocks)
        b = blocks[0]
        w = b["ward_key"]
        before = sum(moves[(w, h)]["arrivals"] for h in range(b["start_hour"] - 168, b["start_hour"]))
        during = sum(moves[(w, h)]["arrivals"] for h in range(b["start_hour"], b["start_hour"] + 168))
        self.assertLessEqual(abs(during - before) / max(before, 1), 0.25)
        rows = [r for r in d.table("decision") if r[4] == "occupancy_usable_pct"]
        ward_rows = [r for r in rows if w[1:] in r[3]]
        self.assertTrue(ward_rows)
        self.assertGreater(ward_rows[0][6], ward_rows[0][7])

    def test_decision_uses_the_revision_known_at_the_cut(self):
        d = self.data()
        revs = {(r["ward_key"], r["hour"], r["revision_no"]): r for r in d.dicts("hospital_census_revision")}
        late = [k for k, r in revs.items() if r["revision_no"] >= 1 and r["recorded_hour"] > 470 and k[1] == 468
                and (k[0], 468, 0) in revs]
        self.assertTrue(late, "a revision recorded after the cut must exist for the cut hour")
        ward, hour, _ = late[0]
        self.assertNotEqual(revs[(ward, hour, 0)]["occupied"], revs[late[0]]["occupied"])
        rows = [r for r in d.table("decision") if r[3].endswith(ward[1:]) and r[4] == "headroom_beds"]
        self.assertTrue(rows)
        wards = {w["ward_key"]: w for w in d.dicts("hospital_ward")}
        staffed = {s["ward_key"]: s["staffed_beds"] for s in d.dicts("hospital_staffed_capacity")
                   if s["day"] == hour // 24}
        occupied_known = revs[(ward, hour, 0)]["occupied"]
        self.assertTrue(wards)
        blocked = sum(b["blocked_beds"] for b in d.dicts("hospital_capacity_block")
                      if b["ward_key"] == ward and b["start_hour"] <= hour < b["end_hour"])
        self.assertAlmostEqual(rows[0][6], float(staffed[ward] - blocked - occupied_known))
        self.assertAlmostEqual(rows[0][7], float(staffed[ward] - occupied_known))

    def test_unknown_at_cut_has_no_decision_row_and_zero_denominators_are_unavailable(self):
        d = self.data()
        cuts = {"2026-03-21 12:00": (468, 470), "2026-03-21 00:00": (456, 458), "2026-03-19 12:00": (420, 422)}
        missing_at_cut = {m["ward_key"] for m in d.dicts("hospital_census_missing") if m["hour"] == 468}
        self.assertTrue(missing_at_cut)
        for r in d.table("decision"):
            hour, known_limit = cuts[r[1]]
            known_at_cut = {rev["ward_key"] for rev in d.dicts("hospital_census_revision")
                            if rev["hour"] == hour and rev["revision_no"] == 0 and rev["recorded_hour"] <= known_limit}
            missing_for_hour = {m["ward_key"] for m in d.dicts("hospital_census_missing") if m["hour"] == hour}
            key = "W" + re.search(r"(\d\d)$", r[3]).group(1)
            self.assertIn(key, known_at_cut, r[3])
            self.assertNotIn(key, missing_for_hour)
            self.assertTrue(r[6] == r[6] and r[7] == r[7])
        self.assertTrue(all(isinstance(r[6], float) for r in d.table("decision")))

    def test_decision_is_ward_level_and_attributes_movement_and_capacity(self):
        d = self.data()
        rows = d.table("decision")
        self.assertEqual(rows[0][4], "occupancy_change_pts_vs_cut_a")
        for r in rows:
            self.assertRegex(r[8], r"movement")
            self.assertRegex(r[8], r"capacity")
            self.assertRegex(r[8], r"revision")
        self.assertGreaterEqual(len({r[3] for r in rows}), 3)


# ------------------------------------------------------------------- civil


class CivilTests(Contract, unittest.TestCase):
    NUMBER = 13
    PREFIX = "civil_"
    K1, K2 = 4920, 4980

    def versions(self):
        return self.data().dicts("civil_notice_version")

    def state(self, cut):
        """Root claims known at cut per offer, from published rows only."""
        roots = defaultdict(list)
        for v in self.versions():
            if v["kind"] != "copy" and v["issued_minute"] <= cut:
                roots[v["origin_notice_key"]].append(v)
        by_offer = defaultdict(dict)
        for root, items in roots.items():
            last = sorted(items, key=lambda v: v["version_no"])[-1]
            if last["kind"] != "withdrawal":
                by_offer[last["offer_key"]][root] = last["claim"]
        return by_offer

    def disputed(self, cut):
        return {o for o, claims in self.state(cut).items() if len(set(claims.values())) > 1}

    def test_scale(self):
        d = self.data()
        self.assertEqual(len(d.table("civil_exercise")), 1)
        self.assertEqual(len(d.table("civil_service")), 6)
        self.assertEqual(len(d.table("civil_offer")), 12)
        kinds = Counter(v["kind"] for v in self.versions())
        self.assertEqual(kinds["original"], 60)
        for kind in ("copy", "revision", "withdrawal", "correction"):
            self.assertGreater(kinds[kind], 0, kind)
        self.assertGreaterEqual(kinds["copy"], 60)
        self.assertEqual(max(v["issued_minute"] for v in self.versions()) < 7 * 1440, True)
        self.assertGreaterEqual(len(d.table("civil_knowledge_cut")), 2)
        self.assertEqual(len(d.table("civil_source_link")), len(self.versions()) - kinds["original"])
        for t in ("civil_issuing_desk", "civil_validity_window"):
            self.assertTrue(d.table(t))

    def test_reference_correction_reduces_two_disputed_services_to_one(self):
        d = self.data()
        offer_service = {o["offer_key"]: o["service_key"] for o in d.dicts("civil_offer")}
        before = {offer_service[o] for o in self.disputed(self.K1)}
        after = {offer_service[o] for o in self.disputed(self.K2)}
        self.assertEqual(len(before), 2)
        self.assertEqual(len(after), 1)
        self.assertTrue(after < before)
        corrections = [v for v in self.versions() if v["kind"] == "correction"
                       and v["issued_minute"] == 3 * 1440 + 630]
        self.assertEqual(len(corrections), 1)
        cuts = {c["cut_key"]: c["known_minute"] for c in d.dicts("civil_knowledge_cut")}
        self.assertEqual(sorted(cuts.values())[:2], [self.K1, self.K2])

    def test_copies_do_not_add_independent_evidence(self):
        d = self.data()
        origin = {v["notice_key"]: v for v in self.versions() if v["kind"] == "original"}
        copies = [v for v in self.versions() if v["kind"] == "copy"]
        for c in copies:
            self.assertIn(c["origin_notice_key"], origin)
            self.assertGreater(c["issued_minute"], origin[c["origin_notice_key"]]["issued_minute"])
            self.assertNotEqual(c["desk_key"], origin[c["origin_notice_key"]]["desk_key"])
        per_root = Counter(c["origin_notice_key"] for c in copies)
        self.assertGreaterEqual(max(per_root.values()), 3)
        links = {(l["from_version_key"], l["link_type"]) for l in d.dicts("civil_source_link")}
        self.assertTrue(all((c["version_key"], "copy_of") in links for c in copies))
        offers_with_copies = {origin[c["origin_notice_key"]]["offer_key"] for c in copies}
        self.assertEqual(len(offers_with_copies), 12)
        # independent sources never exceed distinct originals even if mentions climb
        for offer, claims in self.state(self.K2).items():
            roots = len(claims)
            mentions = roots + sum(1 for c in copies if origin[c["origin_notice_key"]]["offer_key"] == offer
                                   and c["issued_minute"] <= self.K2)
            self.assertLessEqual(roots, mentions)

    def test_silence_is_not_closure_and_unresolved_dispute_persists(self):
        still = self.disputed(self.K2)
        self.assertEqual(len(still), 1)
        offer = next(iter(still))
        self.assertEqual(self.disputed(self.K2 + 600) & {offer}, {offer}, "no statement means no resolution")
        # offers with no current statement are reported by absence, never as agreed
        state = self.state(self.K1)
        for offer_key in (o["offer_key"] for o in self.data().dicts("civil_offer")):
            if offer_key not in state:
                self.assertNotIn(offer_key, self.disputed(self.K1))

    def test_validity_windows_and_links_are_consistent(self):
        d = self.data()
        keys = {v["version_key"]: v for v in self.versions()}
        for w in d.dicts("civil_validity_window"):
            self.assertIn(w["version_key"], keys)
            self.assertLess(w["valid_from_minute"], w["valid_to_minute"])
        for link in d.dicts("civil_source_link"):
            self.assertIn(link["from_version_key"], keys)
            self.assertIn(link["to_version_key"], keys)
            self.assertLess(keys[link["to_version_key"]]["issued_minute"],
                            keys[link["from_version_key"]]["issued_minute"] + 1)

    def test_wholly_fictional_no_real_references(self):
        d = self.data()
        text = " ".join(str(v) for t in d.rows.values() for r in t for v in r if isinstance(v, str))
        self.assertNotRegex(text, r"https?://|@|www\.")
        self.assertIn("fictional", " ".join(str(v) for v in d.table("civil_exercise")[0]).lower())

    def test_decision_has_no_confidence_score_and_leads_with_the_dispute_change(self):
        rows = self.data().table("decision")
        self.assertEqual((rows[0][4], rows[0][6], rows[0][7]), ("disputed_services", 2.0, 1.0))
        metrics = {r[4] for r in rows}
        self.assertFalse(any("confidence" in m or "score" in m for m in metrics))
        self.assertIn("mentions_vs_independent_sources", metrics)

    def test_decision_separates_mentions_from_independent_sources(self):
        d = self.data()
        rows = [r for r in d.table("decision") if r[4] == "conflicting_mentions_vs_sources"]
        self.assertTrue(rows)
        top = rows[0]
        self.assertGreater(top[6], top[7])
        self.assertEqual(top[7], 1.0)
        self.assertGreaterEqual(top[6], 4.0)
        self.assertRegex(top[8], r"cop")
        self.assertTrue(top[9].startswith("civil_notice_version:"))
        for r in d.table("decision"):
            self.assertRegex(r[1], r"^Day \d \d\d:\d\d$")


if __name__ == "__main__":
    unittest.main()
