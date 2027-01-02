"""Rebuild corpus/processed from corpus/text."""

import argparse
from pathlib import Path

from app.corpus import GUIDE, Corpus


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--corpus", type=Path, default=Corpus.ROOT)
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


if __name__ == "__main__":
    main()
