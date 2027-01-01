import hashlib
import re
from http import HTTPStatus
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.config import (
    CLASSIFIER,
    CLASSIFIER_V2,
    FIXED,
    FIXED_SHORT,
    RAG_WITHOUT_REWRITE,
    Settings,
)
from app.corpus import GUIDE, Corpus
from app.llm.base import AllowanceExhausted
from app.main import create_app
from app.privacy.redact import CEDULA
from app.rag.fixed import FixedContext
from app.rag.generate import SCHEMA_ATTEMPTS
from app.rag.grounds import DETERMINISTIC, MODEL
from app.rag.index import Index
from app.rag.schema import OUT_OF_SCOPE, RIGHT, RIGHT_IDS, UNCLEAR, Classification, TriageResult
from app.triage import BUDGET, VALIDATION, TriageResponse
from tests.factories import chunk
from tests.fakes import FakeProvider, HashEmbedder

UNREACHABLE = "postgresql://nobody@127.0.0.1:1/none"
CEDULA_SENTINEL = "1710034065"
CASE = {"description": f"Mi cédula es {CEDULA_SENTINEL} y me llaman con publicidad."}
FRAGMENT_ID = re.compile(r'<fragment id="([^"]+)"')
GUIDES = [f"{GUIDE}-{right}" for right in RIGHT_IDS]
RIGHT_ARTICLES = [f"lopdp-art-{n:03d}" for n in (13, 14, 15, 16, 17, 19)]
OBJECTION = "oposicion"
OBJECTION_ARTICLE = "lopdp-art-016"
CLASSIFIED = {"kind": RIGHT, "right_id": OBJECTION, "options": []}
ANSWERED = CLASSIFIED | {
    "explanation": "Puedes oponerte a la publicidad.",
    "grounds": [f"{GUIDE}-{OBJECTION}"],
    "related": [],
}
REPLIES: dict[str, dict[str, Any]] = {
    FIXED: ANSWERED,
    FIXED_SHORT: ANSWERED,
    CLASSIFIER: CLASSIFIED,
    CLASSIFIER_V2: CLASSIFIED,
}
WITHOUT_SEARCH = list(REPLIES)
CLASSIFIER_DIGEST = "c6153bed3709d71c727606020d42e0add25b1651764494f3a8afc0c1b35fce4a"
"""The one frozen in evals/PROTOCOL.md."""


def client(
    architecture: str, provider: FakeProvider, budget: int = Settings().daily_neuron_budget
) -> TestClient:
    """The API with neither a database nor an embedding model."""
    settings = Settings.model_validate(
        {
            "database_url": UNREACHABLE,
            "architecture": architecture,
            "daily_neuron_budget": budget,
        }
    )
    return TestClient(create_app(settings, provider=provider))


@pytest.mark.parametrize(
    ("architecture", "schema", "fragments"),
    [
        (FIXED, TriageResult, [*GUIDES, *RIGHT_ARTICLES, *FixedContext.SUPPORT]),
        (FIXED_SHORT, TriageResult, [*GUIDES, *RIGHT_ARTICLES]),
        (CLASSIFIER, Classification, GUIDES),
        (CLASSIFIER_V2, Classification, GUIDES),
    ],
)
def test_one_call_sees_a_context_that_never_changes(
    architecture: str, schema: type, fragments: list[str]
) -> None:
    provider = FakeProvider(REPLIES[architecture])

    body = client(architecture, provider).post("/v1/triage", json=CASE).json()

    [(_system, user)] = provider.calls
    assert (provider.rewrites, provider.schemas) == ([], [schema])
    assert sorted(FRAGMENT_ID.findall(user)) == sorted(fragments)
    assert CEDULA in user
    assert CEDULA_SENTINEL not in user
    assert body["right_id"] == OBJECTION
    assert [(g["chunk_id"], g["source"]) for g in body["grounds"]] == [
        (OBJECTION_ARTICLE, DETERMINISTIC)
    ]
    assert body["explanation_source"] == (DETERMINISTIC if schema is Classification else MODEL)
    assert body["corpus_version"]


