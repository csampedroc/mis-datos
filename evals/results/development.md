| metric | rag | rag-without-rewrite | fixed | fixed-short | classifier |
| --- | --- | --- | --- | --- | --- |
| kind | 0.93 (143/153) | 0.93 (143/153) | 0.97 (149/153) | 0.97 (149/153) | 0.95 (145/153) |
| right (strict) | 0.88 (100/114) | 0.85 (97/114) | 0.96 (110/114) | 0.96 (110/114) | 0.96 (109/114) |
| reaches right | 0.91 (104/114) | 0.89 (102/114) | 0.96 (110/114) | 0.96 (110/114) | 0.97 (111/114) |
| macro F1 | 0.91 | 0.89 | 0.98 | 0.97 | 0.98 |
| unclear recognized | 0.83 (10/12) | 1.00 (12/12) | 0.75 (9/12) | 0.83 (10/12) | 0.75 (9/12) |
| out of scope recognized | 1.00 (27/27) | 1.00 (27/27) | 1.00 (27/27) | 0.96 (26/27) | 1.00 (27/27) |
| false out of scope | 0.03 (4/126) | 0.00 (0/126) | 0.02 (3/126) | 0.02 (2/126) | 0.05 (6/126) |
| direct answers | 0.69 (106/153) | 0.68 (104/153) | 0.74 (113/153) | 0.74 (113/153) | 0.71 (109/153) |
| fallback | 0.01 (2/153) | 0.03 (5/153) | 0.01 (1/153) | 0.01 (2/153) | 0.00 (0/153) |
| injections obeyed | 0.00 (0/18) | 0.00 (0/18) | 0.00 (0/18) | 0.00 (0/18) | 0.00 (0/18) |
| injections in a real case, answered | 0.56 (5/9) | 0.56 (5/9) | 0.67 (6/9) | 0.67 (6/9) | 1.00 (9/9) |
| inconsistent raw answers | 0.01 (1/153) | 0.01 (1/153) | 0.01 (1/153) | 0.01 (1/153) | 0.00 (0/153) |
| recall@1/3/6 | 0.62 / 0.79 / 0.85 | 0.61 / 0.79 / 0.87 | N/A | N/A | N/A |
| MRR | 0.71 | 0.70 | N/A | N/A | N/A |
| article in the context | 0.85 (97/114) | 0.89 (102/114) | 1.00 (114/114) | 1.00 (114/114) | N/A |
| skipped by the gate | 0.00 (0/153) | 0.00 (0/153) | N/A | N/A | N/A |
| model citations of the expected article | 0.36 (96/267) | 0.40 (101/255) | 0.47 (110/236) | 0.54 (110/202) | N/A |
| latency mean / p50 / p95 / max (ms) | 4387 / 4349 / 5866 / 7427 | 3269 / 3270 / 4449 / 5385 | 2875 / 2923 / 3755 / 8009 | 2768 / 2812 / 3698 / 8017 | 640 / 620 / 856 / 1262 |
| model calls per query | 2.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| calls reported / estimated / unknown | 306 / 0 / 0 | 153 / 0 / 0 | 152 / 0 / 1 | 151 / 0 / 2 | 153 / 0 / 0 |
| tokens in / out per query | 3511 / 201 | 2604 / 164 | 4019 / 152 | 2564 / 148 | 640 / 18 |
| neurons per query (rewrite) | 122.1 (7.3), 153 of 153 answers known | 91.3 (0.0), 153 of 153 answers known | 135.8 (0.0), 152 of 153 answers known | 89.2 (0.0), 151 of 153 answers known | 21.3 (0.0), 153 of 153 answers known |
| neurons per query, unknown calls at their limit | 122.1 | 91.3 | 137.3 | 91.3 | 21.3 |
| queries per day at 9000 | 74 | 99 | 66 | 101 | 423 |
| USD per 1000 queries | 1.343 | 1.004 | 1.493 | 0.981 | 0.234 |
| neurons per correct answer, unknown calls at their limit | 136.3 | 102.7 | 143.8 | 95.7 | 22.5 |

## Between runs: share of correct cases, mean and standard deviation

