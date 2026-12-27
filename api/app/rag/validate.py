"""Checks on a schema-valid answer: real citations, an article for the right, no invented ones."""

from app.corpus import Chunk
from app.privacy.redact import redact
from app.rag.mentions import Mentions
from app.rag.schema import MAX_OPTIONS, OUT_OF_SCOPE, RIGHT, UNCLEAR, TriageResult

FREE_TEXT = ("explanation", "suggested_request", "out_of_scope_hint")


def _consistent(result: TriageResult) -> TriageResult:
    """Only the fields its kind allows; options come once each and up to MAX_OPTIONS."""
    options = list(dict.fromkeys(result.options))[:MAX_OPTIONS]
    return result.model_copy(
        update={
            "right_id": result.right_id if result.kind == RIGHT else None,
            "suggested_request": result.suggested_request if result.kind == RIGHT else None,
            "options": options if result.kind == UNCLEAR else [],
            "out_of_scope_hint": (
                result.out_of_scope_hint if result.kind == OUT_OF_SCOPE else None
            ),
        }
    )


def validate(
    result: TriageResult, retrieved: dict[str, Chunk], articles: dict[str, Chunk]
) -> TriageResult | None:
    """The consistent answer with personal data redacted, unclear if its right has no article;
    None when it cites or mentions what it was not given."""
    cited = [*result.grounds, *result.related]
    if any(c not in retrieved for c in cited):
        return None
    if result.kind == RIGHT and result.right_id not in articles:
        result = result.model_copy(update={"kind": UNCLEAR})
    backing = [retrieved[c] for c in cited]
    if result.right_id in articles:
        backing.append(articles[result.right_id])
    result = _consistent(result)
    texts = {field: text for field in FREE_TEXT if (text := getattr(result, field))}
    if not all(Mentions.backed(text, backing) for text in texts.values()):
        return None
    return result.model_copy(update={field: redact(text) for field, text in texts.items()})
