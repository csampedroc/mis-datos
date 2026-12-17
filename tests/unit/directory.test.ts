import { describe, expect, it } from 'vitest';
import type { DirectoryEntry } from '../../src/lib/companies';
import { findByName } from '../../src/lib/directory';

const tia: DirectoryEntry = {
  slug: 'tia',
  name: 'Tía',
  channel: { type: 'email', value: 'privacidad@tia.com.ec' },
  requirements: [],
};

describe('findByName', () => {
  it.each([
    ['the exact name', 'Tía', tia],
    ['another case without accents', ' tia ', tia],
    ['part of the name', 'Ti', undefined],
    ['an empty name', '', undefined],
  ])('with %s', (_, name, expected) => {
    expect(findByName([tia], name)).toBe(expected);
  });
});
