"""Checks on a schema-valid answer: real citations, an article for the right, no invented ones."""

import re

from app.corpus import Chunk
from app.privacy.redact import redact
from app.rag.schema import MAX_OPTIONS, RIGHT, UNCLEAR, TriageResult

ARTICLE_MENTION = re.compile(
    r"\bArt(?:ículo)?s?\.?\s*(?:N[º°o]\.?\s*)?(\d+(?:\s*(?:,|y|e|o|u|al|a)\s*\d+)*)", re.IGNORECASE
)
NUMBER = re.compile(r"\d+")
FREE_TEXT = ("explanation", "suggested_request", "out_of_scope_hint")


def _articles(text: str) -> set[int]:
    return {int(n) for mention in ARTICLE_MENTION.findall(text) for n in NUMBER.findall(mention)}


def validate(
    result: TriageResult, retrieved: dict[str, Chunk], articles: dict[str, Chunk]
) -> TriageResult | None:
    """The answer with personal data redacted, unclear if its right has no article, else None;
    only an unclear answer keeps rights to pick from, each once and up to MAX_OPTIONS."""
    cited = [*result.grounds, *result.related]
    if any(c not in retrieved for c in cited):
        return None
    if result.kind == RIGHT and result.right_id not in articles:
        result = result.model_copy(
            update={"kind": UNCLEAR, "right_id": None, "suggested_request": None}
        )
    backing = [retrieved[c] for c in cited]
    if result.right_id in articles:
        backing.append(articles[result.right_id])
    allowed = {n for c in backing if c.article for n in _articles(c.article)}
    texts = [text for field in FREE_TEXT if (text := getattr(result, field))]
    if any(_articles(text) - allowed for text in texts):
        return None
    redacted = {field: redact(text) for field in FREE_TEXT if (text := getattr(result, field))}
    options = list(dict.fromkeys(result.options))[:MAX_OPTIONS] if result.kind == UNCLEAR else []
    return result.model_copy(update=redacted | {"options": options})
