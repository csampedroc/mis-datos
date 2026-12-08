from collections.abc import Iterator
from uuid import uuid4

import psycopg
import pytest
from psycopg import sql
from psycopg.conninfo import make_conninfo

from app.rag.index import create_schema, index_chunks
from tests.fakes import HashEmbedder, chunk

CHUNKS = [chunk("lopdp-art-013", "Derecho de acceso.")]
OTHER_DIM = HashEmbedder.dim * 2


@pytest.fixture
def blank_db(postgres_url: str) -> Iterator[psycopg.Connection]:
    name = f"test_{uuid4().hex}"
    with psycopg.connect(postgres_url, autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
    with psycopg.connect(make_conninfo(postgres_url, dbname=name), autocommit=True) as conn:
        yield conn


@pytest.mark.integration
@pytest.mark.parametrize(("dim", "kept"), [(HashEmbedder.dim, True), (OTHER_DIM, False)])
def test_create_schema_rebuilds_the_index_only_when_its_shape_changes(
    blank_db: psycopg.Connection, dim: int, kept: bool
) -> None:
    create_schema(blank_db, HashEmbedder.dim)
    index_chunks(blank_db, CHUNKS, HashEmbedder())

    create_schema(blank_db, dim)

    rows = blank_db.execute("SELECT count(*) FROM chunks").fetchone()
    assert rows == ((len(CHUNKS) if kept else 0),)
