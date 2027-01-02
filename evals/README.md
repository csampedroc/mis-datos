# Evals

`cases.yaml` holds the development cases and `holdout.yaml` the cases kept apart to check a change against cases it was not tuned on. `holdout.yaml` was seen while the grounds/related split was designed, so `holdout-2.yaml` (14 cases, written by hand without looking at the other sets) checks that change. `run_retrieval.py` measures retrieval without the LLM; `run_e2e.py` asks the LLM, through the architecture `MISDATOS_ARCHITECTURE` names, and spends Workers AI neurons. With `classifier` the citation metrics say little, because code places the article. Results and their dates are in `RESULTS.md`.

## Grounds and related citations

An answer for a right carries two lists of citations:

- `grounds`: the legal basis of the right. It always starts with the right's own article, placed by code from the reviewed guide of that right (`source: deterministic`); the model may add other parts of that same article (`source: model`).
- `related`: every other fragment the model cites, such as exceptions or principles. They come from the retrieved fragments too.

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
