import logging
import math
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.corpus import GUIDE
from app.main import MAX_DESCRIPTION, create_app
from app.privacy.redact import CEDULA
from app.rag.index import create_schema, index_chunks
from app.rag.schema import OUT_OF_SCOPE, RIGHT
from app.triage import EXCERPT_CHARS, FALLBACK
from tests.fakes import FakeProvider, HashEmbedder, chunk

LAW = chunk(
    "lopdp-art-016",
    "Derecho de oposición: el titular puede oponerse a la publicidad. " * 10,
    rights=["oposicion"],
)
GUIDE_CHUNK = chunk("guide-oposicion", "Te llaman con publicidad.", GUIDE, law=LAW.chunk_id)
EVERYTHING_RELEVANT = 0.0
NOTHING_RELEVANT = math.inf
NAME_SENTINEL = "Zyxwvuts Sentinela"
CEDULA_SENTINEL = "1710034065"
DESCRIPTION = f"Soy {NAME_SENTINEL}, cédula {CEDULA_SENTINEL}. Me llaman con publicidad."
VALID = {
    "kind": RIGHT,
    "right_id": "oposicion",
    "explanation": "Puedes oponerte a la publicidad.",
    "citations": [LAW.chunk_id],
    "suggested_request": "Dejen de llamarme con publicidad.",
}


@pytest.fixture
def database_url(blank_db_url: str) -> str:
    with psycopg.connect(blank_db_url, autocommit=True) as conn:
        create_schema(conn, HashEmbedder.dim)
        index_chunks(conn, [LAW, GUIDE_CHUNK], HashEmbedder())
    return blank_db_url


def post(
    database_url: str,
    provider: FakeProvider,
    body: dict[str, Any],
    min_similarity: float = EVERYTHING_RELEVANT,
) -> Any:
    settings = Settings(database_url=database_url, min_similarity=min_similarity)
    app = create_app(settings, provider=provider, embedder=HashEmbedder())
    return TestClient(app).post("/v1/triage", json=body)


@pytest.mark.integration
def test_a_backed_answer_returns_its_citations_with_excerpts(database_url: str) -> None:
    body = post(database_url, FakeProvider(VALID), {"description": DESCRIPTION}).json()

    assert (body["kind"], body["right_id"]) == (RIGHT, "oposicion")
    assert body["citations"] == [
        {
            "chunk_id": LAW.chunk_id,
            "article": LAW.article,
            "title": LAW.title,
            "url": LAW.url,
            "excerpt": LAW.text[:EXCERPT_CHARS],
        }
    ]
    assert body["corpus_version"]


@pytest.mark.integration
@pytest.mark.parametrize(
    ("reply", "min_similarity", "expected_kind", "llm_calls"),
    [
        (VALID | {"citations": ["lopdp-art-099"]}, EVERYTHING_RELEVANT, FALLBACK["kind"], 1),
        (VALID, NOTHING_RELEVANT, OUT_OF_SCOPE, 0),
    ],
    ids=["rejected-answer", "nothing-relevant-skips-the-model"],
)
def test_triage_falls_back_or_skips_the_model(
    database_url: str,
    reply: dict[str, Any],
    min_similarity: float,
    expected_kind: str,
    llm_calls: int,
) -> None:
    provider = FakeProvider(reply)

    body = post(database_url, provider, {"description": DESCRIPTION}, min_similarity).json()

    assert body["kind"] == expected_kind
    assert len(provider.calls) == llm_calls


@pytest.mark.integration
def test_the_server_redacts_the_description_before_the_model_sees_it(
    database_url: str,
) -> None:
    provider = FakeProvider(VALID)

    post(database_url, provider, {"description": DESCRIPTION})

    _system, user = provider.calls[0]
    assert CEDULA in user
    assert CEDULA_SENTINEL not in user


@pytest.mark.integration
@pytest.mark.parametrize(
    ("provider", "body"),
    [
        (FakeProvider(RuntimeError(DESCRIPTION)), {"description": DESCRIPTION}),
        (FakeProvider(), {"description": "x" * MAX_DESCRIPTION + DESCRIPTION}),
        (FakeProvider(), {"description": [DESCRIPTION]}),
        (FakeProvider(VALID), {"description": DESCRIPTION}),
    ],
    ids=["provider-error-echoing-input", "too-long", "malformed", "answered"],
)
def test_case_content_never_reaches_logs_or_error_bodies(
    database_url: str,
    caplog: pytest.LogCaptureFixture,
    provider: FakeProvider,
    body: dict[str, Any],
) -> None:
    caplog.set_level(logging.DEBUG)

    response = post(database_url, provider, body)

    for sentinel in (NAME_SENTINEL, CEDULA_SENTINEL):
        assert sentinel not in caplog.text
        assert sentinel not in response.text
