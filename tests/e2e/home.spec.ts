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

test('the legal notice comes after the page content', async ({ page }) => {
  await page.goto('/');
  const notice = page.getByRole('note').filter({ hasText: 'no es asesoría legal' });
  const privacy = page.getByRole('heading', { name: 'Tranqui, pana: no guardamos nada' });
  const noticeTop = (await notice.boundingBox())?.y ?? 0;
  const privacyTop = (await privacy.boundingBox())?.y ?? Infinity;
  expect(noticeTop).toBeGreaterThan(privacyTop);
});
