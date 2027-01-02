import logging
import threading
import time
from http import HTTPStatus

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

from app.classifier import Classifier, Guides
from app.config import Settings
from app.corpus import Corpus
from app.limits import NeuronBudget, RateLimiter
from app.llm.base import LLMProvider
from app.llm.cloudflare import CloudflareWorkersAIProvider
from app.metrics import (
    BUDGET_EXHAUSTED,
    INPUT,
    LLM_TOKENS,
    NEURON_BUDGET_REMAINING,
    NO_RIGHT,
    OUTPUT,
    STAGES,
    TRIAGE_FALLBACKS,
    TRIAGE_LATENCY,
    TRIAGE_REQUESTS,
)
from app.schema import OUT_OF_SCOPE, RIGHT, RIGHT_IDS, UNCLEAR
from app.triage import BUDGET, BUSY, ERROR, LIMIT, VALIDATION, TriageRequest, TriageResponse

MS_PER_SECOND = 1000
METRICS_PATH = "/metrics"
CLIENT_IP_HEADER = "CF-Connecting-IP"
UNKNOWN_CLIENT = "unknown"
logger = logging.getLogger("misdatos")


def zero_series() -> None:
    """Create every labeled series at zero, so the first case already shows as an increase."""
    for right in RIGHT_IDS:
        TRIAGE_REQUESTS.labels(RIGHT, right)
    for kind in (OUT_OF_SCOPE, UNCLEAR):
        TRIAGE_REQUESTS.labels(kind, NO_RIGHT)
    for reason in (BUDGET, LIMIT, BUSY, VALIDATION, ERROR):
        TRIAGE_FALLBACKS.labels(reason)
    for stage in STAGES:
        TRIAGE_LATENCY.labels(stage)
    for direction in (INPUT, OUTPUT):
        LLM_TOKENS.labels(direction)


def counted(body: dict[str, object]) -> dict[str, object]:
    """Count a triage outcome by its closed-list labels and hand the body back."""
    if body["kind"] == TriageResponse.FALLBACK_KIND:
        TRIAGE_FALLBACKS.labels(body["reason"]).inc()
    else:
        TRIAGE_REQUESTS.labels(body["kind"], body.get("right_id") or NO_RIGHT).inc()
    return body


def create_app(settings: Settings | None = None, provider: LLMProvider | None = None) -> FastAPI:
    config = settings or Settings()
    llm = provider or CloudflareWorkersAIProvider.from_settings(config)
    guides = Guides.of(Corpus().chunks())

    app = FastAPI(title="misdatos API", docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[config.site_origin],
        allow_origin_regex=config.preview_origin_pattern,
        allow_methods=["POST"],
        allow_headers=["Content-Type"],
    )
    limiter = RateLimiter()
    slots = threading.BoundedSemaphore(config.max_concurrent_triage)
    budget = NeuronBudget(config.daily_neuron_budget, *config.neuron_prices())

    def publish_budget() -> None:
        NEURON_BUDGET_REMAINING.set(budget.remaining())
        BUDGET_EXHAUSTED.set(budget.exhausted())

    publish_budget()
    zero_series()

    @app.exception_handler(RequestValidationError)
    def invalid_request(_request: Request, _error: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            counted(TriageResponse.fallback(VALIDATION)),
            status_code=HTTPStatus.UNPROCESSABLE_ENTITY,
        )

    @app.get("/v1/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/v1/ready")
    def ready() -> dict[str, str]:
        return {"status": "ready"}

    @app.post("/v1/triage")
    def triage_case(request: TriageRequest, http: Request) -> JSONResponse:
        peer = http.client.host if http.client else UNKNOWN_CLIENT
        if not limiter.allow(http.headers.get(CLIENT_IP_HEADER, peer)):
            return JSONResponse(
                counted(TriageResponse.fallback(LIMIT)), status_code=HTTPStatus.TOO_MANY_REQUESTS
            )
        if not slots.acquire(blocking=False):
            return JSONResponse(
                counted(TriageResponse.fallback(BUSY)), status_code=HTTPStatus.TOO_MANY_REQUESTS
            )
        try:
            return answer(request.description)
        finally:
            slots.release()

    def answer(description: str) -> JSONResponse:
        started = time.perf_counter()
        body = TriageResponse.fallback(ERROR)
        try:
            if llm is not None:
                body = Classifier(guides, llm, budget).run(description)
        except Exception as error:
            logger.warning("triage failed: %s", type(error).__name__)
        latency = round((time.perf_counter() - started) * MS_PER_SECOND)
        logger.info(
            "triage kind=%s right_id=%s latency_ms=%d",
            body["kind"],
            body.get("right_id"),
            latency,
        )
        publish_budget()
        return JSONResponse(counted(body))

    @app.get(METRICS_PATH)
    def metrics(http: Request) -> Response:
        if CLIENT_IP_HEADER in http.headers:
            return Response(status_code=HTTPStatus.NOT_FOUND)
        return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)

    return app


app = create_app()
