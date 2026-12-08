import logging
import time
from functools import cache
from http import HTTPStatus

import psycopg
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.config import Settings
from app.limits import NeuronBudget, RateLimiter
from app.llm.base import LLMProvider
from app.llm.cloudflare import configured_provider
from app.rag.embed import Embedder, FastEmbedder
from app.triage import ERROR, LIMIT, VALIDATION, fallback, triage

MAX_DESCRIPTION = 1500
MS_PER_SECOND = 1000
CLIENT_IP_HEADER = "CF-Connecting-IP"
UNKNOWN_CLIENT = "unknown"
logger = logging.getLogger("misdatos")


class TriageRequest(BaseModel):
    description: str = Field(min_length=1, max_length=MAX_DESCRIPTION)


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


def create_app(
    settings: Settings | None = None,
    provider: LLMProvider | None = None,
    embedder: Embedder | None = None,
) -> FastAPI:
    config = settings or Settings()
    llm = provider or configured_provider(config)
    app = FastAPI(title="misdatos API", docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[config.site_origin],
        allow_origin_regex=config.preview_origin_pattern,
        allow_methods=["POST"],
        allow_headers=["Content-Type"],
    )
    limiter = RateLimiter()
    budget = NeuronBudget(
        config.daily_neuron_budget, config.neurons_per_m_input, config.neurons_per_m_output
    )

    @cache
    def loaded_embedder() -> Embedder:
        return embedder or FastEmbedder(config.embedding_model)

    @app.exception_handler(RequestValidationError)
    def invalid_request(_request: Request, _error: RequestValidationError) -> JSONResponse:
        return JSONResponse(fallback(VALIDATION), status_code=HTTPStatus.UNPROCESSABLE_ENTITY)

    @app.get("/v1/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/v1/ready")
    def ready() -> JSONResponse:
        if database_ready(config.database_url):
            return JSONResponse({"status": "ready"})
        return JSONResponse({"status": "unavailable"}, status_code=HTTPStatus.SERVICE_UNAVAILABLE)

    @app.post("/v1/triage")
    def triage_case(request: TriageRequest, http: Request) -> JSONResponse:
        peer = http.client.host if http.client else UNKNOWN_CLIENT
        if not limiter.allow(http.headers.get(CLIENT_IP_HEADER, peer)):
            return JSONResponse(fallback(LIMIT), status_code=HTTPStatus.TOO_MANY_REQUESTS)
        started = time.perf_counter()
        body = fallback(ERROR)
        try:
            if llm is not None:
                with psycopg.connect(config.database_url) as conn:
                    body = triage(
                        request.description,
                        conn,
                        loaded_embedder(),
                        llm,
                        budget,
                        config.min_similarity,
                    )
        except Exception as error:
            logger.warning("triage failed: %s", type(error).__name__)
        latency = round((time.perf_counter() - started) * MS_PER_SECOND)
        logger.info(
            "triage kind=%s right_id=%s latency_ms=%d",
            body["kind"],
            body.get("right_id"),
            latency,
        )
        return JSONResponse(body)

    return app


app = create_app()
