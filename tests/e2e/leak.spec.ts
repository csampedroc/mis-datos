import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { LABELS } from '../../src/lib/redact';
import {
  CASE_LABEL,
  showOtherOutputs,
  answerTriage,
  fillLetter,
  fillSpdpParties,
  TRIAGE_URL,
  waitForHydration,
} from './helpers';

const SENTINELS = [
  '1710034065',
  'ZZTESTNOMBRE',
  'ZZTESTEMPRESA',
  'ZZTESTTEXTO',
  'ZZTESTPARTE',
  '0991234567',
  '1790012345001',
  '022345678',
];

test('no personal data leaves the device', async ({ page, context, browserName }) => {
  test.setTimeout(60_000);
  const leaks: string[] = [];
  const triageBodies: string[] = [];
  let analyticsCalls = 0;
  await context.route('**/*', async (route) => {
    const request = route.request();
    if (request.url() === TRIAGE_URL && request.method() === 'POST')
      triageBodies.push(request.postData() ?? '');
    if (request.url().endsWith('/__analytics')) analyticsCalls++;
    const payload = [
      request.url(),
      JSON.stringify(await request.allHeaders()),
      request.postData() ?? '',
    ]
      .join('\n')
      .toUpperCase();
    for (const sentinel of SENTINELS)
      if (payload.includes(sentinel)) leaks.push(`${sentinel} in ${request.url()}`);
    if (request.url() === TRIAGE_URL)
      return answerTriage(route, { kind: 'fallback', reason: 'error' });
    await route.continue();
  });
  await page.addInitScript(() => {
    window.umami = {
      track: (event, data) =>
        void fetch('/__analytics', { method: 'POST', body: JSON.stringify({ event, data }) }),
    };
  });
  if (browserName === 'chromium')
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

  await page.goto('/solicitud/oposicion');
  await fillLetter(page, {
    name: 'ZZTESTNOMBRE',
    cedula: '1710034065',
    company: 'ZZTESTEMPRESA',
    text: 'ZZTESTTEXTO',
  });
  await showOtherOutputs(page);
  await page.getByLabel(/Correo de protección de datos/).fill('zztesttexto@example.com');
  await page.getByRole('button', { name: 'Firmar la carta' }).click();
  const canvas = page.getByRole('img', { name: /dibujar tu firma/ });
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 60, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Usar' }).click();

  await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar PDF' }).click(),
  ]);
  await page.getByRole('button', { name: 'Copiar texto' }).click();
  await expect(page.getByText('Texto copiado.')).toBeVisible();
  await page
    .getByRole('link', { name: 'Abrir mi correo' })
    .evaluate((a) => a.dispatchEvent(new MouseEvent('click', { cancelable: true })));

  await page.goto('/plazos?derecho=oposicion&fecha=2026-12-24');
  await page.getByRole('button', { name: 'Calcular', exact: true }).click();
  await page.getByLabel(/Nombre de la empresa/).fill('ZZTESTEMPRESA');
  await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Añadir a mi calendario/ }).click(),
  ]);
  await page.getByLabel('Fecha en que la empresa te pidió aclarar').fill('2026-12-24');
  await page.getByRole('button', { name: 'Calcular mi plazo' }).click();
  await page.getByLabel('Empresa que te pidió aclarar (opcional)').fill('ZZTESTEMPRESA');
  await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Añadir mi plazo al calendario (.ics)' }).click(),
  ]);

  await page.goto('/cedula');
  await page.getByLabel('Empresa a la que la envías').fill('ZZTESTEMPRESA');
  await page.getByLabel('Foto o PDF de tu cédula').setInputFiles('tests/e2e/fixtures/cedula.png');
  await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar JPG' }).click(),
  ]);
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 200]);
  await page.getByLabel('Foto o PDF de tu cédula').setInputFiles({
    name: 'cedula.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  });
  await page.getByLabel('Texto de la marca de agua').fill('ZZTESTTEXTO');
  await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar PDF' }).click(),
  ]);

  await page.goto('/reclamar');
  await fillLetter(page, {
    name: 'ZZTESTNOMBRE',
    cedula: '1710034065',
    company: 'ZZTESTEMPRESA',
    text: 'ZZTESTTEXTO',
  });
  await page.getByLabel('¿Qué derecho pediste?').selectOption('oposicion');
  await page.getByLabel('Fecha en que enviaste la solicitud a la empresa').fill('2026-11-02');
  await page.getByLabel('La empresa no respondió dentro del plazo.').check();
  await fillSpdpParties(page, 'ZZTESTPARTE');
  await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar PDF' }).click(),
  ]);

  await page.goto('/cuentame');
  await waitForHydration(page);
  await page.getByLabel(CASE_LABEL).fill('Me llaman a diario. Mi cédula es 1710034065.');
  await page.getByRole('button', { name: 'Revisar antes de enviar' }).click();
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByRole('heading', { name: 'No pude entender bien tu caso' })).toBeVisible();
  expect(triageBodies.map((body) => JSON.parse(body).description)).toEqual([
    `Me llaman a diario. Mi cédula es ${LABELS.cedula}.`,
  ]);

  await page.waitForLoadState('networkidle');
  expect(analyticsCalls).toBeGreaterThan(0);
  expect(leaks).toEqual([]);
});
