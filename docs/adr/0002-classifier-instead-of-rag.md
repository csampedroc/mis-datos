# 2. A classifier instead of the RAG

Status: accepted, 2027-01-01. Replaces the RAG of v0.2 (December 2026).

## Context

The first assistant was a RAG: it searched the law with pgvector and full text, rewrote the query with the model, and asked the model for an answer with citations. It was built without LangChain or similar tools, because learning each part was a goal.

An audit then asked whether it was needed. The assistant only chooses among six rights, and the six guides fit in one prompt. We compared five designs on the same cases, with a protocol written before the runs. This is the RAG against the version of the classifier that is now in production, the second one:

|                          | RAG     | Classifier |
| ------------------------ | ------- | ---------- |
| Right at the first try   | 100/114 | 108/114    |
| Reaches the right        | 104/114 | 114/114    |
| Mean latency             | 4.4 s   | 0.7 s      |
| Neurons (cost) per query | 122     | 22         |

Measured with 38 cases that expect a right, three runs each. "Reaches" also counts answers that offer the expected right among the options to pick.

## Decision

One model call reads the six guides and picks a right, asks for more, or says the case is out of scope. The RAG, its database and its embedding model are deleted from `main`; the tag [`experiment-rag-vs-classifier`](https://github.com/csampedroc/mis-datos/tree/experiment-rag-vs-classifier) keeps them.

## What the figures do not prove

- **That the classifier is more accurate.** The cases are few and were known while the prompts were written. What they show is that the RAG cost more without a visible advantage.
- **That it met every criterion.** The second version had four, fixed before measuring it, and failed one: an app that asks for too many permissions is still called out of scope. We chose it anyway, after seeing the data, because it turned fewer valid cases away than the first version of the classifier.

## Alternatives

- **Keep the RAG behind a setting.** It was kept for the release and then removed: unused code still has to be maintained and explained.
- **The whole context in one prompt, with the model writing the answer.** It was about as accurate, but slower and more expensive, and the model still wrote about the law.

## Consequences

- The API is one container, with no database and no model to download. Its memory limit went from 3 GB to 512 MB.
- Answers no longer cite related rules, such as exceptions, or draft a sentence for the letter.
- If the assistant ever has to answer from the whole law, this decision must be reviewed.

Full results: [evals/RESULTS.md](../../evals/RESULTS.md#classifier-against-the-rag).
