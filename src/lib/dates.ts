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

export function formatLongDate(iso: string): string {
  return new Intl.DateTimeFormat('es-EC', { dateStyle: 'long', timeZone: 'UTC' }).format(
    parseIsoDate(iso),
  );
}
