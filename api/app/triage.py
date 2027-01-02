"""The triage contract: what the site sends and what it gets back."""

from typing import ClassVar, Literal, get_args

from pydantic import BaseModel, Field

from app.corpus import Chunk
from app.schema import Kind, RightId

FallbackReason = Literal["budget", "limit", "busy", "validation", "error"]
BUDGET, LIMIT, BUSY, VALIDATION, ERROR = get_args(FallbackReason)
Origin = Literal["deterministic"]
(DETERMINISTIC,) = get_args(Origin)


class TriageRequest(BaseModel):
    MAX_DESCRIPTION: ClassVar[int] = 1500

    description: str = Field(min_length=1, max_length=MAX_DESCRIPTION)


class Ground(BaseModel):
    EXCERPT_CHARS: ClassVar[int] = 300

    chunk_id: str
    article: str | None
    title: str
    url: str
    excerpt: str
    source: Origin = DETERMINISTIC

    @classmethod
    def of(cls, chunk: Chunk) -> "Ground":
        return cls(
            chunk_id=chunk.chunk_id,
            article=chunk.article,
            title=chunk.title,
            url=chunk.url,
            excerpt=chunk.text[: cls.EXCERPT_CHARS],
        )


class TriageResponse(BaseModel):
    """The body the site reads; it still expects the fields that are always empty."""

    FALLBACK_KIND: ClassVar[str] = "fallback"

    kind: Kind
    right_id: RightId | None = None
    explanation: str | None = None
    explanation_source: Origin = DETERMINISTIC
    grounds: list[Ground] = []
    related: list[Ground] = []
    suggested_request: str | None = None
    options: list[RightId] = []
    out_of_scope_hint: str | None = None
    corpus_version: str

    @classmethod
    def fallback(cls, reason: FallbackReason) -> dict[str, object]:
        """The generic body that sends the site to its question tree; it never echoes the input."""
        return {"kind": cls.FALLBACK_KIND, "reason": reason}
