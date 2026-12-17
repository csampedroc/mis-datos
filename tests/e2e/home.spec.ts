import { expect, test } from '@playwright/test';

const SITUATIONS = [
  { action: 'Pide que dejen de usar tus datos', path: '/solicitud/oposicion' },
  { action: 'Pide que la borren', path: '/solicitud/eliminacion' },
  { action: 'Pide saber qué datos tienen', path: '/solicitud/acceso' },
  { action: 'Pide que corrijan el registro', path: '/solicitud/rectificacion' },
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
  await page.getByRole('link', { name: 'Elige qué quieres pedir' }).click();
  await expect(page).toHaveURL('/asistente');
});

test('the secondary link opens Cuentame, which says an AI assistant reads the case', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Cuéntanos qué pasó', exact: true }).click();
  await expect(page).toHaveURL('/cuentame');
  await expect(
    page.getByText(/Un asistente con inteligencia artificial lee tu caso/),
  ).toBeVisible();
});

test('the home promises the time a real letter takes', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Tu carta a la empresa que usa tus datos, en un minuto/);
  await expect(page.getByText('Escribe tu solicitud a la empresa en un minuto')).toBeVisible();
});
