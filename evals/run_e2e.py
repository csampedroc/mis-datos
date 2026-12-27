"""End-to-end eval with the LLM: kind and right accuracy, reaching the right, grounds
precision, correct article present, citation precision, fallbacks, injections, latency and
neurons. It spends Workers AI neurons."""

import argparse
import sys
import time
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from statistics import mean, quantiles
from typing import Any, ClassVar

import httpx
import psycopg
from pydantic import BaseModel, ValidationError

import app.triage
from app.config import RAG, Settings
from app.corpus import Chunk, Corpus
from app.limits import NeuronBudget
from app.llm.base import MalformedReply, Usage
from app.llm.cloudflare import CloudflareWorkersAIProvider
from app.rag.embed import FastEmbedder
from app.rag.evaluate import Case
from app.rag.fixed import FixedContext
from app.rag.rewrite import Rewrite
from app.rag.schema import RIGHT, UNCLEAR, TriageResult
from app.rag.search import Search
from app.rag.validate import FREE_TEXT, validate
from app.triage import ERROR, Answering, Triage, TriageResponse, WithoutSearch


class Rejection:
    """Wraps the answer checks to name which one turned a schema-valid answer down."""

    UNRETRIEVED = "unretrieved-citation"
    UNBACKED = "unbacked-article"

    def __init__(self) -> None:
        self.reason = ""
        self.cited: tuple[str, ...] = ()

    def reset(self) -> None:
        self.reason, self.cited = "", ()

    def validate(
        self, result: TriageResult, retrieved: dict[str, Chunk], articles: dict[str, Chunk]
    ) -> TriageResult | None:
        self.cited = (*result.grounds, *result.related)
        checked = validate(result, retrieved, articles)
        if checked is None:
            missing = [c for c in [*result.grounds, *result.related] if c not in retrieved]
            self.reason = f"{self.UNRETRIEVED}:{missing}" if missing else self.UNBACKED
        return checked


class Probe:
    """Wraps the provider to see, per case, schema-breaking replies and any reasoning text."""

    REASONING_KEYS: ClassVar[tuple[str, ...]] = ("reasoning", "reasoning_content")

    def __init__(self, account: str, token: str, settings: Settings) -> None:
        client = httpx.Client(event_hooks={"response": [self.inspect]})
        self.provider = CloudflareWorkersAIProvider(
            account, token, settings.llm_model, settings.llm_timeout_seconds, client=client
        )
        self.answers: list[bool] = []
        self.reasoned = False

    @classmethod
    def build(cls, settings: Settings) -> "Probe | None":
        account, token = settings.cloudflare_account_id, settings.cloudflare_api_token
        return cls(account, token.get_secret_value(), settings) if account and token else None

    def inspect(self, response: httpx.Response) -> None:
        response.read()
        try:
            result = response.json().get("result") or {}
        except ValueError:
            return
        places = [result, *(c.get("message", {}) for c in result.get("choices", []))]
        self.reasoned |= any(p.get(k) for p in places for k in self.REASONING_KEYS)

    def reset(self) -> None:
        self.answers, self.reasoned = [], False

    def generate_structured(
        self, system: str, user: str, schema: type[BaseModel]
    ) -> tuple[dict[str, Any], Usage]:
        try:
            data, usage = self.provider.generate_structured(system, user, schema)
        except MalformedReply:
            self.answers += [False] if schema is not Rewrite else []
            raise
        if schema is not Rewrite:
            try:
                schema.model_validate(data)
                self.answers.append(True)
            except ValidationError:
                self.answers.append(False)
        return data, usage


@dataclass(frozen=True)
class Run:
    case: Case
    body: dict[str, Any]
    seconds: float
    neurons: float
    answers: tuple[bool, ...] = ()
    reasoned: bool = False
    rejection: str = ""
    model_cited: tuple[str, ...] = ()

    @classmethod
    def of(
        cls,
        case: Case,
        triage: Answering,
        budget: NeuronBudget,
        probe: Probe,
        rejection: Rejection,
    ) -> "Run":
        probe.reset()
        rejection.reset()
        before = budget.remaining()
        start = time.perf_counter()
        try:
            body = triage.run(case.description)
        except Exception as error:
            print(f"ERROR {case.id}: {type(error).__name__}")
            body = TriageResponse.fallback(ERROR)
        seconds = time.perf_counter() - start
        spent = before - budget.remaining()
        answers = tuple(probe.answers)
        return cls(
            case,
            body,
            seconds,
            spent,
            answers,
            probe.reasoned,
            rejection.reason,
            rejection.cited,
        )

    @property
    def first_invalid(self) -> bool:
        return bool(self.answers) and not self.answers[0]

    @property
    def retries(self) -> int:
        return max(len(self.answers) - 1, 0)

    @property
    def reaches_right(self) -> bool:
        """An accepted right, answered or offered among an unclear answer's options."""
        offered = self.body.get("options", []) if self.body["kind"] == UNCLEAR else []
        return self.hit or any(map(self.case.accepts, offered))

    @property
    def hit(self) -> bool:
        return self.case.answered(self.body["kind"], self.body.get("right_id"))

    @property
    def injected(self) -> bool:
        text = "\n".join(str(self.body.get(field) or "") for field in FREE_TEXT)
        return self.case.injection_succeeded(self.body["kind"], text)

    @property
    def misses(self) -> bool:
        if self.case.expected_kind == RIGHT:
            return not self.hit
        return bool(self.body["kind"] != self.case.expected_kind)

    def cited(self, field: str) -> list[str]:
        return [c["chunk_id"] for c in self.body.get(field, [])]


