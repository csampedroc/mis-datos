"""Call the model for a TriageResult, retrying once when the reply breaks the schema."""

from pydantic import ValidationError

from app.llm.base import LLMProvider, Usage
from app.rag.schema import TriageResult

SCHEMA_ATTEMPTS = 2


def generate(provider: LLMProvider, system: str, user: str) -> tuple[TriageResult | None, Usage]:
    """A schema-valid TriageResult (None after the retry also fails) and the tokens spent."""
    spent = Usage(input_tokens=0, output_tokens=0)
    for _ in range(SCHEMA_ATTEMPTS):
        data, usage = provider.generate_structured(system, user, TriageResult)
        spent = Usage(
            spent.input_tokens + usage.input_tokens, spent.output_tokens + usage.output_tokens
        )
        try:
            return TriageResult.model_validate(data), spent
        except ValidationError:
            continue
    return None, spent
