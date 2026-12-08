"""Triage pipeline: redact, retrieve, ask the model, validate, cite."""

from typing import Literal, get_args

import psycopg
from pydantic import BaseModel

from app.limits import NeuronBudget
from app.llm.base import LLMProvider
from app.privacy.redact import redact
from app.rag.embed import Embedder
from app.rag.generate import generate
from app.rag.prompt import SYSTEM, user_message
from app.rag.retrieve import retrieve, top_similarity
from app.rag.schema import OUT_OF_SCOPE, Kind, RightId, TriageResult
from app.rag.validate import validate

FallbackReason = Literal["budget", "limit", "validation", "error"]
BUDGET, LIMIT, VALIDATION, ERROR = get_args(FallbackReason)
EXCERPT_CHARS = 300
VERSION_CHARS = 12
CORPUS_VERSION = (
    "SELECT coalesce(md5(string_agg(fingerprint, '' ORDER BY chunk_id)), '') FROM chunks"
)


def fallback(reason: FallbackReason) -> dict[str, object]:
    """The generic body that sends the site to its question tree; it never echoes the input."""
    return {"kind": "fallback", "reason": reason}


class Citation(BaseModel):
    chunk_id: str
    article: str | None
    title: str
    url: str
    excerpt: str


class TriageResponse(BaseModel):
    kind: Kind
    right_id: RightId | None = None
    explanation: str | None = None
    citations: list[Citation] = []
    suggested_request: str | None = None
    clarifying_question: str | None = None
    out_of_scope_hint: str | None = None
    corpus_version: str


def corpus_version(conn: psycopg.Connection) -> str:
    """Short digest of the indexed chunks; it changes whenever the corpus does."""
    row = conn.execute(CORPUS_VERSION).fetchone()
    return str(row[0])[:VERSION_CHARS] if row else ""


def _response(result: TriageResult, cited: list[Citation], version: str) -> TriageResponse:
    fields = result.model_dump(exclude={"citations"})
    return TriageResponse(**fields, citations=cited, corpus_version=version)


def triage(
    description: str,
    conn: psycopg.Connection,
    embedder: Embedder,
    provider: LLMProvider,
    budget: NeuronBudget,
    min_similarity: float,
) -> dict[str, object]:
    """The response body for a description; the model is skipped when nothing is relevant."""
    query = redact(description)
    hits = retrieve(conn, embedder, query)
    version = corpus_version(conn)
    if top_similarity(hits) < min_similarity:
        return TriageResponse(kind=OUT_OF_SCOPE, corpus_version=version).model_dump()
    if budget.exhausted():
        return fallback(BUDGET)
    chunks = {h.chunk.chunk_id: h.chunk for h in hits}
    result, usage = generate(provider, SYSTEM, user_message(query, list(chunks.values())))
    budget.spend(usage)
    validated = validate(result, chunks) if result else None
    if validated is None:
        return fallback(VALIDATION)
    cited = [
        Citation(**chunks[c].model_dump(), excerpt=chunks[c].text[:EXCERPT_CHARS])
        for c in validated.citations
    ]
    return _response(validated, cited, version).model_dump()
