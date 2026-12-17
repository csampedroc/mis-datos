import { describe, expect, it } from 'vitest';
import {
  MAX_VERIFIED_AGE_DAYS,
  companyJsonLd,
  companySchema,
  effectiveStatus,
  toDirectoryEntry,
} from '../../src/lib/companies';
import { MS_PER_DAY, parseIsoDate, toIsoDate } from '../../src/lib/dates';

const valid = () => ({
  slug: 'banco-ejemplo',
  name: 'Banco Ejemplo',
  legal_name: 'Banco Ejemplo S.A.',
  sector: 'banca',
  rights_channels: [{ type: 'email', value: 'datos@ejemplo.com', notes: 'Sección 9' }],
  privacy_notice_url: 'https://ejemplo.com/privacidad',
  source_urls: ['https://ejemplo.com/privacidad'],
  verified_at: '2026-12-01',
  verified_by: 'manual',
  status: 'verified',
});

describe('companySchema', () => {
  it.each([
    ['with its legal name', {}],
    ['without a published legal name', { legal_name: undefined }],
  ])('accepts a company whose contact has a source, %s', (_, change) => {
    expect(companySchema.safeParse({ ...valid(), ...change }).success).toBe(true);
  });

  it.each([
    ['a contact without a source', { source_urls: [] }],
    ['no rights channel', { rights_channels: [] }],
    ['an invalid email channel', { rights_channels: [{ type: 'email', value: 'not-an-email' }] }],
    [
      'a form channel without a URL',
      { rights_channels: [{ type: 'web_form', value: 'formulario' }] },
    ],
    ['an opinion field', { rating: 2 }],
    ['an invalid verification date', { verified_at: '01/12/2026' }],
  ])('rejects %s', (_, change) => {
    expect(companySchema.safeParse({ ...valid(), ...change }).success).toBe(false);
  });
});

describe('effectiveStatus', () => {
  const today = parseIsoDate('2026-12-14');
  const daysAgo = (days: number) => toIsoDate(new Date(today.getTime() - days * MS_PER_DAY));

  it.each([
    ['verified', MAX_VERIFIED_AGE_DAYS, 'verified'],
    ['verified', MAX_VERIFIED_AGE_DAYS + 1, 'needs_review'],
    ['unreachable', MAX_VERIFIED_AGE_DAYS + 1, 'unreachable'],
  ] as const)('a %s company checked %i days ago is %s', (status, age, expected) => {
    expect(effectiveStatus({ status, verified_at: daysAgo(age) }, today)).toBe(expected);
  });
});

describe('companyJsonLd', () => {
  it('lists the email and form channels as data protection contacts, plus the breadcrumb', () => {
    const company = companySchema.parse({
      ...valid(),
      rights_channels: [
        { type: 'email', value: 'datos@ejemplo.com' },
        { type: 'web_form', value: 'https://ejemplo.com/derechos' },
        { type: 'phone', value: '1700 000 000' },
      ],
    });
    const page = new URL('https://misdatos.ec/empresas/banco-ejemplo');
    const directory = new URL('https://misdatos.ec/empresas');
    expect(companyJsonLd(company, page, directory)).toEqual({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          name: 'Banco Ejemplo',
          legalName: 'Banco Ejemplo S.A.',
          contactPoint: [
            { '@type': 'ContactPoint', contactType: 'data protection', email: 'datos@ejemplo.com' },
            {
              '@type': 'ContactPoint',
              contactType: 'data protection',
              url: 'https://ejemplo.com/derechos',
            },
          ],
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Empresas', item: directory.href },
            { '@type': 'ListItem', position: 2, name: 'Banco Ejemplo', item: page.href },
          ],
        },
      ],
    });
  });
});

describe('toDirectoryEntry', () => {
  it('offers the first published channel and the requirements', () => {
    const company = companySchema.parse({
      ...valid(),
      rights_channels: [
        { type: 'web_form', value: 'https://ejemplo.com/derechos' },
        { type: 'email', value: 'dpo@ejemplo.com' },
      ],
      known_requirements: ['Pide usar su formulario.'],
    });
    expect(toDirectoryEntry(company)).toEqual({
      slug: 'banco-ejemplo',
      name: 'Banco Ejemplo',
      channel: { type: 'web_form', value: 'https://ejemplo.com/derechos' },
      requirements: ['Pide usar su formulario.'],
    });
  });
});
