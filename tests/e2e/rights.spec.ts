import { expect, test } from '@playwright/test';
import { RIGHT_IDS } from '../../src/lib/rights';

const CREATE = 'Crear la solicitud';

test.beforeEach(async ({ page }) => {
  await page.goto('/derechos');
});

test('each right card goes straight to its letter', async ({ page }) => {
  const targets = await page
    .getByRole('link', { name: CREATE })
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  expect(targets).toEqual(RIGHT_IDS.map((id) => `/solicitud/${id}`));
});

test('tapping anywhere on a right card opens its guide', async ({ page }) => {
  await page.getByText('Pide a una empresa que borre tus datos.').click({ force: true });
  await expect(page).toHaveURL(/\/derechos\/eliminacion$/);
});
