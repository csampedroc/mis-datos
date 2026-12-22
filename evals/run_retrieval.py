"""Retrieval eval: recall@6, MRR, and no cited case below the similarity floor."""

import argparse
import sys
from pathlib import Path
from statistics import mean

import psycopg

from app.config import Settings
from app.llm.cloudflare import CloudflareWorkersAIProvider
from app.rag.embed import FastEmbedder
from app.rag.evaluate import Case
from app.rag.retrieve import Hit, Retriever
from app.rag.rewrite import Rewrite

MIN_RECALL = 0.85


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--min-recall", type=float, default=MIN_RECALL)
    parser.add_argument("--cases", type=Path, default=Case.CASES_PATH, help="eval cases YAML")
    parser.add_argument("--rewrite", action="store_true", help="add the LLM rewrite")
    args = parser.parse_args()
    settings = Settings()
    embedder = FastEmbedder(settings.embedding_model)
    provider = CloudflareWorkersAIProvider.from_settings(settings) if args.rewrite else None
    if args.rewrite and provider is None:
        sys.exit("--rewrite needs the Cloudflare variables")
    cited = [c for c in Case.load(args.cases) if c.must_cite_any]
    ranks: list[int | None] = []
    skipped: list[str] = []
    with psycopg.connect(settings.database_url) as conn:
        retriever = Retriever(conn)
        for case in cited:
            query = case.description
            candidates = retriever.retrieve(
                query, embedder.query(query), limit=Retriever.CANDIDATES
            )
            hits = candidates[: Retriever.TOP_K]
            if Hit.top_similarity(hits) < settings.min_similarity:
                skipped.append(case.id)
            if provider:
                rewritten, _ = Rewrite.ask(provider, query)
                if rewritten:
                    found = retriever.retrieve(
                        rewritten, embedder.query(rewritten), limit=Retriever.CANDIDATES
                    )
                    hits = Retriever.fuse(candidates, found)
            ranked = [h.chunk.chunk_id for h in hits]
            rank = Case.first_hit(ranked, case.must_cite_any)
            ranks.append(rank)
            if rank is None:
                print(f"MISS {case.id}: want {case.must_cite_any}, got {ranked}")
    recall = sum(r is not None for r in ranks) / len(ranks)
    mrr = mean(1 / r if r else 0 for r in ranks)
    top = f"recall@{Retriever.TOP_K} {recall:.3f}"
    print(f"model {embedder.model}: {top}, MRR {mrr:.3f}, {len(ranks)} cases")
    if recall < args.min_recall:
        sys.exit(f"{top} is below {args.min_recall}")
    if skipped:
        sys.exit(f"min_similarity {settings.min_similarity} would skip the model for {skipped}")


if __name__ == "__main__":
    main()
