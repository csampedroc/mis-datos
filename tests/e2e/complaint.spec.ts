import { expect, test } from '@playwright/test';
import { NEXT, waitForHydration } from './helpers';

const DATE_LABEL = 'Fecha en que enviaste la solicitud a la empresa';

test.beforeEach(async ({ page }) => {
  await page.goto('/reclamar');
  await waitForHydration(page);
});

test('"Siguiente" checks only the current step, then focuses the next one', async ({ page }) => {
  await page.getByRole('button', { name: NEXT.parties }).click();
  await expect(page.getByText('Elige qué derecho pediste.')).toBeVisible();
  await expect(page.getByText('Escribe tu teléfono.')).toHaveCount(0);
  await expect(page.getByLabel('¿Qué derecho pediste?')).toBeFocused();
  await page.getByLabel('¿Qué derecho pediste?').selectOption('acceso');
  await page.getByLabel(DATE_LABEL).fill('2026-11-02');
  await page.getByLabel('La empresa negó mi solicitud.').check();
  await page.getByRole('button', { name: NEXT.parties }).click();
  await expect(page.getByRole('heading', { name: 'Paso 2 de 4: tus datos' })).toBeFocused();
  await expect(page.getByLabel(DATE_LABEL)).toHaveCount(0);
});

test('"Atrás" keeps what was typed', async ({ page }) => {
  await page.getByLabel('¿Qué derecho pediste?').selectOption('acceso');
  await page.getByLabel(DATE_LABEL).fill('2026-11-02');
  await page.getByLabel('La empresa negó mi solicitud.').check();
  await page.getByRole('button', { name: NEXT.parties }).click();
  await page.getByLabel('Nombres y apellidos completos').fill('Ana Pérez');
  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByLabel(DATE_LABEL)).toHaveValue('2026-11-02');
  await page.getByRole('button', { name: NEXT.parties }).click();
  await expect(page.getByLabel('Nombres y apellidos completos')).toHaveValue('Ana Pérez');
});

const ACRONYMS = [
  ['SPDP', 'Superintendencia de Protección de Datos Personales'],
  ['LOPDP', 'Ley Orgánica de Protección de Datos Personales'],
] as const;

for (const [acronym, name] of ACRONYMS) {
  test(`${acronym} is spelled out before its first use under the title`, async ({ page }) => {
    const text = await page.locator('main').innerText();
    const body = text.slice(text.indexOf('\n'));
    expect(body.indexOf(name)).toBeGreaterThanOrEqual(0);
    expect(body.indexOf(name)).toBeLessThan(body.indexOf(acronym));
  });
}
