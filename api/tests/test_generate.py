from typing import Any

import pytest

from app.llm.base import MalformedReply, Usage
from app.llm.generate import SCHEMA_ATTEMPTS, generate
from app.schema import RIGHT, Classification
from tests.fakes import FakeProvider

VALID = {"kind": RIGHT, "right_id": "oposicion", "options": []}
BROKEN = {"kind": "maybe"}
UNNAMED_RIGHT = {"kind": RIGHT}
ATTEMPT_NEURONS = 9.5
ATTEMPT = Usage(input_tokens=1000, output_tokens=100, neurons=ATTEMPT_NEURONS)


@pytest.mark.parametrize(
    ("replies", "expected"),
    [
        ([VALID], VALID),
        ([BROKEN, VALID], VALID),
        ([MalformedReply(ATTEMPT), VALID], VALID),
        ([BROKEN, BROKEN], None),
        ([UNNAMED_RIGHT, UNNAMED_RIGHT], None),
    ],
    ids=["valid", "retried-once", "not-json-retried", "broken-twice", "right-without-right-id"],
)
def test_a_reply_that_breaks_the_schema_is_retried_once(
    replies: list[dict[str, Any] | Exception], expected: dict[str, Any] | None
) -> None:
    result, _usage = generate(FakeProvider(*replies), "system", "user", Classification)

    assert (result and result.model_dump()) == expected


@pytest.mark.parametrize(
    "first", [BROKEN, MalformedReply(ATTEMPT)], ids=["breaks-the-schema", "not-a-json-object"]
)
def test_a_retry_spends_the_tokens_and_neurons_of_both_attempts(
    first: dict[str, Any] | Exception,
) -> None:
    _result, usage = generate(
        FakeProvider(first, VALID, usage=ATTEMPT), "system", "user", Classification
    )

    assert usage == Usage(
        SCHEMA_ATTEMPTS * ATTEMPT.input_tokens,
        SCHEMA_ATTEMPTS * ATTEMPT.output_tokens,
        SCHEMA_ATTEMPTS * ATTEMPT_NEURONS,
    )
