"""Hybrid retrieval: lexical and vector rankings fused with Reciprocal Rank Fusion."""

from collections.abc import Iterable

import psycopg
from psycopg import sql
from psycopg.rows import class_row
from pydantic import BaseModel

from app.corpus import Chunk
from app.rag.embed import Embedder
from app.rag.index import COLUMNS, vector_literal

TOP_K = 6
CANDIDATES = 20
RRF_K = 60
MAX_PER_GUIDE = 2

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


def diversify(
    ranked: list[Chunk], limit: int = TOP_K, per_guide: int = MAX_PER_GUIDE
) -> list[Chunk]:
    """Cap sections of one guide so primary legal text always gets room."""
    kept: list[Chunk] = []
    per_url: dict[str, int] = {}
    for chunk in ranked:
        if chunk.source == "guide":
            if per_url.get(chunk.url, 0) >= per_guide:
                continue
            per_url[chunk.url] = per_url.get(chunk.url, 0) + 1
        kept.append(chunk)
        if len(kept) == limit:
            break
    return kept


def lexical(conn: psycopg.Connection, query: str, k: int) -> list[str]:
    return [row[0] for row in conn.execute(LEXICAL, {"query": query, "k": k})]


def vector(conn: psycopg.Connection, query_vector: list[float], k: int) -> list[tuple[str, float]]:
    rows = conn.execute(VECTOR, {"vector": vector_literal(query_vector), "k": k}).fetchall()
    return [(row[0], float(row[1])) for row in rows]


def retrieve(
    conn: psycopg.Connection,
    embedder: Embedder,
    query: str,
    limit: int = TOP_K,
    depth: int = CANDIDATES,
) -> list[Hit]:
    """Top chunks for a redacted query: lexical and vector candidates, RRF, guide cap."""
    words = lexical(conn, query, depth)
    similarity = dict(vector(conn, embedder.query(query), depth))
    scores = rrf([words, list(similarity)])
    with conn.cursor(row_factory=class_row(Chunk)) as cur:
        cur.execute(
            sql.SQL("SELECT {} FROM chunks WHERE chunk_id = ANY(%s)").format(
                sql.SQL(", ").join(map(sql.Identifier, COLUMNS))
            ),
            (list(scores),),
        )
        by_id = {c.chunk_id: c for c in cur.fetchall()}
    kept = diversify([by_id[i] for i in scores], limit)
    return [
        Hit(
            chunk=c,
            score=scores[c.chunk_id],
            similarity=similarity.get(c.chunk_id),
        )
        for c in kept
    ]
