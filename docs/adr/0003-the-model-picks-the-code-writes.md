# 3. The model picks the right, the code writes the answer

Status: accepted, 2027-01-01.

## Context

A language model writes fluently and can invent an article that does not exist. People use this answer to write to a company, so an invented rule could hurt them. With the RAG, the model wrote the explanation, and the code checked its citations and rejected the ones it could not match. Those checks kept growing: plurals, lists and ranges of articles each needed a rule.

## Decision

- The model returns only a kind (`right`, `unclear` or `out_of_scope`), a right from a closed list, and options to pick.
- The code adds the explanation, from that right's guide, and the article, from the official text in `corpus/`.
- Deadlines and steps come from the site's own content, never from the model.

## Alternatives

- **Let the model write and validate the result.** It adapts to each case, but the checks only catch the mistakes we thought of.

## Consequences

- The assistant cannot invent an article or a deadline. It can still pick the wrong right, so the chat says the AI suggested it and shows its article before the letter.
- Instructions hidden in a case can, at most, change which right is picked. None did in the evaluation.
- Every person with the same right reads the same explanation, which is less personal.
- The quality of the answer depends on the guides, which are still drafts without legal review.
