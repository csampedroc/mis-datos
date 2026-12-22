from collections.abc import Iterator

import psycopg
import pytest

from app.corpus import GUIDE, Chunk
from app.rag.embed import FastEmbedder
from app.rag.evaluate import Case
from app.rag.index import Index
from app.rag.retrieve import Hit, Retriever
from tests.factories import chunk
from tests.fakes import HashEmbedder

ORIGINAL_SIMILARITY = 0.9
REWRITE_SIMILARITY = 0.5


def hits(*chunks: Chunk) -> list[Hit]:
    return [Hit(chunk=c, score=1 / rank, similarity=None) for rank, c in enumerate(chunks, 1)]


def test_rrf_adds_reciprocal_ranks_across_lists() -> None:
    scores = Retriever.rrf([["a", "b", "c"], ["c", "a"]])

    assert list(scores) == ["a", "c", "b"]
    assert scores["a"] == pytest.approx(1 / (Retriever.RRF_K + 1) + 1 / (Retriever.RRF_K + 2))
    assert scores["b"] == pytest.approx(1 / (Retriever.RRF_K + 2))


def test_diversify_caps_guide_chunks_so_law_fills_the_rest() -> None:
    guides = [chunk(f"guide-{n}", "x", GUIDE) for n in ("acceso", "oposicion", "eliminacion")]
    laws = [chunk(f"lopdp-art-{n:03d}", "x") for n in range(1, 6)]

    kept = Retriever.diversify(hits(*guides, *laws))

    assert [h.chunk.chunk_id for h in kept] == [
        "guide-acceso",
        "guide-oposicion",
        "lopdp-art-001",
        "lopdp-art-002",
        "lopdp-art-003",
        "lopdp-art-004",
    ]


def test_fuse_adds_what_only_the_rewrite_found_and_keeps_the_original_similarity() -> None:
    laws = [chunk(f"lopdp-art-{n:03d}", "x") for n in range(1, Retriever.TOP_K + 2)]
    found_by_rewrite = chunk("lopdp-art-099", "x")
    original = [Hit(chunk=c, score=0.0, similarity=ORIGINAL_SIMILARITY) for c in laws]
    rewritten = [
        Hit(chunk=c, score=0.0, similarity=REWRITE_SIMILARITY) for c in (found_by_rewrite, laws[0])
    ]

    fused = Retriever.fuse(original, rewritten)

    assert [h.chunk.chunk_id for h in fused] == [
        laws[0].chunk_id,
        found_by_rewrite.chunk_id,
        *[c.chunk_id for c in laws[1 : Retriever.TOP_K - 1]],
    ]
    assert fused[0].similarity == ORIGINAL_SIMILARITY


def test_lead_with_law_puts_the_backing_article_before_its_guide_once() -> None:
    art13 = chunk("lopdp-art-013", "x")
    guide = chunk("guide-acceso", "x", GUIDE, law="lopdp-art-013")
    other = chunk("lopdp-art-002", "x")

    led = Retriever.lead_with_law(hits(other, guide, art13), {"lopdp-art-013": art13})

    assert [(h.chunk.chunk_id, h.score) for h in led] == [
        ("lopdp-art-002", 1),
        ("lopdp-art-013", 1 / 2),
        ("guide-acceso", 1 / 2),
    ]


def test_a_law_led_before_its_guide_keeps_its_own_similarity() -> None:
    law = chunk("lopdp-art-016", "x")
    guide = chunk("guide-oposicion", "x", GUIDE, law=law.chunk_id)
    law_similarity = 0.85

    led = Retriever.lead_with_law(
        [
            Hit(chunk=guide, score=1, similarity=law_similarity / 2),
            Hit(chunk=law, score=1 / 2, similarity=law_similarity),
        ],
        {law.chunk_id: law},
    )

    assert Hit.top_similarity(led) == law_similarity


@pytest.mark.parametrize(
    ("model", "kind", "expected"),
    [
        ("intfloat/multilingual-e5-small", "query", "query: hola"),
        ("intfloat/multilingual-e5-small", "passage", "passage: hola"),
        ("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2", "query", "hola"),
    ],
)
def test_prefixed_follows_the_model_convention(model: str, kind: str, expected: str) -> None:
    assert FastEmbedder.prefixed(model, kind, ["hola"]) == [expected]


TOY = [
    chunk("lopdp-art-015", "Derecho de eliminación: el titular pide suprimir sus datos."),
    chunk("lopdp-art-016", "Derecho de oposición al tratamiento con fines de mercadotecnia."),
    chunk("lopdp-art-013", "Derecho de acceso a conocer qué información tiene el responsable."),
    chunk("guide-acceso", "Pedir acceso a mis datos.", GUIDE, law="lopdp-art-013"),
    chunk("guide-oposicion", "Que dejen de usar mis datos.", GUIDE, law="lopdp-art-016"),
    chunk("guide-borrado", "Que borren mis datos.", GUIDE, law="lopdp-art-015"),
]


@pytest.fixture(scope="module")
def conn(postgres_url: str) -> Iterator[psycopg.Connection]:
    with psycopg.connect(postgres_url, autocommit=True) as connection:
        Index(connection).create_schema(HashEmbedder.dim)
        Index(connection).sync(TOY, HashEmbedder())
        yield connection


@pytest.mark.integration
def test_lexical_search_ignores_accents_and_inflection(conn: psycopg.Connection) -> None:
    assert Retriever(conn).lexical("eliminacion del dato", 20)[0] == "lopdp-art-015"


@pytest.mark.integration
def test_retrieve_leads_each_guide_with_its_law(conn: psycopg.Connection) -> None:
    query = "quiero pedir acceso a mis datos"

    found = Retriever(conn).retrieve(query, HashEmbedder().query(query))

    ids = [h.chunk.chunk_id for h in found]
    assert ids.index("lopdp-art-013") < ids.index("guide-acceso")
    assert sum(h.chunk.source == GUIDE for h in found) <= Retriever.MAX_GUIDE_CHUNKS
    assert [h.score for h in found] == sorted((h.score for h in found), reverse=True)


@pytest.mark.integration
def test_index_skips_unchanged_chunks_and_drops_removed_ones(conn: psycopg.Connection) -> None:
    changed = TOY[0].model_copy(update={"text": "Derecho de eliminación, texto reformado."})
    corpus = [changed, *TOY[1:-1]]

    first = Index(conn).sync(corpus, HashEmbedder())
    second = Index(conn).sync(corpus, HashEmbedder())

    assert (first.embedded, first.unchanged, first.removed) == (1, len(TOY) - 2, 1)
    assert (second.embedded, second.unchanged, second.removed) == (0, len(TOY) - 1, 0)
    assert Retriever(conn).lexical("reformado", 20) == ["lopdp-art-015"]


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
    assert Case.first_hit(ranked, ["lopdp-art-013", "lopdp-art-004"]) == expected
