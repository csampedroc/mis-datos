import { describe, expect, it } from 'vitest';
import type { DirectoryEntry } from '../../src/lib/companies';
import { findByName, searchCompanies } from '../../src/lib/directory';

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

describe('searchCompanies', () => {
  const pichincha: DirectoryEntry = { ...tia, slug: 'banco-pichincha', name: 'Banco Pichincha' };
  const entries = [tia, pichincha];

  it.each([
    ['an empty query', '  ', [pichincha, tia]],
    ['part of a name, without accents', 'TIA', [tia]],
    ['a word in the middle', 'pich', [pichincha]],
    ['no match', 'acme', []],
  ])('with %s', (_, query, expected) => {
    expect(searchCompanies(entries, query)).toEqual(expected);
  });
});
