"""Depth contract for the 15 synthetic experience generators (D43).

Standard library unittest only. No network: generation runs with socket
entry points patched to fail. Generators are loaded from their files and
are never written by these tests.

Run from the repository root:
    python -B -m unittest discover -s tests -p depth_contract.py -v

Authority: docs/ARCHITECTURE.md, D43 "Expanded synthetic snapshot".

Contract per fabric/generators/depth_NN.py (NN = 01..15):
- Standard library only. Module-level generate() takes no arguments and
  returns a dict of lowercase table name -> (schema, rows). No file IO,
  network, randomness, clock calls or Spark.
- Table keys returned by generate() are UNPREFIXED (for example 'decision',
  'hub'). The depth_v1_ physical prefix is added only by scripts/depth_seed.py
  prepare(). Non-decision tables may be large and lazy; the test validates only
  a deterministic prefix of OTHER_TABLE_SAMPLE_ROWS rows, never full
  materialisation.
- schema is comma-separated "lowercase_name type"; type is string, long or
  double, case-insensitive, spaces tolerated.
- rows are tuples of str, int, float or None matching the schema. long is
  an int (not bool) in signed 64-bit range. double is an int or float that
  is finite, or None. Null is allowed in non-decision tables.
- Table 'decision' has exactly DECISION_COLUMNS in order, 6 to 500 rows,
  unique positive ordinal, non-blank strings of at most 512 characters,
  doubles finite or None. At least one known changed row exists, where
  baseline and scenario are both present and differ. Other rows may be
  unchanged or unknown.
- At least two non-decision tables have rows.
- Repeated calls, and fresh processes under different PYTHONHASHSEED values,
  give identical sampled output.
- Sensitive scan: email, IBAN and card numbers that pass checksums,
  credential assignments with values, and private key blocks. Dates and
  measurements are not flagged. Error messages never echo values.
- Source keys are unique within an app only. There is no cross-module check.

Interpretations to confirm: the decision table keeps the exact name 'decision'
from the developer's contract, although D43 gives it no prefix. The sample size
of 1000 is a harness constant, not a product cap.
"""
import ast
import importlib.util
import math
import os
import re
import subprocess
import sys
import unittest
from itertools import islice
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).resolve().parents[1]
GENERATOR_DIR = REPO_ROOT / "fabric" / "generators"
THIS_FILE = Path(__file__).resolve()
MODULE_NUMBERS = tuple(range(1, 21))
HASH_SEEDS = ("0", "1")

DECISION_TABLE = "decision"
DECISION_COLUMNS = (
    ("ordinal", "long"),
    ("period", "string"),
    ("segment", "string"),
    ("entity", "string"),
    ("metric", "string"),
    ("unit", "string"),
    ("baseline", "double"),
    ("scenario", "double"),
    ("evidence", "string"),
    ("sourcekey", "string"),
)
DECISION_SCHEMA_TEXT = ",".join(f"{name} {kind}" for name, kind in DECISION_COLUMNS)
SOURCEKEY_INDEX = [name for name, _ in DECISION_COLUMNS].index("sourcekey")
DECISION_MIN_ROWS = 6
DECISION_MAX_ROWS = 500
DECISION_TEXT_MAX_CHARS = 512
# Deterministic prefix validated per non-decision table. Harness constant, not a product cap.
OTHER_TABLE_SAMPLE_ROWS = 1000
MIN_OTHER_NONEMPTY_TABLES = 2
ALLOWED_TYPES = ("string", "long", "double")
LONG_MIN = -(2 ** 63)
LONG_MAX = 2 ** 63 - 1
MAX_STDERR_CHARS = 800

FORBIDDEN_IMPORTS = frozenset({
    "io", "os", "pathlib", "shutil", "subprocess", "tempfile", "random", "secrets",
    "uuid", "socket", "urllib", "http", "ftplib", "smtplib", "requests", "time", "pyspark",
})
FORBIDDEN_CALLS = frozenset({"open", "exec", "eval", "__import__"})
FORBIDDEN_CLOCK_ATTRS = frozenset({"now", "utcnow", "today"})

