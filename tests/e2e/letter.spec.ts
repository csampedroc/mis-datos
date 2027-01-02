import { expect, test, type Page } from '@playwright/test';
import { WRITE_LETTER } from '../../src/lib/chat';
import { DONE_TEXT, RECIPIENT_TEXT } from '../../src/lib/letter';
import { prefillKey } from '../../src/lib/prefill';
import cityData from '../../src/data/cities.json' with { type: 'json' };
import {
  downloadText,
  fillLetter,
  pickCommonCase,
  NOTIFICATION_LABEL,
  waitForHydration,
  watchCsp,
  WRITE_IT,
} from './helpers';

test('assistant leads to a right, its generator and a PDF', async ({ page }) => {
  const noCspViolations = watchCsp(page);
  await page.goto('/cuentame');
  await waitForHydration(page);
  await pickCommonCase(page, 'Ya no quiero que tengan mis datos');
  await page.getByRole('link', { name: WRITE_LETTER }).click();
  await expect(page).toHaveURL('/solicitud/eliminacion/empresa');
  await page.getByRole('link', { name: WRITE_IT }).click();
  await waitForHydration(page);

  await page.getByRole('button', { name: 'Descargar la carta' }).click();
  await expect(page.getByText('Revisa los campos marcados.')).toBeVisible();

  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme S.A.',
    text: 'Quito',
  });
  const { download, body } = await downloadText(page, () =>
    page.getByRole('button', { name: 'Descargar la carta' }).click(),
  );
  expect(download.suggestedFilename()).toBe('solicitud-eliminacion.pdf');
  expect(body.startsWith('%PDF-')).toBe(true);
  await expect(page.getByRole('heading', { name: ASK_SENT })).toBeFocused();
  await page.getByRole('button', { name: SENT_YES }).click();
  await expect(page.getByRole('heading', { name: DONE })).toBeFocused();
  await expect(
    page.getByText(/Acme S\.A\. tiene hasta el \d+ de \w+ para responderte/),
  ).toBeVisible();
  const [event] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Crear el evento en mi calendario' }).click(),
  ]);
  expect(event.suggestedFilename()).toBe('plazo.ics');
  await expect(
    page.getByText(/una sola vez, dentro de un término de 5 días.*Tienes un término de 10 días/),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Revisa hasta cuándo tienes para responder' }),
  ).toHaveAttribute('href', '/respuesta');
  noCspViolations();
});

test('the assistant sends a complaint about an unanswered request to /reclamar', async ({
  page,
}) => {
  await page.goto('/cuentame');
  await waitForHydration(page);
  await pickCommonCase(page, /no respondieron o se negaron/);
  await expect(page).toHaveURL(/\/reclamar$/);
});

test('mailto link carries recipient, subject and body', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme',
    text: 'Quito',
  });
  await page.getByLabel(RECIPIENT_TEXT.unlistedLabel).fill('dpo@acme.ec');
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
  await page.getByRole('button', { name: 'Descargar la carta' }).click();
  const status = page.getByRole('status');
  await expect(status).toHaveClass(/\berror\b/);
  await expect(status).toContainText('Revisa los campos marcados.');
  await expect(page.getByLabel('Nombre de la empresa')).toBeFocused();

  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme S.A.',
    text: 'Quito',
  });
  await page.getByRole('button', { name: 'Copiar el texto de la carta' }).click();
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

const STEPS = ['Qué pides', 'Quién firma', 'Tu cédula', 'Envíala a la empresa'];

test('the letter page shows its steps in the order they are done', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await waitForHydration(page);
  const headings = await page.getByRole('heading', { level: 2 }).allInnerTexts();
  expect(headings.slice(0, STEPS.length)).toEqual(STEPS);
});

test('the optional city suggests the INEC cantons and their head towns', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Agregar tu ciudad (opcional)' }).click();
  const list = await page.getByLabel('Ciudad (opcional)').getAttribute('list');
  const values = await page
    .locator(`datalist[id="${list}"] option`)
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  expect(values).toEqual(cityData.cities);
});

