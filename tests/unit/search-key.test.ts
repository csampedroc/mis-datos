import { describe, expect, it } from 'vitest';
import { searchKey } from '../../src/lib/search-key';

describe('searchKey', () => {
  it('ignores case, accents and surrounding spaces', () => {
    expect(searchKey('  Burós de Crédito ')).toBe(searchKey('buros de credito'));
  });
});
