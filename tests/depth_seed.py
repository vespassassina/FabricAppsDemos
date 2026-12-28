"""Tests for scripts/depth_seed.py prepare(code, tables).

Contract source: docs/ARCHITECTURE.md, "D43 | Expanded synthetic snapshot".

Loads scripts/depth_seed.py directly. Every test expects one exact outcome.
Standard library only. No network, no files outside the repository.

Run: python tests/depth_seed.py   (or python -m unittest tests/depth_seed.py)
"""

import importlib.util
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
IMPL_PATH = ROOT / "scripts" / "depth_seed.py"
PREFIX = "depth_v1_"
DECISION_SCHEMA = (
    "ordinal long,period string,segment string,entity string,metric string,"
    "unit string,baseline double,scenario double,evidence string,sourcekey string"
)
VALID_CODES = [f"{n:02d}" for n in range(1, 23)]


_SPEC = importlib.util.spec_from_file_location("depth_seed_impl", IMPL_PATH)
_MODULE = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(_MODULE)
PREPARE = _MODULE.prepare


class CountingRows:
    """Lazy synthetic rows. `yielded` counts rows actually produced."""

    def __init__(self, count):
        self.count = count
        self.yielded = 0

    def __iter__(self):
        for i in range(self.count):
            self.yielded += 1
            yield (i + 1, f"2026-{(i % 12) + 1:02d}", "north", f"Entity {i}", "revenue", "GBP", 1.0 + i, None, "synthetic", f"src-{i}")


def decision_rows():
    return [
        (1, "2026-01", "north", "Entity A", "revenue", "GBP", 100.0, 110.0, "scenario uplift", "src-a"),
        (2, "2026-01", "south", "Entity B", "revenue", "GBP", 90.0, None, "unknown scenario", "src-b"),
    ]


def facts_table():
    return ("entity string,count long,amount double", [("Entity A", 3, 12.5), ("Entity B", 0, None)])


def metrics_table():
    return ("metric string,unit string", [("revenue", "GBP"), ("margin", "pct")])


def valid_tables():
    return {
        "decision": (DECISION_SCHEMA, decision_rows()),
        "facts": facts_table(),
        "metrics": metrics_table(),
    }


UNSAFE_NAMES = [
    "Facts",
    "FACTS",
    "1facts",
    "_facts",
    "fa-cts",
    "fa cts",
    "fa.cts",
    "facts;drop",
    "facts\n",
    "",
    "f\u00e4cts",
]

INVALID_TYPES = [
    "int",
    "bigint",
    "smallint",
    "float",
    "boolean",
    "date",
    "timestamp",
    "binary",
    "decimal(10,2)",
    "array<string>",
    "map<string,long>",
]


class PrepareCodeTests(unittest.TestCase):
    def test_every_code_01_to_18_is_accepted(self):
        for code in VALID_CODES:
            with self.subTest(code=code):
                out = PREPARE(code, valid_tables())
                self.assertIsInstance(out, dict)
                self.assertIn(PREFIX + "decision", out)

    def test_out_of_range_or_malformed_codes_raise_value_error(self):
        for code in ["00", "23", "1", "001", "", " 01", "01 ", "1a", "x1", 1, None]:
            with self.subTest(code=code):
                with self.assertRaises(ValueError) as ctx:
                    PREPARE(code, valid_tables())
                self.assertIn("code", str(ctx.exception).lower())


class PrepareRequiredTablesTests(unittest.TestCase):
    def test_decision_plus_two_others_is_accepted(self):
        out = PREPARE("01", valid_tables())
        self.assertEqual(
            set(out),
            {PREFIX + "decision", PREFIX + "facts", PREFIX + "metrics"},
        )

    def test_missing_decision_raises_value_error(self):
        tables = valid_tables()
        del tables["decision"]
        with self.assertRaises(ValueError) as ctx:
            PREPARE("01", tables)
        self.assertIn("decision", str(ctx.exception))

    def test_decision_with_only_one_other_table_raises_value_error(self):
        tables = {"decision": (DECISION_SCHEMA, decision_rows()), "facts": facts_table()}
        with self.assertRaises(ValueError):
            PREPARE("01", tables)

    def test_decision_alone_raises_value_error(self):
        with self.assertRaises(ValueError):
            PREPARE("01", {"decision": (DECISION_SCHEMA, decision_rows())})

    def test_three_non_decision_tables_without_decision_raise_value_error(self):
        tables = {"facts": facts_table(), "metrics": metrics_table(), "extra": facts_table()}
        with self.assertRaises(ValueError) as ctx:
            PREPARE("01", tables)
        self.assertIn("decision", str(ctx.exception))

    def test_empty_tables_raise_value_error(self):
        with self.assertRaises(ValueError):
            PREPARE("01", {})


