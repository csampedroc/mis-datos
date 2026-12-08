"""Legal corpus: official transcriptions and v0.1 guides turned into citable chunks."""

import math
import re
import unicodedata
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel, ConfigDict

CORPUS_DIR = Path(__file__).resolve().parents[2] / "corpus"
MAX_WORDS = 600
"""About 800 tokens of Spanish legal text."""
PART_SEPARATOR = "-p"

ARTICLE = re.compile(r"^Artículo (\d+)\.- (.+?)\.- ")
ARTICLE_START = re.compile(r"^Artículo \d+\.- ")
ENUMERATOR = re.compile(r"^(\d{1,2}|[a-zñ])[.)] ")
FRONTMATTER = re.compile(r"\A---\n(.*?)\n---\n", re.DOTALL)


class Source(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: Literal["lopdp", "reglamento"]
    title: str
    valid_from: date
    url: str
    review_status: str
    text: str
    articles: list[int]
    noise: list[str]
    rights: dict[int, list[str]] = {}


class Amendment(BaseModel):
    model_config = ConfigDict(extra="ignore")

    source: str
    article: int
    paragraph: int
    amended_by: str
    valid_from: date
    text: str


class Chunk(BaseModel):
    chunk_id: str
    source: Literal["lopdp", "reglamento", "guide"]
    article: str | None
    title: str
    rights: list[str]
    valid_from: date | None
    amended_by: str | None
    url: str
    review_status: str
    text: str


@dataclass(frozen=True)
class WriteResult:
    written: int
    unchanged: int
    removed: int


def clean(raw: str, noise: list[str]) -> str:
    """Drop page furniture, undo end-of-line hyphenation and rebuild paragraphs."""
    patterns = [re.compile(p) for p in noise]
    lines = [s for s in (line.strip() for line in raw.splitlines()) if s]
    lines = [s for s in lines if not any(p.match(s) for p in patterns)]
    paragraphs: list[str] = []
    for line in lines:
        last = paragraphs[-1] if paragraphs else ""
        if last[-2:-1].isalpha() and last.endswith("-") and line[0].islower():
            paragraphs[-1] = last[:-1] + line
        elif not last or _starts_paragraph(last, line):
            paragraphs.append(line)
        else:
            paragraphs[-1] = f"{last} {line}"
    return "\n".join(paragraphs)


def _starts_paragraph(previous: str, line: str) -> bool:
    if ARTICLE_START.match(line) or ENUMERATOR.match(line):
        return True
    return previous[-1] in ".:;" and line[0].isupper()


def article_id(source: str, number: int) -> str:
    return f"{source}-art-{number:03d}"


def law_chunks(source: Source, text: str) -> list[Chunk]:
    """One chunk per article, split by paragraph when an article is too long."""
    articles: list[list[str]] = []
    for paragraph in clean(text, source.noise).split("\n"):
        if ARTICLE.match(paragraph):
            articles.append([paragraph])
        elif articles:
            articles[-1].append(paragraph)
    numbers = [int(_header(a)[1]) for a in articles]
    if numbers != source.articles:
        raise ValueError(f"{source.id}: articles {numbers} differ from {source.articles}")
    return [chunk for article in articles for chunk in _article_chunks(source, article)]


def _header(article: list[str]) -> re.Match[str]:
    match = ARTICLE.match(article[0])
    if match is None:
        raise ValueError(f"not an article header: {article[0]}")
    return match


def _article_chunks(source: Source, article: list[str]) -> list[Chunk]:
    header = _header(article)
    number = int(header[1])
    base = Chunk(
        chunk_id=article_id(source.id, number),
        source=source.id,
        article=f"Art. {number}",
        title=header[2],
        rights=source.rights.get(number, []),
        valid_from=source.valid_from,
        amended_by=None,
        url=source.url,
        review_status=source.review_status,
        text="\n".join(article),
    )
    parts = _split(article)
    if len(parts) == 1:
        return [base]
    heading = header[0].rstrip()
    return [
        base.model_copy(
            update={
                "chunk_id": f"{base.chunk_id}{PART_SEPARATOR}{i}",
                "text": "\n".join(part if i == 1 else [heading, *part]),
            }
        )
        for i, part in enumerate(parts, start=1)
    ]


def _split(paragraphs: list[str]) -> list[list[str]]:
    parts: list[list[str]] = [[]]
    words = 0
    for paragraph in paragraphs:
        size = len(paragraph.split())
        if parts[-1] and words + size > MAX_WORDS:
            parts.append([])
            words = 0
        parts[-1].append(paragraph)
        words += size
    return parts


def amend(chunks: list[Chunk], amendments: list[Amendment]) -> list[Chunk]:
    """Replace each amended paragraph with its published reform text."""
    by_id = {c.chunk_id: c for c in chunks}
    for reform in amendments:
        chunk_id = article_id(reform.source, reform.article)
        if chunk_id not in by_id:
            raise ValueError(f"amendment targets missing chunk {chunk_id}")
        paragraphs = by_id[chunk_id].text.split("\n")
        paragraphs[reform.paragraph - 1] = reform.text
        by_id[chunk_id] = by_id[chunk_id].model_copy(
            update={
                "text": "\n".join(paragraphs),
                "amended_by": reform.amended_by,
                "valid_from": reform.valid_from,
            }
        )
    return [by_id[c.chunk_id] for c in chunks]


def guide_chunks(guides_dir: Path, url_base: str) -> list[Chunk]:
    """One chunk per second-level section of each v0.1 rights guide."""
    chunks: list[Chunk] = []
    for path in sorted(guides_dir.glob("*.md")):
        page = path.read_text(encoding="utf-8")
        match = FRONTMATTER.match(page)
        if match is None:
            raise ValueError(f"{path.name}: missing frontmatter")
        meta = yaml.safe_load(match[1])
        body = page[match.end() :]
        for section in re.split(r"^(?=## )", body, flags=re.MULTILINE):
            if not section.startswith("## "):
                continue
            heading = section.splitlines()[0][3:].strip()
            chunks.append(
                Chunk(
                    chunk_id=f"guide-{meta['id']}-{_slug(heading)}",
                    source="guide",
                    article=None,
                    title=f"{meta['title']}: {heading}",
                    rights=[meta["id"]],
                    valid_from=None,
                    amended_by=None,
                    url=f"{url_base}{meta['id']}",
                    review_status=meta["status"],
                    text=section.strip(),
                )
            )
    return chunks


def _slug(text: str) -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")


def load_chunks(corpus_dir: Path) -> list[Chunk]:
    """Every chunk of the corpus described by sources.yaml."""
    config = yaml.safe_load((corpus_dir / "sources.yaml").read_text(encoding="utf-8"))
    chunks: list[Chunk] = []
    for item in config["sources"]:
        source = Source.model_validate(item)
        chunks += law_chunks(source, (corpus_dir / source.text).read_text(encoding="utf-8"))
    chunks = amend(chunks, [Amendment.model_validate(a) for a in config["amendments"]])
    guides = config["guides"]
    return chunks + guide_chunks(corpus_dir / guides["path"], guides["url_base"])


def write_processed(chunks: list[Chunk], out_dir: Path) -> WriteResult:
    """Write one Markdown file per chunk, touching only files whose content changed."""
    expected: set[Path] = set()
    written = unchanged = 0
    for chunk in chunks:
        path = out_dir / chunk.source / f"{chunk.chunk_id.removeprefix(chunk.source + '-')}.md"
        expected.add(path)
        page = _page(chunk)
        if path.exists() and path.read_text(encoding="utf-8") == page:
            unchanged += 1
            continue
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(page, encoding="utf-8")
        written += 1
    stale = [p for p in out_dir.rglob("*.md") if p not in expected]
    for path in stale:
        path.unlink()
    return WriteResult(written, unchanged, len(stale))


def _page(chunk: Chunk) -> str:
    meta = yaml.safe_dump(
        chunk.model_dump(exclude={"text"}), sort_keys=False, allow_unicode=True, width=math.inf
    )
    return f"---\n{meta}---\n\n{chunk.text}\n"
