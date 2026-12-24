import { expect, test } from '@playwright/test';
import { SPDP_FILING_URL } from '../../src/config/spdp';
import { fillFilingHelper, waitForHydration } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('/reclamar');
  await waitForHydration(page);
});

test('the steps link to the SPDP online form', async ({ page }) => {
  const link = page.getByRole('link', { name: 'formulario en línea de la SPDP' });
  await expect(link).toHaveAttribute('href', SPDP_FILING_URL);
});

test('the SPDP form makes the document, so the page offers no complaint letter', async ({
  page,
}) => {
  await expect(page.getByRole('button', { name: 'Descargar la carta' })).toHaveCount(0);
});

const CASES = [
  [
    'La empresa no respondió dentro del plazo.',
    'El 2 de noviembre de 2026 pedí a Acme ejercer mi derecho de acceso. La empresa no respondió dentro del plazo.',
  ],
  [
    'La empresa negó mi solicitud.',
    'El 2 de noviembre de 2026 pedí a Acme ejercer mi derecho de acceso. La empresa negó mi solicitud.',
  ],
] as const;

for (const [issue, reasons] of CASES) {
  test(`the helper writes the reasons when "${issue}"`, async ({ page }) => {
    await fillFilingHelper(page, { company: 'Acme', right: 'acceso', issue });
    await expect(page.getByTestId('filing-reasons')).toHaveText(reasons);
  });
}

test('the helper writes the request and copies each text as shown', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium grants clipboard reads.');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await fillFilingHelper(page, {
    company: 'Acme',
    right: 'acceso',
    issue: 'La empresa negó mi solicitud.',
  });
  const request = page.getByTestId('filing-request');
  await expect(request).toHaveText(
    'Solicito que la Superintendencia de Protección de Datos Personales disponga que Acme atienda mi solicitud de ejercicio del derecho de acceso.',
  );
  for (const [button, text] of [
    ['Copiar los motivos', page.getByTestId('filing-reasons')],
    ['Copiar la petición', request],
  ] as const) {
    await page.getByRole('button', { name: button }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await text.innerText());
  }
});

test('the helper waits for every answer before writing', async ({ page }) => {
  await page.getByLabel('Nombre de la empresa').fill('Acme');
  await expect(page.getByTestId('filing-reasons')).toHaveCount(0);
});

test('the helper suggests the companies of the directory', async ({ page }) => {
  const list = await page.getByLabel('Nombre de la empresa').getAttribute('list');
  await expect(page.locator(`datalist[id="${list}"] option[value="Claro"]`)).toHaveCount(1);
});

const ACRONYMS = [
  ['SPDP', 'Superintendencia de Protección de Datos Personales'],
  ['LOPDP', 'Ley Orgánica de Protección de Datos Personales'],
] as const;

for (const [acronym, name] of ACRONYMS) {
  test(`${acronym} is spelled out before its first use under the title`, async ({ page }) => {
    const text = await page.locator('main').innerText();
    const body = text.slice(text.indexOf('\n'));
    expect(body.indexOf(name)).toBeGreaterThanOrEqual(0);
    expect(body.indexOf(name)).toBeLessThan(body.indexOf(acronym));
  });
}