const CEDULA_FIXTURE = 'tests/e2e/fixtures/cedula.jpg';
const PROTECTED_FIXTURE = 'tests/e2e/fixtures/cedula-protected.pdf';
const LETTER_FILE = 'solicitud-acceso.pdf';
const CEDULA_FILE = 'cedula-marca-de-agua.pdf';
const { ask: ASK_SENT, yes: SENT_YES, notYet: SENT_NOT_YET, done: DONE } = DONE_TEXT;
const SAMPLE = { name: 'Ana Pérez', cedula: '1710034065', company: 'Acme', text: 'Quito' };

test('with file sharing one button shares the letter and the cedula', async ({ page }) => {
  await page.addInitScript(() => {
    const shared: string[] = [];
    Object.assign(window, { shared });
    navigator.canShare = () => true;
    navigator.share = async (data?: ShareData) => {
      shared.push(...(data?.files ?? []).map((file) => file.name));
    };
  });
  await page.goto('/solicitud/acceso');
  await fillLetter(page, SAMPLE);
  await page.getByLabel('Foto o PDF de tu cédula').setInputFiles(CEDULA_FIXTURE);
  await expect(page.getByRole('button', { name: 'Descargar la carta' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copiar el texto de la carta' })).toBeVisible();
  await page.getByRole('button', { name: 'Enviar desde mi correo' }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { shared: string[] }).shared))
    .toEqual([LETTER_FILE, CEDULA_FILE]);
});

test('a cedula PDF that cannot be marked still lets the letter download', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await fillLetter(page, SAMPLE);
  await page.getByLabel('Foto o PDF de tu cédula').setInputFiles(PROTECTED_FIXTURE);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar la carta' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(LETTER_FILE);
});

test('"Borrar solicitud" also takes the cedula away', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await fillLetter(page, SAMPLE);
  await page.getByLabel('Foto o PDF de tu cédula').setInputFiles(CEDULA_FIXTURE);
  await expect(page.getByText('con la carta y tu cédula adjuntas')).toHaveCount(0);
  await page.getByLabel(RECIPIENT_TEXT.unlistedLabel).fill('dpo@acme.ec');
  await expect(page.getByText('con la carta y tu cédula adjuntas.')).toBeVisible();
  await page.getByRole('button', { name: 'Borrar solicitud' }).click();
  await page.getByLabel('Nombre de la empresa').fill('Acme');
  await page.getByLabel(RECIPIENT_TEXT.unlistedLabel).fill('dpo@acme.ec');
  await expect(page.getByText('con la carta adjunta.')).toBeVisible();
});

test('the done screen keeps the reminder to attach the files', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await fillLetter(page, SAMPLE);
  await page
    .getByRole('link', { name: 'Abrir mi correo' })
    .evaluate((a) => a.dispatchEvent(new MouseEvent('click', { cancelable: true, bubbles: true })));
  await expect(
    page
      .getByRole('region', { name: ASK_SENT })
      .getByText('Adjunta la carta y la copia de tu cédula antes de enviar.'),
  ).toBeVisible();
});

test('"Cambiar empresa" keeps what the person wrote', async ({ page }) => {
  await page.goto('/solicitud/acceso?empresa=produbanco');
  await fillSigner(page);
  await page.getByRole('button', { name: 'Cambiar empresa' }).click();
  await expect(page.getByLabel('Nombre de la empresa')).toHaveValue('');
  await expect(page.getByLabel('Nombres y apellidos completos')).toHaveValue(SAMPLE.name);
});

test('the send button is on screen as soon as the letter opens', async ({ page }) => {
  test.skip(test.info().project.name !== 'mobile', 'Only phones scroll past the form');
  await page.goto('/solicitud/acceso');
  await waitForHydration(page);
  await expect(page.getByRole('button', { name: 'Descargar la carta' })).toBeInViewport();
});

test('"Pedírselo a otra empresa" keeps who signs and asks for the next company', async ({
  page,
}) => {
  await page.goto('/solicitud/acceso?empresa=produbanco');
  await fillSigner(page);
  await page.getByRole('button', { name: 'Descargar la carta' }).click();
  await page.getByRole('button', { name: SENT_YES }).click();
  await page.getByRole('button', { name: 'Pedírselo a otra empresa' }).click();
  await expect(page).toHaveURL('/solicitud/acceso');
  await expect(page.getByLabel('Nombres y apellidos completos')).toHaveValue(SAMPLE.name);
  await expect(page.getByLabel('Número de cédula')).toHaveValue(SAMPLE.cedula);
  await expect(page.getByLabel('Nombre de la empresa')).toHaveValue('');
});

