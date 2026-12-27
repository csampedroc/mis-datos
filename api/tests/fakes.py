import hashlib
import math
import re
from typing import Any

from pydantic import BaseModel

from app.llm.base import MalformedReply, Usage
from app.rag.rewrite import Rewrite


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


class FakeProvider:
    """Replays scripted triage replies in order, answers rewrites apart, records every prompt."""

    def __init__(
        self,
        *replies: dict[str, Any] | Exception,
        usage: Usage | None = None,
        rewrite: dict[str, Any] | Exception | None = None,
    ) -> None:
        self.replies = list(replies)
        self.usage = usage or Usage.zero()
        self.rewrite = MalformedReply(self.usage) if rewrite is None else rewrite
        self.calls: list[tuple[str, str]] = []
        self.rewrites: list[str] = []
        self.schemas: list[type[BaseModel]] = []

    def generate_structured(
        self, system: str, user: str, schema: type[BaseModel]
    ) -> tuple[dict[str, Any], Usage]:
        if schema is Rewrite:
            self.rewrites.append(user)
            reply = self.rewrite
        else:
            self.calls.append((system, user))
            self.schemas.append(schema)
            reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply, self.usage
