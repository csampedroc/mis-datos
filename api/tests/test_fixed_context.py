import re
from http import HTTPStatus

import pytest
from fastapi.testclient import TestClient

from app.config import FIXED, Settings
from app.corpus import GUIDE
from app.main import create_app
from app.privacy.redact import CEDULA
from app.rag.grounds import DETERMINISTIC
from app.rag.schema import RIGHT, RIGHT_IDS
from app.triage import BUDGET, TriageResponse
from tests.fakes import FakeProvider

UNREACHABLE = "postgresql://nobody@127.0.0.1:1/none"
CEDULA_SENTINEL = "1710034065"
CASE = {"description": f"Mi cédula es {CEDULA_SENTINEL} y me llaman con publicidad."}
FRAGMENT_ID = re.compile(r'<fragment id="([^"]+)"')
RIGHT_ARTICLES = [f"lopdp-art-{n:03d}" for n in (13, 14, 15, 16, 17, 19)]
OBJECTION = "oposicion"
OBJECTION_ARTICLE = "lopdp-art-016"
VALID = {
    "kind": RIGHT,
    "right_id": OBJECTION,
    "explanation": "Puedes oponerte a la publicidad.",
    "grounds": [f"{GUIDE}-{OBJECTION}"],
    "related": [],
}


def client(provider: FakeProvider, budget: int = Settings().daily_neuron_budget) -> TestClient:
    """The API with neither a database nor an embedding model."""
    settings = Settings(database_url=UNREACHABLE, triage_context=FIXED, daily_neuron_budget=budget)
    return TestClient(create_app(settings, provider=provider))


def test_one_call_sees_every_guide_with_its_article_and_no_search_runs() -> None:
    provider = FakeProvider(VALID)

    body = client(provider).post("/v1/triage", json=CASE).json()

    [(_system, user)] = provider.calls
    assert provider.rewrites == []
    assert sorted(FRAGMENT_ID.findall(user)) == sorted(
        [f"{GUIDE}-{right}" for right in RIGHT_IDS] + RIGHT_ARTICLES
    )
    assert CEDULA in user
    assert CEDULA_SENTINEL not in user
    assert body["right_id"] == OBJECTION
    assert [(g["chunk_id"], g["source"]) for g in body["grounds"]] == [
        (OBJECTION_ARTICLE, DETERMINISTIC)
    ]
    assert body["corpus_version"]


def test_a_spent_budget_never_reaches_the_model() -> None:
    provider = FakeProvider(VALID)

    body = client(provider, budget=0).post("/v1/triage", json=CASE).json()

    assert body == TriageResponse.fallback(BUDGET)
    assert provider.calls == []


def test_ready_needs_neither_database_nor_embedding_model(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.main.FastEmbedder", lambda _model: pytest.fail("model loaded"))

    with client(FakeProvider()) as api:
        response = api.get("/v1/ready")

    assert response.status_code == HTTPStatus.OK
