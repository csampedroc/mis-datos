import { describe, expect, it } from 'vitest';
import { rightNames } from '../../src/lib/right-names';
import { isPendingSource } from '../../src/lib/rights';

describe('isPendingSource', () => {
  it.each([
    ['TODO-LEGAL: enlazar texto oficial', true],
    ['https://www.gob.ec/spdp', false],
  ])('%s -> %s', (url, expected) => {
    expect(isPendingSource(url)).toBe(expected);
  });
});

describe('rightNames', () => {
  it('drops the "Derecho" prefix so it reads inside a sentence', () => {
    expect(rightNames([{ id: 'portabilidad', title: 'Derecho a la portabilidad' }])).toEqual({
      portabilidad: 'a la portabilidad',
    });
  });
});
