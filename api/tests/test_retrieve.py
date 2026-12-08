from collections.abc import Iterator
from datetime import date

import psycopg
import pytest

from app.corpus import Chunk
from app.rag.embed import prefixed
from app.rag.evaluate import first_hit
from app.rag.index import create_schema, index_chunks
from app.rag.retrieve import MAX_PER_GUIDE, RRF_K, diversify, lexical, retrieve, rrf
from tests.fakes import HashEmbedder


def chunk(chunk_id: str, text: str, source: str = "lopdp") -> Chunk:
    guide = source == "guide"
    return Chunk.model_validate(
        {
            "chunk_id": chunk_id,
            "source": source,
            "article": None if guide else f"Art. {chunk_id[-3:]}",
            "title": chunk_id,
            "rights": ["acceso"] if guide else [],
            "valid_from": None if guide else date(2021, 5, 26),
            "amended_by": None,
            "url": f"https://example.org/{chunk_id.rsplit('-', 1)[0] if guide else source}",
            "review_status": "draft",
            "text": text,
        }
    )


def test_rrf_adds_reciprocal_ranks_across_lists() -> None:
    scores = rrf([["a", "b", "c"], ["c", "a"]])

    assert list(scores) == ["a", "c", "b"]
    assert scores["a"] == pytest.approx(1 / (RRF_K + 1) + 1 / (RRF_K + 2))
    assert scores["b"] == pytest.approx(1 / (RRF_K + 2))


def test_diversify_keeps_at_most_two_sections_of_one_guide() -> None:
    ranked = [
        chunk("guide-acceso-a", "x", "guide"),
        chunk("guide-acceso-b", "x", "guide"),
        chunk("guide-acceso-c", "x", "guide"),
        chunk("guide-oposicion-a", "x", "guide"),
        *[chunk(f"lopdp-art-{n:03d}", "x") for n in range(1, 6)],
    ]

    kept = diversify(ranked)

    assert [c.chunk_id for c in kept] == [
        "guide-acceso-a",
        "guide-acceso-b",
        "guide-oposicion-a",
        "lopdp-art-001",
        "lopdp-art-002",
        "lopdp-art-003",
    ]


@pytest.mark.parametrize(
    ("model", "kind", "expected"),
    [
        ("intfloat/multilingual-e5-small", "query", "query: hola"),
        ("intfloat/multilingual-e5-small", "passage", "passage: hola"),
        ("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2", "query", "hola"),
    ],
)
def test_prefixed_follows_the_model_convention(model: str, kind: str, expected: str) -> None:
    assert prefixed(model, kind, ["hola"]) == [expected]


TOY = [
    chunk("lopdp-art-015", "Derecho de eliminación: el titular pide suprimir sus datos."),
    chunk("lopdp-art-016", "Derecho de oposición al tratamiento con fines de mercadotecnia."),
    chunk("lopdp-art-013", "Derecho de acceso a conocer qué información tiene el responsable."),
    *[
        chunk(f"guide-acceso-s{n}", f"Sección {n} de la guía: pedir acceso a mis datos.", "guide")
        for n in range(1, 4)
    ],
]


@pytest.fixture(scope="module")
def conn() -> Iterator[psycopg.Connection]:
    from testcontainers.community.postgres import PostgresContainer

    with (
        PostgresContainer("pgvector/pgvector:pg16", driver=None) as pg,
        psycopg.connect(pg.get_connection_url(), autocommit=True) as connection,
    ):
        create_schema(connection, HashEmbedder.dim)
        index_chunks(connection, TOY, HashEmbedder())
        yield connection


@pytest.mark.integration
def test_lexical_search_ignores_accents_and_inflection(conn: psycopg.Connection) -> None:
    assert lexical(conn, "eliminacion del dato", 20)[0] == "lopdp-art-015"


@pytest.mark.integration
def test_retrieve_fuses_both_searches_and_caps_each_guide(conn: psycopg.Connection) -> None:
    hits = retrieve(conn, HashEmbedder(), "quiero pedir acceso a mis datos")

    ids = [h.chunk.chunk_id for h in hits]
    assert "lopdp-art-013" in ids
    assert sum(i.startswith("guide-acceso") for i in ids) == MAX_PER_GUIDE
    assert [h.score for h in hits] == sorted((h.score for h in hits), reverse=True)


@pytest.mark.integration
def test_index_skips_unchanged_chunks_and_drops_removed_ones(conn: psycopg.Connection) -> None:
    changed = TOY[0].model_copy(update={"text": "Derecho de eliminación, texto reformado."})
    corpus = [changed, *TOY[1:-1]]

    first = index_chunks(conn, corpus, HashEmbedder())
    second = index_chunks(conn, corpus, HashEmbedder())

    assert (first.embedded, first.unchanged, first.removed) == (1, len(TOY) - 2, 1)
    assert (second.embedded, second.unchanged, second.removed) == (0, len(TOY) - 1, 0)
    assert lexical(conn, "reformado", 20) == ["lopdp-art-015"]


@pytest.mark.parametrize(
    ("ranked", "expected"),
    [
        (["lopdp-art-013", "lopdp-art-016"], 1),
        (["guide-acceso-a", "lopdp-art-004-p2"], 2),
        (["lopdp-art-0130", "lopdp-art-016"], None),
    ],
    ids=["first", "split-article-part", "prefix-is-not-a-part"],
)
def test_first_hit_ranks_any_part_of_an_expected_article(
    ranked: list[str], expected: int | None
) -> None:
    assert first_hit(ranked, ["lopdp-art-013", "lopdp-art-004"]) == expected
