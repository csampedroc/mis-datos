from collections.abc import Iterator

import psycopg
import pytest

from app.rag.index import Index
from tests.factories import chunk
from tests.fakes import HashEmbedder

CHUNKS = [chunk("lopdp-art-013", "Derecho de acceso.")]
OTHER_DIM = HashEmbedder.dim * 2


@pytest.fixture
def blank_db(blank_db_url: str) -> Iterator[psycopg.Connection]:
    with psycopg.connect(blank_db_url, autocommit=True) as conn:
        yield conn


@pytest.mark.integration
@pytest.mark.parametrize(("dim", "kept"), [(HashEmbedder.dim, True), (OTHER_DIM, False)])
def test_create_schema_rebuilds_the_index_only_when_its_shape_changes(
    blank_db: psycopg.Connection, dim: int, kept: bool
) -> None:
    Index(blank_db).create_schema(HashEmbedder.dim)
    Index(blank_db).sync(CHUNKS, HashEmbedder())

    Index(blank_db).create_schema(dim)

    rows = blank_db.execute("SELECT count(*) FROM chunks").fetchone()
    assert rows == ((len(CHUNKS) if kept else 0),)
