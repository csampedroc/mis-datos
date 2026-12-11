"""Hybrid retrieval: lexical and vector rankings fused with Reciprocal Rank Fusion."""

from collections.abc import Iterable

import psycopg
from psycopg import sql
from psycopg.rows import class_row
from pydantic import BaseModel

from app.corpus import GUIDE, Chunk
from app.rag.index import COLUMNS, vector_literal
from app.rag.schema import RIGHT_IDS

TOP_K = 6
CANDIDATES = 20
RRF_K = 60
MAX_GUIDE_CHUNKS = 2

LEXICAL = """
WITH q AS (
  SELECT to_tsquery('simple', coalesce(string_agg(quote_literal(lexeme), ' | '), '')) AS q
  FROM unnest(tsvector_to_array(to_tsvector('es_unaccent', %(query)s))) AS lexeme
)
SELECT chunk_id FROM chunks, q
WHERE tsv @@ q.q
ORDER BY ts_rank_cd(tsv, q.q) DESC, chunk_id
LIMIT %(k)s
"""

VECTOR = """
SELECT chunk_id, 1 - (embedding <=> %(vector)s::vector) AS similarity
FROM chunks
ORDER BY embedding <=> %(vector)s::vector, chunk_id
LIMIT %(k)s
"""


class Hit(BaseModel):
    chunk: Chunk
    score: float
    similarity: float | None


def rrf(rankings: Iterable[list[str]], k: int = RRF_K) -> dict[str, float]:
    """Reciprocal Rank Fusion: each list adds 1 / (k + rank); highest total first."""
    scores: dict[str, float] = {}
    for ranking in rankings:
        for rank, chunk_id in enumerate(ranking, start=1):
            scores[chunk_id] = scores.get(chunk_id, 0.0) + 1 / (k + rank)
    return dict(sorted(scores.items(), key=lambda item: (-item[1], item[0])))


def lead_with_law(hits: list[Hit], laws: dict[str, Chunk]) -> list[Hit]:
    """Put each guide's law article right before the guide, so primary law always leads."""
    similarity = {h.chunk.chunk_id: h.similarity for h in hits}
    led: dict[str, Hit] = {}
    for hit in hits:
        law_id = hit.chunk.law_chunk_id
        if law_id and law_id not in led:
            led[law_id] = Hit(
                chunk=laws[law_id], score=hit.score, similarity=similarity.get(law_id)
            )
        led.setdefault(hit.chunk.chunk_id, hit)
    return list(led.values())


def diversify(hits: list[Hit], limit: int = TOP_K, max_guides: int = MAX_GUIDE_CHUNKS) -> list[Hit]:
    """Cap guide chunks so primary legal text fills most of the answer context."""
    kept: list[Hit] = []
    guides = 0
    for hit in hits:
        if hit.chunk.source == GUIDE:
            if guides == max_guides:
                continue
            guides += 1
        kept.append(hit)
        if len(kept) == limit:
            break
    return kept


def fuse(original: list[Hit], rewritten: list[Hit], limit: int = TOP_K) -> list[Hit]:
    """Both searches ranked together with RRF; a chunk keeps the original search's similarity."""
    by_id = {h.chunk.chunk_id: h for h in rewritten} | {h.chunk.chunk_id: h for h in original}
    order = rrf([[h.chunk.chunk_id for h in original], [h.chunk.chunk_id for h in rewritten]])
    return diversify([by_id[i] for i in order], limit)


def top_similarity(hits: list[Hit]) -> float:
    """Best vector similarity among the hits."""
    return max((h.similarity or 0.0 for h in hits), default=0.0)


def lexical(conn: psycopg.Connection, query: str, k: int) -> list[str]:
    return [row[0] for row in conn.execute(LEXICAL, {"query": query, "k": k})]


def vector(conn: psycopg.Connection, query_vector: list[float], k: int) -> list[tuple[str, float]]:
    rows = conn.execute(VECTOR, {"vector": vector_literal(query_vector), "k": k}).fetchall()
    return [(row[0], float(row[1])) for row in rows]


def fetch(conn: psycopg.Connection, chunk_ids: list[str]) -> dict[str, Chunk]:
    with conn.cursor(row_factory=class_row(Chunk)) as cur:
        cur.execute(
            sql.SQL("SELECT {} FROM chunks WHERE chunk_id = ANY(%s)").format(
                sql.SQL(", ").join(map(sql.Identifier, COLUMNS))
            ),
            (chunk_ids,),
        )
        return {c.chunk_id: c for c in cur.fetchall()}


def retrieve(
    conn: psycopg.Connection,
    query: str,
    query_vector: list[float],
    limit: int = TOP_K,
    depth: int = CANDIDATES,
) -> list[Hit]:
    """Top chunks for a redacted query: lexical and vector candidates, RRF, law-led guides."""
    words = lexical(conn, query, depth)
    similarity = dict(vector(conn, query_vector, depth))
    scores = rrf([words, list(similarity)])
    found = fetch(conn, list(scores))
    laws = fetch(conn, [c.law_chunk_id for c in found.values() if c.law_chunk_id])
    ranked = [
        Hit(chunk=found[i], score=score, similarity=similarity.get(i))
        for i, score in scores.items()
    ]
    return diversify(lead_with_law(ranked, laws), limit)


def right_articles(conn: psycopg.Connection) -> dict[str, Chunk]:
    """The law article each right's reviewed guide rests on, keyed by right id."""
    guides = fetch(conn, [f"{GUIDE}-{right}" for right in RIGHT_IDS])
    laws = fetch(conn, [g.law_chunk_id for g in guides.values() if g.law_chunk_id])
    return {
        g.chunk_id.removeprefix(f"{GUIDE}-"): laws[g.law_chunk_id]
        for g in guides.values()
        if g.law_chunk_id in laws
    }
