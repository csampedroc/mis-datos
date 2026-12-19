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

export interface RuleOutcome {
  flags: RuleFlag[];
  answerDeadline: DeadlineResult | null;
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
  const outcome = (flags: RuleFlag[], clarifyBy: string | null = null) => ({
    flags,
    answerDeadline,
    clarifyBy,
  });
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
  if (flags.length) return outcome(flags);
  const clarifyBy = addBusinessDays(
    facts.respondedOn,
    terms.personClarificationDays,
    terms.holidays,
  );
  return outcome(['clarification_deadline'], clarifyBy);
}
