from typing import Any

import pytest

from app.llm.base import MalformedReply, Usage
from app.rag.rewrite import Rewrite
from tests.fakes import FakeProvider

QUERY = "derecho de acceso titular responsable del tratamiento"
COST = Usage(input_tokens=300, output_tokens=30, neurons=7.0)


@pytest.mark.parametrize(
    ("reply", "expected"),
    [
        ({"query": QUERY}, (QUERY, COST)),
        ({"query": ""}, (None, COST)),
        (MalformedReply(COST), (None, COST)),
        (RuntimeError("provider down"), (None, Usage.zero())),
    ],
    ids=["rewritten", "empty-query", "not-a-json-object", "provider-error"],
)
def test_a_failed_rewrite_gives_no_query_and_still_reports_its_cost(
    reply: dict[str, Any] | Exception, expected: tuple[str | None, Usage]
) -> None:
    assert Rewrite.ask(FakeProvider(rewrite=reply, usage=COST), "description") == expected
