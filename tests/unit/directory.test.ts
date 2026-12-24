import { describe, expect, it } from 'vitest';
import type { DirectoryEntry } from '../../src/lib/companies';
import { findByName, recipientFor, searchCompanies } from '../../src/lib/directory';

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

describe('recipientFor', () => {
  const acme: DirectoryEntry = {
    ...tia,
    slug: 'acme',
    name: 'Acme',
    channel: { type: 'web_form', value: 'https://acme.ec/datos' },
  };
  const entries = [tia, acme];
  const typed = 'dpo@otra.ec';

  it.each([
    ['a directory company with email fills it', '', 'Tía', '', tia.channel.value],
    ['leaving the company that filled it empties it', 'Tía', 'Tíax', tia.channel.value, ''],
    ['a company without email keeps a typed one', '', 'Acme', typed, typed],
    ['leaving a company keeps an email typed by hand', 'Tía', 'Otra', typed, typed],
  ])('%s', (_, previous, next, email, expected) => {
    expect(recipientFor(entries, previous, next, email)).toBe(expected);
  });
});
