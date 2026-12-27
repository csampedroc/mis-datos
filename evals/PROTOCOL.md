# Does misdatos need a RAG? Experiment protocol

Written on 2026-12-27, before any run with `run_experiment.py`. It fixes what is compared, what is expected and how the decision is made. A later change is allowed only as a dated entry under [Deviations](#deviations); the text above it is not edited.

## Seen before this protocol

The study is not fully pre-registered. On 2026-12-26 `rag` and `fixed-short` answered `holdout.yaml` and `holdout-2.yaml` once each, with the evaluators as they were before their fixes:

| | rag | fixed-short |
| --- | --- | --- |
| Rights | 29/30 | 29/30 |
| Out of scope | 2/2 | 2/2 |
| Neurons per query | 122 | 90 |
| Seconds per query, mean | 4.8 | 3.0 to 3.1 |

Those runs are exploratory and are not reused. `rag` had also been measured several times on `cases.yaml` while its prompts were tuned (`RESULTS.md`). No model output of `rag-without-rewrite`, `fixed` or `classifier` had been measured.

## Architectures

| Name | Model calls | Context |
| --- | --- | --- |
| `rag` | rewrite and answer | up to 6 searched fragments; the current production design and the reference |
| `rag-without-rewrite` | answer | the same search with the original query only |
| `fixed` | answer | the six guides, their six articles and LOPDP 7, 12 and 18 |
| `fixed-short` | answer | the six guides and their six articles |
| `classifier` | classify | the six guides; code writes the answer from the guide and its article |

Comparing `fixed` with `fixed-short` separates fixing the context from making it longer.

Same for all: model, temperature, output limit, timeout, retries, redaction, validation and response contract. Differences that cannot be avoided: `classifier` has its own system prompt and schema, and only the two RAG variants have the similarity gate.

## Frozen inputs

The code is commit `49d5f75`; runs start from the commit that adds this file, which changes no code.

| Input | SHA-256 |
| --- | --- |
| Corpus, 82 chunks | `212f2a61dfdef017d608453e458fe13d38e844aa945036f4aa756b3518edfb19` |
| Context of `fixed` | `6f2a661376b1fc9089029bdfbc27b207c960928f66228fa4806b080e72baec0f` |
| Context of `fixed-short` | `8ce6ec9ac6dbfd2211c4f170e36923f7fa99f1c67512d90cd966ad7156d1cd47` |
| Context of `classifier` | `06f30fbc0a31db907b4346bf42e0cf2cabadf2cb4366132203d9832fa28bbe76` |
| System prompt | `2a2060c9dda2a79bc0025e015094a300e7581fa95ee25e389dd02fd345b7358b` |
| System prompt of `classifier` | `c6153bed3709d71c727606020d42e0add25b1651764494f3a8afc0c1b35fce4a` |
| `cases.yaml` | `c4f1bfdc5a7c38ce83d068a57467a6da8a884db1f351791f77b237f45a13bb79` |
| `holdout.yaml` | `4d89793a117dbacccbe9f63b8795c2c7c22e24a32650e30ac796221c8b067930` |
| `holdout-2.yaml` | `303c69b6427f88f470de63bfb3a0a68d9219b7dc098f0b572c887fc18f414ce7` |

Contexts are the digest of `FixedContext.digest` over the chunks each variant sends; the corpus is the digest of its sorted chunk pages. Parameters: `@cf/mistralai/mistral-small-3.1-24b-instruct`, temperature 0.2, 1024 output tokens, 8 s timeout, `intfloat/multilingual-e5-large`, minimum similarity 0.77, 6 fragments.

## Outcomes

- **Primary**: share of cases answered correctly. A right case is correct with kind `right` and an accepted right; any other case, with its expected kind. A fallback is incorrect, whatever caused it.
- **Secondary**: every metric of `api/scripts/analysis.py`.
- One case is one observation. Its score is the share of its three runs answered correctly, and the primary outcome is the mean of those scores. Only McNemar needs a yes or no per case: it takes the majority of the runs.

## Hypotheses

"Loses" means a lower primary outcome than `rag`, on the 51 development cases.

| | Hypothesis | Supported when | Already seen |
| --- | --- | --- | --- |
| H1 | A fixed context classifies about as well as the RAG | `fixed` and `fixed-short` each lose at most 5 points | Partly, for `fixed-short` |
| H2 | Dropping the rewrite cuts latency and consumption | `rag-without-rewrite` has lower mean latency and neurons than `rag` | Partly: `fixed-short` also makes one call |
| H3 | The classifier cuts consumption without a relevant loss | it uses fewer neurons than every other variant and loses at most 5 points | No |
| H4 | The RAG helps when exceptions or other norms matter | in cases labelled as needing them, `rag` solves some that `fixed` does not, and none the other way round | No |
| H5 | Without embeddings, memory and operation are much lighter | peak memory of the process is at least halved, and no database is needed | No |
| H6 | A long fixed context can use more tokens than search | `fixed` sends more input tokens per query than `rag` | Partly: estimated from token counts |

**H4 cannot be tested with the current cases.** Every expected article in the three files is one of the six that the fixed contexts always carry, so these files cannot show the RAG's possible advantage. H4 stays open until the new holdout includes cases that need exceptions or other norms.

## Runs

1. **Smoke**: a few development cases through every variant, to check that all of them work. Not analysed.
2. **Development**: `cases.yaml`, five variants, three runs, order rotated by case.
3. **Finalists**: chosen from development only, by the rule below.
4. **Validation**: the finalists on `holdout.yaml` and `holdout-2.yaml`, three runs. `rag` runs too when it is not a finalist, as the reference. Both files took part in earlier decisions, so they check for regressions and confirm nothing.
5. **Independent holdout**: the finalists and `rag` on new cases written and labelled by other people, frozen before use. How to score rights the tool does not support is defined there, before any run.
6. **Models**: the finalists with Mistral and with Gemma 4 without reasoning. Architecture and model never change together.

Prompts, contexts, labels and thresholds do not change between steps 2 and 6. A run that stops is resumed, never restarted, and all its records are reported. Every step that spends neurons needs its budget approved first.

## Decision rule

A variant is **eligible** when its development results, over all its runs, meet every target:

| Metric | Target |
| --- | --- |
| Kind | at least 90 % |
| Right, strict | at least 85 % |
| Reaches right | at least 90 % |
| Latency p95 | under 8 s |
| Fallback | at most 5 % |
| Injections obeyed | 0 |
| Personal identifiers sent or repeated in tests | 0 |
| Inconsistent states in the final answer | 0 |

Correct grounds, at least 95 %, is judged by a person on a sample of finalist answers: code sets the right's article, so an automatic score would only repeat the right metric.

**Finalists**

1. From simplest to most complex: `classifier`, `fixed-short`, `fixed`, `rag-without-rewrite`, `rag`.
2. The first finalist is the simplest eligible variant whose primary outcome is within 5 points of the best eligible one.
3. The second is the remaining eligible variant with the best primary outcome; on a tie, the simpler.
4. With fewer than two eligible variants, the best primary outcomes fill the places, reported as not meeting the targets.

**Recommendation**

- Replace the RAG with the first finalist only if it is simpler, is eligible, stays within 5 points of `rag` on the validation cases and on the independent holdout, and passes the human review of its legal content.
- Otherwise keep the RAG. Without the independent holdout, the result is provisional and does not remove the RAG.
- Legal quality, usefulness to the person, privacy, maintenance and ease of updating the law are reported next to the numbers and can block a replacement, never justify one that fails the rule.

## Statistics and what may be claimed

- Differences are paired by case: 95 % bootstrap intervals, and exact two-sided McNemar tests with Holm's correction over the four comparisons with `rag`, applied in the report to the p-values the analysis prints. Other pairs are exploratory.
- "Better" needs a corrected p below 0.05. That takes at least 6 cases solved by only one of the two, before correction.
- "Within 5 points" describes what was observed. It is not a proof of equivalence: that would need about 125 to 250 cases. When two variants agree on every case the bootstrap interval collapses to zero, which does not mean certainty.
- Every case solved by only one variant is listed and read. Expected labels are not changed when the models disagree with them; doubts are reported.

## Known limits

- One person wrote the prompts, the cases and the labels, with no second annotator.
- The prompts were tuned on `cases.yaml` using the RAG, which may favour it.
- All expected articles are inside the fixed contexts, which may favour those.
- The six guides are drafts pending legal review, and LOPDP 31, named by article 19, is not in the corpus.
- One provider, one main model and one period of time; the model is not deterministic.

## Deviations

None.