IDENTIFIER = re.compile(r"[a-z][a-z0-9_]*\Z")
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
# Shapes only. A hit counts only when the checksum also passes (see sensitive_label).
IBAN_SHAPE = re.compile(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}\b")
CARD_SHAPE = re.compile(r"(?<![\d-])\d{4}(?:[ -]\d{4}){2,3}(?![\d-])")
CREDENTIAL = re.compile(
    r"(?i)\b(?:password|passwd|accountkey|sharedaccesssignature|api[_-]?key|client[_-]?secret)"
    r"\s*[=:]\s*\S{6,}")
PRIVATE_KEY = re.compile(r"BEGIN [A-Z ]*PRIVATE KEY")

SNIPPET = (
    "import importlib.util, sys\n"
    "spec = importlib.util.spec_from_file_location('depth_contract', sys.argv[1])\n"
    "m = importlib.util.module_from_spec(spec)\n"
    "spec.loader.exec_module(m)\n"
    "tables, errors = m.read_tables(m.call_generate(m.load_generator(int(sys.argv[2]))))\n"
    "print(repr(m.canonical(tables)))\n"
)


def relative(path):
    return path.relative_to(REPO_ROOT).as_posix()


def module_path(number):
    return GENERATOR_DIR / f"depth_{number:02d}.py"


def parse_schema(schema):
    """Return (columns, errors). Names are case-sensitive; types are not."""
    if not isinstance(schema, str):
        return [], ["schema must be a string"]
    if not schema.strip():
        return [], ["schema is empty"]
    columns, errors, seen = [], [], set()
    for raw in schema.split(","):
        tokens = raw.split()
        if len(tokens) < 2:
            errors.append(f"column entry {raw.strip()!r} needs a name and a type")
            continue
        name = tokens[0]
        type_name = " ".join(tokens[1:]).lower()
        if not IDENTIFIER.match(name):
            errors.append(f"column name {name!r} must be lowercase snake_case")
        if name in seen:
            errors.append(f"duplicate column {name!r}")
        seen.add(name)
        if type_name not in ALLOWED_TYPES:
            errors.append(f"column {name!r} has unsupported type {type_name!r}; "
                          "allowed: string, long, double")
        columns.append((name, type_name))
    return columns, errors


def check_value(value, type_name, nullable):
    """Return a problem description without echoing the value, or None."""
    if value is None:
        return None if nullable else "null is not allowed here"
    if type_name == "string":
        if isinstance(value, str):
            return None
        return f"expected string, got {type(value).__name__}"
    if type_name == "long":
        if isinstance(value, bool) or not isinstance(value, int):
            return f"expected long integer, got {type(value).__name__}"
        if not LONG_MIN <= value <= LONG_MAX:
            return "long value is outside the signed 64-bit range"
        return None
    if isinstance(value, bool) or not isinstance(value, float):
        return f"expected double or None, got {type(value).__name__}"
    if not math.isfinite(value):
        return "double must be finite or None"
    return None


def is_number(value):
    return isinstance(value, float) and math.isfinite(value)


def _luhn_valid(digits):
    total = 0
    for position, char in enumerate(reversed(digits)):
        digit = int(char)
        if position % 2:
            digit *= 2
            if digit > 9:
                digit -= 9
        total += digit
    return total % 10 == 0


def _iban_valid(compact):
    if not 15 <= len(compact) <= 34:
        return False
    moved = compact[4:] + compact[:4]
    return int("".join(str(int(char, 36)) for char in moved)) % 97 == 1


