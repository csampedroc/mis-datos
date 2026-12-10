import { expect, test } from '@playwright/test';

const BEFORE_FIRST_MESSAGE_MS = 100;

test('with reduced motion the home scene shows every message at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const message of await page.locator('.scene .msg, .scene .bubble').all()) {
    await expect(message).toHaveCSS('opacity', '1', { timeout: BEFORE_FIRST_MESSAGE_MS });
  }
});
