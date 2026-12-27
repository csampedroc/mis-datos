from collections.abc import Callable
from pathlib import Path

import pytest

from app.config import CLASSIFIER, FIXED
from app.rag.evaluate import Case
from scripts.completeness import Plan
from scripts.records import Record
from tests.factories import record

RUNS = 2
CASES = """
- {id: one, description: a, expected_kind: unclear, tags: []}
- {id: two, description: b, expected_kind: unclear, tags: []}
"""


@pytest.fixture
def dataset(tmp_path: Path) -> Path:
    path = tmp_path / "cases.yaml"
    path.write_text(CASES, encoding="utf-8")
    return path


@pytest.fixture
def complete(dataset: Path) -> list[Record]:
    return [
        record(case_id=case, architecture=name, run_id=run, dataset_version=Case.version(dataset))
        for case in ("one", "two")
        for name in (FIXED, CLASSIFIER)
        for run in range(RUNS)
    ]


def changed(records: list[Record], **changes: object) -> list[Record]:
    return [records[0].model_copy(update=changes), *records[1:]]


@pytest.mark.parametrize(
    ("alter", "problem"),
    [
        (lambda r: r[1:], "missing: cases, run 0, one, fixed"),
        (lambda r: [r[0], *r], "duplicated: cases, run 0, one, fixed"),
        (lambda r: changed(r, case_id="three"), "unplanned: cases, run 0, three, fixed"),
        (lambda r: changed(r, git_commit="1" * 40), "mixed git_commit"),
        (lambda r: changed(r, model="other"), "mixed model"),
        (lambda r: changed(r, prompt_hash="other"), "mixed prompt_hash in fixed"),
        (lambda r: changed(r, corpus_version="other"), "mixed corpus_version in fixed"),
        (lambda r: changed(r, dataset_version="old"), "cases: not the current file"),
        (
            lambda r: [x.model_copy(update={"git_commit": "abc-dirty"}) for x in r],
            "uncommitted changes: abc-dirty",
        ),
    ],
)
def test_records_that_do_not_match_the_plan_are_reported(
    dataset: Path,
    complete: list[Record],
    alter: Callable[[list[Record]], list[Record]],
    problem: str,
) -> None:
    complete = [
        r.model_copy(update={"corpus_version": "v1", "prompt_hash": "v1"}) for r in complete
    ]
    plan = Plan([dataset], [FIXED, CLASSIFIER], RUNS)

    assert plan.problems(complete) == []
    assert problem in plan.problems(alter(complete))


def test_a_fallback_without_corpus_version_is_not_a_mixed_corpus(
    dataset: Path, complete: list[Record]
) -> None:
    records = [
        complete[0],
        *(r.model_copy(update={"corpus_version": "v1"}) for r in complete[1:]),
    ]

    assert Plan([dataset], [FIXED, CLASSIFIER], RUNS).problems(records) == []
