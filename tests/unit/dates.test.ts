import { describe, expect, it } from 'vitest';
import { formatLongDate, todayIso } from '../../src/lib/dates';

describe('todayIso', () => {
  it('uses the local calendar day, not the UTC one', () => {
    const lateEvening = new Date(2026, 11, 7, 23, 30);
    expect(todayIso(lateEvening)).toBe('2026-12-07');
  });
});

describe('formatLongDate', () => {
  it('writes the date in Spanish', () => {
    expect(formatLongDate('2027-01-18')).toBe('18 de enero de 2027');
  });
});
