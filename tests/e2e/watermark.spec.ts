import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import {
  FILE_TOO_LARGE,
  MAX_FILE_BYTES,
  MISSING_COMPANY,
  PROTECTED_PDF,
  WATERMARK_TEXT_MAX,
} from '../../src/lib/watermark';
import { downloadText, fillLetter, waitForHydration, watchCsp } from './helpers';

for (const file of ['cedula.jpg', 'cedula.png']) {
  test(`watermarks a ${file} and downloads JPG and PDF`, async ({ page }) => {
    const noCspViolations = watchCsp(page);
    await page.goto('/cedula');
    await page.getByLabel('Empresa a la que la envías').fill('Acme');
    await expect(page.getByLabel('Texto de la marca de agua')).toHaveValue(
      /^Solo para solicitud LOPDP a Acme — /,
    );
    await page.getByLabel('Foto o PDF de tu cédula').setInputFiles(`tests/e2e/fixtures/${file}`);
    await expect(page.getByRole('img', { name: /Vista previa/ })).toBeVisible();

    const jpg = await downloadText(page, () =>
      page.getByRole('button', { name: 'Descargar la cédula en JPG' }).click(),
    );
    expect(jpg.download.suggestedFilename()).toBe('cedula-marca-de-agua.jpg');
    const pdf = await downloadText(page, () =>
      page.getByRole('button', { name: 'Descargar la cédula en PDF' }).click(),
    );
    expect(pdf.body.startsWith('%PDF-')).toBe(true);

    await page.getByRole('button', { name: 'Borrar todo' }).click();
    await expect(page.getByLabel('Foto o PDF de tu cédula')).toHaveValue('');
    await expect(page.getByRole('img', { name: /Vista previa/ })).toHaveCount(0);
    noCspViolations();
  });
}

test('watermarks the first page of a PDF', async ({ page }) => {
  const source = await PDFDocument.create();
  source.addPage([300, 200]);
  source.addPage([300, 200]);
  await page.goto('/cedula');
  await page.getByLabel('Empresa a la que la envías').fill('Acme');
  await page.getByLabel('Foto o PDF de tu cédula').setInputFiles({
    name: 'cedula.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await source.save()),
  });
  const { body } = await downloadText(page, () =>
    page.getByRole('button', { name: 'Descargar la cédula en PDF' }).click(),
  );
  const out = await PDFDocument.load(Buffer.from(body, 'latin1'));
  expect(out.getPageCount()).toBe(1);
  await expect(page.getByRole('button', { name: 'Descargar la cédula en JPG' })).toHaveCount(0);
});

test('a PDF protected against changes asks for a photo instead', async ({ page }) => {
  await page.goto('/cedula');
  await page.getByLabel('Empresa a la que la envías').fill('Acme');
  await page
    .getByLabel('Foto o PDF de tu cédula')
    .setInputFiles('tests/e2e/fixtures/cedula-protected.pdf');
  await expect(page.getByRole('alert')).toHaveText(PROTECTED_PDF);
});

test('a file over the size limit is refused before reading it', async ({ page }) => {
  await page.goto('/cedula');
  await page.getByLabel('Foto o PDF de tu cédula').setInputFiles({
    name: 'cedula.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.alloc(MAX_FILE_BYTES + 1),
  });
  await expect(page.getByRole('alert')).toHaveText(FILE_TOO_LARGE);
});

test('the watermark text takes no more characters than the limit', async ({ page }) => {
  await page.goto('/cedula');
  await waitForHydration(page);
  const text = page.getByLabel('Texto de la marca de agua');
  await text.fill('x'.repeat(WATERMARK_TEXT_MAX + 1));
  await expect(text).toHaveValue('x'.repeat(WATERMARK_TEXT_MAX));
});

test('the letter page prepares the cedula copy for the company in the letter', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme',
    text: 'quito',
  });
  await expect(page.getByRole('heading', { name: 'Prepara la copia de tu cédula' })).toBeVisible();
  await expect(page.getByTestId('watermark-text')).toHaveText(
    /Solo para solicitud LOPDP a Acme — /,
  );
  await expect(page.getByLabel('Texto de la marca de agua')).toHaveCount(0);
  await page.getByLabel('Foto o PDF de tu cédula').setInputFiles('tests/e2e/fixtures/cedula.jpg');
  const pdf = await downloadText(page, () =>
    page.getByRole('button', { name: 'Descargar la cédula en PDF' }).click(),
  );
  expect(pdf.body.startsWith('%PDF-')).toBe(true);
});

test('the cedula page suggests the same companies as the letter', async ({ page }) => {
  const suggestions = async (label: string) => {
    const list = await page.getByLabel(label).getAttribute('list');
    return page
      .locator(`datalist[id="${list}"] option`)
      .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  };
  await page.goto('/solicitud/acceso');
  const letterCompanies = await suggestions('Nombre de la empresa');
  await page.goto('/cedula');
  expect(letterCompanies.length).toBeGreaterThan(0);
  expect(await suggestions('Empresa a la que la envías')).toEqual(letterCompanies);
});

for (const path of ['/cedula', '/solicitud/acceso']) {
  test(`${path} offers no watermarked copy without the company`, async ({ page }) => {
    await page.goto(path);
    await page.getByLabel('Foto o PDF de tu cédula').setInputFiles('tests/e2e/fixtures/cedula.jpg');
    await expect(page.getByText(MISSING_COMPANY)).toBeVisible();
    await expect(page.getByRole('button', { name: /Descargar la cédula/ })).toHaveCount(0);
  });
}
