"""Triage pipelines: redact, gather the law, ask the model, validate, cite."""

from abc import ABC, abstractmethod
from dataclasses import replace
from typing import ClassVar, Literal, get_args

import psycopg
from pydantic import BaseModel, Field

from app.config import CLASSIFIER, CLASSIFIER_V2, FIXED_SHORT, Architecture
from app.corpus import GUIDE, Chunk
from app.limits import NeuronBudget
from app.llm.base import AllowanceExhausted, LLMProvider, Usage
from app.metrics import (
    CITATION_REJECTIONS,
    INPUT,
    LLM,
    LLM_NEURONS,
    LLM_TOKENS,
    OUTPUT,
    REDACTION,
    REWRITE,
    TRIAGE_LATENCY,
    VALIDATION_STAGE,
)
from app.privacy.redact import redact
from app.rag.fixed import FixedContext
from app.rag.generate import generate
from app.rag.grounds import DETERMINISTIC, MODEL, Origin, in_context, split
from app.rag.prompt import CLASSIFIER_SYSTEM, CLASSIFIER_V2_SYSTEM, SYSTEM, user_message
from app.rag.retrieve import Retriever
from app.rag.schema import OUT_OF_SCOPE, RIGHT, Classification, Kind, RightId, TriageResult
from app.rag.search import Search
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
        explanation_source: Origin,
    ) -> "TriageResponse":
        grounds, related = split(result, articles)
        return cls(
            **result.model_dump(exclude={"grounds", "related"}),
            grounds=[Ground(**Citation.of(cited[c]), source=origin) for c, origin in grounds],
            related=[Citation(**Citation.of(cited[c])) for c in related],
            explanation_source=explanation_source,
            corpus_version=version,
        )


class Answering(ABC):
    """What every architecture shares: redaction, the model call, its checks and its cost."""

    VERSION_CHARS: ClassVar[int] = 12
    EXPLANATION_SOURCE: ClassVar[Origin] = MODEL

    def __init__(self, provider: LLMProvider, budget: NeuronBudget) -> None:
        self._provider = provider
        self._budget = budget

    def run(self, description: str) -> dict[str, object]:
        """The response body for a description, which only leaves this method redacted."""
        with TRIAGE_LATENCY.labels(REDACTION).time():
            query = redact(description)
        try:
            return self._run(query)
        except AllowanceExhausted:
            return TriageResponse.fallback(BUDGET)

    @abstractmethod
    def _run(self, query: str) -> dict[str, object]: ...

    def _ask[Answer: BaseModel](
        self, system: str, user: str, schema: type[Answer]
    ) -> Answer | None:
        with TRIAGE_LATENCY.labels(LLM).time():
            result, usage = generate(self._provider, system, user, schema)
        self._charge(usage)
        return result

    def _respond(
        self,
        result: TriageResult | None,
        chunks: dict[str, Chunk],
        articles: dict[str, Chunk],
        version: str,
    ) -> dict[str, object]:
        """The response body for an answer that may cite only the given chunks."""
        with TRIAGE_LATENCY.labels(VALIDATION_STAGE).time():
            validated = validate(result, chunks, articles) if result else None
        if validated is None:
            CITATION_REJECTIONS.inc()
            return TriageResponse.fallback(VALIDATION)
        cited = chunks | {a.chunk_id: a for a in articles.values()}
        return TriageResponse.of(
            validated, cited, articles, version, self.EXPLANATION_SOURCE
        ).model_dump()

    def _charge(self, usage: Usage) -> None:
        self._budget.spend(usage)
        LLM_TOKENS.labels(INPUT).inc(usage.input_tokens)
        LLM_TOKENS.labels(OUTPUT).inc(usage.output_tokens)
        LLM_NEURONS.inc(self._budget.neurons(usage))


