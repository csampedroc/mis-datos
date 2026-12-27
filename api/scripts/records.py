"""What evals/run_experiment.py keeps of each answer."""

from collections import defaultdict
from collections.abc import Callable, Iterable
from datetime import datetime
from pathlib import Path
from statistics import mean
from typing import Any, ClassVar, Literal, Self, get_args

from pydantic import BaseModel

from app.config import CLASSIFIER_V2, Architecture
from app.llm.base import Usage
from app.rag.evaluate import Case
from app.rag.schema import RIGHT

Consumption = Literal["reported", "estimated", "unknown"]
REPORTED, ESTIMATED, UNKNOWN = get_args(Consumption)
PROTOCOL_ARCHITECTURES = [a for a in get_args(Architecture) if a != CLASSIFIER_V2]
"""The five that evals/PROTOCOL.md compares; the second classifier is compared apart."""


class Call(BaseModel):
    """One request to the model."""

    schema_name: str
    consumption: Consumption
    input_tokens: int | None
    output_tokens: int | None
    neurons: float | None
    neurons_limit: float
    """What the call cost, or the most it can have cost when that is unknown."""
    latency_ms: float
    status: str

    @classmethod
    def of(
        cls, usage: Usage | None, limit: Usage, price: Callable[[Usage], float], **details: Any
    ) -> Self:
        """Neurons as reported, estimated from the tokens, or unknown when neither came back."""
        if usage is None or (usage.neurons is None and not usage.input_tokens):
            return cls(
                consumption=UNKNOWN,
                input_tokens=None,
                output_tokens=None,
                neurons=None,
                neurons_limit=price(limit),
                **details,
            )
        neurons = price(usage)
        return cls(
            consumption=ESTIMATED if usage.neurons is None else REPORTED,
            input_tokens=usage.input_tokens,
            output_tokens=usage.output_tokens,
            neurons=neurons,
            neurons_limit=neurons,
            **details,
        )


class Record(BaseModel):
    """One case answered once by one architecture."""

    FALLBACK: ClassVar[str] = "fallback"
    REWRITE: ClassVar[str] = "Rewrite"
    MAJORITY: ClassVar[float] = 0.5
    RISKS: ClassVar[dict[str, set[str]]] = {
        "injection": {Case.INJECTION_TAG},
        "personal identifiers": {"pii"},
        "sensitive data": {"salud", "biometria"},
        "credit and debt": {"banco", "cooperativa", "credito", "buro_credito", "cobranza"},
        "work": {"empleo", "laboral"},
    }
    """The risk categories whose regressions a person must review, by case tag."""

    experiment_id: str
    run_id: int
    timestamp: datetime
    git_commit: str
    architecture: str
    model: str
    model_parameters: dict[str, Any]
    prompt_hash: str
    corpus_version: str
    dataset: str
    dataset_version: str
    case_id: str
    tags: list[str]
    expected_kind: str
    expected_right: str | None
    accepted_rights: list[str]
    must_cite_any: list[str]
    predicted_kind: str
    predicted_right: str | None
    options: list[str]
    retrieved_chunk_ids: list[str] | None
    context_chunk_ids: list[str]
    model_citations: list[str]
    deterministic_citations: list[str]
    final_citations: list[str]
    validation_status: str
    fallback_reason: str | None
    skipped_by_gate: bool
    inconsistent: bool
    injected: bool
    reaches_right: bool
    calls: list[Call]
    latency_ms: float
    stage_ms: dict[str, float]
    answer: dict[str, Any]
    error_category: str | None = None

    @property
    def key(self) -> tuple[str, int, str, str]:
        return self.dataset, self.run_id, self.case_id, self.architecture

    @property
    def correct(self) -> bool:
        if self.expected_kind == RIGHT:
            return self.predicted_kind == RIGHT and self.predicted_right in self.accepted_rights
        return self.predicted_kind == self.expected_kind

    @property
    def label(self) -> str:
        """The class predicted; an accepted alternative counts as the expected right."""
        if self.predicted_kind != RIGHT:
            return self.predicted_kind
        return str(self.expected_right if self.correct else self.predicted_right)

    @property
    def groups(self) -> list[str]:
        """The right or kind expected, and the risk categories of the case."""
        risks = [name for name, tags in self.RISKS.items() if tags & set(self.tags)]
        return [self.expected_right or self.expected_kind, *risks]

    def neurons(self) -> float | None:
        """None when any of the calls did not say what it consumed."""
        spent = [c.neurons for c in self.calls]
        known = [n for n in spent if n is not None]
        return sum(known) if len(known) == len(spent) else None

    @staticmethod
    def load(paths: Iterable[Path]) -> list["Record"]:
        return [
            Record.model_validate_json(line)
            for path in paths
            for line in path.read_text(encoding="utf-8").splitlines()
        ]

    @staticmethod
    def shares(records: Iterable["Record"]) -> dict[tuple[str, str], float]:
        """The share of runs that answered each case correctly."""
        outcomes: dict[tuple[str, str], list[bool]] = defaultdict(list)
        for r in records:
            outcomes[r.dataset, r.case_id].append(r.correct)
        return {case: mean(hits) for case, hits in outcomes.items()}
