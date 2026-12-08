import json
import time
from pathlib import Path

import pytest
from hypothesis import given
from hypothesis import strategies as st

from app.privacy.redact import redact

CASES_PATH = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "redaction-cases.json"
CASES = json.loads(CASES_PATH.read_text(encoding="utf-8"))
CEDULA_COEFFICIENTS = [2, 1, 2, 1, 2, 1, 2, 1, 2]
PROVINCES = [*range(1, 25), 30]
MAX_NATURAL_PERSON_DIGIT = 5
MAX_DIGIT = 9
MODULUS = 10
SERIAL_DIGITS = 6
LINE_DIGITS = 7
LINE_SPLIT = 3
LANDLINE_CODES = range(2, 8)
MOBILE_OPERATORS = range(2, 10)
DIGIT = st.integers(min_value=0, max_value=MAX_DIGIT)
HOSTILE_LENGTH = 100_000
MAX_HOSTILE_SECONDS = 1.0
SEPARATORS = st.sampled_from(
    ["", " ", "-", ".", " - ", "\u00a0", "\u200b", "\ufeff", "\u2028", "\u2060", "\u00ad"]
)


def digits(count: int) -> st.SearchStrategy[str]:
    return st.lists(DIGIT, min_size=count, max_size=count).map(lambda ds: "".join(map(str, ds)))


def check_digit(first_nine: str) -> int:
    products = (int(d) * c for d, c in zip(first_nine, CEDULA_COEFFICIENTS, strict=True))
    total = sum(p - MAX_DIGIT if p > MAX_DIGIT else p for p in products)
    return (MODULUS - total % MODULUS) % MODULUS


@st.composite
def cedulas(draw: st.DrawFn) -> str:
    province = draw(st.sampled_from(PROVINCES))
    third = draw(st.integers(min_value=0, max_value=MAX_NATURAL_PERSON_DIGIT))
    first_nine = f"{province:02d}{third}{draw(digits(SERIAL_DIGITS))}"
    return f"{first_nine}{check_digit(first_nine)}"


@st.composite
def phones(draw: st.DrawFn) -> str:
    sep = draw(SEPARATORS)
    line = draw(digits(LINE_DIGITS))
    local = f"{line[:LINE_SPLIT]}{sep}{line[LINE_SPLIT:]}"
    operator = draw(st.sampled_from(MOBILE_OPERATORS))
    code = draw(st.sampled_from(LANDLINE_CODES))
    return draw(
        st.sampled_from(
            [f"09{operator}{sep}{local}", f"+593{sep}9{operator}{sep}{local}", f"(0{code}) {local}"]
        )
    )


EMAILS = st.builds(
    "{}@{}.{}".format,
    st.from_regex(r"[a-záéíóúñ0-9'][a-záéíóúñ0-9._'+-]{0,15}", fullmatch=True),
    st.from_regex(r"[a-z0-9][a-z0-9-]{0,10}", fullmatch=True),
    st.sampled_from(["ec", "com", "gob.ec", "org"]),
)
PERSONAL_DATA = st.one_of(cedulas(), phones(), EMAILS)


@pytest.mark.parametrize("case", CASES, ids=[c["rule"] for c in CASES])
def test_redact_matches_the_browser_rules(case: dict[str, str]) -> None:
    assert redact(case["text"]) == case["redacted"]


@given(before=st.text(), data=PERSONAL_DATA, after=st.text())
def test_personal_data_never_survives_inside_random_text(
    before: str, data: str, after: str
) -> None:
    assert data not in redact(f"{before} {data} {after}")


@given(text=st.text())
def test_redacting_twice_changes_nothing(text: str) -> None:
    once = redact(text)
    assert redact(once) == once


def test_hostile_input_is_redacted_in_linear_time() -> None:
    hostile = f"{'a' * HOSTILE_LENGTH}@{'b' * HOSTILE_LENGTH}"

    start = time.perf_counter()
    redact(hostile)

    assert time.perf_counter() - start < MAX_HOSTILE_SECONDS
