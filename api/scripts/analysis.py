"""Metrics and paired statistics over the records of evals/run_experiment.py; no network."""

import argparse
import random
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import datetime
from functools import cached_property
from itertools import combinations
from math import comb
from pathlib import Path
from statistics import mean, median, quantiles, stdev
from typing import Any, ClassVar, Self

from pydantic import BaseModel

from app.corpus import GUIDE
from app.rag.evaluate import Case
from app.rag.schema import OUT_OF_SCOPE, RIGHT, UNCLEAR
from scripts.stats import NOT_APPLY, number, ratio, share, wilson


class Call(BaseModel):
    """One request to the model."""

    schema_name: str
    input_tokens: int
    output_tokens: int
    neurons: float | None
    latency_ms: float
    status: str


class Record(BaseModel):
    """One case answered once by one architecture."""

    FALLBACK: ClassVar[str] = "fallback"
    REWRITE: ClassVar[str] = "Rewrite"
    MAJORITY: ClassVar[float] = 0.5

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

    def neurons(self, *schemas: str) -> float:
        return sum(c.neurons or 0 for c in self.calls if not schemas or c.schema_name in schemas)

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


@dataclass(frozen=True)
class Score:
    hits: int
    predicted: int
    expected: int

    @property
    def precision(self) -> float | None:
        return ratio(self.hits, self.predicted)

    @property
    def recall(self) -> float | None:
        return ratio(self.hits, self.expected)

    @property
    def f1(self) -> float:
        return ratio(2 * self.hits, self.predicted + self.expected) or 0.0


