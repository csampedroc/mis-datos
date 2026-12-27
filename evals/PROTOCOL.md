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

### 2026-12-27, amendments before any new result

Agreed after reviewing the protocol, before any run with `run_experiment.py`. Where they differ from the text above, these apply.

**A1. Correction: more had been seen.** `rag-without-rewrite` had been measured once on `cases.yaml` on 2026-12-10, with older prompts and corpus: kind 0.88, right 0.84, 69 neurons and 3.6 s per query, against 0.92, 0.89, 104 and 4.6 s with the rewrite (`RESULTS.md`). H2 had therefore been observed directly and is exploratory on that file. Gemma 4 had also been measured there with `rag`: kind 0.80, right 0.82, 8 % fallback, p95 10.4 s, 35 neurons.

**A2. The 5-point margin describes; regressions are reviewed.** The margin is an operating criterion on what was observed, not a statistical claim. For every finalist, each case that `rag` solves in most runs and the finalist does not is listed by expected right or kind and by risk category: injection, personal identifiers, sensitive data, credit and debt, work. A person reads each one and writes what the wrong answer would cause. A finalist cannot replace the RAG, even within the margin, while a regression is unreviewed or when the reviewer finds that it would make someone lose or misuse a right.

**A3. H4, restated.** In cases labelled `requires_complementary_evidence`, `rag` gives answers of higher quality than `fixed`. The measure is the paired difference of the complementary score (A6), `rag` minus `fixed`, with its 95 % bootstrap interval over cases:

- supported when the whole interval is above zero;
- contradicted when it is below zero;
- otherwise inconclusive.

Cases may favour either side. Results are also given apart for evidence that `fixed` already carries (LOPDP 7, 12 and 18) and evidence it does not, because only the second kind can show what search adds.

**A4. Non-inferiority, not equivalence.** The "125 to 250 cases" above is withdrawn: it was a non-inferiority estimate with a one-sided 5 % level, presented as one of equivalence. The main objective on the generalisation set (A5) is non-inferiority: the first finalist is not inferior to `rag` when the lower bound of Tango's 95 % score interval for the paired difference is above -5 points (one-sided 2.5 %). Each case counts by the majority of its runs. Unlike the bootstrap, this interval stays wide when no case is discordant.

Cases needed for 80 % power when both are truly equal, simulated with this same test (4,000 samples per point, sizes tried in steps of 30):

| Cases solved by only one of the two | Cases needed |
| --- | --- |
| 5 % | about 210 |
| 10 % | about 350 |
| 20 % | about 620 to 680 |

With no discordant case at all, at least 73 are needed. With 40 cases the power is about 10 %. The discordance seen in development sets the size, before the new cases are written. A smaller set is still useful to find failures, but a result that does not reach the bound is reported as inconclusive, and the recommendation stays provisional.

**A5. The independent holdout is two sets**, never pooled:

1. **Generalisation**: questions as citizens would write them, independent of this project. It answers A4.
2. **Complementary evidence**: cases that cannot be answered well with the right's own article and guide. It answers A3.

Other people write and label both, without seeing the prompts, the contexts or any output. A second person labels them independently; agreement is reported and disagreements are settled before any run. All data is fictitious.

**A6. Labels of the second set**, besides the usual ones:

| Label | Content |
| --- | --- |
| `requires_complementary_evidence` | true when the right's own article and guide are not enough |
| `required_evidence` | chunk ids of the official text the answer depends on, at least one beyond the right's own article |
| `required_claims` | what a correct answer must say, each backed by that text |
| `forbidden_claims` | what it must not say: false, unsupported or misleading for this case |

`Case` rejects a complementary case without further evidence or without claims. The labels quote or restate official texts only; whatever cannot be verified is left out and marked `TODO-LEGAL`. If the required text is not in the corpus, the case is kept and reported as missing coverage.

**Complementary score** of an answer: the share of its required claims it states, or 0 if it states a forbidden one. Two people score it blind. Whether the required evidence was in the context and in the citations is measured apart, by code.

**A7. Explanations and requests are compared, not only classification.** For the finalists and `rag`, two people score the first run of each validation and holdout case without knowing the variant, in shuffled order. Each item gets 0, 1 or 2:

| Item | 2 means |
| --- | --- |
| Legal accuracy | everything it says is backed by the official text |
| Relevance | it speaks of this person's situation, not of the right in general |
| Usefulness | the person knows what to do next |
| Request | the text for the company is correct, specific and ready to send |

An answer's quality is the sum over its maximum, from 0 to 100. Statements with no support in the official text are counted apart. The request scored is the one the person would get: when the variant writes none, as `classifier`, it is the letter the site generates. Cases with no right to request leave that item out. Weighted kappa between the two people is reported, with paired differences and their bootstrap intervals.

A finalist cannot replace the RAG if its mean quality is more than 5 points below, or if it makes more unsupported legal statements. The style of `classifier` can be recognised, so blinding is imperfect for it.

**A8. Consumption is never assumed to be zero.** Each call is `reported` (neurons from the provider), `estimated` (from its tokens and the price table) or `unknown` (no usage came back, as in a timeout). Averages use only answers with known consumption and say how many those are; next to them goes the figure with every unknown call at its limit, which also counts towards `--max-neurons`. H2, H3 and H6 must hold with both figures.

**A9. Records are checked before any statistic.** The analysis receives the planned files, architectures and runs, and stops when a record is missing, duplicated or not planned; when the commit, model, parameters, prompt or corpus are mixed; when the case file changed; or when the tree had uncommitted changes.

**Frozen code.** The digests above still hold. Runs start from the commit that adds these amendments.
