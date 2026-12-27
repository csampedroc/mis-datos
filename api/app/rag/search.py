"""The retrieval steps production and the evals share: search, similarity gate, rewrite."""

import psycopg

from app.llm.base import LLMProvider, Usage
from app.metrics import EMBEDDING, SEARCH, TRIAGE_LATENCY
from app.rag.embed import Embedder
from app.rag.retrieve import Hit, Retriever
from app.rag.rewrite import Rewrite


class Search:
    def __init__(self, conn: psycopg.Connection, embedder: Embedder, min_similarity: float) -> None:
        self.retriever = Retriever(conn)
        self._embedder = embedder
        self._min_similarity = min_similarity

    def candidates(self, query: str) -> list[Hit]:
        """Every candidate for a redacted query; the first TOP_K are its hits."""
        with TRIAGE_LATENCY.labels(EMBEDDING).time():
            vector = self._embedder.query(query)
        with TRIAGE_LATENCY.labels(SEARCH).time():
            return self.retriever.retrieve(query, vector, limit=Retriever.CANDIDATES)

    def relevant(self, hits: list[Hit]) -> bool:
        return Hit.top_similarity(hits) >= self._min_similarity

    def rewritten(
        self, provider: LLMProvider, query: str, candidates: list[Hit]
    ) -> tuple[list[Hit], Usage]:
        """Hits after a second search with the rewritten query; the first ones if it fails."""
        rewritten, usage = Rewrite.ask(provider, query)
        if not rewritten:
            return candidates[: Retriever.TOP_K], usage
        found = self.retriever.retrieve(
            rewritten, self._embedder.query(rewritten), limit=Retriever.CANDIDATES
        )
        return Retriever.fuse(candidates, found), usage
