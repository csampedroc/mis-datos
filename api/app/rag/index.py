"""Postgres index of the corpus: Spanish full text without accents plus pgvector HNSW."""

import hashlib
from dataclasses import dataclass

import psycopg
from psycopg import sql

from app.corpus import Chunk
from app.rag.embed import Embedder

COLUMNS = list(Chunk.model_fields)

SCHEMA = """
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS unaccent;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_ts_config WHERE cfgname = 'es_unaccent') THEN
    CREATE TEXT SEARCH CONFIGURATION es_unaccent (COPY = spanish);
    ALTER TEXT SEARCH CONFIGURATION es_unaccent
      ALTER MAPPING FOR hword, hword_part, word WITH unaccent, spanish_stem;
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS chunks (
  chunk_id text PRIMARY KEY,
  source text NOT NULL,
  article text,
  title text NOT NULL,
  rights text[] NOT NULL,
  valid_from date,
  amended_by text,
  url text NOT NULL,
  review_status text NOT NULL,
  text text NOT NULL,
  law_chunk_id text,
  fingerprint text NOT NULL,
  tsv tsvector GENERATED ALWAYS AS
    (to_tsvector('es_unaccent'::regconfig, title || ' ' || text)) STORED,
  embedding vector({dim}) NOT NULL
);
CREATE INDEX IF NOT EXISTS chunks_tsv ON chunks USING gin (tsv);
CREATE INDEX IF NOT EXISTS chunks_embedding ON chunks USING hnsw (embedding vector_cosine_ops);
"""


INSERT = sql.SQL("INSERT INTO chunks ({}) VALUES ({})").format(
    sql.SQL(", ").join(map(sql.Identifier, [*COLUMNS, "fingerprint", "embedding"])),
    sql.SQL(", ").join(map(sql.Placeholder, [*COLUMNS, "fingerprint", "embedding"])),
)


@dataclass(frozen=True)
class IndexResult:
    embedded: int
    unchanged: int
    removed: int


CURRENT_SIGNATURE = "SELECT obj_description(to_regclass('chunks'), 'pg_class')"


def create_schema(conn: psycopg.Connection, dim: int) -> None:
    """Drop and recreate the index when its schema or dimension changed; the corpus rebuilds it."""
    signature = hashlib.sha256(f"{SCHEMA}{dim}".encode()).hexdigest()
    with conn.transaction():
        row = conn.execute(CURRENT_SIGNATURE).fetchone()
        if row is None or row[0] != signature:
            conn.execute("DROP TABLE IF EXISTS chunks")
        conn.execute(sql.SQL(SCHEMA).format(dim=sql.Literal(int(dim))))
        conn.execute(sql.SQL("COMMENT ON TABLE chunks IS {}").format(sql.Literal(signature)))


def vector_literal(vector: list[float]) -> str:
    return "[" + ",".join(map(str, vector)) + "]"


def fingerprint(chunk: Chunk, model: str) -> str:
    """Changes when the chunk or the embedding model changes, and only then."""
    payload = f"{model}\n{chunk.model_dump_json()}".encode()
    return hashlib.sha256(payload).hexdigest()


def index_chunks(conn: psycopg.Connection, chunks: list[Chunk], embedder: Embedder) -> IndexResult:
    """Embed only new or changed chunks and delete those no longer in the corpus."""
    known = {row[0]: row[1] for row in conn.execute("SELECT chunk_id, fingerprint FROM chunks")}
    prints = {c.chunk_id: fingerprint(c, embedder.model) for c in chunks}
    stale = [c for c in chunks if known.get(c.chunk_id) != prints[c.chunk_id]]
    fresh = [i for i in prints if known.get(i) == prints[i]]
    vectors = embedder.passages([f"{c.title}\n{c.text}" for c in stale]) if stale else []
    with conn.transaction():
        conn.execute("DELETE FROM chunks WHERE NOT (chunk_id = ANY(%s))", (fresh,))
        for chunk, vector in zip(stale, vectors, strict=True):
            row = {"fingerprint": prints[chunk.chunk_id], "embedding": vector_literal(vector)}
            conn.execute(INSERT, chunk.model_dump() | row)
    return IndexResult(len(stale), len(fresh), len(known.keys() - prints.keys()))
