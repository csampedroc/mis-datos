import { expect, test } from '@playwright/test';
import { EXTERNAL_LINK } from '../../src/lib/external-link';
import { waitForHydration } from './helpers';

const PAGES = [
  '/',
  '/acerca',
  '/aviso-legal',
  '/privacidad',
  '/reclamar',
  '/derechos/oposicion',
  '/empresas/claro',
  '/solicitud/acceso?empresa=claro',
];

for (const path of PAGES) {
  test(`${path} opens every external link in a new tab`, async ({ page }) => {
    await page.goto(path);
    await waitForHydration(page);
    const links = page.locator('a[href^="http"]');
    await expect(links.first()).toBeAttached();
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute('target', EXTERNAL_LINK.target);
      await expect(link).toHaveAttribute('rel', EXTERNAL_LINK.rel);
    }
  });
}
