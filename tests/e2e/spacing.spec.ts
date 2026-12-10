import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const DIST = new URL('../../dist/', import.meta.url);
const INLINE = 'a, strong, em, code, mark, button.inline-link';

const pages = readdirSync(DIST, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.html'))
  .map((file) => `/${file.replace(/(index)?\.html$/, '')}`);

for (const path of pages) {
  test(`no word is glued to a link or highlight on ${path}`, async ({ page }) => {
    await page.goto(path);
    const glued = await page.evaluate((selector) => {
      const word = /[\p{L}\p{N}]/u;
      const textOf = (node: ChildNode | null) =>
        node?.nodeType === Node.TEXT_NODE ? (node.textContent ?? '') : '';
      const found: string[] = [];
      for (const el of document.querySelectorAll(selector)) {
        const text = el.textContent ?? '';
        const before = textOf(el.previousSibling);
        const after = textOf(el.nextSibling);
        if (word.test(before.slice(-1)) && word.test(text.slice(0, 1)))
          found.push(before.slice(-12) + text);
        if (word.test(text.slice(-1)) && word.test(after.slice(0, 1)))
          found.push(text + after.slice(0, 12));
      }
      return found;
    }, INLINE);
    expect(glued).toEqual([]);
  });
}
