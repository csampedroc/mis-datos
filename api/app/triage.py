"""Triage pipeline: redact, retrieve, ask the model, validate, cite."""

from typing import Literal, get_args

import psycopg
from pydantic import BaseModel

from app.corpus import Chunk
from app.limits import NeuronBudget
from app.llm.base import AllowanceExhausted, LLMProvider, Usage
from app.metrics import (
    CITATION_REJECTIONS,
    EMBEDDING,
    INPUT,
    LLM,
    LLM_NEURONS,
    LLM_TOKENS,
    OUTPUT,
    REDACTION,
    REWRITE,
    SEARCH,
    TRIAGE_LATENCY,
    VALIDATION_STAGE,
)
from app.privacy.redact import redact
from app.rag.embed import Embedder
from app.rag.generate import generate
from app.rag.grounds import Origin, in_context, split
from app.rag.prompt import SYSTEM, user_message
from app.rag.retrieve import Hit, Retriever
from app.rag.rewrite import Rewrite
from app.rag.schema import OUT_OF_SCOPE, Kind, RightId, TriageResult
from app.rag.validate import validate

FallbackReason = Literal["budget", "limit", "busy", "validation", "error"]
BUDGET, LIMIT, BUSY, VALIDATION, ERROR = get_args(FallbackReason)
FALLBACK_KIND = "fallback"
EXCERPT_CHARS = 300
VERSION_CHARS = 12
CORPUS_VERSION = (
    "SELECT coalesce(md5(string_agg(fingerprint, '' ORDER BY chunk_id)), '') FROM chunks"
)


def fallback(reason: FallbackReason) -> dict[str, object]:
    """The generic body that sends the site to its question tree; it never echoes the input."""
    return {"kind": FALLBACK_KIND, "reason": reason}


class Citation(BaseModel):
    chunk_id: str
    article: str | None
    title: str
    url: str
    excerpt: str

    @classmethod
    def of(cls, chunk: Chunk) -> dict[str, object]:
        """The fields a citation shows for a chunk."""
        return {
            "chunk_id": chunk.chunk_id,
            "article": chunk.article,
            "title": chunk.title,
            "url": chunk.url,
            "excerpt": chunk.text[:EXCERPT_CHARS],
        }


class Ground(Citation):
    source: Origin


class TriageResponse(BaseModel):
    kind: Kind
    right_id: RightId | None = None
    explanation: str | None = None
    grounds: list[Ground] = []
    related: list[Citation] = []
    suggested_request: str | None = None
    clarifying_question: str | None = None
    out_of_scope_hint: str | None = None
    corpus_version: str


def corpus_version(conn: psycopg.Connection) -> str:
    """Short digest of the indexed chunks; it changes whenever the corpus does."""
    row = conn.execute(CORPUS_VERSION).fetchone()
    return str(row[0])[:VERSION_CHARS] if row else ""


def _response(
    result: TriageResult, cited: dict[str, Chunk], articles: dict[str, Chunk], version: str
) -> TriageResponse:
    grounds, related = split(result, articles)
    return TriageResponse(
        **result.model_dump(exclude={"grounds", "related"}),
        grounds=[Ground(**Citation.of(cited[c]), source=origin) for c, origin in grounds],
        related=[Citation(**Citation.of(cited[c])) for c in related],
        corpus_version=version,
    )


def _charge(budget: NeuronBudget, usage: Usage) -> None:
    budget.spend(usage)
    LLM_TOKENS.labels(INPUT).inc(usage.input_tokens)
    LLM_TOKENS.labels(OUTPUT).inc(usage.output_tokens)
    LLM_NEURONS.inc(budget.neurons(usage))


def triage(
    description: str,
    conn: psycopg.Connection,
    embedder: Embedder,
    provider: LLMProvider,
    budget: NeuronBudget,
    min_similarity: float,
) -> dict[str, object]:
    """The response body for a description; the model is skipped when nothing is relevant."""
    with TRIAGE_LATENCY.labels(REDACTION).time():
        query = redact(description)
    with TRIAGE_LATENCY.labels(EMBEDDING).time():
        query_vector = embedder.query(query)
    with TRIAGE_LATENCY.labels(SEARCH).time():
        retriever = Retriever(conn)
        candidates = retriever.retrieve(query, query_vector, limit=Retriever.CANDIDATES)
        hits = candidates[: Retriever.TOP_K]
        version = corpus_version(conn)
    if Hit.top_similarity(hits) < min_similarity:
        return TriageResponse(kind=OUT_OF_SCOPE, corpus_version=version).model_dump()
    if budget.exhausted():
        return fallback(BUDGET)
    with TRIAGE_LATENCY.labels(REWRITE).time():
        rewritten, usage = Rewrite.ask(provider, query)
        _charge(budget, usage)
        if rewritten:
            found = retriever.retrieve(
                rewritten, embedder.query(rewritten), limit=Retriever.CANDIDATES
            )
            hits = Retriever.fuse(candidates, found)
    articles = retriever.right_articles()
    chunks = in_context({h.chunk.chunk_id: h.chunk for h in hits}, articles)
    with TRIAGE_LATENCY.labels(LLM).time():
        try:
            result, usage = generate(provider, SYSTEM, user_message(query, list(chunks.values())))
        except AllowanceExhausted:
            return fallback(BUDGET)
    _charge(budget, usage)
    with TRIAGE_LATENCY.labels(VALIDATION_STAGE).time():
        validated = validate(result, chunks, articles) if result else None
    if validated is None:
        CITATION_REJECTIONS.inc()
        return fallback(VALIDATION)
    cited = chunks | {a.chunk_id: a for a in articles.values()}
    return _response(validated, cited, articles, version).model_dump()
