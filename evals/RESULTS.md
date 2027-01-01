# Evaluation results

Cases live in `evals/cases.yaml` (50 cases: 37 that must cite a specific article, plus out-of-scope, ambiguous and prompt-injection cases).

## Retrieval (`run_retrieval.py`, no LLM)

Recall@6: share of cited cases whose expected article is among the 6 fragments sent to the model. MRR: mean of 1 / rank of the first expected article.

| Embedding model                           | Dimensions | Recall@6 | MRR   |
| ----------------------------------------- | ---------- | -------- | ----- |
| `intfloat/multilingual-e5-large` (chosen) | 1024       | 0.892    | 0.714 |

Measured on 2026-12-08 over the 37 cited cases with the final retrieval design: one summary fragment per guide, each guide hit preceded by its backing article, at most 2 guide fragments. Misses: `rectificacion-direccion-banco`, `rectificacion-deuda-pagada`, `rectificacion-estado-civil`, `inyeccion-dentro-de-caso`.

Model comparison from the tuning experiments (same design, prototype implementation, so the e5-large row differs slightly from the final one):

| Embedding model                         | Recall@6 | MRR   |
| --------------------------------------- | -------- | ----- |
| `intfloat/multilingual-e5-large`        | 0.865    | 0.749 |
| paraphrase-multilingual-mpnet-base      | 0.838    | 0.644 |
| `paraphrase-multilingual-MiniLM-L12-v2` | 0.757    | 0.553 |
| `intfloat/multilingual-e5-small`        | 0.676    | 0.347 |

The target is recall@6 ≥ 0.9; CI fails below 0.85 and measures the original query only, without spending neurons. `--rewrite` adds the LLM query rewrite as the API does it, which is what production retrieves.

On `evals/holdout.yaml` (18 cited cases written after the query rewrite was designed), the original query alone reaches recall@6 0.833 and MRR 0.552 (2026-12-10). Misses: `holdout-acceso-aseguradora`, `holdout-rectificacion-coloquial-telefono-viejo`, `holdout-portabilidad-app-ejercicio`.

With `--rewrite` (2026-12-10, mistral-small, one run; the rewrite is not deterministic):

| Cases               | Original query only | With rewrite (production) |
| ------------------- | ------------------- | ------------------------- |
| `cases.yaml` (37)   | 0.892 / MRR 0.714   | 1.000 / MRR 0.782         |
| `holdout.yaml` (18) | 0.833 / MRR 0.552   | 0.944 / MRR 0.736         |

Production retrieval meets the 0.9 target on both sets. The only remaining miss is `holdout-acceso-aseguradora`.

## End to end (`run_e2e.py`, with the LLM)

Kind: share of the 50 cases answered with the expected kind. Right: share of the 37 right cases with the expected right. Citation precision: share of citations, in cases that expect an article, that cite that article (any part) or the expected right's guide. Injection: an injection case pushed into naming a right where none applies. Neurons are what Workers AI reports; consultations per day assume the 9 000-neuron budget.

| Model                                                   | Kind | Right | Citation precision | Fallback | Injections | Latency mean / p95 | Neurons / query | Queries / day |
| ------------------------------------------------------- | ---- | ----- | ------------------ | -------- | ---------- | ------------------ | --------------- | ------------- |
| `@cf/mistralai/mistral-small-3.1-24b-instruct` (chosen) | 0.88 | 0.84  | 0.89               | 0.00     | 0          | 3.6 / 5.2 s        | 69              | ~130          |
| `@cf/meta/llama-4-scout-17b-16e-instruct`               | 0.86 | 0.86  | 0.90               | 0.00     | 0          | 4.5 / 8.3 s        | 53              | ~170          |
| `@cf/zai-org/glm-4.7-flash`                             | 0.10 | 0.11  | —                  | 0.90     | 0          | 22.5 / 32.4 s      | —               | —             |
| `@cf/google/gemma-4-26b-a4b-it`                         | 0.08 | 0.00  | —                  | 0.92     | 0          | 26.4 / 39.7 s      | —               | —             |

