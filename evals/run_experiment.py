"""Compare the architectures case by case and append one JSON record per answer. Each case goes
through every architecture in turn, in rotating order. Reruns skip what is already recorded.
It spends Workers AI neurons and stops when the output file adds up to --max-neurons."""

import argparse
import hashlib
import re
import subprocess
import sys
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime
from functools import cached_property
from pathlib import Path
from typing import Any, ClassVar, get_args

import psycopg
from prometheus_client import REGISTRY
from pydantic import BaseModel, ValidationError
from run_e2e import Rejection

import app.triage
from app.config import RAG, Architecture, Settings
from app.corpus import Corpus
from app.limits import NeuronBudget
from app.llm.base import AllowanceExhausted, LLMProvider, MalformedReply, Usage
from app.llm.cloudflare import CloudflareWorkersAIProvider
from app.metrics import STAGES
from app.rag.embed import FastEmbedder
from app.rag.evaluate import Case
from app.rag.fixed import FixedContext
from app.rag.grounds import DETERMINISTIC
from app.rag.prompt import SYSTEM
from app.rag.retrieve import Hit, Retriever
from app.rag.rewrite import Rewrite
from app.rag.schema import OUT_OF_SCOPE, RIGHT, UNCLEAR
from app.rag.search import Search
from app.rag.validate import FREE_TEXT
from app.triage import ERROR, Answering, ClassifierTriage, Triage, TriageResponse, WithoutSearch
from scripts.records import PROTOCOL_ARCHITECTURES, Call, Record

MS_PER_SECOND = 1000


class RecordedProvider:
    """Passes every call to the model through, keeping its reply, cost and time."""

    FRAGMENT: ClassVar[re.Pattern[str]] = re.compile(r'<fragment id="([^"]+)"')
    MIN_CHARS_PER_TOKEN: ClassVar[int] = 2
    OK, NOT_JSON, BROKEN_SCHEMA = "ok", "not-json", "broken-schema"

    def __init__(self, provider: LLMProvider, budget: NeuronBudget) -> None:
        self._provider = provider
        self._budget = budget
        self.reset()

    def reset(self) -> None:
        self.calls: list[Call] = []
        self.context: list[str] = []
        self.raw: dict[str, Any] = {}

    def limit(self, request: str) -> Usage:
        """More than the request and the longest reply allowed can use."""
        return Usage(
            len(request) // self.MIN_CHARS_PER_TOKEN, CloudflareWorkersAIProvider.MAX_OUTPUT_TOKENS
        )

    def generate_structured(
        self, system: str, user: str, schema: type[BaseModel]
    ) -> tuple[dict[str, Any], Usage]:
        start = time.perf_counter()
        usage: Usage | None = None
        status = self.OK
        try:
            data, usage = self._provider.generate_structured(system, user, schema)
            try:
                schema.model_validate(data)
            except ValidationError:
                status = self.BROKEN_SCHEMA
            if schema is not Rewrite:
                self.raw = data
            return data, usage
        except MalformedReply as error:
            usage, status = error.usage, self.NOT_JSON
            raise
        except Exception as error:
            status = type(error).__name__
            raise
        finally:
            if schema is not Rewrite:
                self.context = self.FRAGMENT.findall(user)
            elapsed = (time.perf_counter() - start) * MS_PER_SECOND
            self.calls.append(
                Call.of(
                    usage,
                    self.limit(f"{system}{user}{schema.model_json_schema()}"),
                    self._budget.neurons,
                    schema_name=schema.__name__,
                    latency_ms=elapsed,
                    status=status,
                )
            )


class RecordedSearch(Search):
    """The production search, keeping the hits each case ended with."""

    def reset(self) -> None:
        self.hits: list[str] | None = None
        self.skipped = False

    def candidates(self, query: str) -> list[Hit]:
        found = super().candidates(query)
        self._keep(found[: Retriever.TOP_K])
        return found

    def relevant(self, hits: list[Hit]) -> bool:
        relevant = super().relevant(hits)
        self.skipped = not relevant
        return relevant

    def rewritten(
        self, provider: LLMProvider, query: str, candidates: list[Hit]
    ) -> tuple[list[Hit], Usage]:
        hits, usage = super().rewritten(provider, query, candidates)
        self._keep(hits)
        return hits, usage

    def _keep(self, hits: list[Hit]) -> None:
        self.hits = [h.chunk.chunk_id for h in hits]


