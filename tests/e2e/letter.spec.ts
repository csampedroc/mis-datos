import { expect, test } from '@playwright/test';
import cityData from '../../src/data/cities.json' with { type: 'json' };
import { downloadText, fillLetter, waitForHydration, watchCsp } from './helpers';

test('assistant leads to a right, its generator and a PDF', async ({ page }) => {
  const noCspViolations = watchCsp(page);
  await page.goto('/asistente');
  await page.getByRole('link', { name: 'Que borren mis datos' }).click();
  await expect(page).toHaveURL(/\/solicitud\/eliminacion$/);

  await page.getByRole('button', { name: 'Descargar PDF' }).click();
  await expect(page.getByText('Revisa los campos marcados.')).toBeVisible();

  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme S.A.',
    text: 'Quito',
  });
  const { download, body } = await downloadText(page, () =>
    page.getByRole('button', { name: 'Descargar PDF' }).click(),
  );
  expect(download.suggestedFilename()).toBe('solicitud-eliminacion.pdf');
  expect(body.startsWith('%PDF-')).toBe(true);
  await expect(
    page.getByRole('link', { name: 'calcula hasta cuándo debe responder' }),
  ).toHaveAttribute('href', /^\/plazos\?derecho=eliminacion&fecha=\d{4}-\d{2}-\d{2}$/);
  await expect(
    page.getByText(/una sola vez, dentro de un término de 5 días.*Tienes un término de 10 días/),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Calcula tu plazo para responder' })).toHaveAttribute(
    'href',
    '/plazos#aclaracion',
  );
  noCspViolations();
});

test('the assistant sends a complaint about an unanswered request to /reclamar', async ({
  page,
}) => {
  await page.goto('/asistente');
  await page.getByRole('link', { name: /no respondió o se negó/ }).click();
  await expect(page).toHaveURL(/\/reclamar$/);
});

test('the assistant can go back a step', async ({ page }) => {
  await page.goto('/asistente');
  await page.getByRole('button', { name: /Que dejen de usarlos/ }).click();
  await page.getByRole('button', { name: 'Volver atrás' }).click();
  await expect(page.getByRole('heading', { name: '¿Qué quieres lograr?' })).toBeVisible();
});

test('mailto link carries recipient, subject and body', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme',
    text: 'Quito',
  });
  await page.getByLabel(/Correo de protección de datos/).fill('dpo@acme.ec');
  const href = await page.getByRole('link', { name: 'Abrir mi correo' }).getAttribute('href');
  expect(href).toMatch(/^mailto:dpo%40acme\.ec\?subject=Solicitud%20de%20acceso/);
  expect(decodeURIComponent(href!.split('body=')[1]!)).toContain('Yo, Ana Pérez');
});

test('"Borrar solicitud" clears the form', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme',
    text: 'Quito',
  });
  await page.getByRole('button', { name: 'Borrar solicitud' }).click();
  await expect(page.getByLabel('Nombres y apellidos completos')).toHaveValue('');
  await expect(page.getByLabel('Número de cédula')).toHaveValue('');
});

test('a failed generation announces the error and focuses the first missing field', async ({
  page,
}) => {
  await page.goto('/solicitud/oposicion');
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Descargar PDF' }).click();
  const status = page.getByRole('status');
  await expect(status).toHaveClass(/\berror\b/);
  await expect(status).toContainText('Revisa los campos marcados.');
  await expect(page.getByLabel('Ciudad')).toBeFocused();

  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme S.A.',
    text: 'Quito',
  });
  await page.getByRole('button', { name: 'Copiar texto' }).click();
  await expect(status).not.toContainText('Revisa los campos marcados.');
});

const PDF_CHUNK = /\/_astro\/pdf\.[\w-]+\.js$/;

test('the PDF library loads only once the person starts writing', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => requested.push(request.url()));
  await page.goto('/solicitud/acceso');
  await waitForHydration(page);
  expect(requested.filter((url) => PDF_CHUNK.test(url))).toHaveLength(0);
  const loaded = page.waitForRequest(PDF_CHUNK);
  await page.getByLabel('Nombres y apellidos completos').fill('Ana Pérez');
  await loaded;
});

test('the letter page shows its steps in the order they are done', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await waitForHydration(page);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Descarga la carta',
    'Prepara la copia de tu cédula',
    'Envíala a la empresa',
  ]);
  const clear = await page.getByRole('button', { name: 'Borrar solicitud' }).boundingBox();
  const cedula = await page
    .getByRole('heading', { name: 'Prepara la copia de tu cédula' })
    .boundingBox();
  expect(clear!.y).toBeLessThan(cedula!.y);
});

test('the city blank suggests the INEC cantons and their head towns', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  const list = await page.getByLabel('Ciudad').getAttribute('list');
  const values = await page
    .locator(`datalist[id="${list}"] option`)
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  expect(values).toEqual(cityData.cities);
});