test('a right without a legal deadline says so instead of offering a date', async ({ page }) => {
  await page.goto('/solicitud/portabilidad?empresa=produbanco');
  await fillSigner(page);
  await page.getByRole('button', { name: 'Descargar la carta' }).click();
  await page.getByRole('button', { name: SENT_YES }).click();
  await expect(
    page.getByText('La ley no fija un plazo de respuesta para este derecho.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Crear el evento en mi calendario' })).toHaveCount(
    0,
  );
});

test('«Todavía no» takes the person back to the letter', async ({ page }) => {
  await page.goto('/solicitud/acceso?empresa=produbanco');
  await fillSigner(page);
  await page.getByRole('button', { name: 'Descargar la carta' }).click();
  await page.getByRole('button', { name: SENT_NOT_YET }).click();
  await expect(page.getByRole('region', { name: ASK_SENT })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: DONE })).toHaveCount(0);
  await expect(page.getByLabel('Nombres y apellidos completos')).toHaveValue(SAMPLE.name);
});

const PICK_GROUND = 'Elige por qué lo pides.';
const GROUND_TEXT = 'porque impugno su exactitud, mientras la verifican';

test('the suspension letter needs one of the grounds of the law', async ({ page }) => {
  await page.goto('/solicitud/suspension?empresa=produbanco');
  await fillSigner(page);
  const grounds = page.getByRole('radiogroup', { name: '¿Por qué lo pides?' });
  await expect(grounds.getByRole('radio', { checked: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Descargar la carta' }).click();
  await expect(grounds).toBeFocused();
  await expect(grounds).toContainText(PICK_GROUND);

  await grounds.getByLabel('Mis datos están mal y los están revisando').check();
  await expect(page.getByTestId('letter-preview')).toContainText(GROUND_TEXT);
  await expect(grounds).not.toContainText(PICK_GROUND);
  const mail = page.getByRole('link', { name: 'Abrir mi correo' });
  expect(decodeURIComponent((await mail.getAttribute('href'))!)).toContain(GROUND_TEXT);
  await page.getByRole('button', { name: 'Descargar la carta' }).click();
  await expect(page.getByRole('region', { name: ASK_SENT })).toBeVisible();
});

test('a suggested suspension request still has to fill its gaps', async ({ page }) => {
  await page.addInitScript(({ key, text }) => sessionStorage.setItem(key, text), {
    key: prefillKey('suspension'),
    text: 'Solicito que suspendan el uso de [qué datos].',
  });
  await page.goto('/solicitud/suspension?empresa=produbanco');
  await fillSigner(page);
  await page.getByRole('button', { name: 'Descargar la carta' }).click();
  await expect(page.getByRole('textbox', { name: 'Qué pides' })).toBeFocused();
});

async function fillSigner(page: Page) {
  await waitForHydration(page);
  await page.getByLabel('Nombres y apellidos completos').fill(SAMPLE.name);
  await page.getByLabel('Número de cédula').fill(SAMPLE.cedula);
  await page.getByLabel(NOTIFICATION_LABEL).fill('ana@example.com');
}

test('"Borrar solicitud" also forgets the chosen company', async ({ page }) => {
  await page.goto('/solicitud/acceso?empresa=produbanco');
  await fillSigner(page);
  await page.getByRole('button', { name: 'Borrar solicitud' }).click();
  await expect(page.getByLabel('Nombre de la empresa')).toHaveValue('');
  expect(new URL(page.url()).search).toBe('');
});

test('a copy the browser refuses is announced as an error', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await fillLetter(page, SAMPLE);
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
  });
  await page.getByRole('button', { name: 'Copiar el texto de la carta' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'No se pudo copiar. Selecciona el texto y cópialo a mano.',
  );
  await expect(page.getByRole('region', { name: ASK_SENT })).toHaveCount(0);
});