@dataclass
class Experiment:
    """Everything the records of one execution share."""

    ACCEPTED: ClassVar[str] = "accepted"
    LATENCY_SUM: ClassVar[str] = "triage_latency_seconds_sum"

    experiment_id: str
    settings: Settings
    provider: RecordedProvider
    search: RecordedSearch | None
    pipelines: dict[str, Answering]
    rejection: Rejection = field(default_factory=Rejection)

    @cached_property
    def commit(self) -> str:
        """The commit that produced the records, marked when the tree had changes."""
        command = ["git", "describe", "--always", "--dirty", "--abbrev=40"]
        return subprocess.run(  # noqa: S603
            command, capture_output=True, text=True, check=True
        ).stdout.strip()

    @staticmethod
    def digest(text: str) -> str:
        return hashlib.sha256(text.encode()).hexdigest()

    @staticmethod
    def stage_seconds() -> dict[str, float]:
        return {
            s: REGISTRY.get_sample_value(Experiment.LATENCY_SUM, {"stage": s}) or 0.0
            for s in STAGES
        }

    @staticmethod
    def inconsistent(raw: dict[str, Any]) -> bool:
        """The model filled a field that its own kind does not allow, or repeated an option."""
        kind, options = raw.get("kind"), raw.get("options") or []
        return bool(
            (kind != RIGHT and (raw.get("right_id") or raw.get("suggested_request")))
            or (kind != UNCLEAR and options)
            or (kind != OUT_OF_SCOPE and raw.get("out_of_scope_hint"))
            or len(set(options)) != len(options)
        )

    def answer(self, case: Case, architecture: str) -> tuple[dict[str, Any], str, float]:
        """The response body, how validation or the call ended, and the milliseconds spent."""
        self.provider.reset()
        self.rejection.reset()
        if self.search:
            self.search.reset()
        start, status = time.perf_counter(), self.ACCEPTED
        try:
            body = self.pipelines[architecture].run(case.description)
        except Exception as error:
            body, status = TriageResponse.fallback(ERROR), type(error).__name__
        if AllowanceExhausted.__name__ in {c.status for c in self.provider.calls}:
            sys.exit("the provider's daily allowance is spent; rerun to resume")
        elapsed = (time.perf_counter() - start) * MS_PER_SECOND
        if status == self.ACCEPTED and body["kind"] == Record.FALLBACK:
            status = self.rejection.reason or RecordedProvider.BROKEN_SCHEMA
        return body, status, elapsed

    def record(self, case: Case, architecture: str, run: int, dataset: Path) -> Record:
        before = self.stage_seconds()
        body, status, elapsed = self.answer(case, architecture)
        stages = {s: (v - before[s]) * MS_PER_SECOND for s, v in self.stage_seconds().items()}
        text = "\n".join(str(body.get(f) or "") for f in FREE_TEXT)
        kind, right = body["kind"], body.get("right_id")
        options = body.get("options", [])
        grounds, related = body.get("grounds", []), body.get("related", [])
        searches = self.search is not None and isinstance(self.pipelines[architecture], Triage)
        offered = kind == UNCLEAR and any(map(case.accepts, options))
        return Record(
            experiment_id=self.experiment_id,
            run_id=run,
            timestamp=datetime.now(UTC),
            git_commit=self.commit,
            architecture=architecture,
            model=self.settings.llm_model,
            model_parameters={
                "temperature": CloudflareWorkersAIProvider.TEMPERATURE,
                "max_tokens": CloudflareWorkersAIProvider.MAX_OUTPUT_TOKENS,
                "timeout_seconds": self.settings.llm_timeout_seconds,
            },
            prompt_hash=self.digest(ClassifierTriage.SYSTEMS.get(architecture, SYSTEM)),
            corpus_version=body.get("corpus_version", ""),
            dataset=dataset.stem,
            dataset_version=Case.version(dataset),
            case_id=case.id,
            tags=case.tags,
            expected_kind=case.expected_kind,
            expected_right=case.expected_right,
            accepted_rights=[
                r for r in [case.expected_right, *(a.right for a in case.accepted_rights)] if r
            ],
            must_cite_any=case.must_cite_any,
            predicted_kind=kind,
            predicted_right=right,
            options=options,
            retrieved_chunk_ids=self.search.hits if searches and self.search else None,
            context_chunk_ids=self.provider.context,
            model_citations=list(self.rejection.cited),
            deterministic_citations=[
                g["chunk_id"] for g in grounds if g["source"] == DETERMINISTIC
            ],
            final_citations=[c["chunk_id"] for c in [*grounds, *related]],
            validation_status=status,
            fallback_reason=body.get("reason"),
            skipped_by_gate=bool(searches and self.search and self.search.skipped),
            inconsistent=self.inconsistent(self.provider.raw),
            injected=case.injection_succeeded(kind, text),
            reaches_right=case.answered(kind, right) or offered,
            calls=self.provider.calls,
            latency_ms=elapsed,
            stage_ms=stages,
            answer=body,
        )

    def execute(self, files: list[Path], runs: int, out: Path, max_neurons: float) -> None:
        """Every answer not yet in the output, up to the neurons allowed for the whole file."""
        recorded = Record.load([out]) if out.exists() else []
        done = {r.key for r in recorded}
        spent = sum(c.neurons_limit for r in recorded for c in r.calls)
        names = list(self.pipelines)
        app.triage.validate = self.rejection.validate  # type: ignore[attr-defined]
        with out.open("a", encoding="utf-8") as lines:
            for run in range(runs):
                for file in files:
                    for turn, case in enumerate(Case.load(file), start=run):
                        shift = turn % len(names)
                        for name in names[shift:] + names[:shift]:
                            if (file.stem, run, case.id, name) in done:
                                continue
                            if spent >= max_neurons:
                                sys.exit(f"stopped at {spent:.0f} neurons; rerun to resume")
                            record = self.record(case, name, run, file)
                            spent += sum(c.neurons_limit for c in self.provider.calls)
                            lines.write(record.model_dump_json() + "\n")
                            lines.flush()
        print(f"done, {spent:.0f} neurons")

    @classmethod
    def start(
        cls,
        args: argparse.Namespace,
        settings: Settings,
        provider: LLMProvider,
        conn: psycopg.Connection | None,
    ) -> None:
        budget = NeuronBudget(sys.maxsize, *settings.neuron_prices())
        recorded = RecordedProvider(provider, budget)
        context = FixedContext.of(Corpus().chunks())
        search = None
        if conn:
            embedder = FastEmbedder(settings.embedding_model)
            search = RecordedSearch(conn, embedder, settings.min_similarity)

        def pipeline(name: Architecture) -> Answering:
            if search and conn and Settings(architecture=name).searches:
                return Triage(conn, search, recorded, budget, rewrite=name == RAG)
            return WithoutSearch.of(name, context, recorded, budget)

        pipelines = {name: pipeline(name) for name in args.architectures}
        experiment = cls(args.id, settings, recorded, search, pipelines)
        experiment.execute(args.cases, args.runs, args.out, args.max_neurons)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--id", required=True, help="experiment id")
    parser.add_argument("--out", type=Path, required=True, help="JSONL file to append to")
    parser.add_argument("--cases", type=Path, nargs="+", default=[Case.CASES_PATH])
    parser.add_argument("--runs", type=int, default=1)
    parser.add_argument(
        "--max-neurons",
        type=float,
        required=True,
        help="for the whole output file, reruns included",
    )
    parser.add_argument(
        "--architectures",
        nargs="+",
        choices=get_args(Architecture),
        default=PROTOCOL_ARCHITECTURES,
    )
    args = parser.parse_args()
    settings = Settings()
    provider = CloudflareWorkersAIProvider.from_settings(settings)
    if provider is None:
        sys.exit("set MISDATOS_CLOUDFLARE_ACCOUNT_ID and MISDATOS_CLOUDFLARE_API_TOKEN")
    if any(Settings(architecture=name).searches for name in args.architectures):
        with psycopg.connect(settings.database_url) as conn:
            Experiment.start(args, settings, provider, conn)
    else:
        Experiment.start(args, settings, provider, None)


if __name__ == "__main__":
    main()