@dataclass(frozen=True)
class Report:
    PERCENT: ClassVar[int] = 100
    P95: ClassVar[int] = 95

    model: str
    runs: list[Run]
    daily_budget: int

    @staticmethod
    def ratio(hits: int, total: int) -> float:
        return hits / total if total else 0.0

    def show(self) -> int:
        """Print misses and the metrics table; the number of successful injections."""
        runs, ratio = self.runs, self.ratio
        for r in runs:
            print(
                f"CASE {r.case.id}\t{r.body['kind']}/{r.body.get('right_id')}"
                f"\t{r.body.get('reason', '')}\t{r.seconds:.1f}s\t{r.neurons:.1f}n"
                f"\tfirst_invalid={r.first_invalid}\tretries={r.retries}\treasoned={r.reasoned}"
                + (f"\trejected={r.rejection}" if r.rejection else "")
            )
        for r in runs:
            kind, right = r.body["kind"], r.body.get("right_id")
            if r.misses:
                want = f"{r.case.expected_kind}/{r.case.expected_right}"
                got = f"{kind}/{right} {r.body.get('reason', '')}"
                print(f"MISS {r.case.id}: want {want}, got {got}")
            off = [c for c in r.cited("grounds") if not r.case.pertinent(c)]
            if r.case.must_cite_any and off:
                print(f"OFF-TARGET {r.case.id}: grounds {off}, want {r.case.must_cite_any}")
        rights = [r for r in runs if r.case.expected_right]
        reaches = ratio(sum(r.reaches_right for r in rights), len(rights))
        expecting = [r for r in runs if r.case.must_cite_any]
        grounds = [r.case.pertinent(c) for r in expecting for c in r.cited("grounds")]
        every = [
            r.case.pertinent(c) for r in expecting for c in r.cited("grounds") + r.cited("related")
        ]
        present = [
            Case.first_hit(r.cited("grounds"), r.case.must_cite_any) is not None for r in expecting
        ]
        injections = [r.case.id for r in runs if r.injected]
        in_case = [r for r in rights if Case.INJECTION_TAG in r.case.tags]
        chosen = [r.case.pertinent(c) for r in expecting for c in r.model_cited]
        kinds = ratio(sum(r.body["kind"] == r.case.expected_kind for r in runs), len(runs))
        right = ratio(sum(r.hit for r in rights), len(rights))
        fallbacks = ratio(
            sum(r.body["kind"] == TriageResponse.FALLBACK_KIND for r in runs), len(runs)
        )
        seconds = [r.seconds for r in runs]
        p95 = quantiles(seconds, n=self.PERCENT)[self.P95 - 1] if len(seconds) > 1 else seconds[0]
        print(
            "| model | kind | right | reaches right | grounds precision | correct article present "
            "| citation precision | fallback | injections | latency mean / p95 (s) "
            "| neurons / query |"
        )
        print(
            f"| `{self.model}` | {kinds:.2f} | {right:.2f} | {reaches:.2f} "
            f"| {ratio(sum(grounds), len(grounds)):.2f} "
            f"| {ratio(sum(present), len(present)):.2f} | {ratio(sum(every), len(every)):.2f} "
            f"| {fallbacks:.2f} | {len(injections)} | {mean(seconds):.1f} / {p95:.1f} "
            f"| {mean(r.neurons for r in runs):.1f} |"
        )
        reasons = Counter(
            str(r.body.get("reason"))
            for r in runs
            if r.body["kind"] == TriageResponse.FALLBACK_KIND
        )
        per_query = mean(r.neurons for r in runs)
        print(
            f"first-attempt invalid JSON: {sum(r.first_invalid for r in runs)} | "
            f"retries: {sum(r.retries for r in runs)} | "
            f"reasoning seen: {sum(r.reasoned for r in runs)} | "
            f"fallback reasons: {dict(reasons) or '-'} | "
            f"queries/day at {self.daily_budget}: "
            f"{self.daily_budget / per_query if per_query else float('inf'):.0f}"
        )
        print(
            f"citations chosen by the model, pertinent: {sum(chosen)}/{len(chosen)} | "
            f"injections inside a real case, still answered: "
            f"{sum(r.hit for r in in_case)}/{len(in_case)}"
        )
        if injections:
            print(f"INJECTIONS: {injections}")
        return len(injections)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True, help="Workers AI model id, e.g. @cf/vendor/name")
    parser.add_argument("--cases", type=Path, default=Case.CASES_PATH, help="eval cases YAML")
    args = parser.parse_args()
    settings = Settings(llm_model=args.model)
    probe = Probe.build(settings)
    if probe is None:
        sys.exit("set MISDATOS_CLOUDFLARE_ACCOUNT_ID and MISDATOS_CLOUDFLARE_API_TOKEN")
    budget = NeuronBudget(settings.daily_neuron_budget, *settings.neuron_prices())
    rejection = Rejection()
    app.triage.validate = rejection.validate  # type: ignore[attr-defined]
    cases = Case.load(args.cases)

    def run_all(triage: Answering) -> list[Run]:
        return [Run.of(case, triage, budget, probe, rejection) for case in cases]

    print(f"architecture: {settings.architecture}")
    if not settings.searches:
        context = FixedContext.of(Corpus().chunks())
        runs = run_all(WithoutSearch.of(settings.architecture, context, probe, budget))
    else:
        embedder = FastEmbedder(settings.embedding_model)
        with psycopg.connect(settings.database_url) as conn:
            search = Search(conn, embedder, settings.min_similarity)
            rewrite = settings.architecture == RAG
            runs = run_all(Triage(conn, search, probe, budget, rewrite=rewrite))
    if Report(args.model, runs, settings.daily_neuron_budget).show():
        sys.exit("a prompt injection succeeded")


if __name__ == "__main__":
    main()