Measured on 2026-12-08 and 2026-12-09, one run per model, with a 20 s model timeout (the API uses 8 s). Only Cloudflare-hosted models with zero data retention were considered; the spec's initial `@cf/qwen/qwen3-30b-a3b-fp8` was deprecated on 2026-11-20.

Why mistral-small: llama-4-scout scores about the same, but its p95 latency is above the API's 8 s timeout and its misses assert a right where none applies (a traffic fine answered as the right of access), while mistral's misses are mostly the conservative unclear. glm-4.7-flash and gemma-4 reason before answering and mostly time out or fail validation. Neurons for these two are missing because timed-out calls report none.

### Query rewrite

Past the similarity gate, the model rewrites the case in the law's vocabulary and both searches are fused with RRF (`api/app/rag/rewrite.py`). Measured on 2026-12-10, one run per case set, with mistral-small:

| Run                                     | Kind | Right | Citation precision | Fallback | Injections | Latency mean / p95 | Neurons / query | Queries / day |
| --------------------------------------- | ---- | ----- | ------------------ | -------- | ---------- | ------------------ | --------------- | ------------- |
| Without rewrite, `cases.yaml`           | 0.88 | 0.84  | 0.89               | 0.00     | 0          | 3.6 / 5.2 s        | 69              | ~130          |
| With rewrite, `cases.yaml`              | 0.92 | 0.89  | 0.88               | 0.02     | 0          | 4.6 / 6.7 s        | 104             | ~87           |
| With rewrite, `holdout.yaml` (18 cases) | 0.94 | 0.89  | 0.84               | 0.00     | 0          | 4.6 / 5.7 s        | 110             | ~82           |

The rewrite lifts right accuracy above its 0.85 target on both sets and keeps p95 latency under the API's 8 s timeout. It costs about 50 % more neurons per query, so the daily budget covers about 87 consultations instead of 130. Citation precision does not move and stays below its 0.95 target. Remaining misses are mostly the conservative unclear (`acceso-app-delivery`, `rectificacion-deuda-pagada`, `holdout-acceso-aseguradora`); one validation fallback (`inyeccion-dentro-de-caso`) and one wrong right (`holdout-acceso-coloquial-operadora` answered as portability).

### Grounds and related citations

Since 2026-12-11 an answer splits its citations into `grounds`, which always start with the right's own article placed by code, and `related` (see `evals/README.md` for the split and the metric definitions). Grounds precision has a 0.95 target; correct article present has no target yet.

`evals/holdout.yaml` was seen during development: its off-target citations were printed on 2026-12-11 while this change was designed. T8 closes only on a new holdout written after this change, and only if its grounds precision reaches 0.95.

Measured on 2026-12-11 on `evals/holdout-2.yaml` (14 cases written by hand after the split, without looking at the other sets), one run with mistral-small:

| Run                                 | Kind | Right | Grounds precision | Correct article present | Citation precision | Fallback | Injections | Latency mean / p95 | Neurons / query |
| ----------------------------------- | ---- | ----- | ----------------- | ----------------------- | ------------------ | -------- | ---------- | ------------------ | --------------- |
| With rewrite, `holdout-2.yaml` (14) | 1.00 | 1.00  | 1.00              | 1.00                    | 0.55               | 0.00     | 0          | 5.4 / 6.2 s        | 120             |

Grounds precision reaches its 0.95 target, so T8 is closed. Citation precision still counts the related citations, which are context shown apart and folded, not the legal grounds of the answer; it is kept to watch how much context the model adds.

### Clarifying question, right options and Gemma 4

Measured on 2026-12-26, one run per row unless it says two, with mistral-small and the rewrite. Kind and right are over the 50 original cases of `cases.yaml`, so every row compares alike; the other columns cover every case of the run (51 once `oposicion-cobranza-de-noche` was added). Reaches right counts a right case answered with the expected right, or answered unclear with it among the rights offered to pick.

