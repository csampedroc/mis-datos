import { expect, type Download, type Page, type Route } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { DEFAULT_API_URL } from '../../src/lib/api-url';

export const DIST = new URL('../../dist/', import.meta.url);

/** Every HTML page of the build, with the path the site serves it at. */
export const builtPages = () =>
  readdirSync(DIST, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.html'))
    .map((file) => ({ file, path: `/${file.replace(/(index)?\.html$/, '')}` }));

export const CASE_LABEL = 'Tu caso, con tus palabras';

/** Islands drop the ssr attribute once hydrated; typing earlier would be lost. */
export async function waitForHydration(page: Page) {
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

export async function fillLetter(
  page: Page,
  values: { name: string; cedula: string; company: string; text: string },
) {
  await waitForHydration(page);
  await page.getByLabel('Nombres y apellidos completos').fill(values.name);
  await page.getByLabel('Número de cédula').fill(values.cedula);
  await page
    .getByLabel('Correo o dirección para notificaciones')
    .fill(`${values.text}@example.com`);
  await page.getByLabel('Nombre de la empresa').fill(values.company);
  const describeData = page.getByRole('button', { name: 'Decir qué datos son' });
  if (await describeData.count()) await describeData.click();
  await page.getByLabel('Descripción de los datos (opcional)').fill(values.text);
  await page.getByLabel('Ciudad').fill(values.text);
}

/** Opens the folded outputs (copy, share, mail) under the primary download. */
export async function showOtherOutputs(page: Page) {
  await page.getByText('Otras formas de enviarla').click();
}

export const NEXT = {
  parties: 'Siguiente: tus datos',
  company: 'Siguiente: la empresa',
  review: 'Siguiente: revisar',
} as const;

/** Walks the SPDP complaint steps (Res. SPDP-SPDP-2024-0013-R, art. 16) with values built from text. */
export async function fillComplaint(
  page: Page,
  values: { name: string; cedula: string; company: string; text: string },
  case_: { right: string; issue: string },
) {
  await waitForHydration(page);
  await page.getByLabel('¿Qué derecho pediste?').selectOption(case_.right);
  await page.getByLabel('Fecha en que enviaste la solicitud a la empresa').fill('2026-11-02');
  await page.getByLabel(case_.issue).check();
  await page.getByRole('button', { name: NEXT.parties }).click();
  await page.getByLabel('Nombres y apellidos completos').fill(values.name);
  await page.getByLabel('Número de cédula').fill(values.cedula);
  await page.getByLabel('Tu correo electrónico').fill(`${values.text}@example.com`);
  await page.getByLabel('Tu teléfono').fill('0991234567');
  await page.getByLabel('Tu domicilio legal').fill(`Calle ${values.text}`);
  await page
    .getByLabel('Correo o dirección para notificaciones')
    .fill(`${values.text}@example.com`);
  await page.getByLabel('Ciudad').fill(values.text);
  await page.getByRole('button', { name: NEXT.company }).click();
  await page.getByLabel('Razón social o nombre de la empresa').fill(values.company);
  await page.getByLabel('RUC de la empresa').fill('1790012345001');
  await page.getByLabel('Nombre comercial (opcional)').fill(`${values.text} comercial`);
  await page.getByLabel('Correo electrónico de la empresa').fill(`datos@${values.text}.example`);
  await page.getByLabel('Teléfono de la empresa').fill('022345678');
  await page.getByLabel('Domicilio legal de la empresa').fill(`Avenida ${values.text}`);
  await page.getByRole('button', { name: NEXT.review }).click();
  await page.getByLabel('Descripción de los datos (opcional)').fill(values.text);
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
