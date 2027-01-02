import hashlib
import logging
import re
from http import HTTPStatus
from typing import Any

import pytest
from fastapi.testclient import TestClient
from prometheus_client import REGISTRY

from app.classifier import Classifier
from app.config import Settings
from app.corpus import GUIDE
from app.llm.base import AllowanceExhausted, Usage
from app.main import METRICS_PATH, create_app
from app.privacy.redact import CEDULA
from app.rag.generate import SCHEMA_ATTEMPTS
from app.rag.grounds import DETERMINISTIC
from app.rag.schema import MAX_OPTIONS, OUT_OF_SCOPE, RIGHT, RIGHT_IDS, UNCLEAR
from app.triage import BUDGET, VALIDATION, TriageResponse
from tests.fakes import FakeProvider

UNREACHABLE = "postgresql://nobody@127.0.0.1:1/none"
CEDULA_SENTINEL = "1710034065"
CASE = {"description": f"Mi cédula es {CEDULA_SENTINEL} y me llaman con publicidad."}
FRAGMENT_ID = re.compile(r'<fragment id="([^"]+)"')
OBJECTION = "oposicion"
OBJECTION_ARTICLE = "lopdp-art-016"
OBJECTION_SUMMARY = (
    "Pide que una empresa deje de usar tus datos, por ejemplo para llamarte con publicidad."
)
CLASSIFIED = {"kind": RIGHT, "right_id": OBJECTION, "options": ["acceso"]}
DAILY_BUDGET = 100
COST_NEURONS = 22.0
COST = Usage(input_tokens=300, output_tokens=30, neurons=COST_NEURONS)
EVALUATED_PROMPT = "2c0ec7ed71498e6b4e9866ee4f0211e5e255fc1ab87b5fc01568de4e5093cc69"
"""SHA-256 of the classifier-v2 prompt measured in the architecture experiment."""


def client(provider: FakeProvider, **overrides: Any) -> TestClient:
    """The API with its default architecture and neither a database nor an embedding model."""
    settings = Settings(database_url=UNREACHABLE, **overrides)
    return TestClient(create_app(settings, provider=provider))


def test_one_call_sees_only_the_guides_and_the_answer_comes_from_the_guide() -> None:
    provider = FakeProvider(CLASSIFIED)

    body = client(provider).post("/v1/triage", json=CASE).json()

    [(_system, user)] = provider.calls
    assert FRAGMENT_ID.findall(user) == [f"{GUIDE}-{right}" for right in RIGHT_IDS]
    assert CEDULA in user
    assert CEDULA_SENTINEL not in user
    assert provider.rewrites == []
    assert (body["kind"], body["right_id"], body["options"]) == (RIGHT, OBJECTION, [])
    assert (body["explanation"], body["explanation_source"]) == (OBJECTION_SUMMARY, DETERMINISTIC)
    assert [(g["chunk_id"], g["source"]) for g in body["grounds"]] == [
        (OBJECTION_ARTICLE, DETERMINISTIC)
    ]
    assert (body["related"], body["suggested_request"]) == ([], None)
    assert body["corpus_version"]


@pytest.mark.parametrize(
    ("kind", "options"),
    [(UNCLEAR, list(RIGHT_IDS[:MAX_OPTIONS])), (OUT_OF_SCOPE, [])],
)
def test_without_a_right_only_an_unclear_case_offers_rights_once_each(
    kind: str, options: list[str]
) -> None:
    reply = {"kind": kind, "right_id": OBJECTION, "options": [RIGHT_IDS[0], *RIGHT_IDS]}

    body = client(FakeProvider(reply)).post("/v1/triage", json=CASE).json()

    assert (body["kind"], body["right_id"], body["options"]) == (kind, None, options)
    assert (body["explanation"], body["grounds"]) == (None, [])


@pytest.mark.parametrize(
    ("replies", "budget", "reason", "calls"),
    [
        ([], 0, BUDGET, 0),
        ([AllowanceExhausted()], 1, BUDGET, 1),
        ([{"kind": "maybe"}] * SCHEMA_ATTEMPTS, 1, VALIDATION, SCHEMA_ATTEMPTS),
    ],
    ids=["budget-spent", "allowance-spent", "broken-twice"],
)
def test_the_classifier_falls_back_with_its_reason(
    replies: list[Any], budget: int, reason: Any, calls: int
) -> None:
    provider = FakeProvider(*replies)

    body = client(provider, daily_neuron_budget=budget).post("/v1/triage", json=CASE).json()

    assert body == TriageResponse.fallback(reason)
    assert len(provider.calls) == calls


def test_each_answer_is_charged_to_the_daily_budget() -> None:
    api = client(FakeProvider(CLASSIFIED, usage=COST), daily_neuron_budget=DAILY_BUDGET)

    api.post("/v1/triage", json=CASE)

    assert REGISTRY.get_sample_value("neuron_budget_remaining") == DAILY_BUDGET - COST_NEURONS


@pytest.mark.parametrize(
    "reply", [CLASSIFIED, RuntimeError(CASE["description"])], ids=["answered", "error-echoing-case"]
)
def test_case_content_never_reaches_logs_metrics_or_bodies(
    caplog: pytest.LogCaptureFixture, reply: Any
) -> None:
    caplog.set_level(logging.DEBUG)
    api = client(FakeProvider(reply))

    response = api.post("/v1/triage", json=CASE)

    for seen in (caplog.text, response.text, api.get(METRICS_PATH).text):
        assert CEDULA_SENTINEL not in seen


def test_ready_needs_neither_database_nor_embedding_model(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.main.FastEmbedder", lambda _model: pytest.fail("model loaded"))

    with client(FakeProvider()) as api:
        response = api.get("/v1/ready")

    assert response.status_code == HTTPStatus.OK


def test_the_prompt_is_the_evaluated_one() -> None:
    assert hashlib.sha256(Classifier.SYSTEM.encode()).hexdigest() == EVALUATED_PROMPT
