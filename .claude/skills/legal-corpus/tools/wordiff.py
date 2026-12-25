"""Word-level diff of the same articles in two OCR outputs, to know what to check on the image."""

import difflib
import re
import sys
from pathlib import Path

ARTICLE = re.compile(r"^Art(?:[íi]culo|\.)\s*(\d+)")
NOISE = re.compile(r"^(=== PAGE|\d{1,3}$|.*Registro Oficial|.*Suplemento N)")
HYPHENATED = re.compile(r"(\w)- (\w)")
USAGE = "usage: wordiff.py <ocr_a.txt> <ocr_b.txt> <article,article,...>"


def articles(path: str) -> dict[int, list[str]]:
    found: dict[int, list[str]] = {}
    current: list[str] | None = None
    for raw in Path(path).read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or NOISE.match(line):
            continue
        match = ARTICLE.match(line)
        if match:
            current = found.setdefault(int(match[1]), [])
        if current is not None:
            current.append(line)
    return {n: HYPHENATED.sub(r"\1\2", " ".join(lines)).split() for n, lines in found.items()}


def main() -> None:
    if len(sys.argv) != len(USAGE.split()) - 1:
        sys.exit(USAGE)
    left, right = articles(sys.argv[1]), articles(sys.argv[2])
    for number in map(int, sys.argv[3].split(",")):
        a, b = left.get(number, []), right.get(number, [])
        matcher = difflib.SequenceMatcher(None, a, b, autojunk=False)
        changes = [op for op in matcher.get_opcodes() if op[0] != "equal"]
        print(f"## Art. {number}: {len(a)}/{len(b)} words, {len(changes)} differences")
        for _, i1, i2, j1, j2 in changes:
            print(f"   {' '.join(a[i1:i2])!r} <> {' '.join(b[j1:j2])!r}")


if __name__ == "__main__":
    main()
