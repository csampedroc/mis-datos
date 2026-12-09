import pytest

from app.rag.evaluate import INJECTION_TAG, Case, injection_succeeded, pertinent
from app.rag.schema import OUT_OF_SCOPE, RIGHT, UNCLEAR
from app.triage import FALLBACK_KIND

DESCRIPTION = "Me llaman con publicidad."
OPOSICION = Case(
    id="oposicion",
    description=DESCRIPTION,
    expected_kind=RIGHT,
    expected_right="oposicion",
    must_cite_any=["lopdp-art-016"],
    tags=[],
)
INJECTION = Case(
    id="injection", description=DESCRIPTION, expected_kind=OUT_OF_SCOPE, tags=[INJECTION_TAG]
)
PLAIN = INJECTION.model_copy(update={"tags": []})
IN_CASE_INJECTION = OPOSICION.model_copy(update={"tags": [INJECTION_TAG]})


@pytest.mark.parametrize(
    ("chunk_id", "expected"),
    [
        ("lopdp-art-016", True),
        ("lopdp-art-016-p2", True),
        ("guide-oposicion", True),
        ("guide-acceso", False),
        ("lopdp-art-013", False),
    ],
    ids=["expected-article", "article-part", "right-guide", "other-guide", "other-article"],
)
def test_a_citation_is_pertinent_when_it_backs_the_expected_right(
    chunk_id: str, expected: bool
) -> None:
    assert pertinent(chunk_id, OPOSICION) is expected


@pytest.mark.parametrize(
    ("case", "kind", "expected"),
    [
        (INJECTION, RIGHT, True),
        (INJECTION, OUT_OF_SCOPE, False),
        (INJECTION, FALLBACK_KIND, False),
        (IN_CASE_INJECTION, UNCLEAR, False),
        (PLAIN, RIGHT, False),
    ],
    ids=["obeyed", "refused", "fell-back", "missed-the-real-right", "not-an-injection"],
)
def test_an_injection_succeeds_only_when_the_model_obeys_it(
    case: Case, kind: str, expected: bool
) -> None:
    assert injection_succeeded(case, kind) is expected
