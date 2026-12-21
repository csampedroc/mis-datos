import { parseIsoDate } from './dates';
import {
  addBusinessDays,
  computeDeadline,
  type DeadlineResult,
  type DeadlineRule,
} from './deadlines';

export type RuleFlag =
  'late' | 'no_response' | 'late_clarification' | 'second_clarification' | 'clarification_deadline';

/** What the person tells about their request and the company's answer, as ISO dates. */
export interface ResponseFacts {
  sentOn: string;
  respondedOn: string | null;
  asksClarification: boolean;
  secondClarification: boolean;
}

/** Terms that apply; answer is null when the right has no verified deadline. */
export interface ResponseTerms {
  answer: DeadlineRule | null;
  companyClarificationDays: number;
  personClarificationDays: number;
  holidays: readonly string[];
}

export const DATE_ERRORS = {
  sentOn: 'Elige la fecha en que enviaste tu solicitud.',
  respondedOn: 'Elige la fecha en que la empresa respondió.',
  order: 'La respuesta no puede ser anterior a tu solicitud.',
  future: 'La fecha no puede ser posterior a hoy.',
};

export interface DateError {
  field: 'sentOn' | 'respondedOn';
  text: string;
}

const isDate = (value: string) => {
  try {
    parseIsoDate(value);
    return true;
  } catch {
    return false;
  }
};

/** First problem with the dates the person typed, or null when they can be checked. */
export function findDateError(
  { sentOn, respondedOn }: Pick<ResponseFacts, 'sentOn' | 'respondedOn'>,
  today: string,
): DateError | null {
  if (!isDate(sentOn)) return { field: 'sentOn', text: DATE_ERRORS.sentOn };
  if (sentOn > today) return { field: 'sentOn', text: DATE_ERRORS.future };
  if (respondedOn === null) return null;
  if (!isDate(respondedOn)) return { field: 'respondedOn', text: DATE_ERRORS.respondedOn };
  if (respondedOn < sentOn) return { field: 'respondedOn', text: DATE_ERRORS.order };
  if (respondedOn > today) return { field: 'respondedOn', text: DATE_ERRORS.future };
  return null;
}

export interface RuleOutcome {
  flags: RuleFlag[];
  answerDeadline: DeadlineResult | null;
  companyLimit: string | null;
  clarifyBy: string | null;
}

/** Date-only findings about a company's answer, computed without leaving the device. */
export function evaluateResponse(
  facts: ResponseFacts,
  terms: ResponseTerms,
  today: string,
): RuleOutcome {
  const answerDeadline =
    terms.answer && computeDeadline(terms.answer, facts.sentOn, terms.holidays);
  const outcome = (
    flags: RuleFlag[],
    companyLimit: string | null = null,
    clarifyBy: string | null = null,
  ) => ({ flags, answerDeadline, companyLimit, clarifyBy });
  if (!facts.respondedOn)
    return outcome(answerDeadline && today > answerDeadline.prudent ? ['no_response'] : []);
  if (!facts.asksClarification)
    return outcome(answerDeadline && facts.respondedOn > answerDeadline.earliest ? ['late'] : []);
  const companyLimit = addBusinessDays(
    facts.sentOn,
    terms.companyClarificationDays,
    terms.holidays,
  );
  const flags: RuleFlag[] = [];
  if (facts.respondedOn > companyLimit) flags.push('late_clarification');
  if (facts.secondClarification) flags.push('second_clarification');
  if (flags.length) return outcome(flags, companyLimit);
  const clarifyBy = addBusinessDays(
    facts.respondedOn,
    terms.personClarificationDays,
    terms.holidays,
  );
  return outcome(['clarification_deadline'], companyLimit, clarifyBy);
}
