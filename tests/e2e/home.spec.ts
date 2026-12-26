import { expect, test } from '@playwright/test';
import { LABELS } from '../../src/lib/redact';
import { CASE_LABEL, TRIAGE_URL, waitForHydration, watchCsp } from './helpers';

const SITUATIONS = [
  { action: 'Pide que dejen de usar tus datos', path: '/solicitud/oposicion' },
  { action: 'Pide que la borren', path: '/solicitud/eliminacion' },
  { action: 'Pide saber qué datos tienen', path: '/solicitud/acceso' },
  { action: 'Pide que corrijan el registro', path: '/solicitud/rectificacion' },
];

const CASE = 'Un banco me llama a diario con publicidad. Mi cédula es 1710034065.';
const VISIT = '2027-06-01T12:00:00';
const WIDTHS = [320, 390, 768, 1024, 1280];
const STYLED_PAGES = [
  '/',
  '/cuentame',
  '/asistente',
  '/derechos',
  '/derechos/eliminacion',
  '/solicitud/oposicion',
  '/plazos',
  '/reclamar',
  '/cedula',
  '/empresas',
  '/privacidad',
];

for (const { action, path } of SITUATIONS) {
  test(`situation "${action}" opens ${path}`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: action }).click();
    await expect(page).toHaveURL(path);
  });
}

test('the main button asks what to request in the assistant', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Escribe tu carta' }).click();
  await expect(page).toHaveURL('/asistente');
});

test('the secondary link goes to the case box, which says an AI assistant reads it', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Pregúntale al asistente' }).click();
  await expect(page.getByLabel(CASE_LABEL)).toBeInViewport();
  await expect(page.getByText(/Un asistente con inteligencia artificial/)).toBeVisible();
});

test('a case written on the home page waits in Cuentame, redacted and not sent', async ({
  page,
}) => {
  const noCspViolations = watchCsp(page);
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.url() === TRIAGE_URL) sent.push(request.url());
  });
  await page.goto('/');
  await page.getByLabel(CASE_LABEL).fill(CASE);
  await page.getByRole('button', { name: 'Continuar' }).click();

  await expect(page).toHaveURL('/cuentame');
  await waitForHydration(page);
  await expect(page.getByLabel(CASE_LABEL)).toHaveValue(CASE);
  await expect(page.locator('mark')).toHaveText(LABELS.cedula);
  expect(sent).toEqual([]);
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  noCspViolations();
});

test('an empty case stays on the home page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL('/');
});

test('a case of only spaces stays on the home page', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(CASE_LABEL).fill('   ');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByLabel(CASE_LABEL)).toHaveValue('');
});

test('a case the browser cannot carry stays on the home page, with a way out', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', {
      get: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await page.getByLabel(CASE_LABEL).fill(CASE);
  await page.getByRole('button', { name: 'Continuar' }).click();

  await expect(page.getByRole('alert')).toContainText('Cópialo y pégalo');
  await expect(page).toHaveURL('/');
  await expect(page.getByLabel(CASE_LABEL)).toHaveValue(CASE);
});

test('the examples use the date of the visit, not of the build', async ({ page }) => {
  await page.clock.setFixedTime(new Date(VISIT));
  await page.goto('/');
  await expect(page.getByText('Si la envías el 1 de junio, espera hasta el')).toBeVisible();
  await expect(page.locator('.letter .today')).toHaveText('1 de junio de 2027');
});

test('the next example changes the sample case', async ({ page }) => {
  await page.goto('/');
  const box = page.getByLabel(CASE_LABEL);
  const first = await box.getAttribute('placeholder');
  await page.getByRole('button', { name: 'Ver otro ejemplo' }).click();
  await expect(box).not.toHaveAttribute('placeholder', first!);
});

for (const path of STYLED_PAGES) {
  test(`${path} never scrolls sideways`, async ({ page }) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const extra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(extra, `at ${width} px`).toBe(0);
    }
  });
}

test('the home promises the time a real letter takes', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Tu carta a la empresa que usa tus datos, en un minuto/);
  await expect(page.getByText('Toma un minuto. Es gratis y sin registrarte.')).toHaveCount(1);
});
