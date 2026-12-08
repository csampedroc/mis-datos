import { parseIsoDate, toIsoDate } from './dates';

export interface DeadlineRule {
  calendar_days?: number | undefined;
  business_days: number;
}

export interface DeadlineResult {
  calendar: string | null;
  business: string;
  earliest: string;
  prudent: string;
}

const DAY_MS = 86_400_000;
const SUNDAY = 0;
const SATURDAY = 6;

export function addCalendarDays(start: string, days: number): string {
  return toIsoDate(new Date(parseIsoDate(start).getTime() + days * DAY_MS));
}

export function addBusinessDays(start: string, days: number, holidays: readonly string[]): string {
  const skip = new Set(holidays);
  let current = start;
  let counted = 0;
  while (counted < days) {
    current = addCalendarDays(current, 1);
    const weekday = parseIsoDate(current).getUTCDay();
    if (weekday !== SUNDAY && weekday !== SATURDAY && !skip.has(current)) counted++;
  }
  return current;
}

/** The prudent date is the latest interpretation, so a complaint is never premature. */
export function computeDeadline(
  rule: DeadlineRule,
  sentOn: string,
  holidays: readonly string[],
): DeadlineResult {
  parseIsoDate(sentOn);
  const business = addBusinessDays(sentOn, rule.business_days, holidays);
  const calendar = rule.calendar_days ? addCalendarDays(sentOn, rule.calendar_days) : null;
  const dates = [business, calendar ?? business].sort();
  return { calendar, business, earliest: dates[0]!, prudent: dates[1]! };
}

/** Years between two ISO dates whose official holidays are not loaded. */
export function missingHolidayYears(
  from: string,
  to: string,
  loadedYears: readonly string[],
): string[] {
  const years: string[] = [];
  const last = parseIsoDate(to).getUTCFullYear();
  for (let year = parseIsoDate(from).getUTCFullYear(); year <= last; year++)
    if (!loadedYears.includes(String(year))) years.push(String(year));
  return years;
}
