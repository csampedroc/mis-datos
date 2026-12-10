import { expect, test } from '@playwright/test';
import { SHEET_BLANKS } from '../../src/lib/letter';
import { fillLetter, showOtherOutputs, waitForHydration } from './helpers';

const ON_DEMAND = [
  ['Decir qué datos son', 'Descripción de los datos (opcional)'],
  ['Cambiar lo que pides', 'Qué pides'],
  ['Cambiar la fecha', 'Fecha de la carta'],
  ['¿Usas pasaporte?', 'Número de pasaporte'],
] as const;

test.beforeEach(async ({ page }) => {
  await page.goto('/solicitud/oposicion');
  await waitForHydration(page);
});

test('the letter counts the blanks left until it is complete', async ({ page }) => {
  await expect(page.getByText(`Faltan ${SHEET_BLANKS.length} espacios`)).toBeVisible();
  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme',
    text: 'Quito',
  });
  await expect(page.getByText('Tu carta está completa')).toBeVisible();
});

test('the letter offers one primary output and folds the rest', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Descargar PDF' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copiar texto' })).toBeHidden();
  await showOtherOutputs(page);
  await expect(page.getByRole('button', { name: 'Copiar texto' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir mi correo' })).toBeVisible();
});

for (const [button, label] of ON_DEMAND) {
  test(`"${button}" reveals the field ${label}`, async ({ page }) => {
    await expect(page.getByLabel(label, { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: button }).click();
    await expect(page.getByLabel(label, { exact: true })).toBeVisible();
  });
}

const EDITS = [
  ['Cambiar la fecha', 'Fecha de la carta', '2026-12-24', '24 de diciembre de 2026'],
  [
    'Cambiar lo que pides',
    'Qué pides',
    'Quiero una copia de mis datos.',
    'Quiero una copia de mis datos.',
  ],
] as const;

for (const [button, label, value, shown] of EDITS) {
  test(`"${button}" can be closed and the letter shows the new text`, async ({ page }) => {
    await page.getByRole('button', { name: button }).click();
    await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByRole('button', { name: `Listo: ${label.toLowerCase()}` }).click();
    await expect(page.getByLabel(label, { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('letter-sheet')).toContainText(shown);
    await expect(page.getByRole('button', { name: button })).toBeVisible();
  });
}
