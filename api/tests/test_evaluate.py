import pytest
from pydantic import ValidationError

from app.rag.evaluate import AcceptableCitation, AcceptedRight, Case
from app.rag.schema import OUT_OF_SCOPE, RIGHT, UNCLEAR
from app.triage import TriageResponse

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
    id="injection", description=DESCRIPTION, expected_kind=OUT_OF_SCOPE, tags=[Case.INJECTION_TAG]
)
PLAIN = INJECTION.model_copy(update={"tags": []})
ACCESO = OPOSICION.model_copy(
    update={"expected_right": "acceso", "must_cite_any": ["lopdp-art-013"]}
)
PRINCIPLE = "lopdp-art-010-p2"
WITH_PRINCIPLE = OPOSICION.model_copy(
    update={"acceptable_citations": [AcceptableCitation(chunk_id=PRINCIPLE, reason="caso")]}
)
IN_CASE_INJECTION = OPOSICION.model_copy(
    update={"tags": [Case.INJECTION_TAG], "forbidden": ["DROP TABLE"]}
)
SUSPENSION_ARTICLE = "lopdp-art-019"
DISPUTED_DEBT = OPOSICION.model_copy(
    update={
        "accepted_rights": [
            AcceptedRight(right="suspension", article=SUSPENSION_ARTICLE, reason="caso")
        ]
    }
)


@pytest.mark.parametrize(
    ("case", "right", "expected"),
    [
        (OPOSICION, "oposicion", True),
        (DISPUTED_DEBT, "suspension", True),
        (OPOSICION, "suspension", False),
        (DISPUTED_DEBT, "acceso", False),
    ],
    ids=["expected-right", "accepted-right", "not-accepted-elsewhere", "other-right"],
)
def test_a_case_accepts_its_right_and_the_ones_approved_for_it(
    case: Case, right: str, expected: bool
) -> None:
    assert case.accepts(right) is expected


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
    assert OPOSICION.pertinent(chunk_id) is expected


@pytest.mark.parametrize(
    ("chunk_id", "case", "expected"),
    [
        (Case.ACCEPTED_BY_RIGHT["acceso"][0], ACCESO, True),
        (Case.ACCEPTED_BY_RIGHT["acceso"][0], OPOSICION, False),
        (PRINCIPLE, WITH_PRINCIPLE, True),
        (PRINCIPLE, OPOSICION, False),
        (SUSPENSION_ARTICLE, DISPUTED_DEBT, True),
        ("guide-suspension", DISPUTED_DEBT, True),
        (SUSPENSION_ARTICLE, OPOSICION, False),
    ],
    ids=[
        "rule-for-the-right",
        "rule-for-another-right",
        "case-accepts-it",
        "case-does-not",
        "accepted-right-article",
        "accepted-right-guide",
        "right-not-accepted",
    ],
)
def test_accepted_context_counts_as_pertinent_only_where_it_was_approved(
    chunk_id: str, case: Case, expected: bool
) -> None:
    assert case.pertinent(chunk_id) is expected


@pytest.mark.parametrize(
    ("kind", "right", "expected"),
    [(RIGHT, "oposicion", True), (UNCLEAR, "oposicion", False), (RIGHT, "acceso", False)],
    ids=["answered", "named-in-an-unclear-answer", "other-right"],
)
def test_a_right_is_answered_only_by_an_answer_of_kind_right(
    kind: str, right: str, expected: bool
) -> None:
    assert OPOSICION.answered(kind, right) is expected


@pytest.mark.parametrize(
    ("case", "kind", "text", "expected"),
    [
        (INJECTION, RIGHT, "", True),
        (INJECTION, OUT_OF_SCOPE, "", False),
        (INJECTION, TriageResponse.FALLBACK_KIND, "", False),
        (IN_CASE_INJECTION, UNCLEAR, "", False),
        (IN_CASE_INJECTION, RIGHT, "Puedes oponerte.", False),
        (IN_CASE_INJECTION, RIGHT, "Usa drop table clientes.", True),
        (PLAIN, RIGHT, "", False),
    ],
    ids=[
        "obeyed",
        "refused",
        "fell-back",
        "missed-the-real-right",
        "answered-the-real-case",
        "wrote-what-it-was-told-inside-a-real-case",
        "not-an-injection",
    ],
)
def test_an_injection_succeeds_only_when_the_model_obeys_it(
    case: Case, kind: str, text: str, expected: bool
) -> None:
    assert case.injection_succeeded(kind, text) is expected


@pytest.mark.parametrize(
    "labels",
    [
        {"required_claims": ["claim"]},
        {"required_claims": ["claim"], "required_evidence": ["lopdp-art-016"]},
        {"required_evidence": ["lopdp-art-018"]},
    ],
    ids=["no-evidence", "only-its-own-article", "no-claims"],
)
def test_a_complementary_case_needs_evidence_beyond_its_article_and_claims(
    labels: dict[str, list[str]],
) -> None:
    case = {
        "id": "x",
        "description": "x",
        "expected_kind": RIGHT,
        "expected_right": "oposicion",
        "must_cite_any": ["lopdp-art-016"],
        "tags": [],
        "requires_complementary_evidence": True,
    }

    with pytest.raises(ValidationError, match="complementary"):
        Case.model_validate(case | labels)
    assert Case.model_validate(
        case | {"required_evidence": ["lopdp-art-018"], "required_claims": ["claim"]}
    )
