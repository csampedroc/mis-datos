"""Checks on a schema-valid answer: real citations, law behind the right, no invented articles."""

import re

from app.corpus import GUIDE, Chunk
from app.privacy.redact import redact
from app.rag.schema import RIGHT, UNCLEAR, TriageResult

ARTICLE_MENTION = re.compile(
    r"\bArt(?:ículo)?s?\.?\s*(?:N[º°o]\.?\s*)?(\d+(?:\s*(?:,|y|e|o|u|al|a)\s*\d+)*)", re.IGNORECASE
)
NUMBER = re.compile(r"\d+")
FREE_TEXT = ("explanation", "suggested_request", "clarifying_question", "out_of_scope_hint")


def _backed_by_law(right_id: str | None, cited: list[Chunk]) -> bool:
    return any(c.source != GUIDE and right_id in c.rights for c in cited)


def _articles(text: str) -> set[int]:
    return {int(n) for mention in ARTICLE_MENTION.findall(text) for n in NUMBER.findall(mention)}


def validate(result: TriageResult, retrieved: dict[str, Chunk]) -> TriageResult | None:
    """The answer with personal data redacted, unclear if no law backs its right, else None."""
    if any(c not in retrieved for c in result.citations):
        return None
    result = result.model_copy(update={"citations": list(dict.fromkeys(result.citations))})
    cited = [retrieved[c] for c in result.citations]
    if result.kind == RIGHT and not _backed_by_law(result.right_id, cited):
        result = result.model_copy(
            update={"kind": UNCLEAR, "right_id": None, "suggested_request": None}
        )
    allowed = {n for c in cited if c.article for n in _articles(c.article)}
    texts = [text for field in FREE_TEXT if (text := getattr(result, field))]
    if any(_articles(text) - allowed for text in texts):
        return None
    return result.model_copy(
        update={field: redact(text) for field in FREE_TEXT if (text := getattr(result, field))}
    )
