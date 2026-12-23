import { expect, test } from '@playwright/test';

const LEGAL = 'no es asesoría legal';
const REVIEW_STATUS = /revis/i;
const PAGES = [
  '/asistente',
  '/derechos',
  '/solicitud/oposicion',
  '/derechos/acceso',
  '/cuentame',
  '/plazos',
  '/respuesta',
  '/reclamar',
];
const PAGES_WITHOUT = ['/', '/privacidad', '/acerca', '/aviso-legal', '/empresas', '/cedula'];

for (const path of PAGES) {
  test(`${path} shows the legal notice once, after the content, without a review status`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page.getByRole('note').filter({ hasText: LEGAL })).toHaveCount(1);
    await expect(page.locator('main > :last-child')).toContainText(LEGAL);
    await expect(page.getByRole('note')).not.toContainText(REVIEW_STATUS);
  });
}

test('a company page shows the legal notice once', async ({ page }) => {
  await page.goto('/empresas/claro');
  await expect(page.getByRole('note').filter({ hasText: LEGAL })).toHaveCount(1);
});

for (const path of PAGES_WITHOUT) {
  test(`${path} leaves the legal notice to the footer link`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('note').filter({ hasText: LEGAL })).toHaveCount(0);
    await expect(
      page.getByRole('contentinfo').getByRole('link', { name: 'Aviso legal' }),
    ).toBeVisible();
  });
}
