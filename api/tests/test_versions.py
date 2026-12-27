from collections.abc import Callable
from pathlib import Path

import pytest

from app.config import CLASSIFIER, CLASSIFIER_V2
from app.rag.evaluate import Case
from app.rag.schema import OUT_OF_SCOPE, UNCLEAR
from scripts.records import Record
from scripts.versions import Change, Versions
from tests.factories import record

FIRST_RUNS, SECOND_RUNS = 3, 1
CASES = """
- {id: better, description: a, expected_kind: unclear, tags: []}
- {id: same, description: b, expected_kind: unclear, tags: []}
- {id: worse, description: c, expected_kind: out_of_scope, tags: [cobranza]}
"""


@pytest.fixture
def dataset(tmp_path: Path) -> Path:
    path = tmp_path / "cases.yaml"
    path.write_text(CASES, encoding="utf-8")
    return path


@pytest.fixture
def versions(dataset: Path) -> Versions:
    def answers(name: str, runs: int, commit: str, kinds: dict[str, str]) -> list[Record]:
        return [
            record(
                case_id=case.id,
                architecture=name,
                run_id=run,
                git_commit=commit,
                corpus_version="v1",
                dataset_version=Case.version(dataset),
                tags=case.tags,
                expected_kind=case.expected_kind,
                expected_right=None,
                predicted_kind=kinds[case.id],
                predicted_right=None,
            )
            for case in Case.load(dataset)
            for run in range(runs)
        ]

    before = {"better": OUT_OF_SCOPE, "same": UNCLEAR, "worse": OUT_OF_SCOPE}
    after = {"better": UNCLEAR, "same": UNCLEAR, "worse": UNCLEAR}
    return Versions(
        [dataset],
        answers(CLASSIFIER, FIRST_RUNS, "a" * 40, before),
        answers(CLASSIFIER_V2, SECOND_RUNS, "b" * 40, after),
        FIRST_RUNS,
        SECOND_RUNS,
    )


def test_every_case_that_changes_is_listed_with_its_answers(versions: Versions) -> None:
    assert versions.problems() == []
    assert versions.changes() == [
        Change("better", 0, 1, {OUT_OF_SCOPE: FIRST_RUNS}, {UNCLEAR: SECOND_RUNS}, [UNCLEAR]),
        Change(
            "worse",
            1,
            0,
            {OUT_OF_SCOPE: FIRST_RUNS},
            {UNCLEAR: SECOND_RUNS},
            [OUT_OF_SCOPE, "credit and debt"],
        ),
    ]


def test_unclear_where_another_answer_was_expected_is_false(versions: Versions) -> None:
    assert versions.false_unclear(versions.second) == (1, 1)
    assert versions.false_unclear(versions.first) == (0, FIRST_RUNS)


@pytest.mark.parametrize(
    ("alter", "problem"),
    [
        (lambda r: r[1:], "missing: cases, run 0, better, classifier-v2"),
        (
            lambda r: [x.model_copy(update={"corpus_version": "v2"}) for x in r],
            "the versions differ in corpus_version",
        ),
    ],
)
def test_versions_that_are_not_comparable_are_reported(
    versions: Versions, alter: Callable[[list[Record]], list[Record]], problem: str
) -> None:
    versions.second = alter(versions.second)

    assert problem in versions.problems()
