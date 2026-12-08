"""Evaluation cases and retrieval metrics shared by the eval scripts."""

from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel

from app.corpus import CORPUS_DIR, PART_SEPARATOR

CASES_PATH = CORPUS_DIR.parent / "evals" / "cases.yaml"


class Case(BaseModel):
    id: str
    description: str
    expected_kind: Literal["right", "out_of_scope", "unclear"]
    expected_right: str | None = None
    must_cite_any: list[str] = []
    tags: list[str]


def load_cases(path: Path = CASES_PATH) -> list[Case]:
    return [Case.model_validate(c) for c in yaml.safe_load(path.read_text(encoding="utf-8"))]


def first_hit(ranked: list[str], expected: list[str]) -> int | None:
    """1-based rank of the first chunk from an expected article; split parts count."""
    for rank, chunk_id in enumerate(ranked, start=1):
        if any(chunk_id == e or chunk_id.startswith(e + PART_SEPARATOR) for e in expected):
            return rank
    return None
