"""Rebuild corpus/processed from corpus/text and, with --index, the search index."""

import argparse
from pathlib import Path

import psycopg

from app.config import Settings
from app.corpus import GUIDE, Corpus
from app.rag.embed import FastEmbedder
from app.rag.index import create_schema, index_chunks


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--corpus", type=Path, default=Corpus.ROOT)
    parser.add_argument("--index", action="store_true", help="also update the Postgres index")
    args = parser.parse_args()
    corpus = Corpus(args.corpus)
    chunks = corpus.chunks()
    laws = [c for c in chunks if c.source != GUIDE]
    result = corpus.write_processed(laws)
    print(
        f"{len(chunks)} chunks ({len(chunks) - len(laws)} from guides); "
        f"processed: {result.written} written, {result.unchanged} unchanged, "
        f"{result.removed} removed"
    )
    if args.index:
        settings = Settings()
        embedder = FastEmbedder(settings.embedding_model)
        with psycopg.connect(settings.database_url, autocommit=True) as conn:
            create_schema(conn, embedder.dim)
            done = index_chunks(conn, chunks, embedder)
        print(
            f"index: {done.embedded} embedded, {done.unchanged} unchanged, {done.removed} removed"
        )


if __name__ == "__main__":
    main()