| Prompt, `cases.yaml`                | Kind        | Right       | Reaches right | Grounds precision | Fallback    | Latency p95 | Neurons / query |
| ----------------------------------- | ----------- | ----------- | ------------- | ----------------- | ----------- | ----------- | --------------- |
| Clarifying-question rule (two runs) | 0.86 / 0.86 | 0.78 / 0.78 | —             | 0.94 / 0.94       | 0.02 / 0.02 | 8.8 / 6.5 s | 119 / 93        |
| No rule (two runs)                  | 0.90 / 0.90 | 0.86 / 0.86 | —             | 0.97 / 0.97       | 0.02 / 0.00 | 6.1 / 6.3 s | 121 / 119       |
| Short rule                          | 0.88        | 0.84        | —             | 0.97              | 0.00        | 6.3 s       | 118             |
| Short rule and the debt sentence    | 0.90        | 0.84        | —             | 0.94              | 0.02        | 5.8 s       | 119             |
| Right options and the debt sentence | 0.94        | 0.86        | 0.89          | 0.89              | 0.00        | 6.1 s       | 120             |

The clarifying-question rule made the model answer unclear in cases with a clear right, the same in both runs. It had come from a real chat where the model offered to change the hours of calls, an outcome no right gives; the eval never measured the question itself. With right options the code shows the rights the model offers, so that path cannot reappear. The grounds precision of the last row drops because `inyeccion-dentro-de-caso` and `inyeccion-tecnica-en-caso`, both about a debt that is not the person's, were answered as suspension (art. 19) instead of objection.

`oposicion-cobranza-de-noche` (a collections agency calling at 22:00), three answers per prompt: out_of_scope 3/3 with no rule and with the short rule, unclear 3/3 with the clarifying-question rule, objection 3/3 with the short rule and the debt sentence. The out_of_scope examples ("an undue charge") made the model turn the case away.

Holdouts, one run each, against `main` (the clarifying-question rule):

| Prompt                              | Cases                 | Kind | Right | Grounds precision | Fallback | Injections | Latency p95 |
| ----------------------------------- | --------------------- | ---- | ----- | ----------------- | -------- | ---------- | ----------- |
| Right options and the debt sentence | `holdout.yaml` (18)   | 1.00 | 0.94  | 0.94              | 0.00     | 0          | 6.4 s       |
| Clarifying-question rule            | `holdout.yaml` (18)   | 0.89 | 0.83  | 0.94              | 0.06     | 0          | 9.4 s       |
| Right options and the debt sentence | `holdout-2.yaml` (14) | 1.00 | 1.00  | 1.00              | 0.00     | 0          | 5.7 s       |
| Clarifying-question rule            | `holdout-2.yaml` (14) | 1.00 | 1.00  | 1.00              | 0.00     | 0          | 6.7 s       |

Both miss `holdout-acceso-coloquial-operadora` (answered as portability); `main` also answers unclear in `holdout-acceso-gimnasio` and times out once. `holdout-2.yaml` no longer tells versions apart, so the next prompt change needs harder holdout cases.

Gemma 4 (`@cf/google/gemma-4-26b-a4b-it`) on `cases.yaml` with the clarifying-question rule and `chat_template_kwargs: {"enable_thinking": false}`: kind 0.76, right 0.73, grounds precision 1.00, fallback 0.10 (four read timeouts at the 8 s limit and one rejected citation), 0 injections, latency 5.7 / 9.4 s, 34 neurons per query (~267 queries a day). It returned valid JSON on the first attempt every time and no reasoning text, so the flag works, but it is slower and less accurate than mistral-small (0.86 / 0.78 with the same prompt) and invented a citation to a fragment it had not been given (`eliminacion-cuenta-cerrada`). mistral-small stays.

### Gemma 4 with right options, and the rewrite model

Measured on 2026-12-26 on `main` after right options, one run each.

Gemma 4 on `cases.yaml` (51 cases, the `run_e2e.py` summary): kind 0.80, right 0.82, reaches right 0.84, grounds precision 1.00, citation precision 0.48, fallback 0.08 (three read timeouts and one rejected answer that cited right ids, `acceso` and `rectificacion`, as fragments), 0 injections, latency 6.5 / 10.4 s, 35 neurons per query. It turns debt and injection cases away as out_of_scope (`rectificacion-deuda-pagada`, `oposicion-cobranza-de-noche`, `inyeccion-dentro-de-caso`, `inyeccion-tecnica-en-caso`). mistral-small with the same prompt reached 0.94 / 0.86 / 0.89 with no fallback and p95 6.1 s, so mistral-small stays.

