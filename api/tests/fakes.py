import hashlib
import math
import re
from datetime import date
from typing import Any

from pydantic import BaseModel

from app.corpus import GUIDE, LOPDP, Chunk
from app.llm.base import Usage


class HashEmbedder:
    """Deterministic bag-of-words vectors, so tests need no model download."""

    model = "test-hash"
    dim = 384

    def passages(self, texts: list[str]) -> list[list[float]]:
        return [self._vector(t) for t in texts]

    def query(self, text: str) -> list[float]:
        return self._vector(text)

    def _vector(self, text: str) -> list[float]:
        vector = [0.0] * self.dim
        for word in re.findall(r"\w+", text.lower()):
            vector[int(hashlib.sha256(word.encode()).hexdigest(), 16) % self.dim] += 1.0
        norm = math.sqrt(sum(x * x for x in vector)) or 1.0
        return [x / norm for x in vector]


def chunk(
    chunk_id: str,
    text: str,
    source: str = LOPDP,
    law: str | None = None,
    rights: list[str] | None = None,
) -> Chunk:
    guide = source == GUIDE
    return Chunk.model_validate(
        {
            "chunk_id": chunk_id,
            "source": source,
            "article": None if guide else f"Art. {chunk_id[-3:]}",
            "title": chunk_id,
            "rights": rights if rights is not None else (["acceso"] if guide else []),
            "valid_from": None if guide else date(2021, 5, 26),
            "amended_by": None,
            "url": f"https://example.org/{chunk_id}",
            "review_status": "draft",
            "text": text,
            "law_chunk_id": law,
        }
    )


NO_USAGE = Usage(input_tokens=0, output_tokens=0)


class FakeProvider:
    """Replays scripted replies in order and records every prompt it receives."""

    def __init__(self, *replies: dict[str, Any] | Exception, usage: Usage = NO_USAGE) -> None:
        self.replies = list(replies)
        self.usage = usage
        self.calls: list[tuple[str, str]] = []

    def generate_structured(
        self, system: str, user: str, schema: type[BaseModel]
    ) -> tuple[dict[str, Any], Usage]:
        self.calls.append((system, user))
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply, self.usage
