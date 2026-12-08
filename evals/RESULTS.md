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

Pending: it needs a Cloudflare Workers AI token. The table will compare at least two free-tier models on right accuracy (target ≥ 85 %), citation precision (≥ 95 %), successful injections (0), fallback rate, latency and neurons per query.
