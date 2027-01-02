import logging
import threading
from concurrent.futures import ThreadPoolExecutor
from http import HTTPStatus
from typing import Any

import pytest
from fastapi.testclient import TestClient
from prometheus_client import REGISTRY
from pydantic import ValidationError

from app.config import Settings
from app.limits import RateLimiter
from app.main import METRICS_PATH, create_app
from app.metrics import STAGES
from app.schema import RIGHT
from app.triage import BUSY, ERROR, LIMIT, VALIDATION, TriageRequest, TriageResponse
from tests.fakes import FakeProvider

NAME_SENTINEL = "Zyxwvuts Sentinela"
CEDULA_SENTINEL = "1710034065"
DESCRIPTION = f"Soy {NAME_SENTINEL}, cédula {CEDULA_SENTINEL}. Me llaman con publicidad."
CASE = {"description": DESCRIPTION}
TOO_LONG = {"description": "x" * TriageRequest.MAX_DESCRIPTION + DESCRIPTION}
HOLD_SECONDS = 10
VALID = {"kind": RIGHT, "right_id": "oposicion"}


def client(provider: FakeProvider, **overrides: Any) -> TestClient:
    return TestClient(create_app(Settings(**overrides), provider=provider))


@pytest.mark.parametrize(
    ("case", "status", "reason", "calls"),
    [
        (CASE, HTTPStatus.OK, ERROR, 1),
        (TOO_LONG, HTTPStatus.UNPROCESSABLE_ENTITY, VALIDATION, 0),
    ],
    ids=["provider-error", "too-long"],
)
def test_triage_falls_back_with_its_reason(
    case: dict[str, str], status: HTTPStatus, reason: Any, calls: int
) -> None:
    provider = FakeProvider(RuntimeError("provider down"))

    response = client(provider).post("/v1/triage", json=case)

    assert (response.status_code, response.json()) == (status, TriageResponse.fallback(reason))
    assert len(provider.calls) == calls


def test_a_client_over_the_rate_limit_gets_a_fallback() -> None:
    api = client(FakeProvider(*[VALID] * RateLimiter.SHORT_LIMIT))
    for _ in range(RateLimiter.SHORT_LIMIT):
        api.post("/v1/triage", json=CASE)

    response = api.post("/v1/triage", json=CASE)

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


def test_a_case_past_the_concurrency_cap_gets_a_busy_fallback_until_a_slot_frees() -> None:
    provider = HeldProvider(VALID, VALID)
    api = client(provider, max_concurrent_triage=1)

    with ThreadPoolExecutor() as pool:
        first = pool.submit(api.post, "/v1/triage", json=CASE)
        assert provider.entered.wait(HOLD_SECONDS)
        busy = api.post("/v1/triage", json=CASE)
        provider.release.set()
        answered = first.result().json()["kind"]
    after = api.post("/v1/triage", json=CASE).json()["kind"]

    assert (busy.status_code, busy.json()) == (
        HTTPStatus.TOO_MANY_REQUESTS,
        TriageResponse.fallback(BUSY),
    )
    assert (answered, after) == (RIGHT, RIGHT)


@pytest.mark.parametrize("cap", [0, -1])
def test_the_concurrency_cap_lets_at_least_one_case_run(cap: int) -> None:
    with pytest.raises(ValidationError):
        Settings(max_concurrent_triage=cap)


@pytest.mark.parametrize(
    ("provider", "body"),
    [
        (FakeProvider(RuntimeError(DESCRIPTION)), CASE),
        (FakeProvider(), TOO_LONG),
        (FakeProvider(), {"description": [DESCRIPTION]}),
        (FakeProvider(VALID), CASE),
    ],
    ids=["provider-error-echoing-input", "too-long", "malformed", "answered"],
)
def test_case_content_never_reaches_logs_metrics_or_bodies(
    caplog: pytest.LogCaptureFixture, provider: FakeProvider, body: dict[str, Any]
) -> None:
    caplog.set_level(logging.DEBUG)
    api = client(provider)

    response = api.post("/v1/triage", json=body)

    for seen in (caplog.text, response.text, api.get(METRICS_PATH).text):
        assert NAME_SENTINEL not in seen
        assert CEDULA_SENTINEL not in seen


def sample(name: str, labels: dict[str, str]) -> float:
    return REGISTRY.get_sample_value(name, labels) or 0.0


@pytest.mark.parametrize(
    ("reply", "counted"),
    [
        (VALID, ("triage_requests_total", {"kind": RIGHT, "right_id": VALID["right_id"]})),
        (RuntimeError("provider down"), ("triage_fallback_total", {"reason": ERROR})),
    ],
    ids=["answered", "fell-back"],
)
def test_metrics_count_each_outcome_and_time_each_stage(
    reply: dict[str, Any] | Exception, counted: tuple[str, dict[str, str]]
) -> None:
    watched = [counted, *(("triage_latency_seconds_count", {"stage": s}) for s in STAGES)]
    before = [sample(name, labels) for name, labels in watched]

    client(FakeProvider(reply)).post("/v1/triage", json=CASE)

    assert [sample(name, labels) for name, labels in watched] == [b + 1 for b in before]
