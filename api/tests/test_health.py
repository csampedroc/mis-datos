from http import HTTPStatus

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

UNREACHABLE = "postgresql://nobody@127.0.0.1:1/none"
SITE_ORIGIN = Settings().site_origin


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
def test_ready_with_pgvector_database() -> None:
    from testcontainers.community.postgres import PostgresContainer

    with PostgresContainer("pgvector/pgvector:pg16", driver=None) as pg:
        response = client(pg.get_connection_url()).get("/v1/ready")
    assert response.status_code == HTTPStatus.OK
    assert response.json() == {"status": "ready"}


@pytest.mark.parametrize(
    ("origin", "allowed"),
    [
        (SITE_ORIGIN, True),
        ("https://3f2a9c1b.misdatos.pages.dev", True),
        ("https://evil.example", False),
        ("https://misdatos.pages.dev.evil.example", False),
    ],
    ids=["site", "pages-preview", "other-site", "lookalike"],
)
def test_only_the_site_and_its_previews_may_call_the_api(origin: str, allowed: bool) -> None:
    response = client(UNREACHABLE).options(
        "/v1/triage",
        headers={"Origin": origin, "Access-Control-Request-Method": "POST"},
    )

    assert (response.headers.get("access-control-allow-origin") == origin) is allowed
