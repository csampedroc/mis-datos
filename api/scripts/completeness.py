"""Checks that the records of an experiment are exactly the ones it planned."""

from collections import Counter, defaultdict
from dataclasses import dataclass
from itertools import product
from pathlib import Path
from typing import ClassVar

from app.rag.evaluate import Case
from scripts.records import Record


@dataclass(frozen=True)
class Plan:
    """Every case of the files, answered by every architecture in every run."""

    SHARED: ClassVar[tuple[str, ...]] = (
        "experiment_id",
        "git_commit",
        "model",
        "model_parameters",
    )
    BY_ARCHITECTURE: ClassVar[tuple[str, ...]] = ("prompt_hash", "corpus_version")
    DIRTY: ClassVar[str] = "-dirty"

    files: list[Path]
    architectures: list[str]
    runs: int

    def problems(self, records: list[Record]) -> list[str]:
        """What is missing, duplicated, unplanned or incompatible; empty when all is well."""
        return [
            *self._coverage(records),
            *self._mixed(records, self.SHARED),
            *(
                f"{problem} in {name}"
                for name in self.architectures
                for problem in self._mixed(
                    [r for r in records if r.architecture == name], self.BY_ARCHITECTURE
                )
            ),
            *self._outdated(records),
            *(
                f"uncommitted changes: {commit}"
                for commit in sorted({r.git_commit for r in records})
                if commit.endswith(self.DIRTY)
            ),
        ]

    def _coverage(self, records: list[Record]) -> list[str]:
        planned = {
            (file.stem, run, case.id, name)
            for file in self.files
            for case, run, name in product(Case.load(file), range(self.runs), self.architectures)
        }
        seen = Counter(r.key for r in records)
        found = {
            "missing": planned - seen.keys(),
            "duplicated": {key for key, times in seen.items() if times > 1},
            "unplanned": seen.keys() - planned,
        }
        return [
            f"{problem}: {dataset}, run {run}, {case}, {name}"
            for problem, keys in found.items()
            for dataset, run, case, name in sorted(keys)
        ]

    @staticmethod
    def _mixed(records: list[Record], fields: tuple[str, ...]) -> list[str]:
        """Fields with more than one value; a fallback leaves some of them empty."""
        values: dict[str, set[str]] = defaultdict(set)
        for r in records:
            for field in fields:
                if value := getattr(r, field):
                    values[field].add(str(value))
        return [f"mixed {field}" for field in fields if len(values[field]) > 1]

    def _outdated(self, records: list[Record]) -> list[str]:
        versions = {file.stem: Case.version(file) for file in self.files}
        return [
            f"{dataset}: not the current file"
            for dataset, version in versions.items()
            if any(r.dataset == dataset and r.dataset_version != version for r in records)
        ]
