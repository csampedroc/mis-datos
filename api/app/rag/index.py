"""Postgres index of the corpus: Spanish full text without accents plus pgvector HNSW."""

import hashlib
from dataclasses import dataclass
from typing import ClassVar

import psycopg
from psycopg import sql

from app.corpus import Chunk
from app.rag.embed import Embedder


@dataclass(frozen=True)
class IndexResult:
    embedded: int
    unchanged: int
    removed: int


class Index:
    COLUMNS: ClassVar[list[str]] = list(Chunk.model_fields)
    SCHEMA: ClassVar[str] = """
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
    INSERT: ClassVar[sql.Composed] = sql.SQL("INSERT INTO chunks ({}) VALUES ({})").format(
        sql.SQL(", ").join(map(sql.Identifier, [*COLUMNS, "fingerprint", "embedding"])),
        sql.SQL(", ").join(map(sql.Placeholder, [*COLUMNS, "fingerprint", "embedding"])),
    )
    CURRENT_SIGNATURE: ClassVar[str] = "SELECT obj_description(to_regclass('chunks'), 'pg_class')"

    def __init__(self, conn: psycopg.Connection) -> None:
        self._conn = conn

    @staticmethod
    def vector_literal(vector: list[float]) -> str:
        return "[" + ",".join(map(str, vector)) + "]"

    def create_schema(self, dim: int) -> None:
        """Recreate the index when its schema or dimension changed; the corpus rebuilds it."""
        signature = hashlib.sha256(f"{self.SCHEMA}{dim}".encode()).hexdigest()
        with self._conn.transaction():
            row = self._conn.execute(self.CURRENT_SIGNATURE).fetchone()
            if row is None or row[0] != signature:
                self._conn.execute("DROP TABLE IF EXISTS chunks")
            self._conn.execute(sql.SQL(self.SCHEMA).format(dim=sql.Literal(int(dim))))
            self._conn.execute(
                sql.SQL("COMMENT ON TABLE chunks IS {}").format(sql.Literal(signature))
            )

    def sync(self, chunks: list[Chunk], embedder: Embedder) -> IndexResult:
        """Embed only new or changed chunks and delete those no longer in the corpus."""
        rows = self._conn.execute("SELECT chunk_id, fingerprint FROM chunks")
        known = {row[0]: row[1] for row in rows}
        prints = {c.chunk_id: c.fingerprint(embedder.model) for c in chunks}
        stale = [c for c in chunks if known.get(c.chunk_id) != prints[c.chunk_id]]
        fresh = [i for i in prints if known.get(i) == prints[i]]
        vectors = embedder.passages([f"{c.title}\n{c.text}" for c in stale]) if stale else []
        with self._conn.transaction():
            self._conn.execute("DELETE FROM chunks WHERE NOT (chunk_id = ANY(%s))", (fresh,))
            for chunk, vector in zip(stale, vectors, strict=True):
                row = {
                    "fingerprint": prints[chunk.chunk_id],
                    "embedding": self.vector_literal(vector),
                }
                self._conn.execute(self.INSERT, chunk.model_dump() | row)
        return IndexResult(len(stale), len(fresh), len(known.keys() - prints.keys()))
