"""Rebuild `corpus/processed/` from the reviewed transcriptions in `corpus/text/`."""

import argparse
from pathlib import Path

from app.corpus import CORPUS_DIR, load_chunks, write_processed


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--corpus", type=Path, default=CORPUS_DIR)
    args = parser.parse_args()
    chunks = load_chunks(args.corpus)
    laws = [c for c in chunks if c.source != "guide"]
    result = write_processed(laws, args.corpus / "processed")
    print(
        f"{len(chunks)} chunks ({len(chunks) - len(laws)} from guides); "
        f"processed: {result.written} written, {result.unchanged} unchanged, "
        f"{result.removed} removed"
    )


if __name__ == "__main__":
    main()
