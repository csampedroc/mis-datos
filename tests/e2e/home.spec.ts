import { expect, test } from '@playwright/test';

const TRIGGERS = [
  { name: 'Pide saber qué datos tienen', path: '/solicitud/acceso/empresa' },
  { name: 'Pide que lo corrijan', path: '/solicitud/rectificacion/empresa' },
  { name: 'Pide que los borren', path: '/solicitud/eliminacion/empresa' },
  { name: 'llevarte tus datos a otra empresa', path: '/solicitud/portabilidad/empresa' },
  {
    name: 'pedir que no usen un dato mientras lo revisan',
    path: '/solicitud/suspension/empresa',
  },
];

const VISIT = '2027-06-01T12:00:00';
const WIDTHS = [320, 390, 768, 1024, 1280];
const STYLED_PAGES = [
  '/',
  '/cuentame',
  '/asistente',
  '/derechos',
  '/derechos/eliminacion',
  '/solicitud/oposicion',
  '/solicitud/oposicion/empresa',
  '/plazos',
  '/reclamar',
  '/cedula',
  '/empresas',
  '/privacidad',
];

for (const { name, path } of TRIGGERS) {
  test(`"${name}" asks which company in ${path}`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name }).click();
    await expect(page).toHaveURL(path);
  });
}

test('the main button asks which company to stop', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '¡Pide que paren!' }).click();
  await expect(page).toHaveURL('/solicitud/oposicion/empresa');
});

test('the assistant button opens Cuentame', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Pregúntale al asistente' }).click();
  await expect(page).toHaveURL('/cuentame');
});

test('the examples use the date of the visit, not of the build', async ({ page }) => {
  await page.clock.setFixedTime(new Date(VISIT));
  await page.goto('/');
  await expect(page.getByText('Si la envías el 1 de junio, espera hasta el')).toBeVisible();
  await expect(page.locator('.letter .today')).toHaveText('1 de junio de 2027');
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
