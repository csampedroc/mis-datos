import { expect, test } from '@playwright/test';
import { waitForHydration } from './helpers';

const MIN_TARGET_PX = 44;
const PAGES = ['/', '/solicitud/oposicion'];

for (const path of PAGES) {
  test(`${path} has touch targets of at least ${MIN_TARGET_PX} px`, async ({ page }) => {
    await page.goto(path);
    await waitForHydration(page);
    const small = await page.evaluate((min) => {
      const controls = document.querySelectorAll('a, button, input, select, textarea, summary');
      return [...controls]
        .filter((el) => {
          const box = (el.closest('label') ?? el).getBoundingClientRect();
          const inlineLink =
            el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.closest('p, li');
          const shown =
            box.width > 0 && box.right > 0 && getComputedStyle(el).visibility !== 'hidden';
          return shown && !inlineLink && (box.width < min || box.height < min);
        })
        .map((el) => (el.textContent || el.getAttribute('aria-label') || el.tagName).trim());
    }, MIN_TARGET_PX);
    expect(small).toEqual([]);
  });
}