def sensitive_label(text):
    """Return the label of the first sensitive match, or None.

    Dates, measurements and ungrouped numbers never match: an IBAN or card
    shape counts only when its checksum also passes.
    """
    if EMAIL.search(text):
        return "email address"
    for match in IBAN_SHAPE.finditer(text):
        if _iban_valid(match.group(0).replace(" ", "")):
            return "IBAN"
    for match in CARD_SHAPE.finditer(text):
        digits = re.sub(r"[ -]", "", match.group(0))
        if 13 <= len(digits) <= 19 and _luhn_valid(digits):
            return "card number"
    if CREDENTIAL.search(text):
        return "credential"
    if PRIVATE_KEY.search(text):
        return "private key"
    return None


def static_problems(source):
    """Return problems in generator source: forbidden or non-stdlib imports, file, eval and clock calls."""
    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        return [f"syntax error at line {exc.lineno}"]
    problems = []
    for node in ast.walk(tree):
        modules = []
        if isinstance(node, ast.Import):
            modules = [alias.name for alias in node.names]
        elif isinstance(node, ast.ImportFrom):
            if node.level:
                problems.append("relative imports are not allowed")
            else:
                modules = [node.module or ""]
        for module in modules:
            root = module.split(".")[0]
            if root in FORBIDDEN_IMPORTS:
                problems.append(f"import of {root} is not allowed")
            elif root not in sys.stdlib_module_names:
                problems.append(f"import of {root} is not standard library")
        if isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in FORBIDDEN_CALLS:
                problems.append(f"call to {node.func.id} is not allowed")
            if isinstance(node.func, ast.Attribute) and node.func.attr in FORBIDDEN_CLOCK_ATTRS:
                problems.append(f"clock call .{node.func.attr}() is not allowed")
    return problems


def _decision_nullable(column):
    return column in ("baseline", "scenario")


def _always_nullable(column):
    return True


def check_rows(table, columns, rows, nullable):
    """nullable(column_name) says whether None is allowed in that column."""
    errors = []
    width = len(columns)
    for index, row in enumerate(rows, start=1):
        where = f"{table} row {index}"
        if not isinstance(row, tuple):
            errors.append(f"{where}: must be a tuple, got {type(row).__name__}")
            continue
        if len(row) != width:
            errors.append(f"{where}: expected {width} values, got {len(row)}")
            continue
        for (name, type_name), value in zip(columns, row):
            problem = check_value(value, type_name, nullable(name))
            if problem:
                errors.append(f"{where}, column {name}: {problem}")
            elif isinstance(value, str):
                label = sensitive_label(value)
                if label:
                    errors.append(f"{where}, column {name}: value matches {label} pattern")
    return errors


def check_decision(columns, rows):
    if tuple(columns) != DECISION_COLUMNS:
        return ["decision: columns must be exactly "
                + ", ".join(f"{n} {t}" for n, t in DECISION_COLUMNS) + " in this order"]
    errors, seen, known_changed = [], set(), 0
    text_positions = [i for i, (_, type_name) in enumerate(DECISION_COLUMNS) if type_name == "string"]
    for index, row in enumerate(rows, start=1):
        if not (isinstance(row, tuple) and len(row) == len(DECISION_COLUMNS)):
            continue  # shape problems are reported by check_rows
        where = f"decision row {index}"
        ordinal = row[0]
        if isinstance(ordinal, int) and not isinstance(ordinal, bool):
            if ordinal <= 0:
                errors.append(f"{where}: ordinal must be positive")
            if ordinal in seen:
                errors.append(f"{where}: duplicate ordinal {ordinal}")
            seen.add(ordinal)
        for position in text_positions:
            name = DECISION_COLUMNS[position][0]
            value = row[position]
            if not isinstance(value, str):
                continue  # reported by check_rows
            if not value.strip():
                errors.append(f"{where}: {name} must not be blank")
            elif len(value) > DECISION_TEXT_MAX_CHARS:
                errors.append(f"{where}: {name} is longer than {DECISION_TEXT_MAX_CHARS} characters")
        baseline, scenario = row[6], row[7]
        if is_number(baseline) and is_number(scenario) and baseline != scenario:
            known_changed += 1
    if known_changed == 0:
        errors.append("decision needs at least one known changed row "
                      "(baseline and scenario both present and different)")
    return errors


