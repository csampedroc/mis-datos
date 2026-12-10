import { expect, test } from '@playwright/test';

const LEGAL = 'no es asesoría legal';
const REVIEW_STATUS = /revis/i;
const PAGES = ['/', '/solicitud/oposicion', '/derechos/acceso', '/cuentame'];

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
