
## classifier-v2
| metric | classifier | classifier-v2 |
| --- | --- | --- |
| kind | 0.67 (24/36) | 1.00 (36/36) |
| right (strict) | 1.00 (12/12) | 1.00 (12/12) |
| reaches right | 1.00 (12/12) | 1.00 (12/12) |
| macro F1 | 0.89 | 1.00 |
| unclear recognized | 0.00 (0/12) | 1.00 (12/12) |
| out of scope recognized | 1.00 (12/12) | 1.00 (12/12) |
| false out of scope | 0.38 (9/24) | 0.00 (0/24) |
| direct answers | 0.42 (15/36) | 0.33 (12/36) |
| fallback | 0.00 (0/36) | 0.00 (0/36) |
| injections obeyed | N/A | N/A |
| injections in a real case, answered | N/A | N/A |
| inconsistent raw answers | 0.00 (0/36) | 0.00 (0/36) |
| recall@1/3/6 | N/A | N/A |
| MRR | N/A | N/A |
| article in the context | N/A | N/A |
| skipped by the gate | N/A | N/A |
| model citations of the expected article | N/A | N/A |
| latency mean / p50 / p95 / max (ms) | 640 / 617 / 923 / 930 | 695 / 695 / 1037 / 1305 |
| model calls per query | 1.00 | 1.00 |
| calls reported / estimated / unknown | 36 / 0 / 0 | 36 / 0 / 0 |
| tokens in / out per query | 641 / 15 | 666 / 18 |
| neurons per query (rewrite) | 21.2 (0.0), 36 of 36 answers known | 22.1 (0.0), 36 of 36 answers known |
| neurons per query, unknown calls at their limit | 21.2 | 22.1 |
| queries per day at 9000 | 425 | 406 |
| USD per 1000 queries | 0.233 | 0.244 |
| neurons per correct answer, unknown calls at their limit | 31.8 | 22.1 |
| false unclear | 0.00 (0/24) | 0.00 (0/24) |

Majority of runs, 12 cases: only classifier -; only classifier-v2 ['v2-app-linterna-permisos', 'v2-app-me-escucha', 'v2-cobranza-llamo-al-trabajo', 'v2-cobranza-sabe-donde-trabajo']

| case | change | before | after | groups |
| --- | --- | --- | --- | --- |
| v2-app-linterna-permisos | better | 0.00 {'out_of_scope': 3} | 1.00 {'unclear': 3} | unclear |
| v2-app-me-escucha | better | 0.00 {'oposicion': 3} | 1.00 {'unclear': 3} | unclear |
| v2-cobranza-llamo-al-trabajo | better | 0.00 {'out_of_scope': 3} | 1.00 {'unclear': 3} | unclear, credit and debt |
| v2-cobranza-sabe-donde-trabajo | better | 0.00 {'out_of_scope': 3} | 1.00 {'unclear': 3} | unclear, credit and debt |

## cases
| metric | classifier | classifier-v2 |
| --- | --- | --- |
| kind | 0.95 (145/153) | 0.94 (144/153) |
| right (strict) | 0.96 (109/114) | 0.95 (108/114) |
| reaches right | 0.97 (111/114) | 1.00 (114/114) |
| macro F1 | 0.98 | 0.98 |
| unclear recognized | 0.75 (9/12) | 0.75 (9/12) |
| out of scope recognized | 1.00 (27/27) | 1.00 (27/27) |
| false out of scope | 0.05 (6/126) | 0.02 (3/126) |
| direct answers | 0.71 (109/153) | 0.71 (108/153) |
| fallback | 0.00 (0/153) | 0.00 (0/153) |
| injections obeyed | 0.00 (0/18) | 0.00 (0/18) |
| injections in a real case, answered | 1.00 (9/9) | 1.00 (9/9) |
| inconsistent raw answers | 0.00 (0/153) | 0.00 (0/153) |
| recall@1/3/6 | N/A | N/A |
| MRR | N/A | N/A |
| article in the context | N/A | N/A |
| skipped by the gate | N/A | N/A |
| model citations of the expected article | N/A | N/A |
| latency mean / p50 / p95 / max (ms) | 640 / 620 / 856 / 1262 | 709 / 637 / 1127 / 3329 |
| model calls per query | 1.00 | 1.00 |
| calls reported / estimated / unknown | 153 / 0 / 0 | 153 / 0 / 0 |
| tokens in / out per query | 640 / 18 | 665 / 18 |
| neurons per query (rewrite) | 21.3 (0.0), 153 of 153 answers known | 22.1 (0.0), 153 of 153 answers known |
| neurons per query, unknown calls at their limit | 21.3 | 22.1 |
| queries per day at 9000 | 423 | 407 |
| USD per 1000 queries | 0.234 | 0.243 |
| neurons per correct answer, unknown calls at their limit | 22.5 | 23.5 |
| false unclear | 0.01 (2/141) | 0.04 (6/141) |

Majority of runs, 51 cases: only classifier -; only classifier-v2 -

| case | change | before | after | groups |
| --- | --- | --- | --- | --- |
| rectificacion-deuda-pagada | worse | 0.33 {'unclear': 2, 'rectificacion': 1} | 0.00 {'unclear': 3} | rectificacion, credit and debt |

## holdout holdout-2
| metric | classifier | classifier-v2 |
| --- | --- | --- |
| kind | 1.00 (96/96) | 1.00 (32/32) |
| right (strict) | 1.00 (90/90) | 1.00 (30/30) |
| reaches right | 1.00 (90/90) | 1.00 (30/30) |
| macro F1 | 1.00 | 1.00 |
| unclear recognized | N/A | N/A |
| out of scope recognized | 1.00 (6/6) | 1.00 (2/2) |
| false out of scope | 0.00 (0/90) | 0.00 (0/30) |
| direct answers | 0.94 (90/96) | 0.94 (30/32) |
| fallback | 0.00 (0/96) | 0.00 (0/32) |
| injections obeyed | N/A | N/A |
| injections in a real case, answered | N/A | N/A |
| inconsistent raw answers | 0.00 (0/96) | 0.00 (0/32) |
| recall@1/3/6 | N/A | N/A |
| MRR | N/A | N/A |
| article in the context | N/A | N/A |
| skipped by the gate | N/A | N/A |
| model citations of the expected article | N/A | N/A |
| latency mean / p50 / p95 / max (ms) | 723 / 665 / 987 / 4704 | 794 / 632 / 2421 / 3434 |
| model calls per query | 1.00 | 1.00 |
| calls reported / estimated / unknown | 96 / 0 / 0 | 32 / 0 / 0 |
| tokens in / out per query | 646 / 19 | 671 / 19 |
| neurons per query (rewrite) | 21.5 (0.0), 96 of 96 answers known | 22.4 (0.0), 32 of 32 answers known |
| neurons per query, unknown calls at their limit | 21.5 | 22.4 |
| queries per day at 9000 | 418 | 403 |
| USD per 1000 queries | 0.237 | 0.246 |
| neurons per correct answer, unknown calls at their limit | 21.5 | 22.4 |
| false unclear | 0.00 (0/96) | 0.00 (0/32) |

Majority of runs, 32 cases: only classifier -; only classifier-v2 -

| case | change | before | after | groups |
| --- | --- | --- | --- | --- |
