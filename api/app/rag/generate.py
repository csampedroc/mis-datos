"""Call the model for a TriageResult, retrying once when the reply breaks the schema."""

from pydantic import ValidationError

from app.llm.base import LLMProvider
from app.rag.schema import TriageResult

SCHEMA_ATTEMPTS = 2


def generate(provider: LLMProvider, system: str, user: str) -> TriageResult | None:
    """A schema-valid TriageResult, or None after the retry also fails."""
    for _ in range(SCHEMA_ATTEMPTS):
        data, _usage = provider.generate_structured(system, user, TriageResult)
        try:
            return TriageResult.model_validate(data)
        except ValidationError:
            continue
    return None
