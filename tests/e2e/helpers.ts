import { expect, type Download, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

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
  await page.getByLabel('Descripción de los datos (opcional)').fill(values.text);
  await page.getByLabel('Ciudad').fill(values.text);
}

/** Fills the SPDP-only fields (Res. SPDP-SPDP-2024-0013-R, art. 16) with `text`-based values. */
export async function fillSpdpParties(page: Page, text: string) {
  await page.getByLabel('Tu correo electrónico').fill(`${text}@example.com`);
  await page.getByLabel('Tu teléfono').fill('0991234567');
  await page.getByLabel('Tu domicilio legal').fill(`Calle ${text}`);
  await page.getByLabel('RUC o número de identificación de la empresa').fill('1790012345001');
  await page.getByLabel('Nombre comercial (opcional)').fill(`${text} comercial`);
  await page.getByLabel('Correo electrónico de la empresa').fill(`datos@${text}.example`);
  await page.getByLabel('Teléfono de la empresa').fill('022345678');
  await page.getByLabel('Domicilio legal de la empresa').fill(`Avenida ${text}`);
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
