"""Triage with retrieval (RAG): redact, retrieve, ask the model, validate, cite."""

from abc import ABC, abstractmethod
from typing import ClassVar, Literal, get_args

import psycopg
from pydantic import BaseModel, Field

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
from app.rag.grounds import MODEL, Origin, in_context, split
from app.rag.prompt import SYSTEM, user_message
from app.rag.retrieve import Hit, Retriever
from app.rag.rewrite import Rewrite
from app.rag.schema import OUT_OF_SCOPE, Kind, RightId, TriageResult
from app.rag.validate import validate

FallbackReason = Literal["budget", "limit", "busy", "validation", "error"]
BUDGET, LIMIT, BUSY, VALIDATION, ERROR = get_args(FallbackReason)


class TriageRequest(BaseModel):
    MAX_DESCRIPTION: ClassVar[int] = 1500

    description: str = Field(min_length=1, max_length=MAX_DESCRIPTION)


class Citation(BaseModel):
    EXCERPT_CHARS: ClassVar[int] = 300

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
            "excerpt": chunk.text[: cls.EXCERPT_CHARS],
        }


class Ground(Citation):
    source: Origin


class TriageResponse(BaseModel):
    FALLBACK_KIND: ClassVar[str] = "fallback"

    kind: Kind
    right_id: RightId | None = None
    explanation: str | None = None
    explanation_source: Origin = MODEL
    grounds: list[Ground] = []
    related: list[Citation] = []
    suggested_request: str | None = None
    options: list[RightId] = []
    out_of_scope_hint: str | None = None
    corpus_version: str

    @classmethod
    def fallback(cls, reason: FallbackReason) -> dict[str, object]:
        """The generic body that sends the site to its question tree; it never echoes the input."""
        return {"kind": cls.FALLBACK_KIND, "reason": reason}

    @classmethod
    def of(
        cls,
        result: TriageResult,
        cited: dict[str, Chunk],
        articles: dict[str, Chunk],
        version: str,
    ) -> "TriageResponse":
        grounds, related = split(result, articles)
        return cls(
            **result.model_dump(exclude={"grounds", "related"}),
            grounds=[Ground(**Citation.of(cited[c]), source=origin) for c, origin in grounds],
            related=[Citation(**Citation.of(cited[c])) for c in related],
            corpus_version=version,
        )


class Pipeline(ABC):
    """What every architecture shares: a model, its budget and a body per description."""

    VERSION_CHARS: ClassVar[int] = 12

    def __init__(self, provider: LLMProvider, budget: NeuronBudget) -> None:
        self._provider = provider
        self._budget = budget

    @abstractmethod
    def run(self, description: str) -> dict[str, object]: ...

    def _charge(self, usage: Usage) -> None:
        self._budget.spend(usage)
        LLM_TOKENS.labels(INPUT).inc(usage.input_tokens)
        LLM_TOKENS.labels(OUTPUT).inc(usage.output_tokens)
        LLM_NEURONS.inc(self._budget.neurons(usage))


class Triage(Pipeline):
    CORPUS_VERSION = (
        "SELECT coalesce(md5(string_agg(fingerprint, '' ORDER BY chunk_id)), '') FROM chunks"
    )

    def __init__(
        self,
        conn: psycopg.Connection,
        embedder: Embedder,
        provider: LLMProvider,
        budget: NeuronBudget,
        min_similarity: float,
    ) -> None:
        super().__init__(provider, budget)
        self._conn = conn
        self._embedder = embedder
        self._min_similarity = min_similarity

    def corpus_version(self) -> str:
        """Short digest of the indexed chunks; it changes whenever the corpus does."""
        row = self._conn.execute(self.CORPUS_VERSION).fetchone()
        return str(row[0])[: self.VERSION_CHARS] if row else ""

    def run(self, description: str) -> dict[str, object]:
        """The response body for a description; the model is skipped when nothing is relevant."""
        with TRIAGE_LATENCY.labels(REDACTION).time():
            query = redact(description)
        with TRIAGE_LATENCY.labels(EMBEDDING).time():
            query_vector = self._embedder.query(query)
        with TRIAGE_LATENCY.labels(SEARCH).time():
            retriever = Retriever(self._conn)
            candidates = retriever.retrieve(query, query_vector, limit=Retriever.CANDIDATES)
            hits = candidates[: Retriever.TOP_K]
            version = self.corpus_version()
        if Hit.top_similarity(hits) < self._min_similarity:
            return TriageResponse(kind=OUT_OF_SCOPE, corpus_version=version).model_dump()
        if self._budget.exhausted():
            return TriageResponse.fallback(BUDGET)
        with TRIAGE_LATENCY.labels(REWRITE).time():
            rewritten, usage = Rewrite.ask(self._provider, query)
            self._charge(usage)
            if rewritten:
                found = retriever.retrieve(
                    rewritten, self._embedder.query(rewritten), limit=Retriever.CANDIDATES
                )
                hits = Retriever.fuse(candidates, found)
        articles = retriever.right_articles()
        chunks = in_context({h.chunk.chunk_id: h.chunk for h in hits}, articles)
        with TRIAGE_LATENCY.labels(LLM).time():
            try:
                result, usage = generate(
                    self._provider, SYSTEM, user_message(query, list(chunks.values())), TriageResult
                )
            except AllowanceExhausted:
                return TriageResponse.fallback(BUDGET)
        self._charge(usage)
        with TRIAGE_LATENCY.labels(VALIDATION_STAGE).time():
            validated = validate(result, chunks, articles) if result else None
        if validated is None:
            CITATION_REJECTIONS.inc()
            return TriageResponse.fallback(VALIDATION)
        cited = chunks | {a.chunk_id: a for a in articles.values()}
        return TriageResponse.of(validated, cited, articles, version).model_dump()
