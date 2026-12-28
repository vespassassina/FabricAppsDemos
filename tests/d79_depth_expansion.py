"""D79 Python contract tests for expanded multi-period, multi-metric depth_16..depth_20 generators."""
import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


def load_depth(code: str):
    path = ROOT / "fabric" / "generators" / f"depth_{code}.py"
    spec = importlib.util.spec_from_file_location(f"depth_{code}", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class D79DepthExpansionTests(unittest.TestCase):
    def test_all_depth_generators_have_multi_period_multi_metric_depth(self):
        codes = sorted(p.stem.split("_")[1] for p in (ROOT / "fabric" / "generators").glob("depth_*.py"))
        self.assertGreaterEqual(len(codes), 20)
        for code in codes:
            mod = load_depth(code)
            tables = mod.generate()
            dec_key = next(k for k in tables if k == "decision" or k.endswith("_decision"))
            schema, raw_rows = tables[dec_key]
            rows = list(raw_rows)
            self.assertGreaterEqual(len(rows), 24, f"depth_{code} must emit >= 24 decision rows")
            self.assertLessEqual(len(rows), 500, f"depth_{code} must emit <= 500 decision rows")
            ordinals = [r[0] for r in rows]
            self.assertEqual(ordinals, list(range(1, len(rows) + 1)), f"depth_{code} ordinals 1..N")
            periods = {r[1] for r in rows}
            segments = {r[2] for r in rows}
            metrics = {(r[4], r[5]) for r in rows}
            self.assertGreaterEqual(len(periods), 2, f"depth_{code} must span >= 2 periods, got {periods}")
            self.assertGreaterEqual(len(segments), 1 if code == "08" else 2, f"depth_{code} segments")
            self.assertGreaterEqual(len(metrics), 3, f"depth_{code} must span >= 3 (metric, unit) pairs, got {metrics}")

    def test_non_decision_entity_tables_remain_untouched(self):
        t19 = load_depth("19").generate()
        self.assertEqual(len(t19["occurrence"][1]), 20)
        t20 = load_depth("20").generate()
        self.assertEqual(len(t20["turn_task"][1]), 10)
        self.assertEqual(len(t20["holdover_cell"][1]), 6)


if __name__ == "__main__":
    unittest.main()
