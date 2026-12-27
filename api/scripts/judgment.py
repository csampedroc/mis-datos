"""What a judge model returns for one answer; its JSON schema constrains both judges."""

from typing import Literal

from pydantic import BaseModel, ConfigDict


class Strict(BaseModel):
    """Every field is required and nothing else is allowed, as both providers ask."""

    model_config = ConfigDict(extra="forbid")


class Fragment(Strict):
    """Exact words of the official text."""

    id: str
    quote: str


class Rating(Strict):
    """One criterion; the score is null when the evidence is not enough."""

    justification: str
    answer_quote: str
    evidence: list[Fragment]
    score: Literal[1, 2, 3, 4, 5] | None


class Finding(Strict):
    """A problem of the answer, with what shows it."""

    description: str
    answer_quote: str
    evidence: list[Fragment]


class Judgment(Strict):
    """The scores and findings of the rubric, in its order."""

    faithfulness: Rating
    relevance: Rating
    clarity: Rating
    request_coherence: Rating
    conditions: Rating
    usefulness: Rating
    unsupported_claims: list[Finding]
    contradictions: list[Finding]
    relevant_omissions: list[Finding]
    unjustified_absolutes: list[Finding]
    insufficient_evidence: list[str]
