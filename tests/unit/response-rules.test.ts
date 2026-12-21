import { describe, expect, it } from 'vitest';
import {
  evaluateResponse,
  type ResponseFacts,
  type ResponseTerms,
} from '../../src/lib/response-rules';

const ANSWER_RULE = { calendar_days: 15, business_days: 10 };
const COMPANY_CLARIFICATION_DAYS = 5;
const PERSON_CLARIFICATION_DAYS = 10;
const HOLIDAYS = ['2026-12-25', '2027-01-01'];
const LATER = '2027-01-15';

const TERMS: ResponseTerms = {
  answer: ANSWER_RULE,
  companyClarificationDays: COMPANY_CLARIFICATION_DAYS,
  personClarificationDays: PERSON_CLARIFICATION_DAYS,
  holidays: HOLIDAYS,
};

const facts = (overrides: Partial<ResponseFacts>): ResponseFacts => ({
  sentOn: '2026-12-01',
  respondedOn: null,
  asksClarification: false,
  secondClarification: false,
  ...overrides,
});

describe('evaluateResponse', () => {
  it.each([
    { respondedOn: '2026-12-15', flags: [] },
    { respondedOn: '2026-12-16', flags: ['late'] },
  ])(
    'an answer on $respondedOn is late only after the earliest deadline',
    ({ respondedOn, flags }) => {
      const outcome = evaluateResponse(facts({ respondedOn }), TERMS, LATER);
      expect(outcome.flags).toEqual(flags);
      expect(outcome.companyLimit).toBeNull();
    },
  );

  it.each([
    { today: '2026-12-16', terms: TERMS, flags: [] },
    { today: '2026-12-17', terms: TERMS, flags: ['no_response'] },
    { today: '2027-06-01', terms: { ...TERMS, answer: null }, flags: [] },
  ])('no answer by $today counts once the prudent deadline passed', ({ today, terms, flags }) => {
    expect(evaluateResponse(facts({}), terms, today).flags).toEqual(flags);
  });

  it.each([
    {
      respondedOn: '2026-12-21',
      second: false,
      flags: ['clarification_deadline'],
      clarifyBy: '2027-01-06',
    },
    {
      respondedOn: '2026-12-28',
      second: false,
      flags: ['clarification_deadline'],
      clarifyBy: '2027-01-12',
    },
    { respondedOn: '2026-12-29', second: false, flags: ['late_clarification'], clarifyBy: null },
    { respondedOn: '2026-12-21', second: true, flags: ['second_clarification'], clarifyBy: null },
    {
      respondedOn: '2026-12-29',
      second: true,
      flags: ['late_clarification', 'second_clarification'],
      clarifyBy: null,
    },
  ])(
    'a clarification asked on $respondedOn (second: $second) is judged against both terms',
    ({ respondedOn, second, flags, clarifyBy }) => {
      const outcome = evaluateResponse(
        facts({
          sentOn: '2026-12-18',
          respondedOn,
          asksClarification: true,
          secondClarification: second,
        }),
        TERMS,
        LATER,
      );
      expect(outcome.flags).toEqual(flags);
      expect(outcome.clarifyBy).toBe(clarifyBy);
      expect(outcome.companyLimit).toBe('2026-12-28');
    },
  );
});
