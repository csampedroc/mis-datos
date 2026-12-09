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

The target is recall@6 ≥ 0.9; CI fails below 0.85. LLM query rewriting is the next lever.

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

Both targets are still unmet: right accuracy 0.84 (target 0.85) and citation precision 0.89 (target 0.95). Half of the misses are rectification cases, where retrieval also misses the article.
