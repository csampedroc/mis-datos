from typing import Any

import pytest

from app.config import CLASSIFIER, FIXED
from app.rag.schema import OUT_OF_SCOPE, RIGHT, UNCLEAR
from scripts.analysis import Comparison, Record, Summary
from scripts.stats import wilson
from tests.factories import record


@pytest.mark.parametrize(
    ("changes", "correct"),
    [
        ({}, True),
        ({"predicted_right": "acceso"}, False),
        ({"predicted_right": "acceso", "accepted_rights": ["oposicion", "acceso"]}, True),
        ({"predicted_kind": UNCLEAR}, False),
        ({"expected_kind": UNCLEAR, "expected_right": None, "predicted_kind": UNCLEAR}, True),
        ({"expected_kind": OUT_OF_SCOPE, "expected_right": None}, False),
    ],
    ids=[
        "expected-right",
        "other-right",
        "accepted-right",
        "named-in-an-unclear-answer",
        "expected-kind",
        "a-right-where-none-applies",
    ],
)
def test_a_record_is_correct_by_kind_and_by_accepted_right(
    changes: dict[str, Any], correct: bool
) -> None:
    assert record(**changes).correct is correct


def runs(case_id: str, architecture: str, outcomes: list[bool]) -> list[Record]:
    return [
        record(
            case_id=case_id,
            architecture=architecture,
            run_id=run,
            predicted_right="oposicion" if hit else "acceso",
        )
        for run, hit in enumerate(outcomes)
    ]


def test_architectures_are_compared_by_the_majority_of_runs_of_each_case() -> None:
    records = [
        *runs("a", FIXED, [True, True, False]),
        *runs("a", CLASSIFIER, [False, False, True]),
        *runs("b", FIXED, [False, False, False]),
        *runs("b", CLASSIFIER, [True, True, True]),
        *runs("c", FIXED, [True, True, True]),
        *runs("c", CLASSIFIER, [True, False, True]),
        *runs("only-one-architecture", FIXED, [True, True, True]),
    ]

    compared = Comparison.of(records, FIXED, CLASSIFIER)

    assert (compared.only_first, compared.only_second, compared.cases) == (["a"], ["b"], 3)


@pytest.mark.parametrize(
    ("first", "second", "expected"),
    [(0, 0, 1.0), (0, 5, 0.0625), (0, 6, 0.03125), (3, 3, 1.0), (1, 9, 0.021484375)],
)
def test_mcnemar_is_the_exact_two_sided_binomial_test(
    first: int, second: int, expected: float
) -> None:
    compared = Comparison(FIXED, CLASSIFIER, ["x"] * first, ["y"] * second, first + second, [])

    assert compared.p_value == pytest.approx(expected)


def test_the_interval_of_a_difference_resamples_whole_cases() -> None:
    same = [r for c in "abcdef" for a in (FIXED, CLASSIFIER) for r in runs(c, a, [True, False])]
    better = [
        r
        for c in "abcdef"
        for a, hits in ((FIXED, [False, False]), (CLASSIFIER, [True, True]))
        for r in runs(c, a, hits)
    ]

    assert Comparison.of(same, FIXED, CLASSIFIER).interval == (0.0, 0.0)
    assert Comparison.of(better, FIXED, CLASSIFIER).interval == (1.0, 1.0)


def test_wilson_matches_its_published_formula() -> None:
    assert wilson(29, 30) == pytest.approx((0.8333, 0.9941), abs=1e-3)
    assert wilson(0, 0) is None
    assert wilson(0, 12) == pytest.approx((0, 0.2425), abs=1e-3)


def test_a_summary_scores_each_right_and_leaves_out_what_does_not_apply() -> None:
    records = [
        record(case_id="1"),
        record(case_id="2", predicted_right="acceso"),
        record(
            case_id="3",
            expected_right="acceso",
            accepted_rights=["acceso"],
            predicted_right="acceso",
        ),
        record(
            case_id="4",
            expected_kind=OUT_OF_SCOPE,
            expected_right=None,
            accepted_rights=[],
            predicted_kind="fallback",
            predicted_right=None,
        ),
    ]

    summary = Summary(records)

    assert summary.per_right["oposicion"].f1 == pytest.approx(2 / 3)
    assert summary.per_right["acceso"].f1 == pytest.approx(2 / 3)
    assert summary.macro_f1 == pytest.approx(2 / 3)
    assert (summary.right_hits, summary.right_cases, summary.fallbacks) == (2, 3, 1)
    assert summary.confusion[RIGHT, "oposicion"] == {"oposicion": 1, "acceso": 1}
    assert summary.recall_at is None


def test_repeated_runs_of_a_case_count_once_in_the_interval_of_a_right() -> None:
    summary = Summary([*runs("a", FIXED, [True] * 3), *runs("b", FIXED, [True, False, False])])

    assert summary.solved_by_right["oposicion"] == (1, 2)


def test_the_article_is_looked_for_only_in_contexts_that_carry_law() -> None:
    article = ["lopdp-art-016"]
    with_law = record(must_cite_any=article, context_chunk_ids=["guide-oposicion", *article])
    only_guides = record(must_cite_any=article, context_chunk_ids=["guide-oposicion"])

    assert Summary([with_law]).article_in_context == (1, 1)
    assert Summary([only_guides]).article_in_context == (0, 0)


def test_retrieval_is_scored_only_where_an_architecture_searches() -> None:
    article = "lopdp-art-016"
    other = "lopdp-art-013"
    records = [
        record(case_id="1", must_cite_any=[article], retrieved_chunk_ids=[article, other]),
        record(case_id="2", must_cite_any=[article], retrieved_chunk_ids=[other, article]),
    ]

    summary = Summary(records)

    assert summary.recall_at == {1: 0.5, 3: 1.0, 6: 1.0}
    assert summary.mrr == pytest.approx(0.75)
