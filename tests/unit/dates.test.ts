import { describe, expect, it } from 'vitest';
import { formatLongDate, formatMonth, monthThroughNextWeek, todayIso } from '../../src/lib/dates';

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

describe('monthThroughNextWeek', () => {
  it('pads to Monday and ends the week after the date', () => {
    const cells = monthThroughNextWeek('2027-01-07');
    expect(cells.slice(0, 5)).toEqual([null, null, null, null, 1]);
    expect(cells.at(-1)).toBe(17);
  });

  it('never passes the end of the month', () => {
    expect(monthThroughNextWeek('2027-02-28').at(-1)).toBe(28);
  });
});

describe('formatMonth', () => {
  it('names the month and its year', () => {
    expect(formatMonth('2027-01-07')).toBe('enero 2027');
  });
});
