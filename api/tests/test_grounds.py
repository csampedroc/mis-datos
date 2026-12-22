from typing import Any

import pytest

from app.corpus import GUIDE
from app.rag.grounds import DETERMINISTIC, MODEL, in_context, split
from app.rag.schema import RIGHT, UNCLEAR, TriageResult
from tests.factories import chunk

ARTICLE = chunk("lopdp-art-016", "Derecho de oposición.", rights=["oposicion"])
ARTICLE_PART = chunk("lopdp-art-016-p2", "Segunda parte.", rights=["oposicion"])
EXCEPTIONS = chunk("lopdp-art-018", "Excepciones.", rights=["oposicion", "eliminacion"])
CONTEXT = chunk("lopdp-art-012", "Derecho a la información.")
OTHER_ARTICLE = chunk("lopdp-art-015", "Derecho de eliminación.", rights=["eliminacion"])
GUIDE_CHUNK = chunk("guide-oposicion", "Guía.", GUIDE, law=ARTICLE.chunk_id, rights=["oposicion"])
ARTICLES = {"oposicion": ARTICLE, "eliminacion": OTHER_ARTICLE}


def answer(kind: str, grounds: list[str], related: list[str]) -> TriageResult:
    right = "oposicion" if kind == RIGHT else None
    return TriageResult(
        kind=kind, right_id=right, explanation=".", grounds=grounds, related=related
    )


@pytest.mark.parametrize(
    ("kind", "grounds", "related", "expected_grounds", "expected_related"),
    [
        (
            RIGHT,
            [EXCEPTIONS.chunk_id],
            [],
            [(ARTICLE.chunk_id, DETERMINISTIC)],
            [EXCEPTIONS.chunk_id],
        ),
        (
            RIGHT,
            [ARTICLE.chunk_id],
            [CONTEXT.chunk_id],
            [(ARTICLE.chunk_id, DETERMINISTIC)],
            [CONTEXT.chunk_id],
        ),
        (
            RIGHT,
            [ARTICLE_PART.chunk_id],
            [],
            [(ARTICLE.chunk_id, DETERMINISTIC), (ARTICLE_PART.chunk_id, MODEL)],
            [],
        ),
        (UNCLEAR, [ARTICLE.chunk_id], [CONTEXT.chunk_id], [], [ARTICLE.chunk_id, CONTEXT.chunk_id]),
    ],
    ids=["exceptions-are-related", "own-article-once", "own-article-part", "no-right-no-grounds"],
)
def test_grounds_lead_with_the_rights_article_and_other_citations_are_related(
    kind: str,
    grounds: list[str],
    related: list[str],
    expected_grounds: list[tuple[str, str]],
    expected_related: list[str],
) -> None:
    assert split(answer(kind, grounds, related), ARTICLES) == (expected_grounds, expected_related)


@pytest.mark.parametrize(
    ("retrieved", "expected"),
    [
        ([GUIDE_CHUNK], [ARTICLE.chunk_id]),
        ([EXCEPTIONS], [ARTICLE.chunk_id, OTHER_ARTICLE.chunk_id]),
        ([CONTEXT], []),
    ],
    ids=["by-guide", "by-tag", "no-right"],
)
def test_context_adds_the_article_of_each_right_already_retrieved(
    retrieved: list[Any], expected: list[str]
) -> None:
    found = {c.chunk_id: c for c in retrieved}

    assert list(in_context(found, ARTICLES)) == [c.chunk_id for c in retrieved] + expected
