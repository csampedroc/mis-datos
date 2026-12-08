"""Local sentence embeddings, so a case is never sent to a third party just to vectorize it."""

from typing import Literal, Protocol

from fastembed import TextEmbedding

Kind = Literal["query", "passage"]
E5_FAMILY = "e5"


class Embedder(Protocol):
    model: str
    dim: int

    def passages(self, texts: list[str]) -> list[list[float]]: ...

    def query(self, text: str) -> list[float]: ...


def prefixed(model: str, kind: str, texts: list[str]) -> list[str]:
    """E5 models expect query and passage prefixes; other models take raw text."""
    if E5_FAMILY in model.lower():
        return [f"{kind}: {t}" for t in texts]
    return texts


class FastEmbedder:
    def __init__(self, model: str) -> None:
        self.model = model
        self.dim = TextEmbedding.get_embedding_size(model)
        self._encoder = TextEmbedding(model)

    def passages(self, texts: list[str]) -> list[list[float]]:
        return self._embed("passage", texts)

    def query(self, text: str) -> list[float]:
        return self._embed("query", [text])[0]

    def _embed(self, kind: Kind, texts: list[str]) -> list[list[float]]:
        return [v.tolist() for v in self._encoder.embed(prefixed(self.model, kind, texts))]
