import { expect, test } from '@playwright/test';

const MENU = 'Menú';
const NAV = 'Principal';

test('the mobile menu button shows and hides the navigation', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The menu button only exists on small screens');
  await page.goto('/');
  const toggle = page.getByRole('button', { name: MENU });
  const nav = page.getByRole('navigation', { name: NAV });
  await expect(nav).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(nav.getByRole('link', { name: 'Reclamar' })).toBeVisible();
  await toggle.click();
  await expect(nav).toBeHidden();
});

test('the navigation marks the section of the current page', async ({ page }) => {
  await page.goto('/derechos/acceso');
  const nav = page.getByRole('navigation', { name: NAV, includeHidden: true });
  await expect(
    nav.getByRole('link', { name: 'Tus derechos', includeHidden: true }),
  ).toHaveAttribute('aria-current', 'page');
});
