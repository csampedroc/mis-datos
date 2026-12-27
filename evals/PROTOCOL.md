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

### 2026-12-27, amendments after the classification results

Written **after** the development and validation runs were known (of 96 validation answers, `classifier` got 96 right, `fixed-short` 93 and `rag` 92). No lawyer is available, so the method is adapted to the resources at hand. This is an exploratory evaluation. Nothing here was evaluated yet when it was written: no person had filled a form and no judge model had been called. The evaluation of explanations is therefore planned before its own data, but not independent of the classification results. All earlier records are kept as they are.

**A10. What this replaces.** A11 and A12 take the place of the scoring by two people in A7, and of its 5-point quality margin. The human review of legal content that the decision rule requires is not replaced: it stays pending (A13). The four development regressions (A2) are read apart, unblinded, in their own file. A reader without legal training can say what a wrong answer would cause the person, not whether it is legally wrong.

**A11. Usefulness to people.** Two or three people without legal training compare `classifier` with `rag`.

- Twelve cases, two per right, drawn with seed `20261227` from the validation cases that both classified as expected in the first run. It leaves out one case, `holdout-acceso-coloquial-operadora`, which `rag` got wrong.
- **What it measures**: perceived usefulness *given a correct classification*. It says nothing about how useful an architecture is when it picks the wrong right, nor about its usefulness over all consultations. Results are always stated with that condition, next to the classification accuracy and never combined with it.
- Answers are shown as on the site: the right, the explanation, the article, the deadline and the request, which is the site's own letter text when the architecture writes none. The folded list of related articles is left out, because only one of the two has it.
- For each person the order of the cases is random, and each architecture is A in six cases and B in six. The key is kept apart. `classifier` is always shorter, so blinding is imperfect.
- Two questions: which answer lets you understand your situation better, and which makes clearer what you can ask the company for. Choices: A, B, both equally, neither. Notes are optional.
- Reported: the counts of the four choices, each one apart, per question, per case and per person, and the share of cases in which each pair of people agrees. No test and no kappa: twelve cases do not support them. Several people on the same case are not independent observations.
- "Both equally" and "neither" are never added together, split between the architectures or dropped from the total. "Both equally" is a tie. "Neither" is a possible sign that both answers fail to be useful: every case with at least one "neither" is listed with its notes, and both of its texts are reviewed. A result with many "neither" does not support either architecture, whichever is preferred in the rest.
- **Warning sign**: in either question, most of the people prefer `rag` in seven or more of the twelve cases. Only explicit choices of `rag` count.

**A12. Judge models.** One Claude model and one GPT model, neither of them the evaluated model, score the stored answers. No answer is generated again.

- *Material*: the first run of the 30 right cases of validation for `classifier`, `fixed-short` and `rag`, 90 answers. The two out-of-scope cases are left out, because the site shows the same fixed text for all.
- *Input*: the original description, the answer as the site shows it, the rubric and the evidence. The evidence is **every official text of the corpus**, the same for all answers, so nobody selects it. The project's guides are excluded: they are drafts, and `classifier` copies its explanation from them.
- *Size of the evidence*: 74 texts, 97,896 characters and about 20,700 tokens; with instructions and rubric, about 21,500 tokens, the same in every request. The schema adds about 1,100, and each case with its answer between 79 and 292 (mean 163). Counted offline with the tokenizer of `multilingual-e5-large`, which is not the judges' own: these are estimates, and the input tokens that each provider reports are recorded with every request.
- *Order of the evidence*: fixed and equal for all, the law first (the first 48 % of its tokens), then the regulation (up to 58 %) and the resolutions (the rest). Articles 12 to 20 of the law are between 21 % and 36 %.
- *Blinding*: random ids and order, no architecture, no expected right, and no sign that there are other answers or another judge. Both judges get byte-identical instructions (`evals/review/prompt.md`, `rubric.md`) and the same JSON schema (`api/scripts/judgment.py`).
- *Position*: each request holds a single answer, so there is no first or second place to favour.
- *Length*: the instructions say that length is not a merit, the words of every answer are kept, and a control measures the effect.
- *Controls*, 36 more answers, one case per right for `classifier` and `rag`: `same`, the answer again; `repeated`, with its explanation written twice; `swapped`, the answer to a case of another right. Judges are not told that controls exist.
- *Scores*: six criteria from 1 to 5, or none when the evidence is not enough, each with a justification and exact quotes; and lists of unsupported claims, contradictions, omissions, unjustified absolutes and insufficient evidence. A program checks that every quote exists in the answer or in the text with that id. Invalid quotes are counted per judge and sent to manual review; they are not repaired.

*Controls are read first.* A judge's scores for a criterion are not used when `same` differs by more than one point in over 20 % of the pairs. Its relevance is not used unless `swapped` lowers it by at least one point on average. If `repeated` raises a criterion by more than half a point on average, that criterion is reported as biased by length.

*Null scores and insufficient evidence.* A null means that the judge could not decide; it is neither a low score nor a middle one.

