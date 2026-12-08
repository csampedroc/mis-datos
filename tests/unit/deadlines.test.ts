import { describe, expect, it } from 'vitest';
import {
  addBusinessDays,
  addCalendarDays,
  computeDeadline,
  missingHolidayYears,
} from '../../src/lib/deadlines';

const fixtureHolidays = ['2026-12-08', '2026-12-25', '2027-01-01'];

describe('addCalendarDays', () => {
  it('crosses the year end', () => {
    expect(addCalendarDays('2026-12-20', 15)).toBe('2027-01-04');
  });
});

describe('addBusinessDays', () => {
  it.each([
    ['skips the weekend', '2026-12-04', 3, [], '2026-12-09'],
    ['skips a holiday', '2026-12-04', 3, fixtureHolidays, '2026-12-10'],
    ['crosses the year end with holidays', '2026-12-24', 15, fixtureHolidays, '2027-01-18'],
  ])('%s', (_case, start, days, list, expected) => {
    expect(addBusinessDays(start, days, list)).toBe(expected);
  });
});

describe('computeDeadline', () => {
  it('uses the latest interpretation as the prudent date for 15 days', () => {
    expect(
      computeDeadline({ days: 15, count: 'calendar_or_business' }, '2026-12-24', fixtureHolidays),
    ).toEqual({
      calendar: '2027-01-08',
      business: '2027-01-18',
      earliest: '2027-01-08',
      prudent: '2027-01-18',
    });
  });

  it('counts only business days for suspension', () => {
    expect(computeDeadline({ days: 3, count: 'business' }, '2026-12-04', fixtureHolidays)).toEqual({
      calendar: null,
      business: '2026-12-10',
      earliest: '2026-12-10',
      prudent: '2026-12-10',
    });
  });

  it('rejects an invalid date', () => {
    expect(() => computeDeadline({ days: 3, count: 'business' }, '2026-13-40', [])).toThrow();
  });
});

describe('missingHolidayYears', () => {
  it.each([
    ['2026-12-24', '2027-01-18', ['2026', '2027'], []],
    ['2027-12-20', '2028-01-10', ['2026', '2027'], ['2028']],
    ['2025-12-20', '2026-01-10', ['2026', '2027'], ['2025']],
  ])('from %s to %s with %j loaded', (from, to, loaded, missing) => {
    expect(missingHolidayYears(from, to, loaded)).toEqual(missing);
  });
});
