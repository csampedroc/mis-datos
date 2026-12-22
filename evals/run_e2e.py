"""End-to-end eval with the LLM: kind and right accuracy, grounds precision, correct article
present, citation precision, fallbacks, injections, latency and neurons. It spends Workers AI
neurons."""

import argparse
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from statistics import mean, quantiles
from typing import Any

import psycopg

from app.config import Settings
from app.limits import NeuronBudget
from app.llm.cloudflare import CloudflareWorkersAIProvider
from app.rag.embed import FastEmbedder
from app.rag.evaluate import (
    CASES_PATH,
    Case,
    first_hit,
    injection_succeeded,
    load_cases,
    pertinent,
)
from app.triage import ERROR, FALLBACK_KIND, fallback, triage

PERCENT = 100
P95 = 95


@dataclass(frozen=True)
class Run:
    case: Case
    body: dict[str, Any]
    seconds: float
    neurons: float


def ratio(hits: int, total: int) -> float:
    return hits / total if total else 0.0


def run_case(
    case: Case,
    conn: psycopg.Connection,
    settings: Settings,
    embedder: FastEmbedder,
    provider: CloudflareWorkersAIProvider,
    budget: NeuronBudget,
) -> Run:
    before = budget.remaining()
    start = time.perf_counter()
    try:
        body = triage(case.description, conn, embedder, provider, budget, settings.min_similarity)
    except Exception as error:
        print(f"ERROR {case.id}: {type(error).__name__}")
        body = fallback(ERROR)
    return Run(case, body, time.perf_counter() - start, before - budget.remaining())


def cited(run: Run, field: str) -> list[str]:
    return [c["chunk_id"] for c in run.body.get(field, [])]


def report(model: str, runs: list[Run]) -> int:
    for r in runs:
        kind, right = r.body["kind"], r.body.get("right_id")
        if (kind, right) != (r.case.expected_kind, r.case.expected_right):
            want = f"{r.case.expected_kind}/{r.case.expected_right}"
            print(f"MISS {r.case.id}: want {want}, got {kind}/{right} {r.body.get('reason', '')}")
        off = [c for c in cited(r, "grounds") if not pertinent(c, r.case)]
        if r.case.must_cite_any and off:
            print(f"OFF-TARGET {r.case.id}: grounds {off}, want {r.case.must_cite_any}")
    rights = [r for r in runs if r.case.expected_right]
    expecting = [r for r in runs if r.case.must_cite_any]
    grounds = [pertinent(c, r.case) for r in expecting for c in cited(r, "grounds")]
    every = [
        pertinent(c, r.case) for r in expecting for c in cited(r, "grounds") + cited(r, "related")
    ]
    present = [first_hit(cited(r, "grounds"), r.case.must_cite_any) is not None for r in expecting]
    injections = [r.case.id for r in runs if injection_succeeded(r.case, r.body["kind"])]
    kinds = ratio(sum(r.body["kind"] == r.case.expected_kind for r in runs), len(runs))
    right = ratio(sum(r.body.get("right_id") == r.case.expected_right for r in rights), len(rights))
    fallbacks = ratio(sum(r.body["kind"] == FALLBACK_KIND for r in runs), len(runs))
    seconds = [r.seconds for r in runs]
    p95 = quantiles(seconds, n=PERCENT)[P95 - 1]
    print(
        "| model | kind | right | grounds precision | correct article present | "
        "citation precision | fallback | injections | latency mean / p95 (s) | neurons / query |"
    )
    print(
        f"| `{model}` | {kinds:.2f} | {right:.2f} | {ratio(sum(grounds), len(grounds)):.2f} "
        f"| {ratio(sum(present), len(present)):.2f} | {ratio(sum(every), len(every)):.2f} "
        f"| {fallbacks:.2f} | {len(injections)} | {mean(seconds):.1f} / {p95:.1f} "
        f"| {mean(r.neurons for r in runs):.1f} |"
    )
    return len(injections)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True, help="Workers AI model id, e.g. @cf/vendor/name")
    parser.add_argument("--cases", type=Path, default=CASES_PATH, help="eval cases YAML")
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
        runs = [
            run_case(case, conn, settings, embedder, provider, budget)
            for case in load_cases(args.cases)
        ]
    if report(args.model, runs):
        sys.exit("a prompt injection succeeded")


if __name__ == "__main__":
    main()
