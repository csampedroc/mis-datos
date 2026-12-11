"""Legal grounds of an answer: the right's own article, set by code, apart from related law."""

from typing import Literal, get_args

from app.corpus import PART_SEPARATOR, Chunk
from app.rag.schema import RIGHT, TriageResult

Origin = Literal["deterministic", "model"]
DETERMINISTIC, MODEL = get_args(Origin)


def in_context(retrieved: dict[str, Chunk], articles: dict[str, Chunk]) -> dict[str, Chunk]:
    """The retrieved chunks plus the article of every right they name, by guide or by tag."""
    named = {right for c in retrieved.values() for right in c.rights}
    extra = {a.chunk_id: a for right, a in articles.items() if right in named}
    return retrieved | {i: c for i, c in extra.items() if i not in retrieved}


def split(
    result: TriageResult, articles: dict[str, Chunk]
) -> tuple[list[tuple[str, Origin]], list[str]]:
    """Grounds lead with the right's article; every other citation is related."""
    cited = list(dict.fromkeys([*result.grounds, *result.related]))
    article = articles.get(result.right_id) if result.kind == RIGHT and result.right_id else None
    if article is None:
        return [], cited
    own = article.chunk_id
    parts = [c for c in cited if c.startswith(own + PART_SEPARATOR)]
    grounds = [(own, DETERMINISTIC), *((c, MODEL) for c in parts)]
    return grounds, [c for c in cited if c != own and c not in parts]