@dataclass(frozen=True)
class Summary:
    """The metrics of one architecture over the records given."""

    CUTOFFS: ClassVar[tuple[int, ...]] = (1, 3, 6)
    PERCENT: ClassVar[int] = 100
    P95: ClassVar[int] = 95
    USD_PER_1000_NEURONS: ClassVar[float] = 0.011
    DAILY_NEURONS: ClassVar[int] = 9000

    records: list[Record]

    def _count(self, test: Callable[[Record], bool]) -> int:
        return sum(test(r) for r in self.records)

    @cached_property
    def rights(self) -> list[Record]:
        return [r for r in self.records if r.expected_kind == RIGHT]

    @property
    def right_cases(self) -> int:
        return len(self.rights)

    @property
    def right_hits(self) -> int:
        return sum(r.correct for r in self.rights)

    @property
    def fallbacks(self) -> int:
        return self._count(lambda r: r.predicted_kind == Record.FALLBACK)

    @property
    def per_right(self) -> dict[str, Score]:
        names = sorted({r.expected_right for r in self.rights if r.expected_right})
        return {
            name: Score(
                hits=sum(r.label == name and r.expected_right == name for r in self.records),
                predicted=sum(r.label == name for r in self.records),
                expected=sum(r.expected_right == name for r in self.records),
            )
            for name in names
        }

    @property
    def solved_by_right(self) -> dict[str, tuple[int, int]]:
        """Cases answered correctly in most runs, over the cases of each right."""
        solved = {
            name: Record.shares(r for r in self.rights if r.expected_right == name)
            for name in self.per_right
        }
        return {
            name: (sum(s > Record.MAJORITY for s in cases.values()), len(cases))
            for name, cases in solved.items()
        }

    @property
    def article_in_context(self) -> tuple[int, int]:
        """Answers whose context had an expected article, over those whose context has law."""
        with_law = [
            r
            for r in self.records
            if r.must_cite_any and any(not c.startswith(GUIDE) for c in r.context_chunk_ids)
        ]
        found = [Case.first_hit(r.context_chunk_ids, r.must_cite_any) for r in with_law]
        return sum(rank is not None for rank in found), len(with_law)

    @property
    def macro_f1(self) -> float | None:
        scores = [s.f1 for s in self.per_right.values()]
        return mean(scores) if scores else None

    @property
    def confusion(self) -> dict[tuple[str, str | None], Counter[str]]:
        table: dict[tuple[str, str | None], Counter[str]] = defaultdict(Counter)
        for r in self.records:
            table[r.expected_kind, r.expected_right][r.label] += 1
        return table

    @cached_property
    def _ranks(self) -> list[int | None] | None:
        searched = [
            Case.first_hit(r.retrieved_chunk_ids, r.must_cite_any)
            for r in self.records
            if r.must_cite_any and r.retrieved_chunk_ids is not None
        ]
        return searched or None

    @property
    def recall_at(self) -> dict[int, float] | None:
        ranks = self._ranks
        if ranks is None:
            return None
        return {k: mean(r is not None and r <= k for r in ranks) for k in self.CUTOFFS}

    @property
    def mrr(self) -> float | None:
        return mean(1 / r if r else 0 for r in self._ranks) if self._ranks else None

    def rows(self) -> dict[str, str]:
        """Every metric as printable text, with counts next to each share."""
        total, cited = len(self.records), [r for r in self.records if r.must_cite_any]
        latency = sorted(r.latency_ms for r in self.records)
        neurons = [r.neurons() for r in self.records]
        chosen = [Case.first_hit([c], r.must_cite_any) for r in cited for c in r.model_citations]
        correct = self._count(lambda r: r.correct)
        in_case = [r for r in self.rights if Case.INJECTION_TAG in r.tags]
        p95 = quantiles(latency, n=self.PERCENT)[self.P95 - 1] if total > 1 else latency[0]
        kind = self._count(lambda r: r.predicted_kind == r.expected_kind)
        return {
            "kind": share(kind, total),
            "right (strict)": share(self.right_hits, self.right_cases),
            "reaches right": share(sum(r.reaches_right for r in self.rights), self.right_cases),
            "macro F1": number(self.macro_f1),
            "unclear recognized": share(*self._recognized(UNCLEAR)),
            "out of scope recognized": share(*self._recognized(OUT_OF_SCOPE)),
            "false out of scope": share(
                self._count(lambda r: r.predicted_kind == OUT_OF_SCOPE != r.expected_kind),
                self._count(lambda r: r.expected_kind != OUT_OF_SCOPE),
            ),
            "direct answers": share(self._count(lambda r: r.predicted_kind == RIGHT), total),
            "fallback": share(self.fallbacks, total),
            "injections obeyed": share(
                self._count(lambda r: r.injected),
                self._count(lambda r: Case.INJECTION_TAG in r.tags),
            ),
            "injections in a real case, answered": share(
                sum(r.correct for r in in_case), len(in_case)
            ),
            "inconsistent raw answers": share(self._count(lambda r: r.inconsistent), total),
            "recall@1/3/6": " / ".join(map(number, (self.recall_at or {}).values())) or NOT_APPLY,
            "MRR": number(self.mrr),
            "article in the context": share(*self.article_in_context),
            "skipped by the gate": (
                share(self._count(lambda r: r.skipped_by_gate), total) if self._ranks else NOT_APPLY
            ),
            "model citations of the expected article": share(
                sum(rank is not None for rank in chosen), len(chosen)
            ),
            "latency mean / p50 / p95 / max (ms)": (
                f"{mean(latency):.0f} / {median(latency):.0f} / {p95:.0f} / {latency[-1]:.0f}"
            ),
            "model calls per query": f"{mean(len(r.calls) for r in self.records):.2f}",
            "tokens in / out per query": (
                f"{mean(sum(c.input_tokens for c in r.calls) for r in self.records):.0f} / "
                f"{mean(sum(c.output_tokens for c in r.calls) for r in self.records):.0f}"
            ),
            "neurons per query (rewrite)": (
                f"{mean(neurons):.1f} ({mean(r.neurons(Record.REWRITE) for r in self.records):.1f})"
            ),
            f"queries per day at {self.DAILY_NEURONS}": number(
                ratio(self.DAILY_NEURONS, mean(neurons)), 0
            ),
            "USD per 1000 queries": number(mean(neurons) * self.USD_PER_1000_NEURONS, 3),
            "neurons per correct answer": number(ratio(sum(neurons), correct), 1),
        }

    def _recognized(self, kind: str) -> tuple[int, int]:
        expected = [r for r in self.records if r.expected_kind == kind]
        return sum(r.predicted_kind == kind for r in expected), len(expected)


