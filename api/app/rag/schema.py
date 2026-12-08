"""The structured answer the model must return."""

from typing import Literal, Self, get_args

from pydantic import BaseModel, Field, model_validator

Kind = Literal["right", "out_of_scope", "unclear"]
RightId = Literal[
    "acceso", "rectificacion", "eliminacion", "oposicion", "portabilidad", "suspension"
]
RIGHT, OUT_OF_SCOPE, UNCLEAR = get_args(Kind)
RIGHT_IDS = get_args(RightId)
MAX_EXPLANATION = 700
MAX_REQUEST = 400


class TriageResult(BaseModel):
    kind: Kind
    right_id: RightId | None = None
    explanation: str = Field(max_length=MAX_EXPLANATION)
    citations: list[str]
    suggested_request: str | None = Field(default=None, max_length=MAX_REQUEST)
    clarifying_question: str | None = Field(default=None, max_length=MAX_EXPLANATION)
    out_of_scope_hint: str | None = Field(default=None, max_length=MAX_EXPLANATION)

    @model_validator(mode="after")
    def _right_is_named_and_cited(self) -> Self:
        if self.kind == RIGHT and (self.right_id is None or not self.citations):
            raise ValueError("a right needs its right_id and at least one citation")
        return self
