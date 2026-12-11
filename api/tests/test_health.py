from http import HTTPStatus

import pytest
from fastapi.testclient import TestClient
from prometheus_client import REGISTRY

from app.config import Settings
from app.main import CLIENT_IP_HEADER, METRICS_PATH, create_app
from tests.fakes import HashEmbedder

UNREACHABLE = "postgresql://nobody@127.0.0.1:1/none"
DAILY_BUDGET = 500
SITE_ORIGIN = Settings().site_origin
TUNNELED_CLIENT = "198.51.100.7"


def client(database_url: str) -> TestClient:
    return TestClient(create_app(Settings(database_url=database_url)))


def test_health_needs_no_dependencies() -> None:
    response = client(UNREACHABLE).get("/v1/health")
    assert response.status_code == HTTPStatus.OK
    assert response.json() == {"status": "ok"}


def test_ready_fails_without_database() -> None:
    response = client(UNREACHABLE).get("/v1/ready")
    assert response.status_code == HTTPStatus.SERVICE_UNAVAILABLE
    assert response.json() == {"status": "unavailable"}


@pytest.mark.integration
@pytest.mark.parametrize(
    ("started", "expected"),
    [(True, HTTPStatus.OK), (False, HTTPStatus.SERVICE_UNAVAILABLE)],
    ids=["model-loaded-at-startup", "model-not-loaded-yet"],
)
def test_ready_needs_the_database_and_the_loaded_model(
    postgres_url: str, monkeypatch: pytest.MonkeyPatch, started: bool, expected: HTTPStatus
) -> None:
    monkeypatch.setattr("app.main.FastEmbedder", lambda _model: HashEmbedder())
    app = create_app(Settings(database_url=postgres_url))

    if started:
        with TestClient(app) as api:
            response = api.get("/v1/ready")
    else:
        response = TestClient(app).get("/v1/ready")

    assert response.status_code == expected


@pytest.mark.parametrize(
    ("origin", "allowed"),
    [
        (SITE_ORIGIN, True),
        ("https://pr-2-misdatos.misdatosec.workers.dev", True),
        ("https://pr-2-misdatos.attacker.workers.dev", False),
        ("https://evil.example", False),
        ("https://pr-2-misdatos.misdatosec.workers.dev.evil.example", False),
    ],
    ids=["site", "preview", "other-account", "other-site", "lookalike"],
)
def test_only_the_site_and_its_previews_may_call_the_api(origin: str, allowed: bool) -> None:
    response = client(UNREACHABLE).options(
        "/v1/triage",
        headers={"Origin": origin, "Access-Control-Request-Method": "POST"},
    )

    assert (response.headers.get("access-control-allow-origin") == origin) is allowed


@pytest.mark.parametrize(
    ("headers", "expected"),
    [({}, HTTPStatus.OK), ({CLIENT_IP_HEADER: TUNNELED_CLIENT}, HTTPStatus.NOT_FOUND)],
    ids=["internal-network", "through-the-tunnel"],
)
def test_metrics_are_only_served_inside_the_network(
    headers: dict[str, str], expected: HTTPStatus
) -> None:
    assert client(UNREACHABLE).get(METRICS_PATH, headers=headers).status_code == expected


def test_the_budget_gauges_show_the_full_budget_before_any_case() -> None:
    create_app(Settings(database_url=UNREACHABLE, daily_neuron_budget=DAILY_BUDGET))

    assert REGISTRY.get_sample_value("neuron_budget_remaining") == DAILY_BUDGET
    assert REGISTRY.get_sample_value("budget_exhausted") == 0