class WithoutSearch(Answering):
    """One model call over a context that never changes; no similarity gate."""

    def __init__(self, context: FixedContext, provider: LLMProvider, budget: NeuronBudget) -> None:
        super().__init__(provider, budget)
        self._context = context

    @staticmethod
    def of(
        architecture: Architecture,
        context: FixedContext,
        provider: LLMProvider,
        budget: NeuronBudget,
    ) -> "WithoutSearch":
        if system := ClassifierTriage.SYSTEMS.get(architecture):
            return ClassifierTriage(context, provider, budget, system)
        if architecture == FIXED_SHORT:
            context = replace(context, support={})
        return FixedTriage(context, provider, budget)

    def _run(self, query: str) -> dict[str, object]:
        if self._budget.exhausted():
            return TriageResponse.fallback(BUDGET)
        return self._ask_once(query)

    @abstractmethod
    def _ask_once(self, query: str) -> dict[str, object]: ...

    def _version(self, chunks: dict[str, Chunk]) -> str:
        return self._context.digest(chunks)[: self.VERSION_CHARS]


class FixedTriage(WithoutSearch):
    """The model writes the answer from the fixed context."""

    def _ask_once(self, query: str) -> dict[str, object]:
        chunks = self._context.chunks
        result = self._ask(SYSTEM, user_message(query, list(chunks.values())), TriageResult)
        return self._respond(result, chunks, self._context.articles, self._version(chunks))


class ClassifierTriage(WithoutSearch):
    """The model only classifies; the answer is the reviewed content of the right's guide."""

    EXPLANATION_SOURCE: ClassVar[Origin] = DETERMINISTIC
    SYSTEMS: ClassVar[dict[str, str]] = {
        CLASSIFIER: CLASSIFIER_SYSTEM,
        CLASSIFIER_V2: CLASSIFIER_V2_SYSTEM,
    }

    def __init__(
        self, context: FixedContext, provider: LLMProvider, budget: NeuronBudget, system: str
    ) -> None:
        super().__init__(context, provider, budget)
        self._system = system

    def _ask_once(self, query: str) -> dict[str, object]:
        guides = self._context.guides
        classified = self._ask(
            self._system, user_message(query, list(guides.values())), Classification
        )
        result = self._written(classified) if classified else None
        return self._respond(result, guides, self._context.articles, self._version(guides))

    def _written(self, classified: Classification) -> TriageResult:
        guide = self._context.guides.get(f"{GUIDE}-{classified.right_id}")
        return TriageResult(
            **classified.model_dump(),
            explanation=guide.guide_summary() if guide and classified.kind == RIGHT else "",
            grounds=[],
            related=[],
        )


class Triage(Answering):
    """Retrieval first: the model sees what the search found for the case."""

    CORPUS_VERSION = (
        "SELECT coalesce(md5(string_agg(fingerprint, '' ORDER BY chunk_id)), '') FROM chunks"
    )

    def __init__(
        self,
        conn: psycopg.Connection,
        search: Search,
        provider: LLMProvider,
        budget: NeuronBudget,
        rewrite: bool = True,
    ) -> None:
        super().__init__(provider, budget)
        self._conn = conn
        self._rewrite = rewrite
        self._search = search

    def corpus_version(self) -> str:
        """Short digest of the indexed chunks; it changes whenever the corpus does."""
        row = self._conn.execute(self.CORPUS_VERSION).fetchone()
        return str(row[0])[: self.VERSION_CHARS] if row else ""

    def _run(self, query: str) -> dict[str, object]:
        """The model is skipped when nothing is relevant."""
        candidates = self._search.candidates(query)
        hits = candidates[: Retriever.TOP_K]
        version = self.corpus_version()
        if not self._search.relevant(hits):
            return TriageResponse(kind=OUT_OF_SCOPE, corpus_version=version).model_dump()
        if self._budget.exhausted():
            return TriageResponse.fallback(BUDGET)
        if self._rewrite:
            with TRIAGE_LATENCY.labels(REWRITE).time():
                hits, usage = self._search.rewritten(self._provider, query, candidates)
            self._charge(usage)
        articles = self._search.retriever.right_articles()
        chunks = in_context({h.chunk.chunk_id: h.chunk for h in hits}, articles)
        result = self._ask(SYSTEM, user_message(query, list(chunks.values())), TriageResult)
        return self._respond(result, chunks, articles, version)