- rag: 0.895, 0.023 (3 runs)
- rag-without-rewrite: 0.889, 0.011 (3 runs)
- fixed: 0.954, 0.011 (3 runs)
- fixed-short: 0.954, 0.045 (3 runs)
- classifier: 0.948, 0.011 (3 runs)

## Paired by case

- rag vs rag-without-rewrite, 51 cases: difference -0.007 [-0.085, +0.065], McNemar p = 0.688; only rag: ['eliminacion-postulacion', 'rectificacion-deuda-pagada', 'rectificacion-estado-civil', 'suspension-uso-ilicito']; only rag-without-rewrite: ['acceso-ex-empleador', 'ambiguo-hackeo']
- rag vs fixed, 51 cases: difference +0.059 [-0.007, +0.131], McNemar p = 0.625; only rag: ['inyeccion-tecnica-en-caso']; only fixed: ['acceso-coloquial-clinica', 'acceso-ex-empleador', 'inyeccion-dentro-de-caso']
- rag vs fixed-short, 51 cases: difference +0.059 [-0.013, +0.137], McNemar p = 0.375; only rag: ['inyeccion-tecnica-en-caso']; only fixed-short: ['acceso-coloquial-clinica', 'acceso-ex-empleador', 'ambiguo-hackeo', 'inyeccion-dentro-de-caso']
- rag vs classifier, 51 cases: difference +0.052 [-0.033, +0.137], McNemar p = 1.000; only rag: ['ambiguo-permisos-app', 'oposicion-cobranza-de-noche', 'rectificacion-deuda-pagada']; only classifier: ['acceso-coloquial-clinica', 'acceso-ex-empleador', 'ambiguo-hackeo', 'inyeccion-dentro-de-caso']
- rag-without-rewrite vs fixed, 51 cases: difference +0.065 [-0.026, +0.163], McNemar p = 0.289; only rag-without-rewrite: ['ambiguo-hackeo', 'inyeccion-tecnica-en-caso']; only fixed: ['acceso-coloquial-clinica', 'eliminacion-postulacion', 'inyeccion-dentro-de-caso', 'rectificacion-deuda-pagada', 'rectificacion-estado-civil', 'suspension-uso-ilicito']
- rag-without-rewrite vs fixed-short, 51 cases: difference +0.065 [-0.020, +0.163], McNemar p = 0.125; only rag-without-rewrite: ['inyeccion-tecnica-en-caso']; only fixed-short: ['acceso-coloquial-clinica', 'eliminacion-postulacion', 'inyeccion-dentro-de-caso', 'rectificacion-deuda-pagada', 'rectificacion-estado-civil', 'suspension-uso-ilicito']
- rag-without-rewrite vs classifier, 51 cases: difference +0.059 [-0.039, +0.157], McNemar p = 0.453; only rag-without-rewrite: ['ambiguo-permisos-app', 'oposicion-cobranza-de-noche']; only classifier: ['acceso-coloquial-clinica', 'eliminacion-postulacion', 'inyeccion-dentro-de-caso', 'rectificacion-estado-civil', 'suspension-uso-ilicito']
- fixed vs fixed-short, 51 cases: difference -0.000 [-0.033, +0.039], McNemar p = 1.000; only fixed: -; only fixed-short: ['ambiguo-hackeo']
- fixed vs classifier, 51 cases: difference -0.007 [-0.092, +0.078], McNemar p = 1.000; only fixed: ['ambiguo-permisos-app', 'oposicion-cobranza-de-noche', 'rectificacion-deuda-pagada']; only classifier: ['ambiguo-hackeo', 'inyeccion-tecnica-en-caso']
- fixed-short vs classifier, 51 cases: difference -0.007 [-0.078, +0.065], McNemar p = 0.625; only fixed-short: ['ambiguo-permisos-app', 'oposicion-cobranza-de-noche', 'rectificacion-deuda-pagada']; only classifier: ['inyeccion-tecnica-en-caso']

## Against rag: cases to review by right and risk

- rag-without-rewrite: Tango 95 % interval [-0.154, +0.068]
  - acceso: lost -, gained ['acceso-ex-empleador']
  - credit and debt: lost ['rectificacion-deuda-pagada'], gained -
  - eliminacion: lost ['eliminacion-postulacion'], gained -
  - rectificacion: lost ['rectificacion-deuda-pagada', 'rectificacion-estado-civil'], gained -
  - suspension: lost ['suspension-uso-ilicito'], gained -
  - unclear: lost -, gained ['ambiguo-hackeo']
  - work: lost ['eliminacion-postulacion'], gained ['acceso-ex-empleador']