def read_tables(result):
    """Materialise at most cap+1 rows per table. Return (tables, errors)."""
    if not isinstance(result, dict):
        return {}, [f"generate() must return a dict, got {type(result).__name__}"]
    errors, tables = [], {}
    for name, entry in result.items():
        if not isinstance(name, str) or not IDENTIFIER.match(name):
            errors.append(f"table name {name!r} must be a lowercase identifier")
            continue
        if not (isinstance(entry, tuple) and len(entry) == 2):
            errors.append(f"{name}: value must be a (schema, rows) tuple")
            continue
        schema, rows = entry
        limit = DECISION_MAX_ROWS + 1 if name == DECISION_TABLE else OTHER_TABLE_SAMPLE_ROWS
        try:
            iterator = iter(rows)
        except TypeError:
            errors.append(f"{name}: rows must be iterable")
            continue
        # Lazy tables are read as a prefix only; the decision cap is read at most one past.
        tables[name] = (schema, list(islice(iterator, limit)))
    return tables, errors


def validate_tables(tables):
    errors = []
    if DECISION_TABLE not in tables:
        errors.append(f"required table '{DECISION_TABLE}' is missing")
    other_nonempty = 0
    for name in sorted(tables):
        schema, rows = tables[name]
        columns, schema_errors = parse_schema(schema)
        errors.extend(f"{name}: {message}" for message in schema_errors)
        if name == DECISION_TABLE:
            if len(rows) > DECISION_MAX_ROWS:
                errors.append(f"decision: more than {DECISION_MAX_ROWS} rows")
            if len(rows) < DECISION_MIN_ROWS:
                errors.append(f"decision has {len(rows)} rows; at least {DECISION_MIN_ROWS} required")
            if not schema_errors:
                errors.extend(check_rows(name, columns, rows[:DECISION_MAX_ROWS], _decision_nullable))
                errors.extend(check_decision(columns, rows[:DECISION_MAX_ROWS]))
        else:
            if not schema_errors:
                errors.extend(check_rows(name, columns, rows, _always_nullable))
            if rows:
                other_nonempty += 1
    if other_nonempty < MIN_OTHER_NONEMPTY_TABLES:
        errors.append(f"decision needs at least {MIN_OTHER_NONEMPTY_TABLES} other nonempty tables; "
                      f"found {other_nonempty}")
    return errors


def canonical(tables):
    return {name: (schema, tuple(rows)) for name, (schema, rows) in sorted(tables.items())}


