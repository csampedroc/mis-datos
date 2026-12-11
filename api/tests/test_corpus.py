from collections import Counter
from datetime import date
from pathlib import Path

import pytest

from app.corpus import (
    CORPUS_DIR,
    GUIDE,
    Amendment,
    Source,
    amend,
    clean,
    guide_chunks,
    law_chunks,
    load_chunks,
    write_processed,
)
from app.rag.schema import RIGHT_IDS

NOISE = [r"^\d{1,3}$", r"^Registro Oficial$"]


def source(**overrides: object) -> Source:
    fields: dict[str, object] = {
        "id": "lopdp",
        "title": "Ley",
        "valid_from": date(2021, 5, 26),
        "url": "https://example.org/ley.pdf",
        "review_status": "draft",
        "text": "text/ley.txt",
        "articles": [1, 2],
        "noise": NOISE,
        "rights": {2: ["acceso"]},
    }
    return Source.model_validate(fields | overrides)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Uno dos\n12\nRegistro Oficial\ntres.", "Uno dos tres."),
        ("la infor-\nmación del titular.", "la información del titular."),
        ("El titular:\na) Primero;\nb) Segundo.", "El titular:\na) Primero;\nb) Segundo."),
        ("Fin del inciso.\nOtro inciso.", "Fin del inciso.\nOtro inciso."),
        ("Artículo 9.-\nTítulo.- texto", "Artículo 9.- Título.- texto"),
        (
            "de la infra\nArtículo 62.- Título\nlargo.- x",
            "de la infra\nArtículo 62.- Título largo.- x",
        ),
    ],
)
def test_clean_drops_noise_and_rebuilds_paragraphs(raw: str, expected: str) -> None:
    assert clean(raw, NOISE) == expected


def test_law_chunks_parse_number_title_and_metadata() -> None:
    text = (
        "Artículo 1.- Objeto.- Texto uno.\n"
        "Artículo 2.- Derecho de\nacceso.- El titular tiene derecho."
    )

    chunks = law_chunks(source(), text)

    assert [(c.chunk_id, c.article, c.title, c.rights) for c in chunks] == [
        ("lopdp-art-001", "Art. 1", "Objeto", []),
        ("lopdp-art-002", "Art. 2", "Derecho de acceso", ["acceso"]),
    ]
    assert chunks[1].text == "Artículo 2.- Derecho de acceso.- El titular tiene derecho."
    assert chunks[1].valid_from == date(2021, 5, 26)
    assert chunks[1].url == "https://example.org/ley.pdf"


@pytest.mark.parametrize(
    "text",
    [
        "Artículo 1.- Objeto.- Uno.",
        "Artículo 1.- Objeto.- Uno.\nArtículo 1.- Objeto.- Otra vez.\nArtículo 2.- Dos.- Dos.",
        "Artículo 2.- Dos.- Dos.\nArtículo 1.- Objeto.- Uno.",
    ],
    ids=["gap", "duplicate", "order"],
)
def test_law_chunks_reject_articles_that_differ_from_the_expected_list(text: str) -> None:
    with pytest.raises(ValueError, match="articles"):
        law_chunks(source(), text)


def test_long_article_is_split_by_paragraph_keeping_its_header() -> None:
    items = "\n".join(f"{n}) {'palabra ' * 350}fin." for n in range(1, 4))
    text = f"Artículo 1.- Objeto.- Lista:\n{items}\nArtículo 2.- Dos.- Dos."

    chunks = law_chunks(source(), text)

    parts = [c for c in chunks if c.article == "Art. 1"]
    assert [c.chunk_id for c in parts] == [
        "lopdp-art-001-p1",
        "lopdp-art-001-p2",
        "lopdp-art-001-p3",
    ]
    assert all(c.text.startswith("Artículo 1.- Objeto.-") for c in parts)
    assert "1) palabra" in parts[0].text
    assert "3) palabra" in parts[2].text


