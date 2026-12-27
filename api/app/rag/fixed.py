"""The context that never changes: each right's guide with the law article it rests on."""

import hashlib
from dataclasses import dataclass

from app.corpus import GUIDE, Chunk
from app.rag.schema import RIGHT_IDS


@dataclass(frozen=True)
class FixedContext:
    chunks: dict[str, Chunk]
    articles: dict[str, Chunk]
    digest: str

    @classmethod
    def of(cls, corpus: list[Chunk]) -> "FixedContext":
        """Law before guide, right by right; a right missing either one stops the startup."""
        by_id = {c.chunk_id: c for c in corpus}
        chunks: dict[str, Chunk] = {}
        articles: dict[str, Chunk] = {}
        for right in RIGHT_IDS:
            guide = by_id[f"{GUIDE}-{right}"]
            law = by_id[guide.law_chunk_id or ""]
            articles[right] = law
            chunks |= {law.chunk_id: law, guide.chunk_id: guide}
        pages = "".join(c.page() for c in chunks.values())
        return cls(chunks, articles, hashlib.sha256(pages.encode()).hexdigest())
