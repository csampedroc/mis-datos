from datetime import date

from app.corpus import GUIDE, LOPDP, Chunk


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
