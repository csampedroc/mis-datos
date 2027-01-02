import logging
import math
import threading
from concurrent.futures import ThreadPoolExecutor
from http import HTTPStatus
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient
from prometheus_client import REGISTRY
from pydantic import ValidationError

from app.config import RAG, Settings
from app.corpus import GUIDE
from app.limits import RateLimiter
from app.llm.base import AllowanceExhausted, Usage
from app.main import METRICS_PATH, create_app
from app.metrics import STAGES
from app.privacy.redact import CEDULA
from app.rag.grounds import DETERMINISTIC
from app.rag.index import Index
from app.rag.retrieve import Retriever
from app.rag.schema import OUT_OF_SCOPE, RIGHT
from app.triage import (
    BUDGET,
    BUSY,
    ERROR,
    LIMIT,
    VALIDATION,
    Citation,
    TriageRequest,
    TriageResponse,
)
from tests.factories import chunk
from tests.fakes import FakeProvider, HashEmbedder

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
ONLY_THE_REWRITE_MATCHES = chunk("lopdp-art-050", "zeta omega", rights=["oposicion"])
FIRST_FILLER = 100
FILLERS = [
    chunk(f"lopdp-art-{n:03d}", DESCRIPTION)
    for n in range(FIRST_FILLER, FIRST_FILLER + Retriever.TOP_K + 1)
]
REWRITE = {"query": ONLY_THE_REWRITE_MATCHES.text}
COST_NEURONS = 7.0
REWRITE_AND_ANSWER = 2
COST = Usage(input_tokens=300, output_tokens=30, neurons=COST_NEURONS)
HOLD_SECONDS = 10
VALID = {
    "kind": RIGHT,
    "right_id": "oposicion",
    "explanation": "Puedes oponerte a la publicidad.",
    "grounds": [GUIDE_CHUNK.chunk_id],
    "related": [],
    "suggested_request": "Dejen de llamarme con publicidad.",
}


@pytest.fixture
def database_url(blank_db_url: str) -> str:
    with psycopg.connect(blank_db_url, autocommit=True) as conn:
        Index(conn).create_schema(HashEmbedder.dim)
        Index(conn).sync([LAW, GUIDE_CHUNK], HashEmbedder())
    return blank_db_url


def client(database_url: str, provider: FakeProvider, **overrides: Any) -> TestClient:
    options: dict[str, Any] = {"min_similarity": EVERYTHING_RELEVANT} | overrides
    settings = Settings(database_url=database_url, architecture=RAG, **options)
    return TestClient(create_app(settings, provider=provider, embedder=HashEmbedder()))


def post(database_url: str, provider: FakeProvider, body: dict[str, Any], **overrides: Any) -> Any:
    return client(database_url, provider, **overrides).post("/v1/triage", json=body)


@pytest.mark.integration
def test_the_right_is_grounded_on_its_article_and_other_citations_are_related(
    database_url: str,
) -> None:
    body = post(database_url, FakeProvider(VALID), {"description": DESCRIPTION}).json()

    assert (body["kind"], body["right_id"]) == (RIGHT, "oposicion")
    assert body["grounds"] == [
        {
            "chunk_id": LAW.chunk_id,
            "article": LAW.article,
            "title": LAW.title,
            "url": LAW.url,
            "excerpt": LAW.text[: Citation.EXCERPT_CHARS],
            "source": DETERMINISTIC,
        }
    ]
    assert [c["chunk_id"] for c in body["related"]] == [GUIDE_CHUNK.chunk_id]
    assert body["corpus_version"]


@pytest.mark.integration
@pytest.mark.parametrize(
    ("reply", "description", "overrides", "expected", "llm_calls"),
    [
        (
            VALID | {"related": ["lopdp-art-099"]},
            DESCRIPTION,
            {},
            TriageResponse.fallback(VALIDATION),
            2,
        ),
        (VALID, DESCRIPTION, {"min_similarity": NOTHING_RELEVANT}, {"kind": OUT_OF_SCOPE}, 0),
        (VALID, DESCRIPTION, {"daily_neuron_budget": 0}, TriageResponse.fallback(BUDGET), 0),
        (RuntimeError("provider down"), DESCRIPTION, {}, TriageResponse.fallback(ERROR), 2),
        (AllowanceExhausted(), DESCRIPTION, {}, TriageResponse.fallback(BUDGET), 2),
        (
            VALID,
            "x" * (TriageRequest.MAX_DESCRIPTION + 1),
            {},
            TriageResponse.fallback(VALIDATION),
            0,
        ),
    ],
    ids=[
        "rejected-answer",
        "nothing-relevant-skips-the-model",
        "budget-spent",
        "provider-error",
        "provider-allowance-spent",
        "too-long",
    ],
)
def test_triage_falls_back_with_its_reason_or_skips_the_model(
    database_url: str,
    reply: dict[str, Any] | Exception,
    description: str,
    overrides: dict[str, Any],
    expected: dict[str, object],
    llm_calls: int,
) -> None:
    provider = FakeProvider(reply)

    body = post(database_url, provider, {"description": description}, **overrides).json()

    assert {key: body.get(key) for key in expected} == expected
    assert len(provider.rewrites) + len(provider.calls) == llm_calls


@pytest.mark.integration
def test_a_client_over_the_rate_limit_gets_a_fallback(database_url: str) -> None:
    api = client(database_url, FakeProvider(*[VALID] * RateLimiter.SHORT_LIMIT))
    for _ in range(RateLimiter.SHORT_LIMIT):
        api.post("/v1/triage", json={"description": DESCRIPTION})

    response = api.post("/v1/triage", json={"description": DESCRIPTION})

    assert (response.status_code, response.json()) == (
        HTTPStatus.TOO_MANY_REQUESTS,
        TriageResponse.fallback(LIMIT),
    )


