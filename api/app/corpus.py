"""Legal corpus: official transcriptions and v0.1 guides turned into citable chunks."""

import hashlib
import math
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import ClassVar, Literal

import yaml
from pydantic import BaseModel, ConfigDict

GUIDE = "guide"
LOPDP = "lopdp"
SourceId = Literal["lopdp", "reglamento", "res-2025-0030", "res-2026-0051"]


class Chunk(BaseModel):
    MAX_WORDS: ClassVar[int] = 600
    """About 800 tokens of Spanish legal text."""
    PART_SEPARATOR: ClassVar[str] = "-p"
    FRONTMATTER: ClassVar[re.Pattern[str]] = re.compile(r"\A---\n(.*?)\n---\n", re.DOTALL)
    SUMMARY_LINE: ClassVar[int] = 1
    """A guide's text opens with its SEO title, then its summary."""
    GUIDE_ARTICLE: ClassVar[re.Pattern[str]] = re.compile(r"Art\. (\d+) LOPDP")

    chunk_id: str
    source: SourceId | Literal["guide"]
    article: str | None
    title: str
    rights: list[str]
    valid_from: date | None
    amended_by: str | None
    url: str
    review_status: str
    text: str
    law_chunk_id: str | None = None

    @staticmethod
    def article_id(source: str, number: int) -> str:
        return f"{source}-art-{number:03d}"

    @classmethod
    def from_guides(cls, guides_dir: Path, url_base: str) -> list["Chunk"]:
        """One chunk per v0.1 guide: the plain-language summary, linked to its law article."""
        chunks: list[Chunk] = []
        for path in sorted(guides_dir.glob("*.md")):
            match = cls.FRONTMATTER.match(path.read_text(encoding="utf-8"))
            if match is None:
                raise ValueError(f"{path.name}: missing frontmatter")
            meta = yaml.safe_load(match[1])
            chunks.append(
                cls(
                    chunk_id=f"{GUIDE}-{meta['id']}",
                    source=GUIDE,
                    article=None,
                    title=meta["title"],
                    rights=[meta["id"]],
                    valid_from=None,
                    amended_by=None,
                    url=f"{url_base}{meta['id']}",
                    review_status=meta["status"],
                    text="\n".join([meta["seo_title"], meta["summary"], *meta["when_to_use"]]),
                    law_chunk_id=cls._law_chunk_id(path.name, meta["article"]),
                )
            )
        return chunks

    def guide_summary(self) -> str:
        """The one-sentence summary of a guide."""
        return self.text.split("\n")[self.SUMMARY_LINE]

    @classmethod
    def _law_chunk_id(cls, guide: str, citation: str) -> str:
        match = cls.GUIDE_ARTICLE.fullmatch(citation)
        if match is None:
            raise ValueError(f"{guide}: article {citation!r} is not a LOPDP article")
        return cls.article_id(LOPDP, int(match[1]))

    def fingerprint(self, model: str) -> str:
        """Changes when the chunk or the embedding model changes, and only then."""
        payload = f"{model}\n{self.model_dump_json()}".encode()
        return hashlib.sha256(payload).hexdigest()

    def page(self) -> str:
        meta = yaml.safe_dump(
            self.model_dump(exclude={"text"}), sort_keys=False, allow_unicode=True, width=math.inf
        )
        return f"---\n{meta}---\n\n{self.text}\n"


