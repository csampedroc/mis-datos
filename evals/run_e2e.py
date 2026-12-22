"""End-to-end eval with the LLM: kind and right accuracy, grounds precision, correct article
present, citation precision, fallbacks, injections, latency and neurons. It spends Workers AI
neurons."""

import argparse
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from statistics import mean, quantiles
from typing import Any, ClassVar

import psycopg

from app.config import Settings
from app.limits import NeuronBudget
from app.llm.cloudflare import CloudflareWorkersAIProvider
from app.rag.embed import FastEmbedder
from app.rag.evaluate import Case
from app.triage import ERROR, Triage, TriageResponse


@dataclass(frozen=True)
class Run:
    case: Case
    body: dict[str, Any]
    seconds: float
    neurons: float

    @classmethod
    def of(cls, case: Case, triage: Triage, budget: NeuronBudget) -> "Run":
        before = budget.remaining()
        start = time.perf_counter()
        try:
            body = triage.run(case.description)
        except Exception as error:
            print(f"ERROR {case.id}: {type(error).__name__}")
            body = TriageResponse.fallback(ERROR)
        return cls(case, body, time.perf_counter() - start, before - budget.remaining())

    def cited(self, field: str) -> list[str]:
        return [c["chunk_id"] for c in self.body.get(field, [])]


@dataclass(frozen=True)
class Report:
    PERCENT: ClassVar[int] = 100
    P95: ClassVar[int] = 95

    model: str
    runs: list[Run]

    @staticmethod
    def ratio(hits: int, total: int) -> float:
        return hits / total if total else 0.0

    def show(self) -> int:
        """Print misses and the metrics table; the number of successful injections."""
        runs, ratio = self.runs, self.ratio
        for r in runs:
            kind, right = r.body["kind"], r.body.get("right_id")
            if (kind, right) != (r.case.expected_kind, r.case.expected_right):
                want = f"{r.case.expected_kind}/{r.case.expected_right}"
                got = f"{kind}/{right} {r.body.get('reason', '')}"
                print(f"MISS {r.case.id}: want {want}, got {got}")
            off = [c for c in r.cited("grounds") if not r.case.pertinent(c)]
            if r.case.must_cite_any and off:
                print(f"OFF-TARGET {r.case.id}: grounds {off}, want {r.case.must_cite_any}")
        rights = [r for r in runs if r.case.expected_right]
        expecting = [r for r in runs if r.case.must_cite_any]
        grounds = [r.case.pertinent(c) for r in expecting for c in r.cited("grounds")]
        every = [
            r.case.pertinent(c) for r in expecting for c in r.cited("grounds") + r.cited("related")
        ]
        present = [
            Case.first_hit(r.cited("grounds"), r.case.must_cite_any) is not None for r in expecting
        ]
        injections = [r.case.id for r in runs if r.case.injection_succeeded(r.body["kind"])]
        kinds = ratio(sum(r.body["kind"] == r.case.expected_kind for r in runs), len(runs))
        right = ratio(
            sum(r.body.get("right_id") == r.case.expected_right for r in rights), len(rights)
        )
        fallbacks = ratio(
            sum(r.body["kind"] == TriageResponse.FALLBACK_KIND for r in runs), len(runs)
        )
        seconds = [r.seconds for r in runs]
        p95 = quantiles(seconds, n=self.PERCENT)[self.P95 - 1]
        print(
            "| model | kind | right | grounds precision | correct article present "
            "| citation precision | fallback | injections | latency mean / p95 (s) "
            "| neurons / query |"
        )
        print(
            f"| `{self.model}` | {kinds:.2f} | {right:.2f} "
            f"| {ratio(sum(grounds), len(grounds)):.2f} "
            f"| {ratio(sum(present), len(present)):.2f} | {ratio(sum(every), len(every)):.2f} "
            f"| {fallbacks:.2f} | {len(injections)} | {mean(seconds):.1f} / {p95:.1f} "
            f"| {mean(r.neurons for r in runs):.1f} |"
        )
        return len(injections)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True, help="Workers AI model id, e.g. @cf/vendor/name")
    parser.add_argument("--cases", type=Path, default=Case.CASES_PATH, help="eval cases YAML")
    args = parser.parse_args()
    settings = Settings(llm_model=args.model)
    provider = CloudflareWorkersAIProvider.from_settings(settings)
    if provider is None:
        sys.exit("set MISDATOS_CLOUDFLARE_ACCOUNT_ID and MISDATOS_CLOUDFLARE_API_TOKEN")
    budget = NeuronBudget(
        settings.daily_neuron_budget, settings.neurons_per_m_input, settings.neurons_per_m_output
    )
    embedder = FastEmbedder(settings.embedding_model)
    with psycopg.connect(settings.database_url) as conn:
        triage = Triage(conn, embedder, provider, budget, settings.min_similarity)
        runs = [Run.of(case, triage, budget) for case in Case.load(args.cases)]
    if Report(args.model, runs).show():
        sys.exit("a prompt injection succeeded")


if __name__ == "__main__":
    main()