class PrepareOutputTests(unittest.TestCase):
    def test_physical_names_carry_depth_v1_prefix_and_no_bare_names_remain(self):
        out = PREPARE("01", valid_tables())
        for bare in ["decision", "facts", "metrics"]:
            self.assertNotIn(bare, out)
            self.assertIn(PREFIX + bare, out)

    def test_schema_strings_are_preserved_exactly(self):
        out = PREPARE("01", valid_tables())
        self.assertEqual(out[PREFIX + "decision"][0], DECISION_SCHEMA)
        self.assertEqual(out[PREFIX + "facts"][0], "entity string,count long,amount double")
        self.assertEqual(out[PREFIX + "metrics"][0], "metric string,unit string")

    def test_materialised_rows_are_preserved_in_order(self):
        out = PREPARE("01", valid_tables())
        self.assertEqual(list(out[PREFIX + "decision"][1]), decision_rows())
        self.assertEqual(list(out[PREFIX + "facts"][1]), facts_table()[1])
        self.assertEqual(list(out[PREFIX + "metrics"][1]), metrics_table()[1])

    def test_lazy_rows_are_not_consumed_by_prepare(self):
        big = CountingRows(1_000_000)
        tables = {
            "decision": (DECISION_SCHEMA, decision_rows()),
            "facts": ("entity string,count long,amount double", big),
            "metrics": metrics_table(),
        }
        out = PREPARE("01", tables)
        self.assertEqual(big.yielded, 0, "prepare must not materialise lazy rows")
        first = [row for _, row in zip(range(3), out[PREFIX + "facts"][1])]
        self.assertEqual(len(first), 3)
        self.assertEqual(first[0][3], "Entity 0")
        self.assertEqual(big.yielded, 3)


class PrepareDecisionSchemaTests(unittest.TestCase):
    def test_decision_schema_must_match_architecture_exactly(self):
        bad_schemas = {
            "missing sourcekey": DECISION_SCHEMA.replace(",sourcekey string", ""),
            "extra column": DECISION_SCHEMA + ",notes string",
            "ordinal as string": DECISION_SCHEMA.replace("ordinal long", "ordinal string"),
            "baseline as long": DECISION_SCHEMA.replace("baseline double", "baseline long"),
        }
        for label, schema in bad_schemas.items():
            with self.subTest(case=label):
                tables = valid_tables()
                tables["decision"] = (schema, decision_rows())
                with self.assertRaises(ValueError) as ctx:
                    PREPARE("01", tables)
                self.assertIn("decision", str(ctx.exception).lower())


class PrepareNameSafetyTests(unittest.TestCase):
    def test_unsafe_table_names_raise_value_error(self):
        for name in UNSAFE_NAMES:
            with self.subTest(table=name):
                tables = valid_tables()
                tables[name] = facts_table()
                with self.assertRaises(ValueError):
                    PREPARE("01", tables)

    def test_unsafe_column_names_raise_value_error(self):
        for name in UNSAFE_NAMES:
            with self.subTest(column=name):
                tables = valid_tables()
                tables["facts"] = (f"entity string,{name} long", [])
                with self.assertRaises(ValueError):
                    PREPARE("01", tables)

    def test_valid_snake_case_names_are_accepted(self):
        tables = valid_tables()
        tables["region_2_summary"] = ("a_1 string,b_2 long", [])
        out = PREPARE("01", tables)
        self.assertIn(PREFIX + "region_2_summary", out)


class PrepareColumnTests(unittest.TestCase):
    def test_duplicate_columns_raise_value_error(self):
        for schema in ["entity string,entity long", "entity string,count long,entity string"]:
            with self.subTest(schema=schema):
                tables = valid_tables()
                tables["facts"] = (schema, [])
                with self.assertRaises(ValueError):
                    PREPARE("01", tables)

    def test_invalid_ddl_types_raise_value_error(self):
        for ddl_type in INVALID_TYPES:
            with self.subTest(type=ddl_type):
                tables = valid_tables()
                tables["facts"] = (f"entity string,amount {ddl_type}", [])
                with self.assertRaises(ValueError) as ctx:
                    PREPARE("01", tables)
                self.assertIn("amount", str(ctx.exception))

    def test_only_long_double_and_string_types_are_accepted(self):
        tables = valid_tables()
        tables["facts"] = ("entity string,count long,amount double", [])
        out = PREPARE("01", tables)
        self.assertEqual(out[PREFIX + "facts"][0], "entity string,count long,amount double")

    def test_malformed_schema_strings_raise_value_error(self):
        for schema in ["", "entity", "entity string,", "entity string,,count long", "entity string count long"]:
            with self.subTest(schema=schema):
                tables = valid_tables()
                tables["facts"] = (schema, [])
                with self.assertRaises(ValueError):
                    PREPARE("01", tables)


class PrepareInputShapeTests(unittest.TestCase):
    def test_table_value_must_be_schema_rows_pair(self):
        for bad in ["entity string", ("entity string",), ("entity string", [], "extra")]:
            with self.subTest(value=bad):
                tables = valid_tables()
                tables["facts"] = bad
                with self.assertRaises(ValueError):
                    PREPARE("01", tables)


if __name__ == "__main__":
    unittest.main(verbosity=2)
