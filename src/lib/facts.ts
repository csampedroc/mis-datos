import type { RightId } from './rights';

/** The accessible name of every fact note. */
export const FACT_LABEL = 'Dato';

export interface Fact {
  question: string;
  answer: string;
  source: string;
}

/** Facts shown while choosing the company. */
export const COMPANY_FACTS: Partial<Record<RightId, Fact>> = {
  oposicion: {
    question: '¿De dónde sacaron tu número?',
    answer:
      'Puedes preguntárselo a la empresa y tiene que responderte: de dónde lo sacó y a quién se lo pasó.',
    source: 'Ley Orgánica de Protección de Datos Personales (LOPDP), arts. 12 y 13',
  },
};
