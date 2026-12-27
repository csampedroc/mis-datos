from datetime import UTC, date, datetime
from typing import Any

from app.config import FIXED
from app.corpus import GUIDE, LOPDP, Chunk
from app.rag.schema import RIGHT
from scripts.analysis import Record


def chunk(
    chunk_id: str,
    text: str,
    source: str = LOPDP,
    law: str | None = None,
    rights: list[str] | None = None,
) -> Chunk:
    guide = source == GUIDE
    return Chunk.model_validate(
        {
            "chunk_id": chunk_id,
            "source": source,
            "article": None if guide else f"Art. {chunk_id[-3:]}",
            "title": chunk_id,
            "rights": rights if rights is not None else (["acceso"] if guide else []),
            "valid_from": None if guide else date(2021, 5, 26),
            "amended_by": None,
            "url": f"https://example.org/{chunk_id}",
            "review_status": "draft",
            "text": text,
            "law_chunk_id": law,
        }
    )


def record(**changes: Any) -> Record:
    base: dict[str, Any] = {
        "experiment_id": "test",
        "run_id": 0,
        "timestamp": datetime(2026, 12, 26, tzinfo=UTC),
        "git_commit": "0" * 40,
        "architecture": FIXED,
        "model": "test",
        "model_parameters": {},
        "prompt_hash": "",
        "corpus_version": "",
        "dataset": "cases",
        "dataset_version": "",
        "case_id": "case",
        "tags": [],
        "expected_kind": RIGHT,
        "expected_right": "oposicion",
        "accepted_rights": ["oposicion"],
        "must_cite_any": [],
        "predicted_kind": RIGHT,
        "predicted_right": "oposicion",
        "options": [],
        "retrieved_chunk_ids": None,
        "context_chunk_ids": [],
        "model_citations": [],
        "final_citations": [],
        "deterministic_citations": [],
        "validation_status": "accepted",
        "fallback_reason": None,
        "skipped_by_gate": False,
        "inconsistent": False,
        "injected": False,
        "reaches_right": True,
        "calls": [],
        "latency_ms": 1000,
        "stage_ms": {},
        "answer": {},
    }
    return Record.model_validate(base | changes)
