import { expect, test } from '@playwright/test';
import { CEDULA_LENGTH } from '../../src/lib/cedula';
import { SHEET_BLANKS } from '../../src/lib/letter';
import { fillLetter, showOtherOutputs, waitForHydration } from './helpers';

const ON_DEMAND = [
  ['Decir qué datos son', 'Descripción de los datos (opcional)'],
  ['Cambiar lo que pides', 'Qué pides'],
  ['¿Usas pasaporte?', 'Número de pasaporte'],
] as const;

test.beforeEach(async ({ page }) => {
  await page.goto('/solicitud/oposicion');
  await waitForHydration(page);
});

test('the letter counts the blanks left until it is complete', async ({ page }) => {
  await expect(page.getByText(`Faltan ${SHEET_BLANKS.length} espacios`)).toBeVisible();
  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme',
    text: 'Quito',
  });
  await expect(page.getByText('Tu carta está completa')).toBeVisible();
});

test('the letter offers one primary output and folds the rest', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Descargar PDF' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copiar texto' })).toBeHidden();
  await showOtherOutputs(page);
  await expect(page.getByRole('button', { name: 'Copiar texto' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir mi correo' })).toBeVisible();
});

for (const [button, label] of ON_DEMAND) {
  test(`"${button}" reveals the field ${label}`, async ({ page }) => {
    await expect(page.getByLabel(label, { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: button }).click();
    await expect(page.getByLabel(label, { exact: true })).toBeVisible();
  });
}

const NOTIFICATION_LABEL = 'Correo o dirección para notificaciones';
const NOTIFICATION_ERROR = 'Revisa el correo para notificaciones.';
const NOTIFICATIONS = [
  ['ana@example', true],
  ['Av. Amazonas N24-03, Quito', false],
] as const;
const SIGNATURE_STROKE = [
  [20, 20],
  [120, 60],
] as const;
const STROKE_STEPS = 5;

test('the cedula blank takes no more digits than a cedula has', async ({ page }) => {
  await page.getByLabel('Número de cédula').fill('171234567890123');
  expect(await page.getByLabel('Número de cédula').inputValue()).toHaveLength(CEDULA_LENGTH);
});

for (const [address, invalid] of NOTIFICATIONS) {
  test(`notifications at "${address}" ${invalid ? 'ask' : 'do not ask'} to check the email`, async ({
    page,
  }) => {
    await fillLetter(page, {
      name: 'Ana Pérez',
      cedula: '1710034065',
      company: 'Acme',
      text: 'Quito',
    });
    await page.getByLabel(NOTIFICATION_LABEL).fill(address);
    await page.getByRole('button', { name: 'Descargar PDF' }).click();
    await expect(page.getByText(NOTIFICATION_ERROR)).toHaveCount(invalid ? 1 : 0);
  });
}

test('the letter date is a blank that changes in place', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Cambiar la fecha' })).toHaveCount(0);
  await page.getByLabel('Fecha de la carta').fill('2026-12-24');
  await expect(page.getByLabel('Fecha de la carta')).toHaveValue('2026-12-24');
});

test('the request keeps the new text when the field loses focus', async ({ page }) => {
  await page.getByRole('button', { name: 'Cambiar lo que pides' }).click();
  await page.getByLabel('Qué pides', { exact: true }).fill('Quiero una copia de mis datos.');
  await page.getByLabel('Qué pides', { exact: true }).blur();
  await expect(page.getByLabel('Qué pides', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('letter-sheet')).toContainText('Quiero una copia de mis datos.');
});

test('a signature in use takes no more strokes', async ({ page }) => {
  await page.getByRole('button', { name: 'Firmar la carta (opcional)' }).click();
  const canvas = page.getByRole('img', { name: /dibujar tu firma/ });
  const draw = async () => {
    const box = (await canvas.boundingBox())!;
    const [[x1, y1], [x2, y2]] = SIGNATURE_STROKE;
    await page.mouse.move(box.x + x1, box.y + y1);
    await page.mouse.down();
    await page.mouse.move(box.x + x2, box.y + y2, { steps: STROKE_STEPS });
    await page.mouse.up();
  };
  const ink = () => canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  await draw();
  await page.getByRole('button', { name: 'Usar' }).click();
  const used = await ink();
  await draw();
  expect(await ink()).toBe(used);
});

const LINK_LIKE = ['¿Usas pasaporte?', 'Cambiar lo que pides', 'Decir qué datos son'];
const NO_FILL = 'rgba(0, 0, 0, 0)';

for (const name of LINK_LIKE) {
  test(`"${name}" keeps its look when hovered or tapped`, async ({ page }) => {
    const button = page.getByRole('button', { name });
    await button.hover();
    await expect(button).toHaveCSS('background-color', NO_FILL);
  });
}

test('every blank is wide enough for its whole hint', async ({ page }) => {
  await page.getByRole('button', { name: '¿Usas pasaporte?' }).click();
  const cut = await page.$$eval('.sheet input.blank[placeholder]', (blanks: HTMLInputElement[]) =>
    blanks
      .filter((blank) => {
        const hint = getComputedStyle(blank, '::placeholder');
        const box = getComputedStyle(blank);
        const context = document.createElement('canvas').getContext('2d')!;
        context.font = `${hint.fontStyle} ${hint.fontWeight} ${hint.fontSize} ${hint.fontFamily}`;
        const room = blank.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight);
        return context.measureText(blank.placeholder).width > room;
      })
      .map((blank) => blank.placeholder),
  );
  expect(cut).toEqual([]);
});
