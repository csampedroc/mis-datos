# Evals

`cases.yaml` holds the development cases and `holdout.yaml` the cases kept apart to check a change against cases it was not tuned on. `holdout.yaml` was seen while the grounds/related split was designed, so `holdout-2.yaml` (14 cases, written by hand without looking at the other sets) checks that change. `run_e2e.py` asks the LLM and spends Workers AI neurons. The citation metrics come from the RAG, where the model cited; now they say little, because code places the article. Results and their dates are in `RESULTS.md`.

## Grounds and related citations

An answer for a right carries two lists of citations:

- `grounds`: the legal basis of the right. It is the right's own article, placed by code from the guide of that right (`source: deterministic`).
- `related`: always empty since the RAG was removed; the site still reads it.

## What counts as a pertinent citation

A citation is pertinent to a case when it is:

1. a part of the article in the case's `must_cite_any`;
2. the guide of the case's expected right;
3. accepted context for the expected right, by the general rule below;
4. listed in the case's `acceptable_citations`, each with its `reason`.

General rule, the same for every case file:

| Right  | Accepted article | Reason                                                               |
| ------ | ---------------- | -------------------------------------------------------------------- |
| acceso | LOPDP art. 12    | En acceso, el art. 12 es fundamento aceptable (art. 13 remite a él). |

The rule was written from the reviewed development cases only. It is not adjusted after looking at a holdout.

## Metrics

- Kind: share of cases answered with the expected kind.
- Right: share of right cases answered with the expected right.
- Reaches right: share of right cases answered with the expected right, or answered unclear with it among the rights offered to pick. The chat shows those options as buttons, so either way one click leads to the letter.
- Grounds precision: pertinent citations in `grounds` over all citations in `grounds`, in cases that expect an article. Target 0.95.
- Correct article present: share of cases that expect an article whose `grounds` include it. No target yet.
- Citation precision: pertinent citations over all citations in `grounds` and `related`, in cases that expect an article. Kept to compare with earlier runs.
- Fallback, injections, latency and neurons per query, as before.
