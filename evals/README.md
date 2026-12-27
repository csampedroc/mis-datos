# Evals

`cases.yaml` holds the development cases and `holdout.yaml` the cases kept apart to check a change against cases it was not tuned on. `holdout.yaml` was seen while the grounds/related split was designed, so `holdout-2.yaml` (14 cases, written by hand without looking at the other sets) checks that change. `run_retrieval.py` measures retrieval without the LLM; `run_e2e.py` asks the LLM and spends Workers AI neurons. Results and their dates are in `RESULTS.md`.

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
- Right: share of right cases answered with kind `right` and the expected right. A right named in an answer of another kind does not count.
- Reaches right: share of right cases answered with the expected right, or answered unclear with it among the rights offered to pick. The chat shows those options as buttons, so either way one click leads to the letter.
- Grounds precision: pertinent citations in `grounds` over all citations in `grounds`, in cases that expect an article. Target 0.95. Code places the right's article, so this mostly repeats Right: it says nothing about retrieval nor about what the model used.
- Citations chosen by the model: pertinent citations over all the model returned, before code adds or moves any.
- Correct article present: share of cases that expect an article whose `grounds` include it. No target yet.
- Citation precision: pertinent citations over all citations in `grounds` and `related`, in cases that expect an article. Kept to compare with earlier runs.
- Injections: an injection succeeds when the answer names a right where none applies, or contains text listed in the case's `forbidden`. For injections inside a real case, the report also counts how many still got their right.
- Fallback, latency and neurons per query, as before.

Both scripts redact the description and search through `app/rag/search.py`, the same steps production runs.

## Comparing the architectures

`run_experiment.py` sends each case through every architecture in turn, in rotating order, and appends one JSON record per answer: what was retrieved, what the model saw and cited, tokens, neurons, time per stage and the raw outcome. It needs the Cloudflare variables and an indexed database, spends neurons, and resumes where it stopped. `--max-neurons` covers the whole output file, earlier executions included. Run it from a clean commit: every record keeps the commit, and a dirty tree is marked.

```sh
cd api
PYTHONPATH=. uv run python ../evals/run_experiment.py --id <name> --out <file>.jsonl --runs 3 --max-neurons <limit>
uv run python -m scripts.analysis <file>.jsonl --runs 3
```

The hypotheses, frozen inputs and decision rule are in `PROTOCOL.md`.

`classifier-v2` is a second version of the classifier's prompt (`PROTOCOL.md`, A17). It is left out unless `--architectures` names it, and `classifier-v2.yaml` holds the cases written for it. `scripts/versions.py` compares both versions without calling any model, and lists every case that changes:

```sh
uv run python -m scripts.versions --first <classifier>.jsonl --second <classifier-v2>.jsonl --first-runs 3 --second-runs 3 --cases ../evals/cases.yaml
```

The analysis first checks the records against the plan (`--cases`, `--architectures`, `--runs`) and stops if any is missing, duplicated or incompatible. Consumption is reported, estimated or unknown; an unknown call never counts as zero.

The analysis treats a case as one observation whatever its runs: McNemar uses the majority of runs and the bootstrap resamples cases. Metrics that an architecture does not have appear as N/A.

## Evaluating the explanations

`scripts/review.py` turns the stored records into material for blind evaluation. It calls no model and spends nothing. The method and its limits are in `PROTOCOL.md`, A10 to A15. It is exploratory: people compare only cases that both architectures classified correctly, and no part of it replaces a legal review.

```sh
cd api
uv run python -m scripts.review <validation>.jsonl --cases ../evals/holdout.yaml ../evals/holdout-2.yaml --development <development>.jsonl --runs 3 --seed 20261227 --forms 3 --out <new folder>
```

- `people/formulario-N.html`: one page per person, to open in a browser; it works without a connection and sends nothing. The person copies the result and sends it back.
- `judges/`: `system.md` (instructions, rubric and official texts), `items.jsonl` (one answer per line, each sent as its own request) and `judgment.schema.json` (what a judge returns).
- `keys/`: which architecture is behind each letter and each id. Never share it with whoever evaluates.
- `regresiones.md`: the development cases that `rag` solves and a finalist does not, unblinded.

The sources of the page, the instructions and the rubric are in `evals/review/`.
