from http import HTTPStatus

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def client(database_url: str) -> TestClient:
    return TestClient(create_app(Settings(database_url=database_url)))


def test_health_needs_no_dependencies() -> None:
    response = client("postgresql://nobody@127.0.0.1:1/none").get("/v1/health")
    assert response.status_code == HTTPStatus.OK
    assert response.json() == {"status": "ok"}


def test_ready_fails_without_database() -> None:
    response = client("postgresql://nobody@127.0.0.1:1/none").get("/v1/ready")
    assert response.status_code == HTTPStatus.SERVICE_UNAVAILABLE
    assert response.json() == {"status": "unavailable"}


@pytest.mark.integration
def test_ready_with_pgvector_database() -> None:
    from testcontainers.community.postgres import PostgresContainer

    with PostgresContainer("pgvector/pgvector:pg16", driver=None) as pg:
        response = client(pg.get_connection_url()).get("/v1/ready")
    assert response.status_code == HTTPStatus.OK
    assert response.json() == {"status": "ready"}