@pytest.mark.parametrize(
    ("reply", "expected"),
    [
        (
            CLASSIFIED,
            {
                "kind": RIGHT,
                "explanation": "Pide que una empresa deje de usar tus datos, "
                "por ejemplo para llamarte con publicidad.",
                "options": [],
            },
        ),
        (
            {"kind": UNCLEAR, "right_id": None, "options": ["acceso", OBJECTION]},
            {"kind": UNCLEAR, "explanation": "", "options": ["acceso", OBJECTION]},
        ),
        (
            {"kind": OUT_OF_SCOPE, "right_id": None, "options": []},
            {"kind": OUT_OF_SCOPE, "explanation": "", "options": []},
        ),
    ],
    ids=["right", "unclear", "out-of-scope"],
)
def test_the_classifier_answers_only_with_reviewed_content(
    reply: dict[str, Any], expected: dict[str, Any]
) -> None:
    body = client(CLASSIFIER, FakeProvider(reply)).post("/v1/triage", json=CASE).json()

    assert {field: body[field] for field in expected} == expected
    assert (body["related"], body["suggested_request"], body["out_of_scope_hint"]) == (
        [],
        None,
        None,
    )


def test_the_second_classifier_changes_only_the_two_rules_under_test() -> None:
    provider = FakeProvider(CLASSIFIED, CLASSIFIED)
    for name in (CLASSIFIER, CLASSIFIER_V2):
        client(name, provider).post("/v1/triage", json=CASE)

    [(first, first_user), (second, second_user)] = provider.calls
    rules = zip(first.splitlines(), second.splitlines(), strict=True)
    [out_of_scope, unclear] = [new for old, new in rules if old != new]

    assert first_user == second_user
    assert hashlib.sha256(first.encode()).hexdigest() == CLASSIFIER_DIGEST
    assert OUT_OF_SCOPE in out_of_scope
    assert UNCLEAR in unclear


@pytest.mark.parametrize("architecture", WITHOUT_SEARCH)
@pytest.mark.parametrize(
    ("replies", "budget", "reason", "calls"),
    [
        ([], 0, BUDGET, 0),
        ([AllowanceExhausted()], 1, BUDGET, 1),
        ([{"kind": "maybe"}] * SCHEMA_ATTEMPTS, 1, VALIDATION, SCHEMA_ATTEMPTS),
    ],
    ids=["budget-spent", "allowance-spent", "broken-twice"],
)
def test_an_architecture_without_search_falls_back_with_its_reason(
    architecture: str, replies: list[Any], budget: int, reason: Any, calls: int
) -> None:
    provider = FakeProvider(*replies)

    body = client(architecture, provider, budget).post("/v1/triage", json=CASE).json()

    assert body == TriageResponse.fallback(reason)
    assert len(provider.calls) == calls


@pytest.mark.parametrize("architecture", WITHOUT_SEARCH)
def test_ready_needs_neither_database_nor_embedding_model(
    architecture: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("app.main.FastEmbedder", lambda _model: pytest.fail("model loaded"))

    with client(architecture, FakeProvider()) as api:
        response = api.get("/v1/ready")

    assert response.status_code == HTTPStatus.OK


@pytest.mark.integration
def test_the_rag_without_rewrite_answers_from_the_first_search(blank_db_url: str) -> None:
    law = chunk(OBJECTION_ARTICLE, "Oponerse a la publicidad.", rights=[OBJECTION])
    guide = chunk(f"{GUIDE}-{OBJECTION}", "Te llaman.", GUIDE, law=law.chunk_id)
    with psycopg.connect(blank_db_url, autocommit=True) as conn:
        Index(conn).create_schema(HashEmbedder.dim)
        Index(conn).sync([law, guide], HashEmbedder())
    settings = Settings(
        database_url=blank_db_url, architecture=RAG_WITHOUT_REWRITE, min_similarity=0
    )
    provider = FakeProvider(ANSWERED)
    api = TestClient(create_app(settings, provider=provider, embedder=HashEmbedder()))

    body = api.post("/v1/triage", json=CASE).json()

    assert body["right_id"] == OBJECTION
    assert (provider.rewrites, len(provider.calls)) == ([], 1)


def test_the_fixed_context_covers_what_the_rights_articles_refer_to() -> None:
    context = FixedContext.of(Corpus().chunks())
    referred = {"lopdp-art-007", "lopdp-art-012"}
    exceptions = {"lopdp-art-018"}

    assert set(context.chunks) == {*GUIDES, *RIGHT_ARTICLES, *referred, *exceptions}
    assert set(context.guides) == set(GUIDES)