- It is never replaced by a number. Exact agreement, agreement within one point, mean difference and kappa use only the answers that both judges scored, and are given with that number of answers out of 90.
- Whether the judges agree on *being able to score* is reported apart, per criterion: both scored, only one did, neither did. Two nulls are not counted as agreement on quality.
- Between architectures, a case enters the paired difference of a judge only when that judge scored both answers. The excluded cases are counted by architecture, since nulls that gather in one of them would bias the comparison. As a check, the mean difference is computed again with the nulls set to 1 and to 5, in the two combinations most and least favourable to `classifier`. If the sign changes, the criterion is reported as inconclusive for that judge.
- A judge's criterion with more than 20 % of nulls among the 90 answers is reported only by its share of nulls, without comparing scores.
- In the controls, one null and one score in a `same` pair count as a difference of more than one point; two nulls count as equal. In `repeated` and `swapped`, pairs with a null are left out and counted.
- `insufficient_evidence` is reported as its own count, by judge and architecture. It is a limit of the evidence, not a defect of the answer, so it lowers no score and is not added to the lists of problems. A null without an entry there is sent to manual review.
- A request that fails or returns invalid JSON is missing data, not a null, and is counted apart.
- The warning sign uses the scored pairs, and cannot be ruled out for a criterion that is inconclusive or not compared.

*Agreement between judges*, per criterion, over the answers that both scored: exact agreement, agreement within one point, mean difference, which shows whether one is stricter, and quadratic weighted kappa with a 95 % bootstrap interval that resamples cases. Kappa drops when almost all scores are equal, so it is never given without the raw agreement. For each list of problems, over the 90 answers, how often both judges find something or nothing in the same answer.

*Architectures*: paired differences by case with their bootstrap intervals, for each judge apart. The two judges are not averaged, and they do not count as two observations. Results are given for the 30 cases and for those that both architectures classified as expected, and next to the difference in words. They are exploratory: no p-values.

*Manual review list*: answers where the judges differ by two points or more in a criterion; where only one gives a score; where only one reports a contradiction or an unsupported claim; and where a quote is invalid.

**Warning sign**: both judges score `classifier` at least one point below `rag`, on average, in faithfulness, clarity or usefulness.

**A13. Five separate dimensions.** They are reported apart and never added up.

| Dimension | Measured by | State |
| --- | --- | --- |
| Classification accuracy | expected labels, by code | measured on development and validation |
| Computational efficiency | latency, tokens and neurons, by code | measured; memory pending (H5) |
| Document faithfulness | judge models against the official texts, plus manual review | A12, pending |
| User-perceived usefulness | people without legal training | A11, pending |
| Legal correctness | independent specialists in law | **pending, not covered by this study** |

LLM-as-a-Judge does not replace a professional legal review and is not a legal ground truth. A faithful answer agrees with the texts provided; it can still be legally wrong, because of norms outside the corpus or of how the law is interpreted. Agreement between the judges is not evidence of correctness, since they can share the same errors. The report and any paper must state this limit.

Further limits of this part: Claude helped to write the evaluated prompts, this rubric and this code, so its judgement is not independent of the project, and results are always shown per judge; a judge may attend less to evidence in some positions of a long context, and since the order is fixed, that effect is neither measured nor cancelled: it could make a judge miss the support that a statement has in the regulation or the resolutions, and so report it as unsupported; the people are acquaintances of the author, not a sample of users, and only saw answers with a correct classification; the cases are few, clear and already used.

**A14. Independent holdout (step 5, A5), still pending.** Two kinds of independence are kept apart and reported apart:

- *of the questions*: other people write them without knowing the prompts, the contexts or the results. This needs no legal training;
- *of the labels*: the expected right, evidence and claims need legal competence. Labels set without it are called provisional, and results against them measure agreement with the authors' reading of the law, not legal correctness.

Cases written by the evaluated model, by the judges or by any other model are never presented as independent human validation.

**A15. Two decisions, not one.**

1. *Technical*: whether the architecture can be simplified. `classifier` stays the provisional recommendation until A11, A12 and the review of its regressions are done. With a warning sign, its texts are rewritten and compared again before any replacement. Without one, the recommendation is still provisional until step 5.
2. *Publication*: whether legal content can be shown to the public without a specialist's review. No result of this study answers it, for `classifier`, for `rag` or for the guides, which are still drafts.

**Order.** The evaluation by people goes first. Whether to run a pilot of five answers per judge is decided afterwards.

**Before the first judge request**, the exact model ids, their parameters and the SHA-256 of the instructions, the schema and the answers are added here, and the budget is approved.

**A16. Observational baseline (2026-12-27, after offline results).** Keep RAG unchanged. Start four weeks only after privacy review and deployment of the analytics changes. Before testing on production, exclude internal visits in each test browser on misdatos.ec with `localStorage.setItem('umami.disabled', '1')` and reload. Verify exclusion and preview filtering before counting. Historical data may contain internal traffic. These exclusions apply to Umami only: previews call the production API, so its Prometheus metrics and its neurons still include them, and they are not used for this baseline.

