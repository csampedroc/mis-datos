import { expect, test, type Locator } from '@playwright/test';
import { FACT_LABEL } from '../../src/lib/facts';
import { waitForHydration, WRITE_IT } from './helpers';

const STEP = '/solicitud/oposicion/empresa';
const SEARCH = 'Busca la empresa';
const LIST = 'Empresas';
const GUIDE = '/derechos/acceso';
const GUIDE_LINK = 'Generar mi solicitud';
const ACCESS_STEP = '/solicitud/acceso/empresa';
const BACK = '← Atrás';

async function expectAbove(upper: Locator, lower: Locator) {
  const top = await upper.boundingBox();
  const bottom = await lower.boundingBox();
  expect(top!.y).toBeLessThan(bottom!.y);
}

test('searching the company step opens the letter for that company', async ({ page }) => {
  await page.goto(STEP);
  await waitForHydration(page);
  const results = page.getByRole('list', { name: LIST }).getByRole('link');
  await expect(results).toHaveCount(0);
  await page.getByRole('searchbox', { name: SEARCH }).fill('pich');
  await expect(results).toHaveText(['Banco Pichincha']);
  await expectAbove(results.first(), page.getByRole('link', { name: WRITE_IT }));
  await results.first().click();
  await expect(page).toHaveURL('/solicitud/oposicion?empresa=banco-pichincha');
  await waitForHydration(page);
  await expect(page.getByText('Para: Banco Pichincha')).toBeVisible();
});

test('the objection step says the company must tell where it got your number', async ({ page }) => {
  await page.goto(STEP);
  const fact = page.getByRole('complementary', { name: FACT_LABEL });
  await expect(fact).toContainText('¿De dónde sacaron tu número? Puedes');
  await expect(fact).toContainText('arts. 12 y 13');
});

test('a company missing from the list can be written by hand', async ({ page }) => {
  await page.goto(STEP);
  await waitForHydration(page);
  await expect(page.getByRole('status')).toHaveText('');
  await page.getByRole('searchbox', { name: SEARCH }).fill('acme');
  await expect(page.getByRole('status')).toHaveText('No la tenemos en la lista.');
  const writeIt = page.getByRole('link', { name: WRITE_IT });
  await expectAbove(page.getByRole('status'), writeIt);
  await writeIt.click();
  await expect(page).toHaveURL('/solicitud/oposicion');
  await waitForHydration(page);
  await expect(page.getByLabel('Nombre de la empresa')).toBeEditable();
});

test('an unknown company in the link leaves the company to be written', async ({ page }) => {
  await page.goto('/solicitud/oposicion?empresa=no-existe');
  await waitForHydration(page);
  await expect(page.getByLabel('Nombre de la empresa')).toHaveValue('');
  await expect(page.getByText('Para:')).toHaveCount(0);
});

test('a right guide asks which company before the letter', async ({ page }) => {
  await page.goto(GUIDE);
  await page.getByRole('link', { name: GUIDE_LINK }).click();
  await expect(page).toHaveURL(ACCESS_STEP);
});

test('"Atrás" goes back to the page the person came from', async ({ page }) => {
  await page.goto(GUIDE);
  await page.getByRole('link', { name: GUIDE_LINK }).click();
  await page.getByRole('link', { name: BACK }).click();
  await expect(page).toHaveURL(GUIDE);
});

test('"Atrás" goes home when the step was opened directly', async ({ page }) => {
  await page.goto(ACCESS_STEP);
  await page.getByRole('link', { name: BACK }).click();
  await expect(page).toHaveURL('/');
});

test('the objection fact comes before the company search', async ({ page }) => {
  await page.goto(STEP);
  await expectAbove(
    page.getByRole('complementary', { name: FACT_LABEL }),
    page.getByRole('searchbox', { name: SEARCH }),
  );
});

test('the company search says how many companies the list has', async ({ page }) => {
  await page.goto(STEP);
  await expect(page.getByRole('searchbox', { name: SEARCH })).toHaveAccessibleDescription(
    /^Tenemos \d+ empresas en la lista\. Escribe el nombre para buscar la tuya\.$/,
  );
});
