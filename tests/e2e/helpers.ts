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
