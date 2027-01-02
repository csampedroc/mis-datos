import { expect, test } from '@playwright/test';
import { RIGHT_IDS } from '../../src/lib/rights';

const CREATE = 'Crear la solicitud';

test.beforeEach(async ({ page }) => {
  await page.goto('/derechos');
});

test('each right card asks which company before its letter', async ({ page }) => {
  const targets = await page
    .getByRole('link', { name: CREATE })
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  expect(targets).toEqual(RIGHT_IDS.map((id) => `/solicitud/${id}/empresa`));
});

test('each right shows the sentence its request will say', async ({ page }) => {
  await expect(page.getByText('Solicito acceso a todos mis datos personales')).toBeVisible();
  await expect(
    page.getByText('Solicito que suspendan el tratamiento de mis datos personales.'),
  ).toBeVisible();
});

test('tapping anywhere on a right card opens its request', async ({ page }) => {
  await page.getByText('Solicito que eliminen mis datos personales').click({ force: true });
  await expect(page).toHaveURL('/solicitud/eliminacion/empresa');
});

test('the name of a right opens its guide', async ({ page }) => {
  await page.getByRole('link', { name: 'Derecho de eliminación' }).click();
  await expect(page).toHaveURL(/\/derechos\/eliminacion$/);
});