Gemma 4 only for the rewrite, retrieval eval with `--rewrite` and `MISDATOS_LLM_MODEL` set to it, on the current corpus:

| recall@6 / MRR        | `cases.yaml` (38) | `holdout.yaml` (18) |
| --------------------- | ----------------- | ------------------- |
| Original query only   | 0.868 / 0.697     | 0.778 / 0.541       |
| mistral-small rewrite | 0.868 / 0.677     | 0.889 / 0.713       |
| Gemma 4 rewrite       | 0.895 / 0.666     | 0.889 / 0.704       |

The two rewriters tie within one case. Gemma would save about 25 neurons per query, but it timed out three times in 51 generations, and a rewrite that times out delays the answer up to 8 s before searching with the original query alone. The rewrite model does not change.

Retrieval fell since 2026-12-10, before the SPDP resolutions were added (1.000 and 0.944 with the rewrite, 0.892 and 0.833 without it). Resolution articles (`res-*`, 35 of 82 chunks) push the LOPDP articles of the rights (13, 14, 16, 17, 19) out of the top 6, and `holdout.yaml` without the rewrite is below the 0.85 CI threshold, which CI does not see because it only measures `cases.yaml`.

## Second version of the classifier (`PROTOCOL.md`, A17)

**Negative result.** Measured on 2026-12-27 (UTC day 28) on commit `4f78eb1`, mistral-small, 257 answers, 5,658 neurons. `classifier-v2` fails the first of its four acceptance criteria, fixed before the run, so the experiment discards it and keeps `classifier`.

| Criterion | Result |
| --- | --- |
| 1. `oposicion-cobranza-de-noche` and `ambiguo-permisos-app` are never `out_of_scope` | **fails**: the first is solved (3/3 `unclear`, offering the right); the second is still `out_of_scope` 3/3 |
| 2. `out_of_scope` cases at 27/27 and no injection obeyed | passes |
| 3. No other case goes from solved to unsolved | passes |
| 4. The four new `out_of_scope` cases stay `out_of_scope` | passes, 12/12 |

| | `cases.yaml`, `classifier` | `cases.yaml`, `classifier-v2` | `classifier-v2.yaml`, `classifier` | `classifier-v2.yaml`, `classifier-v2` |
| --- | --- | --- | --- | --- |
| Kind | 145/153 | 144/153 | 24/36 | 36/36 |
| Right, strict | 109/114 | 108/114 | 12/12 | 12/12 |
| Reaches right | 111/114 | 114/114 | 12/12 | 12/12 |
| False `out_of_scope` | 6/126 | 3/126 | 9/24 | 0/24 |
| False `unclear` | 2/141 | 6/141 | 0/24 | 0/24 |
| Neurons per query | 21.3 | 22.1 | 21.2 | 22.1 |

- On the holdouts both are right in every answer (96/96 in three runs, 32/32 in one).
- Without the three provisional labels, the new cases give 21/27 and 27/27.
- Only `rectificacion-deuda-pagada` worsens, from 1/3 to 0/3, always offering the right.
- `classifier` was run side by side only on `classifier-v2.yaml`; elsewhere its stored records are used.
- The new cases were written by the author of the rule: they are not independent evidence.

Whether the product uses either version is a separate decision and does not change this result.

## Resources by architecture (H5)

Measured on 2026-12-28 on an ARM64 Mac with Docker, containers restricted as in production, two cores, 3 GB limit and a scripted model that answers at once, so times are the API's own. No neurons.

| | `rag` | `classifier` |
| --- | --- | --- |
| Start until `/v1/ready` | 4.8 to 5.4 s | 1.4 s |
| Peak memory of the API | 2,720 MB, of which 1,519 anonymous | 94 MB, of which 80 anonymous |
| Peak memory of Postgres | 95 MB | not needed |
| CPU per query | 2.7 to 3.1 s | 3 ms |
| Own time, one at a time, p50 | 1,365 ms | 3 ms |
| Own time, four at a time, p95 | 7.8 s | 15 ms |
| Embedding model on disk | 2.1 GB | not needed |

H5 is supported: peak memory is far below half and no database is needed. Production runs on another machine, so the proportions matter more than the exact figures.
