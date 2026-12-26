export const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_LENGTH = 'YYYY-MM-DD'.length;
const MS_PER_MINUTE = 60_000;
export const MS_PER_DAY = 86_400_000;

/** Parses YYYY-MM-DD as a UTC date, so results never shift with the device time zone. */
export function parseIsoDate(value: string): Date {
  const match = ISO_DATE.exec(value);
  const date = match ? new Date(Date.UTC(+match[1]!, +match[2]! - 1, +match[3]!)) : null;
  if (!date || toIsoDate(date) !== value) throw new Error(`Invalid date: ${value}`);
  return date;
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

export function todayIso(now = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * MS_PER_MINUTE);
  return toIsoDate(local);
}

const WEEK_LENGTH = 7;
const MONDAY_SHIFT = 6;

/** The month of a date up to the week after it, as Monday-first cells; null pads the first week. */
export function monthThroughNextWeek(iso: string): (number | null)[] {
  const date = parseIsoDate(iso);
  const [year, month] = [date.getUTCFullYear(), date.getUTCMonth()];
  const padding = (new Date(Date.UTC(year, month, 1)).getUTCDay() + MONDAY_SHIFT) % WEEK_LENGTH;
  const monthLength = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const weeks = Math.ceil((padding + date.getUTCDate()) / WEEK_LENGTH) + 1;
  const lastDay = Math.min(weeks * WEEK_LENGTH - padding, monthLength);
  return [
    ...Array<null>(padding).fill(null),
    ...Array.from({ length: lastDay }, (_, index) => index + 1),
  ];
}

export function formatDayMonth(iso: string): string {
  return new Intl.DateTimeFormat('es-EC', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(parseIsoDate(iso));
}

export function formatMonth(iso: string): string {
  const date = parseIsoDate(iso);
  const month = new Intl.DateTimeFormat('es-EC', { month: 'long', timeZone: 'UTC' }).format(date);
  return `${month} ${date.getUTCFullYear()}`;
}

export function formatLongDate(iso: string): string {
  return new Intl.DateTimeFormat('es-EC', { dateStyle: 'long', timeZone: 'UTC' }).format(
    parseIsoDate(iso),
  );
}
