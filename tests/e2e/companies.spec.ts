import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { ISO_DATE } from '../../src/lib/dates';
import { RIGHT_IDS } from '../../src/lib/rights';
import { builtPages, DIST } from './helpers';

const CLARO = { slug: 'claro', name: 'Claro' };
const WITH_FORM = 'produbanco';
const COMPANY_PAGE = /^\/empresas\/.+/;
const SEARCH = 'Busca por nombre o sector';

test('the directory search matches a sector without accents', async ({ page }) => {
  await page.goto('/empresas');
  await page.getByLabel(SEARCH).fill('telecomunicacion');
  await expect(page.getByRole('link', { name: CLARO.name })).toBeVisible();
  await page.getByLabel(SEARCH).fill('zzz');
  await expect(page.getByRole('link', { name: CLARO.name })).toBeHidden();
  await expect(page.getByText('No encontramos esa empresa.')).toBeVisible();
});

test('a company page links each right to a letter for that company', async ({ page }) => {
  await page.goto(`/empresas/${CLARO.slug}`);
  const targets = await page
    .locator('.right-links a')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  expect(targets).toEqual(RIGHT_IDS.map((id) => `/solicitud/${id}?empresa=${CLARO.slug}`));
});

test('a company that asks for its own form says so', async ({ page }) => {
  await page.goto(`/empresas/${WITH_FORM}`);
  await expect(page.getByRole('heading', { name: 'Ten en cuenta' })).toBeVisible();
  await expect(page.getByText('Pide usar su formulario')).toBeVisible();
});

test('the copy button copies the channel', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium grants clipboard reads.');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`/empresas/${CLARO.slug}`);
  const channel = page.locator('.channels li').first();
  await channel.getByRole('button', { name: /^Copiar / }).click();
  await expect(page.getByRole('status')).toHaveText('Copiado.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    await channel.getByRole('link').getAttribute('href'),
  );
});

test('only an email or a form offers a copy button', async ({ page }) => {
  await page.goto(`/empresas/${WITH_FORM}`);
  const channels = page.locator('.channels li');
  await expect(channels.filter({ hasText: 'Correo' }).getByRole('button')).toHaveCount(1);
  await expect(channels.filter({ hasText: 'En persona' }).getByRole('button')).toHaveCount(0);
});

test('the sitemap dates every company page by its last verification', () => {
  const sitemap = readFileSync(new URL('sitemap.xml', DIST), 'utf8');
  const lastmods = Object.fromEntries(
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)].map(
      ([, loc, date]) => [new URL(loc!).pathname, date],
    ),
  );
  for (const { path } of builtPages().filter(({ path }) => COMPANY_PAGE.test(path))) {
    expect(lastmods[path]).toMatch(ISO_DATE);
  }
});
