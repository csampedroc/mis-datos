import { expect, test } from '@playwright/test';

const SOURCES = /^Fuentes legales \(\d+\)$/;

for (const path of ['/derechos/acceso', '/reclamar']) {
  test(`${path} folds its legal sources until they are opened`, async ({ page }) => {
    await page.goto(path);
    const summary = page.getByText(SOURCES);
    const firstSource = page.locator('details', { has: summary }).getByRole('link').first();
    await expect(firstSource).toBeHidden();
    await summary.click();
    await expect(firstSource).toBeVisible();
  });
}
