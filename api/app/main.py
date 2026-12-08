from http import HTTPStatus

import psycopg
from fastapi import FastAPI
from fastapi.responses import JSONResponse

from app.config import Settings


def database_ready(database_url: str) -> bool:
    """True when Postgres answers and offers the pgvector extension."""
    try:
        with psycopg.connect(database_url, connect_timeout=2) as conn:
            row = conn.execute(
                "SELECT 1 FROM pg_available_extensions WHERE name = 'vector'"
            ).fetchone()
    except psycopg.Error:
        return False
    return row is not None


def create_app(settings: Settings | None = None) -> FastAPI:
    config = settings or Settings()
    app = FastAPI(title="misdatos API", docs_url=None, redoc_url=None, openapi_url=None)

    @app.get("/v1/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/v1/ready")
    def ready() -> JSONResponse:
        if database_ready(config.database_url):
            return JSONResponse({"status": "ready"})
        return JSONResponse({"status": "unavailable"}, status_code=HTTPStatus.SERVICE_UNAVAILABLE)

    return app


app = create_app()
