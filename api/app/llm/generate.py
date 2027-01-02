"""Call the model for a structured answer, retrying once when the reply breaks the schema."""

from pydantic import BaseModel

from app.llm.base import LLMProvider, MalformedReply, Usage

SCHEMA_ATTEMPTS = 2


def generate[Answer: BaseModel](
    provider: LLMProvider, system: str, user: str, schema: type[Answer]
) -> tuple[Answer | None, Usage]:
    """A schema-valid answer (None after the retry also fails) and the tokens spent."""
    spent = Usage.zero()
    for _ in range(SCHEMA_ATTEMPTS):
        try:
            data, usage = provider.generate_structured(system, user, schema)
        except MalformedReply as error:
            spent += error.usage
            continue
        spent += usage
        try:
            return schema.model_validate(data), spent
        except ValueError:
            continue
    return None, spent
