import { expect, type Download, type Page, type Route } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { DEFAULT_API_URL } from '../../src/lib/api-url';
import { COMMON_CASES } from '../../src/lib/chat';

export const DIST = new URL('../../dist/', import.meta.url);

const REDIRECT = 'http-equiv="refresh"';

/** Every HTML page of the build, with the path the site serves it at; redirects are not pages. */
export const builtPages = () =>
  readdirSync(DIST, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.html'))
    .filter((file) => !readFileSync(new URL(file, DIST), 'utf8').includes(REDIRECT))
    .map((file) => ({ file, path: `/${file.replace(/(index)?\.html$/, '')}` }));

export const CASE_LABEL = 'Tu caso, con tus palabras';

/** Islands drop the ssr attribute once hydrated; typing earlier would be lost. */
export async function waitForHydration(page: Page) {
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

export async function pickCommonCase(page: Page, name: string | RegExp) {
  await page.getByRole('button', { name: COMMON_CASES }).click();
  const cases = page.getByRole('dialog');
  await cases.getByRole('button', { name }).or(cases.getByRole('link', { name })).click();
}

export const WRITE_IT = 'No está en la lista: la escribo yo';

export const NOTIFICATION_LABEL = 'Tu correo, para que te respondan';

export async function fillLetter(
  page: Page,
  values: { name: string; cedula: string; company: string; text: string },
) {
  await waitForHydration(page);
  await page.getByLabel('Nombres y apellidos completos').fill(values.name);
  await page.getByLabel('Número de cédula').fill(values.cedula);
  await page.getByLabel(NOTIFICATION_LABEL).fill(`${values.text}@example.com`);
  await page.getByLabel('Nombre de la empresa').fill(values.company);
  const describeData = page.getByRole('button', { name: 'Decir qué datos son' });
  if (await describeData.count()) await describeData.click();
  await page.getByLabel('Descripción de los datos (opcional)').fill(values.text);
}

/** Answers the /reclamar helper that writes the texts for the SPDP online form. */
export async function fillFilingHelper(
  page: Page,
  values: { company: string; right: string; issue: string },
) {
  await waitForHydration(page);
  await page.getByLabel('Nombre de la empresa').fill(values.company);
  await page.getByLabel('¿Qué derecho pediste?').selectOption(values.right);
  await page.getByLabel('Fecha en que enviaste la solicitud a la empresa').fill('2026-11-02');
  await page.getByLabel(values.issue).check();
}

export async function downloadText(
  page: Page,
  click: () => Promise<void>,
): Promise<{ download: Download; body: string }> {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  const body = await readFile((await download.path())!, 'latin1');
  return { download, body };
}

/** Collects console CSP violations so each test can assert there were none. */
export function watchCsp(page: Page): () => void {
  const violations: string[] = [];
  page.on('console', (msg) => {
    if (/Content Security Policy/i.test(msg.text())) violations.push(msg.text());
  });
  return () => expect(violations).toEqual([]);
}

export const TRIAGE_URL = `${DEFAULT_API_URL}/v1/triage`;
const NO_CONTENT = 204;

/** Answers the triage API from the test, CORS preflight included, so no server is needed. */
export async function answerTriage(route: Route, body: unknown) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  if (route.request().method() === 'OPTIONS')
    return route.fulfill({ status: NO_CONTENT, headers: cors });
  return route.fulfill({ json: body, headers: cors });
}
