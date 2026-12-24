import { expect, test } from '@playwright/test';

const LEGAL = 'no es asesoría legal';
const REVIEW_STATUS = /revis/i;
const PAGES = ['/solicitud/oposicion', '/solicitud/oposicion/empresa', '/cuentame', '/reclamar'];
const PAGES_WITHOUT = [
  '/',
  '/asistente',
  '/derechos',
  '/derechos/acceso',
  '/empresas',
  '/empresas/claro',
  '/plazos',
  '/respuesta',
  '/cedula',
  '/privacidad',
  '/acerca',
  '/aviso-legal',
];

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

for (const path of PAGES_WITHOUT) {
  test(`${path} leaves the legal notice to the footer link`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('note').filter({ hasText: LEGAL })).toHaveCount(0);
    await expect(
      page.getByRole('contentinfo').getByRole('link', { name: 'Aviso legal' }),
    ).toBeVisible();
  });
}
