import { expect, test, type Page } from '@playwright/test';
import { DATE_ERRORS } from '../../src/lib/response-rules';
import { downloadText, waitForHydration, watchCsp } from './helpers';

const REVIEW = 'Revisar las fechas';
const ASKS = 'En su respuesta me pidió aclarar o completar la solicitud';
const SECOND = 'Ya me había pedido aclarar antes';
const TODAY = new Date('2026-12-19T12:00:00');
const BETWEEN_READINGS = new Date('2026-12-16T12:00:00');
const AFTER_ALL_DATES = new Date('2028-06-01T12:00:00');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(AFTER_ALL_DATES);
});

async function fillDates(page: Page, sentOn: string, respondedOn?: string) {
  await page.goto('/respuesta');
  await waitForHydration(page);
  await page.getByLabel('Fecha en que enviaste la solicitud').fill(sentOn);
  if (!respondedOn) return;
  await page.getByLabel('La empresa ya respondió').check();
  await page.getByLabel('Fecha de la respuesta').fill(respondedOn);
}

test('a clarification asked in term gives the person a deadline and an .ics', async ({ page }) => {
  const noCspViolations = watchCsp(page);
  await fillDates(page, '2026-12-18', '2026-12-21');
  await page.getByLabel(ASKS).check();
  await page.getByRole('button', { name: REVIEW }).click();
  await expect(page.getByText(/Tienes hasta el 6 de enero de 2027 para aclarar/)).toBeVisible();
  await expect(page.getByText(/Aún no están cargados los feriados/)).toHaveCount(0);
  const { download, body } = await downloadText(page, () =>
    page.getByRole('button', { name: 'Añadir mi plazo al calendario (.ics)' }).click(),
  );
  expect(download.suggestedFilename()).toBe('aclaracion.ics');
  expect(body).toContain('BEGIN:VEVENT');
  noCspViolations();
});

test('a late and repeated clarification shows both findings', async ({ page }) => {
  await fillDates(page, '2026-12-18', '2026-12-29');
  await expect(page.getByLabel(SECOND)).toHaveCount(0);
  await page.getByLabel(ASKS).check();
  await page.getByLabel(SECOND).check();
  await page.getByRole('button', { name: REVIEW }).click();
  await expect(page.getByText(/la empresa tenía hasta el 28 de diciembre de 2026/)).toBeVisible();
  await expect(page.getByText(/permite pedir aclaración una sola vez/)).toBeVisible();
  await expect(
    page.getByText(/fuera del término de Reglamento General de la LOPDP, art\. 14/),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Añadir mi plazo/ })).toHaveCount(0);
});

test('no answer after the prudent date points to the complaint', async ({ page }) => {
  await fillDates(page, '2026-12-01');
  await page.getByRole('button', { name: REVIEW }).click();
  await expect(
    page.getByText(/Ya pasó la fecha prudente \(16 de diciembre de 2026\)/),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cómo reclamar' })).toHaveAttribute(
    'href',
    '/reclamar',
  );
});

const INVALID_DATES = [
  {
    name: 'an answer dated before the request',
    sentOn: '2026-12-18',
    respondedOn: '2026-12-10',
    field: 'Fecha de la respuesta',
    message: DATE_ERRORS.order,
    fixed: '2026-12-18',
  },
  {
    name: 'a request dated after today',
    sentOn: '2026-12-20',
    respondedOn: undefined,
    field: 'Fecha en que enviaste la solicitud',
    message: DATE_ERRORS.future,
    fixed: '2026-12-19',
  },
  {
    name: 'an answer dated after today',
    sentOn: '2026-12-18',
    respondedOn: '2026-12-20',
    field: 'Fecha de la respuesta',
    message: DATE_ERRORS.future,
    fixed: '2026-12-19',
  },
];

for (const { name, sentOn, respondedOn, field, message, fixed } of INVALID_DATES) {
  test(`rejects ${name} until it is fixed`, async ({ page }) => {
    await page.clock.setFixedTime(TODAY);
    await fillDates(page, sentOn, respondedOn);
    await page.getByRole('button', { name: REVIEW }).click();
    await expect(page.getByRole('alert')).toHaveText(message);
    await expect(page.getByLabel(field)).toHaveAttribute('aria-invalid', 'true');
    await page.getByLabel(field).fill(fixed);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

test('no answer between both readings warns from the earliest date', async ({ page }) => {
  await page.clock.setFixedTime(BETWEEN_READINGS);
  await fillDates(page, '2026-12-01');
  await page.getByRole('button', { name: REVIEW }).click();
  await expect(
    page.getByText(/La empresa podría estar en falta desde el 15 de diciembre de 2026/),
  ).toBeVisible();
  await expect(page.getByText(/no hay atraso/)).toHaveCount(0);
});

test('warns when the dates reach a year without official holidays', async ({ page }) => {
  await fillDates(page, '2027-12-20', '2027-12-22');
  await page.getByLabel(ASKS).check();
  await page.getByRole('button', { name: REVIEW }).click();
  await expect(
    page.getByText(/Aún no están cargados los feriados nacionales de 2028/),
  ).toBeVisible();
});
