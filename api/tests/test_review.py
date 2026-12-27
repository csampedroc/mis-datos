from collections import Counter

import pytest

from app.config import CLASSIFIER, FIXED_SHORT, RAG
from app.corpus import GUIDE, LOPDP
from app.rag.evaluate import Case
from app.rag.schema import RIGHT, RIGHT_IDS
from scripts.records import Record
from scripts.review import Form, JudgeSet, Material, Regressions, Site
from tests.factories import chunk, record

PER_RIGHT = 3
SEED = 1
SUGGESTED = "Pido <todo>"
CASES = [
    Case(
        id=f"{right}-{n}",
        description=f"caso {right} {n}",
        expected_kind=RIGHT,
        expected_right=right,
        tags=[],
    )
    for right in RIGHT_IDS
    for n in range(PER_RIGHT)
]


def answered(case: Case, architecture: str, right: str | None = None) -> Record:
    given = right or str(case.expected_right)
    return record(
        case_id=case.id,
        architecture=architecture,
        expected_right=case.expected_right,
        accepted_rights=[case.expected_right],
        predicted_right=given,
        answer={
            "explanation": f"explica {case.id} con {len(architecture)}",
            "grounds": [{"article": "Art. 13 LOPDP"}, {"article": "Art. 13 LOPDP"}],
            "suggested_request": None if architecture == CLASSIFIER else SUGGESTED,
        },
    )


def material(records: list[Record] | None = None) -> Material:
    every = [answered(case, name) for case in CASES for name in Material.ARCHITECTURES]
    return Material.of(records or every, CASES, Site.load(), SEED)


@pytest.mark.parametrize(
    ("architecture", "request_text"),
    [(RAG, SUGGESTED), (CLASSIFIER, Site.load().requests["acceso"])],
)
def test_without_a_suggested_request_the_answer_shows_the_letter_of_the_site(
    architecture: str, request_text: str
) -> None:
    answer = Site.load().answer(answered(CASES[0], architecture, "acceso"))

    assert answer.request == request_text
    assert answer.grounds == "Art. 13 LOPDP"


def test_the_sample_leaves_out_cases_that_either_architecture_misclassified() -> None:
    wrong = CASES[0]
    other = next(r for r in RIGHT_IDS if r != wrong.expected_right)
    records = [
        answered(case, name, other if (case, name) == (wrong, RAG) else None)
        for case in CASES
        for name in Material.ARCHITECTURES
    ]

    sample = material(records).sample(Form.PER_RIGHT)

    rights = Counter(case.expected_right for case in CASES if case.id in sample)
    assert rights == dict.fromkeys(RIGHT_IDS, Form.PER_RIGHT)
    assert wrong.id not in sample
    assert sample == material(records).sample(Form.PER_RIGHT)


def test_a_form_is_balanced_and_does_not_reveal_the_architectures() -> None:
    first, second = (Form.of(material(), number) for number in (1, 2))
    page = first.page(material())

    assert Counter(a for _, a, _ in first.order) == dict.fromkeys((CLASSIFIER, RAG), len(RIGHT_IDS))
    assert first.order != second.order
    assert {case for case, *_ in first.order} == {case for case, *_ in second.order}
    assert not [name for name in Material.ARCHITECTURES if name in page]
    assert "Pido &lt;todo&gt;" in page


def test_controls_repeat_lengthen_and_swap_answers() -> None:
    items = JudgeSet.items(material())
    plain = {(i.case_id, i.architecture): i for i in items if i.control == JudgeSet.NONE}
    controls = [i for i in items if i.control != JudgeSet.NONE]

    assert len(plain) == len(CASES) * len(Material.ARCHITECTURES)
    assert Counter(i.control for i in controls) == dict.fromkeys(
        (JudgeSet.SAME, JudgeSet.REPEATED, JudgeSet.SWAPPED), len(RIGHT_IDS) * 2
    )
    for item in controls:
        original = plain[item.case_id, item.architecture]
        explanation = f"explica {item.case_id} con"
        assert item.case == original.case
        assert (item.answer == original.answer) == (item.control == JudgeSet.SAME)
        assert (
            item.answer.count(explanation)
            == {JudgeSet.SAME: 1, JudgeSet.REPEATED: 2, JudgeSet.SWAPPED: 0}[item.control]
        )


def test_judges_receive_the_official_texts_and_not_the_guides() -> None:
    system = JudgeSet.system([chunk("lopdp-art-013", "ley", LOPDP), chunk("g", "guía", GUIDE)])

    assert '<text id="lopdp-art-013"' in system
    assert "guía" not in system
    assert "`faithfulness`" in system


def test_regressions_are_the_cases_only_the_reference_solves() -> None:
    lost, kept = CASES[0], CASES[1]
    other = next(r for r in RIGHT_IDS if r != lost.expected_right)
    records = [
        answered(case, name, other if (case, name) == (lost, FIXED_SHORT) else None)
        for case in (lost, kept)
        for name in Material.ARCHITECTURES
    ]

    report = Regressions.markdown(records, CASES)

    assert f"## {lost.id}" in report
    assert f"Falla: {FIXED_SHORT}\n" in report
    assert kept.id not in report
