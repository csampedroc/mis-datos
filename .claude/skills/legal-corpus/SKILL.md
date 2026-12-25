---
name: legal-corpus
description: 'Add or update an official legal text in the misdatos corpus: OCR of scanned Registro Oficial PDFs with macOS Vision, cross-checked transcription, sources.yaml entry, amendments, ingest. Trigger: new law, regulation, SPDP resolution or reform for corpus/, re-checking a transcription, OCR of a scanned gazette.'
metadata:
  version: '1.0'
---

## When to Use

Adding a norm, an article, or a published reform to `corpus/`, or re-checking an existing transcription. Not for the v0.1 guides (they are site content in `src/content/rights/`).

## Hard Rules

- Only norms published in the Registro Oficial. No bills, drafts, or press summaries.
- Never write, fix, or modernize the law. Official typos, truncations, and duplications stay verbatim and are logged in the feature document.
- Anything that cannot be checked against the official page image is a `TODO-LEGAL`, never a guess.
- PDFs stay out of git. `sources.yaml` records the official URL and the SHA-256 of the exact PDF used.
- Ask the user for the PDF; read only the file the user points to.
- The official source is the Registro Oficial portal (https://www.registroficial.gob.ec/245427-2/). Its edition PDFs are served from `esacc.corteconstitucional.gob.ec`; that download URL is the `url` in `sources.yaml`. A copy on another site (spdp.gob.ec, Ediciones Legales) is never the source.

## Tools

macOS Vision needs no install. Compile once into a scratch directory, never into the repo:

```bash
swiftc -O .claude/skills/legal-corpus/tools/ocr.swift -o "$SCRATCH/ocr"
swiftc -O .claude/skills/legal-corpus/tools/render.swift -o "$SCRATCH/render"
```

| Command                                              | Use                                                          |
| ---------------------------------------------------- | ------------------------------------------------------------ |
| `ocr <pdf> <first> <last> [1\|2]`                    | Text per page; `2` for two-column pages, default one column. |
| `render <pdf> <page> <out.png> [scale]`              | Page image to check a doubtful word or numeral.              |
| `python3 -I tools/wordiff.py <a.txt> <b.txt> <arts>` | Word-level disagreements between two OCRs, per article.      |

## Workflow

1. **Locate.** `shasum -a 256 <pdf>`; check whether the PDF has a text layer. In the RO PDFs seen so far the printed page number equals the PDF page index; confirm it on one page.
2. **OCR.** Run `ocr` over the article pages. Use `2` only where the page really has two columns: the two-column sort scrambles single-column pages.
3. **Cross-check.** Get a second reading (the user's OCR, or a second pass at another scale) and run `wordiff`. Render and read every disagreement and every list numeral (`a)`, `1.`, `1)`); Vision misreads digits such as `(5)` as `(9)`.
4. **Transcribe** into `corpus/text/<source>.txt`: keep the PDF line breaks and the page header and footer lines (the ingest removes them with the `noise` regexes); delete chapter and section headings by hand; each article starts on its own line with `Artículo N.- Title.- `, or with `Art. N.- ` exactly as printed in an SPDP resolution (its chunk takes the source `title`). Leave the `DISPOSICIONES` out: the ingest would glue them to the last article.
5. **Register** in `corpus/sources.yaml`: `id` (also added to `SourceId` in `api/app/corpus.py`), `title`, `label` (the citation suffix: `LOPDP`, `Res. SPDP-SPD-2025-0030-R`), `gazette`, `published`, `valid_from`, `review_status: draft`, `url`, `pdf_sha256`, `text`, `articles` (exact list, in order), `noise`, and `rights` per article.
6. **Reforms** go under `amendments`: target `source`, `article`, `paragraph` (1-based), `amended_by` (e.g. `RO 290-5S, 22-V-2026, art. 14`), `valid_from`, the reform gazette URL and SHA-256, and the full new text checked against the reform's page image.
7. **Ingest and verify** from `api/`: `uv run python -m scripts.ingest`, then `uv run pytest`. The corpus test fails on any missing, duplicated, or out-of-order article. Grep `corpus/processed/` for leftover headers (`Suplemento`, dates) and split words (`\w- \w`).

## Gotchas

- A title that wraps to a second line is still one header; the ingest detects articles by `Artículo N.- ` alone.
- An article truncated in the official PDF stays truncated; the next article must still start on its own line.
- Prettier ignores `corpus/text/` and `corpus/processed/`; keep `articles` lists on one line with `# prettier-ignore`.
