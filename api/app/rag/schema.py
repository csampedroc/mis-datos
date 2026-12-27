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
MIN_OPTIONS = 2
MAX_OPTIONS = 3


class Named(BaseModel):
    kind: Kind
    right_id: RightId | None = None

    @model_validator(mode="after")
    def _right_is_named(self) -> Self:
        if self.kind == RIGHT and self.right_id is None:
            raise ValueError("a right needs its right_id")
        return self


class Classification(Named):
    """All the classifier asks of the model; code writes the rest of the answer."""

    options: list[RightId] = []


class TriageResult(Named):
    explanation: str = Field(max_length=MAX_EXPLANATION)
    grounds: list[str]
    related: list[str]
    suggested_request: str | None = Field(default=None, max_length=MAX_REQUEST)
    options: list[RightId] = []
    out_of_scope_hint: str | None = Field(default=None, max_length=MAX_EXPLANATION)
