import { describe, expect, it } from 'vitest';
import { buildIcs, MAX_OCTETS } from '../../src/lib/ics';

const base = { date: '2027-01-18', uid: 'test-uid', now: new Date('2026-12-07T10:00:00Z') };

describe('buildIcs', () => {
  it('creates an all-day event with an alarm the day before', () => {
    const ics = buildIcs({ ...base, company: 'Acme' });
    expect(ics).toContain('DTSTART;VALUE=DATE:20270118\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20270119\r\n');
    expect(ics).toContain('SUMMARY:Vence el plazo de Acme\r\n');
    expect(ics).toContain(
      'BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Vence el plazo de Acme\r\nTRIGGER:-P1D\r\nEND:VALARM',
    );
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it.each([
    ['without company', undefined, 'response', 'SUMMARY:Vence el plazo de tu solicitud'],
    ['blank company', '  ', 'response', 'SUMMARY:Vence el plazo de tu solicitud'],
    [
      'escapes special characters',
      'A, B; C\\D',
      'response',
      'SUMMARY:Vence el plazo de A\\, B\\; C\\\\D',
    ],
    ['clarification', 'Acme', 'clarification', 'SUMMARY:Vence tu plazo para responder a Acme'],
    [
      'clarification without company',
      undefined,
      'clarification',
      'SUMMARY:Vence tu plazo para responder a la empresa',
    ],
  ] as const)('%s', (_case, company, kind, expected) => {
    expect(buildIcs({ ...base, company, kind })).toContain(`${expected}\r\n`);
  });

  it('folds lines longer than the RFC 5545 limit', () => {
    const ics = buildIcs({ ...base, company: 'Á'.repeat(80) });
    for (const line of ics.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(MAX_OCTETS);
    }
    expect(ics.replace(/\r\n /g, '')).toContain(`SUMMARY:Vence el plazo de ${'Á'.repeat(80)}`);
  });
});