def test_amend_replaces_the_paragraph_and_records_the_reform() -> None:
    text = "Artículo 1.- Objeto.- Viejo.\nArtículo 2.- Dos.- Primero.\nSegundo inciso."
    chunks = law_chunks(source(), text)
    reform = Amendment(
        source="lopdp",
        article=2,
        paragraph=1,
        amended_by="RO 290-5S, 22-V-2026, art. 14",
        valid_from=date(2026, 5, 22),
        text="Artículo 2.- Dos.- Nuevo.",
    )

    amended = amend(chunks, [reform])

    assert amended[0] == chunks[0]
    assert amended[1].text == "Artículo 2.- Dos.- Nuevo.\nSegundo inciso."
    assert amended[1].amended_by == "RO 290-5S, 22-V-2026, art. 14"
    assert amended[1].valid_from == date(2026, 5, 22)


def test_guide_chunk_bridges_plain_words_to_its_law_article(tmp_path: Path) -> None:
    (tmp_path / "acceso.md").write_text(
        "---\nid: acceso\ntitle: 'Derecho de acceso'\narticle: 'Art. 13 LOPDP'\n"
        "seo_title: 'Cómo pedir tus datos'\nsummary: 'Pide tus datos.'\n"
        "when_to_use:\n  - 'Quieres saber qué datos tiene una empresa.'\nstatus: draft\n---\n\n"
        "## Plazo de respuesta\n\nQuince días.\n",
        encoding="utf-8",
    )

    chunks = guide_chunks(tmp_path, "https://misdatos.ec/derechos/")

    assert [(c.chunk_id, c.title, c.law_chunk_id, c.text) for c in chunks] == [
        (
            "guide-acceso",
            "Derecho de acceso",
            "lopdp-art-013",
            "Cómo pedir tus datos\nPide tus datos.\nQuieres saber qué datos tiene una empresa.",
        )
    ]
    assert (chunks[0].source, chunks[0].rights, chunks[0].review_status, chunks[0].url) == (
        "guide",
        ["acceso"],
        "draft",
        "https://misdatos.ec/derechos/acceso",
    )


def test_write_processed_only_rewrites_changed_chunks(tmp_path: Path) -> None:
    chunks = law_chunks(source(), "Artículo 1.- Objeto.- Uno.\nArtículo 2.- Dos.- Dos.")
    stale = tmp_path / "lopdp" / "art-099.md"
    stale.parent.mkdir()
    stale.write_text("old", encoding="utf-8")

    first = write_processed(chunks, tmp_path)
    second = write_processed(chunks, tmp_path)

    assert (first.written, first.removed) == (2, 1)
    assert (second.written, second.unchanged, second.removed) == (0, 2, 0)
    page = (tmp_path / "lopdp" / "art-002.md").read_text(encoding="utf-8")
    assert page.startswith("---\nchunk_id: lopdp-art-002\n")
    assert page.endswith("---\n\nArtículo 2.- Dos.- Dos.\n")


def test_corpus_has_every_expected_article_once() -> None:
    chunks = load_chunks(CORPUS_DIR)

    ids = Counter(c.chunk_id for c in chunks)
    assert [i for i, n in ids.items() if n > 1] == []
    amended = [c for c in chunks if c.amended_by]
    assert [c.chunk_id for c in amended] == ["lopdp-art-043"]
    assert "al CSIRT correspondiente" in amended[0].text
    assert {c.source for c in chunks} == {"lopdp", "reglamento", "guide"}
    assert {c.law_chunk_id for c in chunks if c.law_chunk_id} <= set(ids)


def test_each_right_maps_to_a_law_article_tagged_with_that_right() -> None:
    chunks = {c.chunk_id: c for c in load_chunks(CORPUS_DIR)}

    articles = {g.rights[0]: chunks[g.law_chunk_id] for g in chunks.values() if g.law_chunk_id}

    assert set(articles) == set(RIGHT_IDS)
    assert all(right in a.rights and a.source != GUIDE for right, a in articles.items())
