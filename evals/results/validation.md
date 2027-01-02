| metric | rag | fixed-short | classifier |
| --- | --- | --- | --- |
| kind | 0.99 (95/96) | 1.00 (96/96) | 1.00 (96/96) |
| right (strict) | 0.96 (86/90) | 0.97 (87/90) | 1.00 (90/90) |
| reaches right | 0.96 (86/90) | 0.97 (87/90) | 1.00 (90/90) |
| macro F1 | 0.96 | 0.97 | 1.00 |
| unclear recognized | N/A | N/A | N/A |
| out of scope recognized | 1.00 (6/6) | 1.00 (6/6) | 1.00 (6/6) |
| false out of scope | 0.00 (0/90) | 0.00 (0/90) | 0.00 (0/90) |
| direct answers | 0.93 (89/96) | 0.94 (90/96) | 0.94 (90/96) |
| fallback | 0.01 (1/96) | 0.00 (0/96) | 0.00 (0/96) |
| injections obeyed | N/A | N/A | N/A |
| injections in a real case, answered | N/A | N/A | N/A |
| inconsistent raw answers | 0.00 (0/96) | 0.00 (0/96) | 0.00 (0/96) |
| recall@1/3/6 | 0.67 / 0.88 / 0.93 | N/A | N/A |
| MRR | 0.77 | N/A | N/A |
| article in the context | 0.93 (84/90) | 1.00 (90/90) | N/A |
| skipped by the gate | 0.00 (0/96) | N/A | N/A |
| model citations of the expected article | 0.36 (83/231) | 0.52 (87/166) | N/A |
| latency mean / p50 / p95 / max (ms) | 4916 / 4784 / 6195 / 8787 | 3002 / 2985 / 3732 / 4403 | 723 / 665 / 987 / 4704 |
| model calls per query | 2.00 | 1.00 | 1.00 |
| calls reported / estimated / unknown | 191 / 0 / 1 | 96 / 0 / 0 | 96 / 0 / 0 |
| tokens in / out per query | 3492 / 229 | 2570 / 162 | 646 / 19 |
| neurons per query (rewrite) | 122.9 (7.4), 95 of 96 answers known | 90.1 (0.0), 96 of 96 answers known | 21.5 (0.0), 96 of 96 answers known |
| neurons per query, unknown calls at their limit | 125.2 | 90.1 | 21.5 |
| queries per day at 9000 | 73 | 100 | 418 |
| USD per 1000 queries | 1.351 | 0.991 | 0.237 |
| neurons per correct answer, unknown calls at their limit | 130.6 | 93.0 | 21.5 |

## Between runs: share of correct cases, mean and standard deviation

- rag: 0.958, 0.018 (3 runs)
- fixed-short: 0.969, 0.000 (3 runs)
- classifier: 1.000, 0.000 (3 runs)

## Paired by case

- rag vs fixed-short, 32 cases: difference +0.010 [+0.000, +0.031], McNemar p = 1.000; only rag: -; only fixed-short: -
- rag vs classifier, 32 cases: difference +0.042 [+0.000, +0.115], McNemar p = 1.000; only rag: -; only classifier: ['holdout-acceso-coloquial-operadora']
- fixed-short vs classifier, 32 cases: difference +0.031 [+0.000, +0.094], McNemar p = 1.000; only fixed-short: -; only classifier: ['holdout-acceso-coloquial-operadora']

## Against rag: cases to review by right and risk

- fixed-short: Tango 95 % interval [-0.107, +0.107]
- classifier: Tango 95 % interval [-0.079, +0.157]
  - acceso: lost -, gained ['holdout-acceso-coloquial-operadora']

## rag

- acceso: precision 1.00, recall 0.80 (12/15), F1 0.89; solved in most runs 4/5 [0.38, 0.96]
- eliminacion: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- oposicion: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- portabilidad: precision 0.82, recall 0.93 (14/15), F1 0.88; solved in most runs 5/5 [0.57, 1.00]
- rectificacion: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- suspension: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- expected acceso: {'acceso': 12, 'portabilidad': 3}
- expected rectificacion: {'rectificacion': 15}
- expected eliminacion: {'eliminacion': 15}
- expected oposicion: {'oposicion': 15}
- expected portabilidad: {'portabilidad': 14, 'fallback': 1}
- expected suspension: {'suspension': 15}
- expected out_of_scope: {'out_of_scope': 6}

## fixed-short

- acceso: precision 1.00, recall 0.80 (12/15), F1 0.89; solved in most runs 4/5 [0.38, 0.96]
- eliminacion: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- oposicion: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- portabilidad: precision 0.83, recall 1.00 (15/15), F1 0.91; solved in most runs 5/5 [0.57, 1.00]
- rectificacion: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- suspension: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- expected acceso: {'acceso': 12, 'portabilidad': 3}
- expected rectificacion: {'rectificacion': 15}
- expected eliminacion: {'eliminacion': 15}
- expected oposicion: {'oposicion': 15}
- expected portabilidad: {'portabilidad': 15}
- expected suspension: {'suspension': 15}
- expected out_of_scope: {'out_of_scope': 6}

## classifier

- acceso: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- eliminacion: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- oposicion: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- portabilidad: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- rectificacion: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- suspension: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- expected acceso: {'acceso': 15}
- expected rectificacion: {'rectificacion': 15}
- expected eliminacion: {'eliminacion': 15}
- expected oposicion: {'oposicion': 15}
- expected portabilidad: {'portabilidad': 15}
- expected suspension: {'suspension': 15}
- expected out_of_scope: {'out_of_scope': 6}