def load_generator(number):
    path = module_path(number)
    if not path.is_file():
        raise AssertionError(f"{relative(path)} is missing")
    spec = importlib.util.spec_from_file_location(f"depth_{number:02d}", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    if not callable(getattr(module, "generate", None)):
        raise AssertionError(f"{relative(path)} has no callable generate()")
    return module


def _network_blocked(*args, **kwargs):
    raise RuntimeError("network access is blocked during depth generation")


def call_generate(module):
    """Call generate() with socket entry points failing. Any exception is a failure."""
    with mock.patch("socket.socket", side_effect=_network_blocked), \
            mock.patch("socket.getaddrinfo", side_effect=_network_blocked), \
            mock.patch("socket.create_connection", side_effect=_network_blocked):
        try:
            return module.generate()
        except Exception as exc:
            raise AssertionError(f"generate() raised {type(exc).__name__}: {exc}") from exc


def fresh_process_repr(number, seed):
    env = dict(os.environ, PYTHONHASHSEED=seed, PYTHONIOENCODING="utf-8")
    return subprocess.run(
        [sys.executable, "-B", "-c", SNIPPET, str(THIS_FILE), str(number)],
        env=env, capture_output=True, text=True, encoding="utf-8", timeout=120, check=False,
    )


class DepthModuleContract(unittest.TestCase):
    def _check_module(self, number):
        name = f"depth_{number:02d}"
        try:
            module = load_generator(number)
        except Exception as exc:
            self.fail(f"{name} could not be loaded: {type(exc).__name__}: {exc}")
        self.assertEqual(static_problems(module_path(number).read_text(encoding="utf-8")), [],
                         f"{name} uses a disallowed construct")
        tables, errors = read_tables(call_generate(module))
        errors += validate_tables(tables)
        self.assertEqual(errors, [], f"{name} violates the depth contract")

        again, again_errors = read_tables(call_generate(module))
        self.assertEqual(again_errors, [], f"{name} repeated run violates the contract")
        self.assertEqual(repr(canonical(again)), repr(canonical(tables)),
                         f"{name} repeated in-process run differs")

        expected = repr(canonical(tables))
        for seed in HASH_SEEDS:
            completed = fresh_process_repr(number, seed)
            tail = completed.stderr.strip()[-MAX_STDERR_CHARS:]
            self.assertEqual(completed.returncode, 0,
                             f"{name} fresh process PYTHONHASHSEED={seed} failed: {tail}")
            self.assertEqual(completed.stdout.strip(), expected,
                             f"{name} fresh process PYTHONHASHSEED={seed} output differs")


def _make_module_test(number):
    def test(self):
        self._check_module(number)
    test.__doc__ = f"depth_{number:02d} satisfies the depth contract"
    return test


for _number in MODULE_NUMBERS:
    setattr(DepthModuleContract, f"test_depth_{_number:02d}", _make_module_test(_number))


class CrossDomainContract(unittest.TestCase):
    def test_all_fifteen_modules_pass_and_sourcekeys_do_not_collide(self):
        failures, decisions = [], {}
        for number in MODULE_NUMBERS:
            name = f"depth_{number:02d}"
            try:
                module = load_generator(number)
                tables, errors = read_tables(call_generate(module))
            except Exception as exc:
                failures.append(f"{name}: {type(exc).__name__}: {exc}")
                continue
            errors += validate_tables(tables)
            if errors:
                failures.append(f"{name}: {errors[0]} (+{len(errors) - 1} more)")
                continue
            decisions[number] = tables[DECISION_TABLE][1]
        self.assertEqual(failures, [], "not all 15 modules satisfy the contract")

        owner = {}
        collisions = []
        for number in sorted(decisions):
            for row in decisions[number]:
                key = row[SOURCEKEY_INDEX]
                if owner.setdefault(key, number) != number:
                    collisions.append((owner[key], number))
        self.assertEqual(collisions, [],
                         "decision sourcekey values are shared across depth modules "
                         "(module pairs listed; values not echoed)")


def valid_decision_rows(count=6):
    return [
        (i, "2026-11", "Segment alpha", f"Entity {i:03d}", "Contribution", "EUR",
         100.0 + i, 90.0 + i, f"Synthetic evidence line {i}", f"SYN-{i:04d}")
        for i in range(1, count + 1)
    ]


def valid_fixture():
    return {
        DECISION_TABLE: (DECISION_SCHEMA_TEXT, valid_decision_rows()),
        "segments": ("code string,label string", [("A", "Alpha"), ("B", "Beta")]),
        "facts": ("fact_id long,value double", [(1, 2.5), (2, None)]),
    }


def problems(result):
    tables, errors = read_tables(result)
    return errors + validate_tables(tables)


def with_decision_rows(rows):
    fixture = valid_fixture()
    fixture[DECISION_TABLE] = (DECISION_SCHEMA_TEXT, rows)
    return fixture


def replace_row_value(index, column, value):
    rows = valid_decision_rows()
    position = [name for name, _ in DECISION_COLUMNS].index(column)
    row = list(rows[index])
    row[position] = value
    rows[index] = tuple(row)
    return rows


class ValidatorContract(unittest.TestCase):
    """Behavioural checks of the validator on in-memory fixtures."""

    def assertProblem(self, errors, fragment):
        joined = "\n".join(errors)
        self.assertIn(fragment, joined, f"expected a problem containing {fragment!r}; got: {joined}")

    def test_valid_fixture_has_no_problems(self):
        self.assertEqual(problems(valid_fixture()), [])

    def test_schema_accepts_spaces_and_case_in_types(self):
        schema = ("ordinal LONG , period  String,segment STRING ,entity\tstring, metric String,"
                  "unit string, baseline Double, scenario DOUBLE ,evidence string,sourcekey string ")
        fixture = with_decision_rows(valid_decision_rows())
        fixture[DECISION_TABLE] = (schema, valid_decision_rows())
        self.assertEqual(problems(fixture), [])

    def test_uppercase_column_name_is_rejected(self):
        fixture = valid_fixture()
        fixture[DECISION_TABLE] = (DECISION_SCHEMA_TEXT.replace("ordinal long", "Ordinal long"),
                                   valid_decision_rows())
        self.assertProblem(problems(fixture), "column name 'Ordinal' must be lowercase snake_case")

    def test_unsupported_type_is_rejected(self):
        fixture = valid_fixture()
        fixture[DECISION_TABLE] = (DECISION_SCHEMA_TEXT.replace("baseline double", "baseline decimal"),
                                   valid_decision_rows())
        self.assertProblem(problems(fixture), "unsupported type 'decimal'")

    def test_duplicate_column_is_rejected(self):
        fixture = valid_fixture()
        fixture["segments"] = ("code string,code string", [("A", "A")])
        self.assertProblem(problems(fixture), "duplicate column 'code'")

    def test_decision_column_order_is_enforced(self):
        schema = DECISION_SCHEMA_TEXT.replace("period string,segment string",
                                              "segment string,period string")
        fixture = valid_fixture()
        fixture[DECISION_TABLE] = (schema, valid_decision_rows())
        self.assertProblem(problems(fixture), "decision: columns must be exactly")

    def test_duplicate_ordinal_is_rejected(self):
        rows = valid_decision_rows()
        rows[1] = (1,) + rows[1][1:]
        self.assertProblem(problems(with_decision_rows(rows)), "duplicate ordinal 1")

    def test_five_rows_is_rejected(self):
        self.assertProblem(problems(with_decision_rows(valid_decision_rows(5))),
                           "decision has 5 rows; at least 6 required")

    def test_exactly_500_rows_passes(self):
        self.assertEqual(problems(with_decision_rows(valid_decision_rows(500))), [])

    def test_501_rows_is_rejected(self):
        self.assertProblem(problems(with_decision_rows(valid_decision_rows(501))),
                           "decision: more than 500 rows")

    def test_unbounded_decision_rows_are_capped_before_allocation(self):
        def endless():
            i = 0
            while True:
                i += 1
                yield (i, "2026-11", "Segment alpha", "Entity", "Contribution", "EUR",
                       1.0, 2.0, "Synthetic evidence", f"SYN-{i}")
        tables, errors = read_tables({DECISION_TABLE: (DECISION_SCHEMA_TEXT, endless())})
        self.assertEqual(errors, [])
        self.assertEqual(len(tables[DECISION_TABLE][1]), DECISION_MAX_ROWS + 1)
        self.assertProblem(validate_tables(tables), "more than 500 rows")

    def test_nan_and_infinity_doubles_are_rejected(self):
        rows = replace_row_value(0, "baseline", float("nan"))
        rows[1] = replace_row_value(1, "scenario", float("inf"))[1]
        errors = problems(with_decision_rows(rows))
        self.assertProblem(errors, "row 1, column baseline: double must be finite or None")
        self.assertProblem(errors, "row 2, column scenario: double must be finite or None")

    def test_none_is_allowed_for_double_outside_decision(self):
        fixture = valid_fixture()
        fixture["facts"] = ("fact_id long,value double", [(1, None), (2, None)])
        self.assertEqual(problems(fixture), [])

    def test_int_is_not_accepted_as_double(self):
        # D43 double means a finite Python float or None; an int is rejected.
        self.assertProblem(problems(with_decision_rows(replace_row_value(0, "baseline", 100))),
                           "row 1, column baseline: expected double or None, got int")

    def test_bool_is_not_accepted_as_long(self):
        self.assertProblem(problems(with_decision_rows(replace_row_value(0, "ordinal", True))),
                           "row 1, column ordinal: expected long integer, got bool")

    def test_long_outside_signed_64_bit_is_rejected(self):
        self.assertProblem(problems(with_decision_rows(replace_row_value(0, "ordinal", 2 ** 63))),
                           "outside the signed 64-bit range")

    def test_blank_evidence_is_rejected(self):
        self.assertProblem(problems(with_decision_rows(replace_row_value(2, "evidence", "   "))),
                           "decision row 3: evidence must not be blank")

    def test_empty_sourcekey_is_rejected(self):
        self.assertProblem(problems(with_decision_rows(replace_row_value(2, "sourcekey", ""))),
                           "decision row 3: sourcekey must not be blank")

    def test_unknown_baseline_is_allowed_when_another_row_changed(self):
        rows = valid_decision_rows()
        rows[0] = rows[0][:6] + (None,) + rows[0][7:]
        self.assertEqual(problems(with_decision_rows(rows)), [])

    def test_equal_rows_are_allowed_when_another_row_changed(self):
        rows = valid_decision_rows()
        rows[0] = rows[0][:7] + (rows[0][6],) + rows[0][8:]
        self.assertEqual(problems(with_decision_rows(rows)), [])

    def test_all_rows_unchanged_or_unknown_is_rejected(self):
        rows = [row[:6] + (None, row[7]) + row[8:] for row in valid_decision_rows()]
        self.assertProblem(problems(with_decision_rows(rows)),
                           "decision needs at least one known changed row")

    def test_list_row_is_rejected(self):
        rows = valid_decision_rows()
        rows[0] = list(rows[0])
        self.assertProblem(problems(with_decision_rows(rows)), "row 1: must be a tuple, got list")

    def test_wrong_width_row_is_rejected(self):
        rows = valid_decision_rows()
        rows[0] = rows[0][:-1]
        self.assertProblem(problems(with_decision_rows(rows)), "row 1: expected 10 values, got 9")

    def test_missing_decision_table_is_rejected(self):
        fixture = valid_fixture()
        del fixture[DECISION_TABLE]
        self.assertProblem(problems(fixture), "required table 'decision' is missing")

    def test_two_other_nonempty_tables_are_required(self):
        fixture = valid_fixture()
        fixture["segments"] = ("code string,label string", [])

    def test_email_is_rejected_without_echoing_the_value(self):
        leaked = "person@example.com"
        errors = problems(with_decision_rows(replace_row_value(0, "evidence", f"contact {leaked}")))
        self.assertProblem(errors, "email address pattern")
        self.assertNotIn(leaked, "\n".join(errors))

    def test_card_like_number_is_rejected(self):
        errors = problems(with_decision_rows(replace_row_value(0, "sourcekey", "4111 1111 1111 1111")))
        self.assertProblem(errors, "matches card number")

    def test_non_tuple_table_entry_is_rejected(self):
        fixture = valid_fixture()
        fixture[DECISION_TABLE] = [DECISION_SCHEMA_TEXT, valid_decision_rows()]
        self.assertProblem(problems(fixture), "decision: value must be a (schema, rows) tuple")

    def test_non_identifier_table_name_is_rejected(self):
        fixture = valid_fixture()
        fixture["Segments"] = fixture.pop("segments")
        self.assertProblem(problems(fixture), "table name 'Segments' must be a lowercase identifier")

    def test_non_dict_result_is_rejected(self):
        self.assertProblem(read_tables(["decision"])[1], "generate() must return a dict, got list")


if __name__ == "__main__":
    unittest.main(verbosity=2)
