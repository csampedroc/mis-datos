import { expect, test } from '@playwright/test';
import { downloadText, watchCsp } from './helpers';

test('calculates both interpretations and downloads an .ics', async ({ page }) => {
  const noCspViolations = watchCsp(page);
  await page.goto('/plazos?derecho=acceso&fecha=2026-12-24');
  await expect(page.getByLabel('Fecha en que enviaste la solicitud')).toHaveValue('2026-12-24');
  await page.getByRole('button', { name: 'Calcular' }).click();
  await expect(page.getByText('Si son 15 días calendario')).toBeVisible();
  await expect(page.getByText('8 de enero de 2027', { exact: true })).toBeVisible();
  await expect(page.getByText('Fecha prudente para reclamar')).toBeVisible();
  await expect(page.getByText('11 de enero de 2027', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Aún no están cargados los feriados/)).toHaveCount(0);
  await expect(page.getByText(/feriados adicionales por decreto/)).toBeVisible();
  await expect(page.getByText('Si son 10 días hábiles')).toBeVisible();
  await expect(
    page.getByText(
      /La ley da 15 días \(arts\. 13 a 16\) y un término de 10 días hábiles \(art\. 62\)\. La empresa podría estar en falta desde el 8 de enero de 2027/,
    ),
  ).toBeVisible();

  await page.getByLabel(/Nombre de la empresa/).fill('Acme');
  const { download, body } = await downloadText(page, () =>
    page.getByRole('button', { name: /Añadir a mi calendario/ }).click(),
  );
  expect(download.suggestedFilename()).toBe('plazo.ics');
  expect(body).toContain('BEGIN:VEVENT');
  expect(body).toContain('SUMMARY:Vence el plazo de Acme');
  expect(body).toContain('TRIGGER:-P1D');
  noCspViolations();
});

test('warns when the deadline reaches a year without official holidays', async ({ page }) => {
  await page.goto('/plazos?derecho=acceso&fecha=2027-12-20');
  await page.getByRole('button', { name: 'Calcular' }).click();
  await expect(
    page.getByText(/Aún no están cargados los feriados nacionales de 2028/),
  ).toBeVisible();
});
