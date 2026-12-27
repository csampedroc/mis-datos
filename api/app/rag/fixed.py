"""The context that never changes: the six rights, what their articles refer to, the exceptions."""

import hashlib
from dataclasses import dataclass
from typing import ClassVar

from app.corpus import GUIDE, Chunk
from app.rag.schema import RIGHT_IDS


@dataclass(frozen=True)
class FixedContext:
    LEGITIMATE_INTEREST: ClassVar[str] = "lopdp-art-007"
    RIGHT_TO_INFORMATION: ClassVar[str] = "lopdp-art-012"
    EXCEPTIONS: ClassVar[str] = "lopdp-art-018"
    SUPPORT: ClassVar[tuple[str, ...]] = (LEGITIMATE_INTEREST, RIGHT_TO_INFORMATION, EXCEPTIONS)
    """The LOPDP articles that the rights' own articles name, and the exceptions to them."""

    guides: dict[str, Chunk]
    articles: dict[str, Chunk]
    support: dict[str, Chunk]

    @classmethod
    def of(cls, corpus: list[Chunk]) -> "FixedContext":
        """A right missing its guide or its article stops the startup."""
        by_id = {c.chunk_id: c for c in corpus}
        guides = {right: by_id[f"{GUIDE}-{right}"] for right in RIGHT_IDS}
        return cls(
            guides={g.chunk_id: g for g in guides.values()},
            articles={right: by_id[g.law_chunk_id or ""] for right, g in guides.items()},
            support={chunk_id: by_id[chunk_id] for chunk_id in cls.SUPPORT},
        )

    @property
    def chunks(self) -> dict[str, Chunk]:
        """Each right's article before its guide, then the supporting articles."""
        pairs = zip(self.articles.values(), self.guides.values(), strict=True)
        return {c.chunk_id: c for pair in pairs for c in pair} | self.support

    @staticmethod
    def digest(chunks: dict[str, Chunk]) -> str:
        """Changes when any of the chunks sent to the model does."""
        return hashlib.sha256("".join(c.page() for c in chunks.values()).encode()).hexdigest()
