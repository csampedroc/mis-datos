import { expect, test } from '@playwright/test';
import {
  downloadText,
  fillLetter,
  fillSpdpParties,
  showOtherOutputs,
  waitForHydration,
  watchCsp,
} from './helpers';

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
  await showOtherOutputs(page);
  await page.getByLabel(/Correo de protección de datos/).fill('dpo@acme.ec');
  const href = await page.getByRole('link', { name: 'Abrir mi correo' }).getAttribute('href');
  expect(href).toMatch(/^mailto:dpo%40acme\.ec\?subject=Solicitud%20de%20acceso/);
  expect(decodeURIComponent(href!.split('body=')[1]!)).toContain('Yo, Ana Pérez');
});

test('"Borrar todo" clears the form', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme',
    text: 'Quito',
  });
  await page.getByRole('button', { name: 'Borrar todo' }).click();
  await expect(page.getByLabel('Nombres y apellidos completos')).toHaveValue('');
  await expect(page.getByLabel('Número de cédula')).toHaveValue('');
});

test('generates the SPDP complaint letter', async ({ page }) => {
  await page.goto('/reclamar');
  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme',
    text: 'Quito',
  });
  await page.getByLabel('¿Qué derecho pediste?').selectOption('acceso');
  await page.getByLabel('Fecha en que enviaste la solicitud a la empresa').fill('2026-11-02');
  await page.getByLabel('La empresa negó mi solicitud.').check();
  await page.getByRole('button', { name: 'Descargar PDF' }).click();
  await expect(page.getByText('Escribe tu teléfono.')).toBeVisible();
  await fillSpdpParties(page, 'quito');
  const preview = page.getByTestId('letter-preview');
  for (const text of [
    'Superintendencia de Protección de Datos Personales',
    'Correo electrónico: quito@example.com',
    'Teléfono: 0991234567',
    'Domicilio legal: Calle quito',
    'Razón social o nombres: Acme',
    'Nombre comercial: quito comercial',
    'RUC o número de identificación: 1790012345001',
    'Correo electrónico: datos@quito.example',
    'Domicilio legal: Avenida quito',
    'El 2 de noviembre de 2026 envié a Acme una solicitud para ejercer mi derecho de acceso. La empresa negó mi solicitud.',
    'reconocido en el artículo 13 de la LOPDP',
    'Copia de la respuesta de la empresa.',
    'Recibiré notificaciones en: Quito@example.com',
  ]) {
    await expect(preview).toContainText(text);
  }
  const { download, body } = await downloadText(page, () =>
    page.getByRole('button', { name: 'Descargar PDF' }).click(),
  );
  expect(download.suggestedFilename()).toBe('reclamo-spdp.pdf');
  expect(body.startsWith('%PDF-')).toBe(true);
  await showOtherOutputs(page);
  await expect(page.getByRole('link', { name: 'Abrir mi correo' })).toHaveAttribute(
    'href',
    /^mailto:solicitudes%40spdp\.gob\.ec\?/,
  );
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
  await showOtherOutputs(page);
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
