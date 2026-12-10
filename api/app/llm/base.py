"""The one operation every language model provider offers."""

from dataclasses import dataclass
from typing import Any, Protocol

from pydantic import BaseModel


@dataclass(frozen=True)
class Usage:
    input_tokens: int
    output_tokens: int
    neurons: float | None = None

    def __add__(self, other: "Usage") -> "Usage":
        neurons = (
            None if self.neurons is None or other.neurons is None else self.neurons + other.neurons
        )
        return Usage(
            self.input_tokens + other.input_tokens,
            self.output_tokens + other.output_tokens,
            neurons,
        )

    @classmethod
    def zero(cls) -> "Usage":
        """The usage of a call that never reached the model."""
        return cls(input_tokens=0, output_tokens=0, neurons=0.0)


class MalformedReply(ValueError):
    """A reply that is not a JSON object, carrying what it still cost."""

    def __init__(self, usage: Usage) -> None:
        super().__init__("the model reply is not a JSON object")
        self.usage = usage


class AllowanceExhausted(Exception):
    """The provider refuses every call until its daily allowance resets."""


class LLMProvider(Protocol):
    def generate_structured(
        self, system: str, user: str, schema: type[BaseModel]
    ) -> tuple[dict[str, Any], Usage]: ...