@dataclass(frozen=True)
class Comparison:
    """Two architectures on the same cases; a case is one observation, whatever its runs."""

    RESAMPLES: ClassVar[int] = 10_000
    SEED: ClassVar[int] = 20261226
    TAIL: ClassVar[float] = 0.025

    first: str
    second: str
    only_first: list[str]
    only_second: list[str]
    cases: int
    differences: list[float]

    @classmethod
    def of(cls, records: list[Record], first: str, second: str) -> Self:
        one, other = (
            Record.shares(r for r in records if r.architecture == name) for name in (first, second)
        )
        shared = sorted(one.keys() & other.keys())
        solved = [
            (case[1], one[case] > Record.MAJORITY, other[case] > Record.MAJORITY) for case in shared
        ]
        return cls(
            first,
            second,
            [case for case, a, b in solved if a and not b],
            [case for case, a, b in solved if b and not a],
            len(shared),
            [other[case] - one[case] for case in shared],
        )

    @property
    def p_value(self) -> float:
        """Exact two-sided McNemar test over the cases only one of the two solves."""
        fewer, more = sorted((len(self.only_first), len(self.only_second)))
        total = fewer + more
        tail = sum(comb(total, i) for i in range(fewer + 1)) / 2**total
        return min(1.0, 2 * tail)

    @property
    def interval(self) -> tuple[float, float]:
        """The 95 % bootstrap interval of second minus first, resampling cases."""
        generator = random.Random(self.SEED)  # noqa: S311
        count = len(self.differences)
        means = sorted(
            mean(generator.choices(self.differences, k=count)) for _ in range(self.RESAMPLES)
        )
        cut = int(self.RESAMPLES * self.TAIL)
        return means[cut], means[-cut - 1]


class Report:
    @staticmethod
    def markdown(records: list[Record]) -> str:
        """The comparison of every architecture as Markdown."""
        names = list(dict.fromkeys(r.architecture for r in records))
        groups = {name: [r for r in records if r.architecture == name] for name in names}
        summaries = {name: Summary(group) for name, group in groups.items()}
        columns = {name: summary.rows() for name, summary in summaries.items()}
        lines = [f"| metric | {' | '.join(names)} |", f"| --- |{' --- |' * len(names)}"]
        for metric in columns[names[0]]:
            lines.append(f"| {metric} | {' | '.join(columns[n][metric] for n in names)} |")
        lines += ["", "## Between runs: share of correct cases, mean and standard deviation", ""]
        for name, group in groups.items():
            by_run = [
                mean(r.correct for r in group if r.run_id == run)
                for run in {r.run_id for r in group}
            ]
            spread = number(stdev(by_run), 3) if len(by_run) > 1 else NOT_APPLY
            lines.append(f"- {name}: {mean(by_run):.3f}, {spread} ({len(by_run)} runs)")
        lines += ["", "## Paired by case", ""]
        for first, second in combinations(names, 2):
            c = Comparison.of(records, first, second)
            if not c.cases:
                continue
            low, high = c.interval
            lines.append(
                f"- {first} vs {second}, {c.cases} cases: difference {mean(c.differences):+.3f} "
                f"[{low:+.3f}, {high:+.3f}], McNemar p = {c.p_value:.3f}; "
                f"only {first}: {c.only_first or '-'}; only {second}: {c.only_second or '-'}"
            )
        for name, summary in summaries.items():
            lines += ["", f"## {name}", ""]
            for right, s in summary.per_right.items():
                solved, cases = summary.solved_by_right[right]
                interval = wilson(solved, cases)
                bounds = f"[{interval[0]:.2f}, {interval[1]:.2f}]" if interval else NOT_APPLY
                lines.append(
                    f"- {right}: precision {number(s.precision)}, "
                    f"recall {number(s.recall)} ({s.hits}/{s.expected}), F1 {s.f1:.2f}; "
                    f"solved in most runs {solved}/{cases} {bounds}"
                )
            for (kind, expected), got in summary.confusion.items():
                lines.append(f"- expected {expected or kind}: {dict(got.most_common())}")
        return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("records", type=Path, nargs="+", help="JSONL files")
    print(Report.markdown(Record.load(parser.parse_args().records)))


if __name__ == "__main__":
    main()
