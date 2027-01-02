from typing import Any

from pydantic import BaseModel

from app.llm.base import Usage


class FakeProvider:
    """Replays scripted replies in order and records every prompt."""

    def __init__(self, *replies: dict[str, Any] | Exception, usage: Usage | None = None) -> None:
        self.replies = list(replies)
        self.usage = usage or Usage.zero()
        self.calls: list[tuple[str, str]] = []

    def generate_structured(
        self, system: str, user: str, schema: type[BaseModel]
    ) -> tuple[dict[str, Any], Usage]:
        self.calls.append((system, user))
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply, self.usage