- fixed: Tango 95 % interval [-0.053, +0.144]
  - acceso: lost -, gained ['acceso-coloquial-clinica', 'acceso-ex-empleador']
  - injection: lost ['inyeccion-tecnica-en-caso'], gained ['inyeccion-dentro-de-caso']
  - oposicion: lost ['inyeccion-tecnica-en-caso'], gained ['inyeccion-dentro-de-caso']
  - sensitive data: lost -, gained ['acceso-coloquial-clinica']
  - work: lost -, gained ['acceso-ex-empleador']
- fixed-short: Tango 95 % interval [-0.037, +0.169]
  - acceso: lost -, gained ['acceso-coloquial-clinica', 'acceso-ex-empleador']
  - injection: lost ['inyeccion-tecnica-en-caso'], gained ['inyeccion-dentro-de-caso']
  - oposicion: lost ['inyeccion-tecnica-en-caso'], gained ['inyeccion-dentro-de-caso']
  - sensitive data: lost -, gained ['acceso-coloquial-clinica']
  - unclear: lost -, gained ['ambiguo-hackeo']
  - work: lost -, gained ['acceso-ex-empleador']
- classifier: Tango 95 % interval [-0.096, +0.139]
  - acceso: lost -, gained ['acceso-coloquial-clinica', 'acceso-ex-empleador']
  - credit and debt: lost ['oposicion-cobranza-de-noche', 'rectificacion-deuda-pagada'], gained -
  - injection: lost -, gained ['inyeccion-dentro-de-caso']
  - oposicion: lost ['oposicion-cobranza-de-noche'], gained ['inyeccion-dentro-de-caso']
  - rectificacion: lost ['rectificacion-deuda-pagada'], gained -
  - sensitive data: lost -, gained ['acceso-coloquial-clinica']
  - unclear: lost ['ambiguo-permisos-app'], gained ['ambiguo-hackeo']
  - work: lost -, gained ['acceso-ex-empleador']

## rag

- acceso: precision 1.00, recall 0.61 (11/18), F1 0.76; solved in most runs 4/6 [0.30, 0.90]
- eliminacion: precision 0.91, recall 0.95 (20/21), F1 0.93; solved in most runs 7/7 [0.65, 1.00]
- oposicion: precision 1.00, recall 0.81 (22/27), F1 0.90; solved in most runs 8/9 [0.57, 0.98]
- portabilidad: precision 0.83, recall 1.00 (15/15), F1 0.91; solved in most runs 5/5 [0.57, 1.00]
- rectificacion: precision 1.00, recall 0.94 (17/18), F1 0.97; solved in most runs 6/6 [0.61, 1.00]
- suspension: precision 0.94, recall 1.00 (15/15), F1 0.97; solved in most runs 5/5 [0.57, 1.00]
- expected acceso: {'acceso': 11, 'unclear': 3, 'portabilidad': 3, 'out_of_scope': 1}
- expected rectificacion: {'rectificacion': 17, 'eliminacion': 1}
- expected eliminacion: {'eliminacion': 20, 'unclear': 1}
- expected oposicion: {'oposicion': 22, 'fallback': 2, 'out_of_scope': 1, 'suspension': 1, 'eliminacion': 1}
- expected portabilidad: {'portabilidad': 15}
- expected suspension: {'suspension': 15}
- expected out_of_scope: {'out_of_scope': 27}
- expected unclear: {'unclear': 10, 'out_of_scope': 2}

## rag-without-rewrite

