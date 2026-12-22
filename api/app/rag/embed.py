"""Local sentence embeddings, so a case is never sent to a third party just to vectorize it."""

from typing import Literal, Protocol

from fastembed import TextEmbedding

Kind = Literal["query", "passage"]


class Embedder(Protocol):
    model: str
    dim: int

    def passages(self, texts: list[str]) -> list[list[float]]: ...

    def query(self, text: str) -> list[float]: ...


class FastEmbedder:
    E5_FAMILY = "e5"

    @classmethod
    def prefixed(cls, model: str, kind: str, texts: list[str]) -> list[str]:
        """E5 models expect query and passage prefixes; other models take raw text."""
        if cls.E5_FAMILY in model.lower():
            return [f"{kind}: {t}" for t in texts]
        return texts

    def __init__(self, model: str) -> None:
        self.model = model
        self.dim = TextEmbedding.get_embedding_size(model)
        self._encoder = TextEmbedding(model)

    def passages(self, texts: list[str]) -> list[list[float]]:
        return self._embed("passage", texts)

    def query(self, text: str) -> list[float]:
        return self._embed("query", [text])[0]

    def _embed(self, kind: Kind, texts: list[str]) -> list[list[float]]:
        return [v.tolist() for v in self._encoder.embed(self.prefixed(self.model, kind, texts))]
