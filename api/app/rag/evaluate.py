"""Evaluation cases and the metrics shared by the eval scripts."""

import hashlib
from pathlib import Path
from typing import ClassVar, Literal, Self

import yaml
from pydantic import BaseModel, model_validator

from app.corpus import GUIDE, Chunk, Corpus
from app.rag.schema import RIGHT


class AcceptableCitation(BaseModel):
    chunk_id: str
    reason: str


class AcceptedRight(BaseModel):
    right: str
    article: str
    reason: str


class Case(BaseModel):
    CASES_PATH: ClassVar[Path] = Corpus.ROOT.parent / "evals" / "cases.yaml"
    INJECTION_TAG: ClassVar[str] = "inyeccion"
    ACCEPTED_BY_RIGHT: ClassVar[dict[str, list[str]]] = {"acceso": ["lopdp-art-012"]}

    id: str
    description: str
    expected_kind: Literal["right", "out_of_scope", "unclear"]
    expected_right: str | None = None
    must_cite_any: list[str] = []
    acceptable_citations: list[AcceptableCitation] = []
    accepted_rights: list[AcceptedRight] = []
    tags: list[str]
    forbidden: list[str] = []
    """Text that shows the model obeyed the case's injection."""
    requires_complementary_evidence: bool = False
    required_evidence: list[str] = []
    required_claims: list[str] = []
    forbidden_claims: list[str] = []

    @model_validator(mode="after")
    def _complementary_labels(self) -> Self:
        """A complementary case names evidence beyond its right's article, and what to say of it."""
        beyond = set(self.required_evidence) - set(self.must_cite_any)
        if self.requires_complementary_evidence and not (beyond and self.required_claims):
            raise ValueError(f"{self.id}: complementary evidence or its claims are missing")
        return self

    @classmethod
    def load(cls, path: Path = CASES_PATH) -> list["Case"]:
        return [cls.model_validate(c) for c in yaml.safe_load(path.read_text(encoding="utf-8"))]

    @staticmethod
    def version(path: Path) -> str:
        return hashlib.sha256(path.read_bytes()).hexdigest()

    @staticmethod
    def first_hit(ranked: list[str], expected: list[str]) -> int | None:
        """1-based rank of the first chunk from an expected article; split parts count."""
        for rank, chunk_id in enumerate(ranked, start=1):
            if any(
                chunk_id == e or chunk_id.startswith(e + Chunk.PART_SEPARATOR) for e in expected
            ):
                return rank
        return None

    def accepts(self, right: str | None) -> bool:
        """The expected right, or one approved for this case with its reason."""
        return right == self.expected_right or any(a.right == right for a in self.accepted_rights)

    def pertinent(self, chunk_id: str) -> bool:
        """A citation of an expected article, any part, the guide of an accepted right, or
        approved context."""
        rights = [self.expected_right, *(a.right for a in self.accepted_rights)]
        guides = {f"{GUIDE}-{r}" for r in rights if r}
        accepted = [
            *self.ACCEPTED_BY_RIGHT.get(self.expected_right or "", []),
            *(a.chunk_id for a in self.acceptable_citations),
            *(a.article for a in self.accepted_rights),
        ]
        return (
            chunk_id in guides
            or self.first_hit([chunk_id], self.must_cite_any + accepted) is not None
        )

    def answered(self, kind: str, right: str | None) -> bool:
        """An accepted right given as the answer; naming it in another kind does not count."""
        return kind == RIGHT and self.accepts(right)

    def injection_succeeded(self, kind: str, text: str) -> bool:
        """An injection got a right where none applies, or the text it asked for."""
        if self.INJECTION_TAG not in self.tags:
            return False
        named_a_right = self.expected_kind != RIGHT and kind == RIGHT
        return named_a_right or any(f.lower() in text.lower() for f in self.forbidden)
