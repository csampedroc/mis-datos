"""Retrieval eval without an LLM: recall@6, MRR, and no cited case below the similarity floor."""

import argparse
import sys
from pathlib import Path
from statistics import mean

import psycopg

from app.config import Settings
from app.rag.embed import FastEmbedder
from app.rag.evaluate import CASES_PATH, first_hit, load_cases
from app.rag.retrieve import TOP_K, retrieve, top_similarity

MIN_RECALL = 0.85


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--min-recall", type=float, default=MIN_RECALL)
    parser.add_argument("--cases", type=Path, default=CASES_PATH, help="eval cases YAML")
    args = parser.parse_args()
    settings = Settings()
    embedder = FastEmbedder(settings.embedding_model)
    cited = [c for c in load_cases(args.cases) if c.must_cite_any]
    ranks: list[int | None] = []
    skipped: list[str] = []
    with psycopg.connect(settings.database_url) as conn:
        for case in cited:
            hits = retrieve(conn, case.description, embedder.query(case.description))
            ranked = [h.chunk.chunk_id for h in hits]
            if top_similarity(hits) < settings.min_similarity:
                skipped.append(case.id)
            rank = first_hit(ranked, case.must_cite_any)
            ranks.append(rank)
            if rank is None:
                print(f"MISS {case.id}: want {case.must_cite_any}, got {ranked}")
    recall = sum(r is not None for r in ranks) / len(ranks)
    mrr = mean(1 / r if r else 0 for r in ranks)
    print(f"model {embedder.model}: recall@{TOP_K} {recall:.3f}, MRR {mrr:.3f}, {len(ranks)} cases")
    if recall < args.min_recall:
        sys.exit(f"recall@{TOP_K} {recall:.3f} is below {args.min_recall}")
    if skipped:
        sys.exit(f"min_similarity {settings.min_similarity} would skip the model for {skipped}")


if __name__ == "__main__":
    main()