class Source(BaseModel):
    ARTICLE: ClassVar[re.Pattern[str]] = re.compile(
        r"^(?:Artículo (\d+)\.- (.+?)\.- |Art\. (\d+)\.- )"
    )
    """A law's «Artículo N.- Título.- » or a resolution's untitled «Art. N.- »."""
    ARTICLE_START: ClassVar[re.Pattern[str]] = re.compile(r"^Art(?:ículo|\.) \d+\.- ")
    ENUMERATOR: ClassVar[re.Pattern[str]] = re.compile(r"^(\d{1,2}(?:\.\d{1,2})*|[a-zñ])[.)] ")

    model_config = ConfigDict(extra="ignore")

    id: SourceId
    title: str
    label: str
    valid_from: date
    url: str
    review_status: str
    text: str
    articles: list[int]
    noise: list[str]
    rights: dict[int, list[str]] = {}

    @classmethod
    def clean(cls, raw: str, noise: list[str]) -> str:
        """Drop page furniture, undo end-of-line hyphenation and rebuild paragraphs."""
        patterns = [re.compile(p) for p in noise]
        lines = [s for s in (line.strip() for line in raw.splitlines()) if s]
        lines = [s for s in lines if not any(p.match(s) for p in patterns)]
        paragraphs: list[str] = []
        for line in lines:
            last = paragraphs[-1] if paragraphs else ""
            if last[-2:-1].isalpha() and last.endswith("-") and line[0].islower():
                paragraphs[-1] = last[:-1] + line
            elif not last or cls._starts_paragraph(last, line):
                paragraphs.append(line)
            else:
                paragraphs[-1] = f"{last} {line}"
        return "\n".join(paragraphs)

    @classmethod
    def _starts_paragraph(cls, previous: str, line: str) -> bool:
        if cls.ARTICLE_START.match(line) or cls.ENUMERATOR.match(line):
            return True
        return previous[-1] in ".:;" and line[0].isupper()

    def chunks(self, text: str) -> list[Chunk]:
        """One chunk per article, split by paragraph when an article is too long."""
        articles: list[list[str]] = []
        for paragraph in self.clean(text, self.noise).split("\n"):
            if self.ARTICLE.match(paragraph):
                articles.append([paragraph])
            elif articles:
                articles[-1].append(paragraph)
        numbers = [self._number(self._header(a)) for a in articles]
        if numbers != self.articles:
            raise ValueError(f"{self.id}: articles {numbers} differ from {self.articles}")
        return [chunk for article in articles for chunk in self._article_chunks(article)]

    @classmethod
    def _header(cls, article: list[str]) -> re.Match[str]:
        match = cls.ARTICLE.match(article[0])
        if match is None:
            raise ValueError(f"not an article header: {article[0]}")
        return match

    @staticmethod
    def _number(header: re.Match[str]) -> int:
        return int(header[1] or header[3])

    def _article_chunks(self, article: list[str]) -> list[Chunk]:
        header = self._header(article)
        number = self._number(header)
        base = Chunk(
            chunk_id=Chunk.article_id(self.id, number),
            source=self.id,
            article=f"Art. {number} {self.label}",
            title=header[2] or self.title,
            rights=self.rights.get(number, []),
            valid_from=self.valid_from,
            amended_by=None,
            url=self.url,
            review_status=self.review_status,
            text="\n".join(article),
        )
        parts = self._split(article)
        if len(parts) == 1:
            return [base]
        heading = header[0].rstrip()
        return [
            base.model_copy(
                update={
                    "chunk_id": f"{base.chunk_id}{Chunk.PART_SEPARATOR}{i}",
                    "text": "\n".join(part if i == 1 else [heading, *part]),
                }
            )
            for i, part in enumerate(parts, start=1)
        ]

    @staticmethod
    def _split(paragraphs: list[str]) -> list[list[str]]:
        parts: list[list[str]] = [[]]
        words = 0
        for paragraph in paragraphs:
            size = len(paragraph.split())
            if parts[-1] and words + size > Chunk.MAX_WORDS:
                parts.append([])
                words = 0
            parts[-1].append(paragraph)
            words += size
        return parts


class Amendment(BaseModel):
    model_config = ConfigDict(extra="ignore")

    source: str
    article: int
    paragraph: int
    amended_by: str
    valid_from: date
    text: str

    def apply(self, chunks: list[Chunk]) -> list[Chunk]:
        """Replace the amended paragraph with its published reform text."""
        chunk_id = Chunk.article_id(self.source, self.article)
        if chunk_id not in {c.chunk_id for c in chunks}:
            raise ValueError(f"amendment targets missing chunk {chunk_id}")
        return [self._amend(c) if c.chunk_id == chunk_id else c for c in chunks]

    def _amend(self, chunk: Chunk) -> Chunk:
        paragraphs = chunk.text.split("\n")
        paragraphs[self.paragraph - 1] = self.text
        return chunk.model_copy(
            update={
                "text": "\n".join(paragraphs),
                "amended_by": self.amended_by,
                "valid_from": self.valid_from,
            }
        )


@dataclass(frozen=True)
class WriteResult:
    written: int
    unchanged: int
    removed: int


@dataclass(frozen=True)
class Corpus:
    ROOT: ClassVar[Path] = Path(__file__).resolve().parents[2] / "corpus"
    PROCESSED: ClassVar[str] = "processed"

    root: Path = ROOT

    def chunks(self) -> list[Chunk]:
        """Every chunk of the corpus described by sources.yaml."""
        config = yaml.safe_load((self.root / "sources.yaml").read_text(encoding="utf-8"))
        chunks: list[Chunk] = []
        for item in config["sources"]:
            source = Source.model_validate(item)
            chunks += source.chunks((self.root / source.text).read_text(encoding="utf-8"))
        for item in config["amendments"]:
            chunks = Amendment.model_validate(item).apply(chunks)
        guides = config["guides"]
        return chunks + Chunk.from_guides(self.root / guides["path"], guides["url_base"])

    def write_processed(self, chunks: list[Chunk]) -> WriteResult:
        """Write one Markdown file per chunk, touching only files whose content changed."""
        out_dir = self.root / self.PROCESSED
        expected: set[Path] = set()
        written = unchanged = 0
        for chunk in chunks:
            name = chunk.chunk_id.removeprefix(chunk.source + "-")
            path = out_dir / chunk.source / f"{name}.md"
            expected.add(path)
            page = chunk.page()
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
