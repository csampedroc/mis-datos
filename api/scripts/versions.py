"""Compare the two versions of the classifier case by case; no network. Each version keeps its own
records and number of runs. It stops when they are not the ones planned or not comparable."""

import argparse
import sys
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import ClassVar

from app.config import CLASSIFIER, CLASSIFIER_V2
from app.rag.schema import UNCLEAR
from scripts.analysis import Comparison, Summary
from scripts.completeness import Plan
from scripts.records import Record
from scripts.stats import share


@dataclass(frozen=True)
class Change:
    """A case whose share of correct runs is not the same in both versions."""

    case_id: str
    before: float
    after: float
    answers_before: dict[str, int]
    answers_after: dict[str, int]
    groups: list[str]


@dataclass
class Versions:
    CONSTANT: ClassVar[tuple[str, ...]] = ("model", "model_parameters", "corpus_version")

    files: list[Path]
    first: list[Record]
    second: list[Record]
    first_runs: int
    second_runs: int

    @classmethod
    def load(
        cls, files: list[Path], first: Path, second: Path, first_runs: int, second_runs: int
    ) -> "Versions":
        datasets = {file.stem for file in files}

        def of(path: Path, name: str) -> list[Record]:
            records = Record.load([path])
            return [r for r in records if r.architecture == name and r.dataset in datasets]

        return cls(files, of(first, CLASSIFIER), of(second, CLASSIFIER_V2), first_runs, second_runs)

    def problems(self) -> list[str]:
        """What keeps each set from its plan, and what should be constant and is not."""
        return [
            *Plan(self.files, [CLASSIFIER], self.first_runs).problems(self.first),
            *Plan(self.files, [CLASSIFIER_V2], self.second_runs).problems(self.second),
            *(
                f"the versions differ in {field}"
                for field in self.CONSTANT
                if self._values(self.first, field) != self._values(self.second, field)
            ),
        ]

    def changes(self) -> list[Change]:
        """Every case that improves or worsens in any share of its runs."""
        before, after = Record.shares(self.first), Record.shares(self.second)
        return [
            Change(
                key[1],
                before[key],
                after[key],
                self._answers(self.first, key),
                self._answers(self.second, key),
                next(r.groups for r in self.second if (r.dataset, r.case_id) == key),
            )
            for key in sorted(before)
            if before[key] != after[key]
        ]

    @staticmethod
    def _values(records: list[Record], field: str) -> set[str]:
        return {str(value) for r in records if (value := getattr(r, field))}

    @staticmethod
    def _answers(records: list[Record], key: tuple[str, str]) -> dict[str, int]:
        return dict(Counter(r.label for r in records if (r.dataset, r.case_id) == key))

    @staticmethod
    def false_unclear(records: list[Record]) -> tuple[int, int]:
        others = [r for r in records if r.expected_kind != UNCLEAR]
        return sum(r.predicted_kind == UNCLEAR for r in others), len(others)

    def markdown(self) -> str:
        first, second = Summary(self.first).rows(), Summary(self.second).rows()
        lines = [f"| metric | {CLASSIFIER} | {CLASSIFIER_V2} |", "| --- | --- | --- |"]
        lines += [f"| {metric} | {first[metric]} | {second[metric]} |" for metric in first]
        unclear = [share(*self.false_unclear(r)) for r in (self.first, self.second)]
        lines.append(f"| false unclear | {' | '.join(unclear)} |")
        compared = Comparison.of([*self.first, *self.second], CLASSIFIER, CLASSIFIER_V2)
        lines += [
            "",
            f"Majority of runs, {compared.cases} cases: only {CLASSIFIER} "
            f"{compared.only_first or '-'}; only {CLASSIFIER_V2} {compared.only_second or '-'}",
            "",
            "| case | change | before | after | groups |",
            "| --- | --- | --- | --- | --- |",
        ]
        lines += [
            f"| {c.case_id} | {'better' if c.after > c.before else 'worse'} "
            f"| {c.before:.2f} {c.answers_before} | {c.after:.2f} {c.answers_after} "
            f"| {', '.join(c.groups)} |"
            for c in self.changes()
        ]
        return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--first", type=Path, required=True, help=f"JSONL with {CLASSIFIER}")
    parser.add_argument("--second", type=Path, required=True, help=f"JSONL with {CLASSIFIER_V2}")
    parser.add_argument("--first-runs", type=int, required=True)
    parser.add_argument("--second-runs", type=int, required=True)
    parser.add_argument("--cases", type=Path, nargs="+", required=True)
    args = parser.parse_args()
    versions = Versions.load(args.cases, args.first, args.second, args.first_runs, args.second_runs)
    if problems := versions.problems():
        sys.exit("\n".join(["the records cannot be compared:", *problems]))
    print(versions.markdown())


if __name__ == "__main__":
    main()
