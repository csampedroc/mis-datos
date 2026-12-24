import { expect, test } from '@playwright/test';
import { CEDULA_LENGTH } from '../../src/lib/cedula';
import { FACT_LABEL } from '../../src/lib/facts';
import { prefillKey } from '../../src/lib/prefill';
import { fillLetter, NOTIFICATION_LABEL, waitForHydration } from './helpers';

const ON_DEMAND = [
  ['Decir qué datos son', 'Descripción de los datos (opcional)'],
  ['Cambiar lo que pides', 'Qué pides'],
  ['¿Usas pasaporte?', 'Número de pasaporte'],
  ['Agregar tu ciudad (opcional)', 'Ciudad (opcional)'],
] as const;
const PREVIEW_TOGGLE = 'Leer la carta antes de enviarla';
const PHONE = 'mobile';
const SUGGESTED_REQUEST = 'Corrijan mi apellido.';

test.beforeEach(async ({ page }) => {
  await page.goto('/solicitud/oposicion');
  await waitForHydration(page);
});

for (const [button, label] of ON_DEMAND) {
  test(`"${button}" reveals the field ${label}`, async ({ page }) => {
    await expect(page.getByLabel(label, { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: button }).click();
    await expect(page.getByLabel(label, { exact: true })).toBeVisible();
  });
}

test('the letter preview shows what the person wrote and what is still missing', async ({
  page,
}) => {
  const preview = page.getByTestId('letter-preview');
  if (test.info().project.name === PHONE) {
    await expect(preview).toBeHidden();
    await page.getByRole('button', { name: PREVIEW_TOGGLE }).click();
  } else {
    await expect(page.getByRole('button', { name: PREVIEW_TOGGLE })).toBeHidden();
  }
  await expect(preview).toBeVisible();
  await expect(preview.getByText('tus nombres y apellidos').first()).toBeVisible();
  await page.getByLabel('Nombres y apellidos completos').fill('Ana Pérez');
  await expect(preview.getByText('Ana Pérez').first()).toBeVisible();
});

test('a rectification asks for the wrong data and how it should read', async ({ page }) => {
  await page.goto('/solicitud/rectificacion');
  await waitForHydration(page);
  await expect(page.getByRole('button', { name: 'Cambiar lo que pides' })).toHaveCount(0);
  await page.getByLabel('¿Qué dato está mal?').fill('mi apellido');
  await page.getByLabel('¿Cómo debería decir?').fill('Torres Andrade');
  await expect(page.getByTestId('letter-preview')).toContainText(
    'mi apellido. Debe decir: Torres Andrade',
  );
});

test('the cedula field takes no more digits than a cedula has', async ({ page }) => {
  await page.getByLabel('Número de cédula').fill('171234567890123');
  expect(await page.getByLabel('Número de cédula').inputValue()).toHaveLength(CEDULA_LENGTH);
});

const NOTIFICATION_ERROR = 'Revisa el correo para notificaciones.';
const NOTIFICATIONS = [
  ['ana@example', true],
  ['Av. Amazonas N24-03, Quito', false],
] as const;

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
    await page.getByRole('button', { name: 'Descargar la carta' }).click();
    await expect(page.getByText(NOTIFICATION_ERROR)).toHaveCount(invalid ? 1 : 0);
  });
}

test('the request keeps the new text when the field loses focus', async ({ page }) => {
  await page.getByRole('button', { name: 'Cambiar lo que pides' }).click();
  await page.getByLabel('Qué pides', { exact: true }).fill('Quiero una copia de mis datos.');
  await page.getByLabel('Qué pides', { exact: true }).blur();
  await expect(page.getByLabel('Qué pides', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('letter-preview')).toContainText('Quiero una copia de mis datos.');
});

const SIGNATURE_STROKE = [
  [20, 20],
  [120, 60],
] as const;
const STROKE_STEPS = 5;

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

const LINK_LIKE = ['¿Usas pasaporte?', 'Cambiar lo que pides'];
const NO_FILL = 'rgba(0, 0, 0, 0)';

for (const name of LINK_LIKE) {
  test(`"${name}" keeps its look when hovered or tapped`, async ({ page }) => {
    const button = page.getByRole('button', { name });
    await button.hover();
    await expect(button).toHaveCSS('background-color', NO_FILL);
  });
}

test('an emptied request shows why the letter cannot go yet', async ({ page }) => {
  await page.getByRole('button', { name: 'Cambiar lo que pides' }).click();
  await page.getByLabel('Qué pides', { exact: true }).fill('');
  await page.getByLabel('Qué pides', { exact: true }).blur();
  await page.getByRole('button', { name: 'Descargar la carta' }).click();
  await expect(page.getByText('Escribe qué pides.')).toBeVisible();
});

test('a cleared rectification asks again for the wrong data', async ({ page }) => {
  await page.addInitScript(({ key, text }) => sessionStorage.setItem(key, text), {
    key: prefillKey('rectificacion'),
    text: SUGGESTED_REQUEST,
  });
  await page.goto('/solicitud/rectificacion');
  await waitForHydration(page);
  await expect(page.getByLabel('¿Qué dato está mal?')).toHaveCount(0);
  await page.getByRole('button', { name: 'Borrar solicitud' }).click();
  await expect(page.getByLabel('¿Qué dato está mal?')).toBeVisible();
});

test('the objection letter says when the company must prove consent, with its source', async ({
  page,
}) => {
  await page.goto('/solicitud/oposicion');
  const fact = page.getByRole('complementary', { name: FACT_LABEL });
  await expect(fact).toContainText('cuando la autoridad se lo pida');
  await expect(fact).toContainText('art. 5');
});

test('the notification field tells who has no email to write an address', async ({ page }) => {
  await page.goto('/solicitud/acceso');
  await expect(page.getByLabel(NOTIFICATION_LABEL)).toHaveAccessibleDescription(
    'Si no tienes correo, escribe tu dirección.',
  );
});

const ACCESS_OPTION =
  'También pedir qué datos tienen, de dónde los sacaron y a quién se los pasaron';
const ACCESS_TEXT = 'en ejercicio del derecho de acceso reconocido en el artículo 13';
const ACCESS_SUBJECT = encodeURIComponent('y de acceso a ellos');
const ACCESS_CASES = [
  { box: 'kept', clear: false, asks: true },
  { box: 'cleared', clear: true, asks: false },
];

for (const { box, clear, asks } of ACCESS_CASES) {
  test(`the objection letter asks for access only while its box is checked (${box})`, async ({
    page,
  }) => {
    await page.goto('/solicitud/oposicion');
    await waitForHydration(page);
    const option = page.getByRole('checkbox', { name: ACCESS_OPTION });
    await expect(option).toBeChecked();
    await option.setChecked(!clear);
    const preview = page.getByTestId('letter-preview');
    const mailto = page.getByRole('link', { name: 'Abrir mi correo' });
    await expect.poll(async () => (await preview.innerText()).includes(ACCESS_TEXT)).toBe(asks);
    await expect
      .poll(async () => (await mailto.getAttribute('href'))!.includes(ACCESS_SUBJECT))
      .toBe(asks);
  });
}