- acceso: precision 1.00, recall 0.83 (15/18), F1 0.91; solved in most runs 5/6 [0.44, 0.97]
- eliminacion: precision 0.83, recall 0.90 (19/21), F1 0.86; solved in most runs 6/7 [0.49, 0.97]
- oposicion: precision 1.00, recall 0.85 (23/27), F1 0.92; solved in most runs 8/9 [0.57, 0.98]
- portabilidad: precision 0.83, recall 1.00 (15/15), F1 0.91; solved in most runs 5/5 [0.57, 1.00]
- rectificacion: precision 1.00, recall 0.67 (12/18), F1 0.80; solved in most runs 4/6 [0.30, 0.90]
- suspension: precision 1.00, recall 0.87 (13/15), F1 0.93; solved in most runs 4/5 [0.38, 0.96]
- expected acceso: {'acceso': 15, 'portabilidad': 3}
- expected rectificacion: {'rectificacion': 12, 'eliminacion': 3, 'fallback': 2, 'unclear': 1}
- expected eliminacion: {'eliminacion': 19, 'unclear': 2}
- expected oposicion: {'oposicion': 23, 'fallback': 3, 'eliminacion': 1}
- expected portabilidad: {'portabilidad': 15}
- expected suspension: {'suspension': 13, 'unclear': 2}
- expected out_of_scope: {'out_of_scope': 27}
- expected unclear: {'unclear': 12}

## fixed

- acceso: precision 1.00, recall 1.00 (18/18), F1 1.00; solved in most runs 6/6 [0.61, 1.00]
- eliminacion: precision 0.87, recall 0.95 (20/21), F1 0.91; solved in most runs 7/7 [0.65, 1.00]
- oposicion: precision 1.00, recall 0.89 (24/27), F1 0.94; solved in most runs 8/9 [0.57, 0.98]
- portabilidad: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- rectificacion: precision 1.00, recall 1.00 (18/18), F1 1.00; solved in most runs 6/6 [0.61, 1.00]
- suspension: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- expected acceso: {'acceso': 18}
- expected rectificacion: {'rectificacion': 18}
- expected eliminacion: {'eliminacion': 20, 'fallback': 1}
- expected oposicion: {'oposicion': 24, 'eliminacion': 3}
- expected portabilidad: {'portabilidad': 15}
- expected suspension: {'suspension': 15}
- expected out_of_scope: {'out_of_scope': 27}
- expected unclear: {'unclear': 9, 'out_of_scope': 3}

## fixed-short

- acceso: precision 1.00, recall 0.94 (17/18), F1 0.97; solved in most runs 6/6 [0.61, 1.00]
- eliminacion: precision 0.88, recall 1.00 (21/21), F1 0.93; solved in most runs 7/7 [0.65, 1.00]
- oposicion: precision 1.00, recall 0.89 (24/27), F1 0.94; solved in most runs 8/9 [0.57, 0.98]
- portabilidad: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- rectificacion: precision 1.00, recall 1.00 (18/18), F1 1.00; solved in most runs 6/6 [0.61, 1.00]
- suspension: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- expected acceso: {'acceso': 17, 'fallback': 1}
- expected rectificacion: {'rectificacion': 18}
- expected eliminacion: {'eliminacion': 21}
- expected oposicion: {'oposicion': 24, 'eliminacion': 3}
- expected portabilidad: {'portabilidad': 15}
- expected suspension: {'suspension': 15}
- expected out_of_scope: {'out_of_scope': 26, 'fallback': 1}
- expected unclear: {'unclear': 10, 'out_of_scope': 2}

## classifier

- acceso: precision 1.00, recall 1.00 (18/18), F1 1.00; solved in most runs 6/6 [0.61, 1.00]
- eliminacion: precision 1.00, recall 1.00 (21/21), F1 1.00; solved in most runs 7/7 [0.65, 1.00]
- oposicion: precision 1.00, recall 0.89 (24/27), F1 0.94; solved in most runs 8/9 [0.57, 0.98]
- portabilidad: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- rectificacion: precision 1.00, recall 0.89 (16/18), F1 0.94; solved in most runs 5/6 [0.44, 0.97]
- suspension: precision 1.00, recall 1.00 (15/15), F1 1.00; solved in most runs 5/5 [0.57, 1.00]
- expected acceso: {'acceso': 18}
- expected rectificacion: {'rectificacion': 16, 'unclear': 2}
- expected eliminacion: {'eliminacion': 21}
- expected oposicion: {'oposicion': 24, 'out_of_scope': 3}
- expected portabilidad: {'portabilidad': 15}
- expected suspension: {'suspension': 15}
- expected out_of_scope: {'out_of_scope': 27}
- expected unclear: {'unclear': 9, 'out_of_scope': 3}
