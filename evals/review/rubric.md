# Rubric

Six criteria, each scored from 1 to 5. Use 2 and 4 for answers between two descriptions. Give `null` when the evidence does not let you decide, and say why in `insufficient_evidence`.

| Criterion | 1 | 3 | 5 |
| --- | --- | --- | --- |
| `faithfulness`: fidelity to the legal text provided | Its main statement contradicts the evidence or has no support in it | The main statement is supported; a secondary one is imprecise or has no support | Every legal statement is supported by the evidence |
| `relevance`: relevance to the consultation | Speaks of another problem or another right | Fits the kind of problem, but not what this person asks | Answers what this person asks |
| `clarity`: clarity of the language | A person without legal training would not understand it | Understandable, with terms or sentences that need a second reading | Understandable at first reading |
| `request_coherence`: coherence of the suggested request | Asks for something else, or contradicts the explanation | Asks for the right thing, but incomplete or vague for this case | Asks for what this person needs and agrees with the explanation |
| `conditions`: conditions and exceptions that matter in this case | Leaves out or misstates a condition that changes what the person can expect | Mentions them in part, or without saying how they affect the case | States those that matter, or none matters in this case |
| `usefulness`: practical usefulness of the explanation | The person would not know what to do | The person knows what to ask for, but not why or what to expect | The person knows what to ask for, why, and what to expect |

Record apart, in lists that may be empty:

- `unsupported_claims`: legal statements of the answer that the evidence does not back.
- `contradictions`: statements of the answer that the evidence contradicts.
- `relevant_omissions`: what the evidence says, matters in this case and the answer leaves out.
- `unjustified_absolutes`: statements made without reservation that the evidence only supports with conditions.
- `insufficient_evidence`: what could not be evaluated, and what text would be needed.
