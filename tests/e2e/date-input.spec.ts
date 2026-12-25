import { expect, test } from '@playwright/test';
import { waitForHydration } from './helpers';

const DATE_FIELDS = [
  { path: '/respuesta', label: 'Fecha en que enviaste la solicitud', id: 'r-sentOn' },
  { path: '/reclamar', label: 'Fecha en que enviaste la solicitud a la empresa', id: 'fh-sent' },
];
const TEXT_START = { x: 8, y: 8 };

for (const { path, label, id } of DATE_FIELDS) {
  test(`clicking anywhere in the date field on ${path} opens the calendar`, async ({ page }) => {
    await page.addInitScript(() => {
      HTMLInputElement.prototype.showPicker = function () {
        document.body.dataset.picker = this.id;
      };
    });
    await page.goto(path);
    await waitForHydration(page);
    await page.getByLabel(label, { exact: true }).click({ position: TEXT_START });
    await expect(page.locator('body')).toHaveAttribute('data-picker', id);
  });
}
