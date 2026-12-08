import { addCalendarDays } from './deadlines';

export interface IcsInput {
  date: string;
  company?: string | undefined;
  kind?: 'response' | 'clarification' | undefined;
  uid: string;
  now: Date;
}

export const MAX_OCTETS = 75;

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** RFC 5545 §3.1: lines over 75 octets continue on the next line after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  for (const char of line) {
    const limit = parts.length === 0 ? MAX_OCTETS : MAX_OCTETS - 1;
    if (encoder.encode(current + char).length > limit) {
      parts.push(current);
      current = '';
    }
    current += char;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

const compact = (iso: string) => iso.replace(/-/g, '');

export function eventTitle(company?: string, kind: IcsInput['kind'] = 'response'): string {
  if (kind === 'clarification')
    return `Vence tu plazo para responder a ${company?.trim() || 'la empresa'}`;
  return `Vence el plazo de ${company?.trim() || 'tu solicitud'}`;
}

export function buildIcs({ date, company, kind, uid, now }: IcsInput): string {
  const title = escapeText(eventTitle(company, kind));
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//misdatos.ec//Plazos//ES',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(date)}`,
    `DTEND;VALUE=DATE:${compact(addCalendarDays(date, 1))}`,
    `SUMMARY:${title}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${title}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