class HeldProvider(FakeProvider):
    """Holds every model call until released, so a case keeps its triage slot."""

    def __init__(self, *replies: dict[str, Any]) -> None:
        super().__init__(*replies)
        self.entered = threading.Event()
        self.release = threading.Event()

    def generate_structured(self, system: str, user: str, schema: Any) -> Any:
        self.entered.set()
        self.release.wait(HOLD_SECONDS)
        return super().generate_structured(system, user, schema)


@pytest.mark.integration
def test_a_case_past_the_concurrency_cap_gets_a_busy_fallback_until_a_slot_frees(
    database_url: str,
) -> None:
    provider = HeldProvider(VALID, VALID)
    api = client(database_url, provider, max_concurrent_triage=1)
    case = {"description": DESCRIPTION}

    with ThreadPoolExecutor() as pool:
        first = pool.submit(api.post, "/v1/triage", json=case)
        assert provider.entered.wait(HOLD_SECONDS)
        busy = api.post("/v1/triage", json=case)
        provider.release.set()
        answered = first.result().json()["kind"]
    after = api.post("/v1/triage", json=case).json()["kind"]

    assert (busy.status_code, busy.json()) == (
        HTTPStatus.TOO_MANY_REQUESTS,
        TriageResponse.fallback(BUSY),
    )
    assert (answered, after) == (RIGHT, RIGHT)


@pytest.mark.parametrize("cap", [0, -1])
def test_the_concurrency_cap_lets_at_least_one_case_run(cap: int) -> None:
    with pytest.raises(ValidationError):
        Settings(max_concurrent_triage=cap)


@pytest.mark.integration
def test_the_server_redacts_the_description_before_the_model_sees_it(
    database_url: str,
) -> None:
    provider = FakeProvider(VALID)

    post(database_url, provider, {"description": DESCRIPTION})

    _system, user = provider.calls[0]
    for sent in (provider.rewrites[0], user):
        assert CEDULA in sent
        assert CEDULA_SENTINEL not in sent


@pytest.mark.integration
@pytest.mark.parametrize(
    ("provider", "body"),
    [
        (FakeProvider(RuntimeError(DESCRIPTION)), {"description": DESCRIPTION}),
        (FakeProvider(), {"description": "x" * TriageRequest.MAX_DESCRIPTION + DESCRIPTION}),
        (FakeProvider(), {"description": [DESCRIPTION]}),
        (FakeProvider(VALID), {"description": DESCRIPTION}),
    ],
    ids=["provider-error-echoing-input", "too-long", "malformed", "answered"],
)
def test_case_content_never_reaches_logs_metrics_or_error_bodies(
    database_url: str,
    caplog: pytest.LogCaptureFixture,
    provider: FakeProvider,
    body: dict[str, Any],
) -> None:
    caplog.set_level(logging.DEBUG)

    api = client(database_url, provider)
    response = api.post("/v1/triage", json=body)
    metrics = api.get(METRICS_PATH).text

    for sentinel in (NAME_SENTINEL, CEDULA_SENTINEL):
        assert sentinel not in caplog.text
        assert sentinel not in response.text
        assert sentinel not in metrics


def sample(name: str, **labels: str) -> float:
    return REGISTRY.get_sample_value(name, labels) or 0.0


@pytest.mark.integration
@pytest.mark.parametrize(
    ("reply", "counted"),
    [
        (VALID, [("triage_requests_total", {"kind": RIGHT, "right_id": VALID["right_id"]})]),
        (
            VALID | {"related": ["lopdp-art-099"]},
            [
                ("triage_fallback_total", {"reason": VALIDATION}),
                ("citation_rejections_total", {}),
            ],
        ),
    ],
    ids=["answered", "rejected"],
)
def test_metrics_count_each_outcome_and_time_each_stage(
    database_url: str, reply: dict[str, Any], counted: list[tuple[str, dict[str, str]]]
) -> None:
    watched = counted + [("triage_latency_seconds_count", {"stage": s}) for s in STAGES]
    before = [sample(name, **labels) for name, labels in watched]

    post(database_url, FakeProvider(reply), {"description": DESCRIPTION})

    assert [sample(name, **labels) for name, labels in watched] == [b + 1 for b in before]


@pytest.fixture
def crowded_url(blank_db_url: str) -> str:
    with psycopg.connect(blank_db_url, autocommit=True) as conn:
        Index(conn).create_schema(HashEmbedder.dim)
        Index(conn).sync([LAW, ONLY_THE_REWRITE_MATCHES, *FILLERS], HashEmbedder())
    return blank_db_url


@pytest.mark.integration
@pytest.mark.parametrize(
    ("rewrite", "found"), [(REWRITE, True), (None, False)], ids=["rewritten", "rewrite-failed"]
)
def test_the_model_also_sees_what_only_the_rewritten_query_found(
    crowded_url: str, rewrite: dict[str, str] | None, found: bool
) -> None:
    provider = FakeProvider(VALID, rewrite=rewrite)

    post(crowded_url, provider, {"description": DESCRIPTION})

    _system, user = provider.calls[0]
    assert (f'id="{ONLY_THE_REWRITE_MATCHES.chunk_id}"' in user) is found


@pytest.mark.integration
def test_the_rewrite_is_charged_like_the_answer(database_url: str) -> None:
    before = sample("llm_neurons_total")

    post(
        database_url, FakeProvider(VALID, usage=COST, rewrite=REWRITE), {"description": DESCRIPTION}
    )

    assert sample("llm_neurons_total") == before + REWRITE_AND_ANSWER * COST_NEURONS
