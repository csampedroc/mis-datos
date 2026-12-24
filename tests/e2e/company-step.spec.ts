import { expect, test } from '@playwright/test';
import { waitForHydration } from './helpers';

test('searching the company step opens the letter for that company', async ({ page }) => {
  await page.goto('/solicitud/oposicion/empresa');
  await waitForHydration(page);
  await page.getByRole('searchbox', { name: 'Busca la empresa' }).fill('pich');
  const results = page.getByRole('list', { name: 'Empresas' }).getByRole('link');
  await expect(results).toHaveText(['Banco Pichincha']);
  await results.first().click();
  await expect(page).toHaveURL('/solicitud/oposicion?empresa=banco-pichincha');
  await waitForHydration(page);
  await expect(page.getByLabel('Nombre de la empresa')).toHaveValue('Banco Pichincha');
});
