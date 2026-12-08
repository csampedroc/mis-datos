import { expect, test } from '@playwright/test';

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
      );
    }
  });
  await context.setOffline(true);
  await page.goto('/plazos');
  await expect(
    page.getByRole('heading', { name: '¿Hasta cuándo debe responder la empresa?' }),
  ).toBeVisible();
  await page.goto('/solicitud/acceso');
  await expect(page.getByLabel('Nombres y apellidos completos')).toBeVisible();
});
