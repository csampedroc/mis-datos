import hashlib
import math
import re
from datetime import date

from app.corpus import GUIDE, LOPDP, Chunk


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


def chunk(chunk_id: str, text: str, source: str = LOPDP, law: str | None = None) -> Chunk:
    guide = source == GUIDE
    return Chunk.model_validate(
        {
            "chunk_id": chunk_id,
            "source": source,
            "article": None if guide else f"Art. {chunk_id[-3:]}",
            "title": chunk_id,
            "rights": ["acceso"] if guide else [],
            "valid_from": None if guide else date(2021, 5, 26),
            "amended_by": None,
            "url": f"https://example.org/{chunk_id}",
            "review_status": "draft",
            "text": text,
            "law_chunk_id": law,
        }
    )
