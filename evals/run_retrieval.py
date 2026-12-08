"""Retrieval eval without an LLM: recall@6 and MRR of must_cite_any over the indexed corpus."""

import argparse
import sys
from statistics import mean

import psycopg

from app.config import Settings
from app.rag.embed import FastEmbedder
from app.rag.evaluate import first_hit, load_cases
from app.rag.retrieve import TOP_K, retrieve

MIN_RECALL = 0.85


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--min-recall", type=float, default=MIN_RECALL)
    args = parser.parse_args()
    settings = Settings()
    embedder = FastEmbedder(settings.embedding_model)
    cited = [c for c in load_cases() if c.must_cite_any]
    ranks: list[int | None] = []
    with psycopg.connect(settings.database_url) as conn:
        for case in cited:
            ranked = [h.chunk.chunk_id for h in retrieve(conn, embedder, case.description)]
            rank = first_hit(ranked, case.must_cite_any)
            ranks.append(rank)
            if rank is None:
                print(f"MISS {case.id}: want {case.must_cite_any}, got {ranked}")
    recall = sum(r is not None for r in ranks) / len(ranks)
    mrr = mean(1 / r if r else 0 for r in ranks)
    print(f"model {embedder.model}: recall@{TOP_K} {recall:.3f}, MRR {mrr:.3f}, {len(ranks)} cases")
    if recall < args.min_recall:
        sys.exit(f"recall@{TOP_K} {recall:.3f} is below {args.min_recall}")


if __name__ == "__main__":
    main()
