"""Call the model for a TriageResult, retrying once when the reply breaks the schema."""

from app.llm.base import LLMProvider, MalformedReply, Usage
from app.rag.schema import TriageResult

SCHEMA_ATTEMPTS = 2


def generate(provider: LLMProvider, system: str, user: str) -> tuple[TriageResult | None, Usage]:
    """A schema-valid TriageResult (None after the retry also fails) and the tokens spent."""
    spent = Usage(input_tokens=0, output_tokens=0, neurons=0.0)
    for _ in range(SCHEMA_ATTEMPTS):
        try:
            data, usage = provider.generate_structured(system, user, TriageResult)
        except MalformedReply as error:
            spent += error.usage
            continue
        spent += usage
        try:
            return TriageResult.model_validate(data), spent
        except ValueError:
            continue
    return None, spent