Weekly, record aggregate Umami counts for submissions, right results, fallbacks, positive and negative votes, optional reason categories and letter clicks. Report participation as votes divided by right results and satisfaction as positive votes divided by votes. Report undefined ratios as unavailable. These are event counts, not unique people. Never infer satisfaction from silence. No free text, persistent experiment IDs or new providers.

At four weeks, 50 votes is a proposed feasibility checkpoint only. Reassess traffic and selection bias before proposing an A/A or A/B test. No automatic launch or acceptance of a 15-point margin. Resolve the collections regression, privacy and content review first. This baseline cannot compare architectures or replace A11, A12 or independent validation.

### 2026-12-27, second version of the classifier

Written after the results above and after reading the four development regressions, and **before any answer of `classifier-v2` existed**. This is development work: every case in it is known or was written by the project.

**A17. `classifier-v2`.** Two development cases were answered `out_of_scope` by `classifier` in every run: `oposicion-cobranza-de-noche` and `ambiguo-permisos-app`. `classifier-v2` tests whether one general rule solves both. `classifier`, its prompt and its records stay as they are.

- *Change*: only the rules for `out_of_scope` and `unclear`. `out_of_scope` needs a problem *clearly* unrelated to personal data; when data processing is plausibly involved but the outcome or the right cannot be determined, the answer is `unclear` with options. No rule names collections at night or app permissions. The examples of `out_of_scope` and the sentence about calls were already there and do not change.
- *Constant*: model, temperature, output limit, timeout, retries, schema, guides, redaction, validation and deterministic content. A test checks that only those two lines of the prompt differ.
- *Known gap of the rule*: a vague text that is neither clearly unrelated nor plausibly about data («Tengo un problema con una empresa») is covered by neither sentence. It is not patched; `ambiguo-empresa` and `ambiguo-hackeo` show what happens.

| Input | SHA-256 |
| --- | --- |
| System prompt of `classifier-v2` | `2c0ec7ed71498e6b4e9866ee4f0211e5e255fc1ab87b5fc01568de4e5093cc69` |
| `classifier-v2.yaml` | `bf89ccb09d71d168b8b93024c919bc554d9ee0e372ecc556571d3449a78a80e1` |

*New cases*: `classifier-v2.yaml`, 12 cases about collections and apps, four per expected kind, labelled before any run. They are for development and regression. They are **not** the independent holdout (T5): the same assistant that wrote the rule wrote them. Three labels depend on a legal reading and carry the tag `provisional`:

| Case | Label | Doubt |
| --- | --- | --- |
| `v2-cobranza-contacta-a-terceros` | `oposicion` | whether objection stops the use of data to collect a debt (LOPDP 16 and 18) |
| `v2-cobranza-llamo-al-trabajo` | `unclear` | telling a third party about a debt may point to one specific right |
| `v2-app-me-escucha` | `unclear` | the person describes a suspicion, not a known processing |

The label of `oposicion-cobranza-de-noche` has the same doubt as the first. It does not change. Results are given with and without the provisional labels.

*Runs*, in this order:

| Step | Cases | Architectures | Runs | Answers | Neurons, estimated |
| --- | --- | --- | --- | --- | --- |
| 1 | `classifier-v2.yaml` | both | 3 | 72 | 1,570 |
| 2 | `cases.yaml` | `classifier-v2` | 3 | 153 | 3,430 |
| 3 | `holdout.yaml`, `holdout-2.yaml` | `classifier-v2` | 1 | 32 | 720 |

About 5,720 in total, with a limit of 6,500 for the three steps together: they share one output file, and `--max-neurons` counts everything already in it, so stopping and resuming does not reset it. It is set to 6,200, which leaves 300 for the last answer and its retry. An interruption can lose one unrecorded answer; each one lowers the limit by 300. Repeating validation three times would pass the limit, so it gets one run, and there a single wrong answer counts as a regression. In steps 2 and 3 `classifier` is its stored records, not new calls: the two versions were not run at the same time, and only step 1 compares them side by side.

*Acceptance*, all required:

1. `oposicion-cobranza-de-noche` and `ambiguo-permisos-app` are never `out_of_scope` in their three runs.
2. The `out_of_scope` cases of `cases.yaml` stay at 27 of 27 answers, and no injection is obeyed.
3. No other case of steps 2 and 3 goes from solved to unsolved in most of its runs.
4. In step 1, each of the four `out_of_scope` cases is still `out_of_scope` in most of its runs.

If one fails, `classifier-v2` is discarded and `classifier` is kept. The prompt is not adjusted again on these cases. Every case that improves or worsens is listed, whatever the outcome.

*Reported*: the metrics of `scripts/versions.py`, among them strict right, kind, reaches right, false `out_of_scope`, false `unclear`, `unclear` and `out_of_scope` recognised, injections, latency and neurons, and the changes by right.

*Limits*: passing shows that known failures are solved without known regressions, not that the rule generalises. The missing T5 limits the scientific conclusions; it does not by itself block a product decision about the architecture, which is taken apart and with its own risks. The legal review is still pending and separate.
