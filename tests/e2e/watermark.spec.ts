import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { downloadText, watchCsp } from './helpers';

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
      page.getByRole('button', { name: 'Descargar JPG' }).click(),
    );
    expect(jpg.download.suggestedFilename()).toBe('cedula-marca-de-agua.jpg');
    const pdf = await downloadText(page, () =>
      page.getByRole('button', { name: 'Descargar PDF' }).click(),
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
  await page.getByLabel('Foto o PDF de tu cédula').setInputFiles({
    name: 'cedula.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await source.save()),
  });
  const { body } = await downloadText(page, () =>
    page.getByRole('button', { name: 'Descargar PDF' }).click(),
  );
  const out = await PDFDocument.load(Buffer.from(body, 'latin1'));
  expect(out.getPageCount()).toBe(1);
  await expect(page.getByRole('button', { name: 'Descargar JPG' })).toHaveCount(0);
});
