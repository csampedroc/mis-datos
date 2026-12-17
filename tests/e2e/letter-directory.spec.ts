import { expect, test } from '@playwright/test';
import { waitForHydration } from './helpers';

const LETTER = '/solicitud/acceso';
const COMPANY = 'Nombre de la empresa';
const EMAIL = /Correo de protección de datos/;
const TIA = { name: 'tia', email: 'privacidad@tia.com.ec' };

test('a letter opened from a company page starts with its name and channel', async ({ page }) => {
  await page.goto(`${LETTER}?empresa=produbanco`);
  await waitForHydration(page);
  await expect(page.getByLabel(COMPANY)).toHaveValue('Produbanco');
  await expect(page.getByLabel(EMAIL)).toHaveValue('protecciondedatos@produbanco.com');
  await expect(page.getByText('Pide usar su formulario')).toBeVisible();
});

test('typing a directory company fills its email', async ({ page }) => {
  await page.goto(LETTER);
  await waitForHydration(page);
  await page.getByLabel(COMPANY).fill(TIA.name);
  await expect(page.getByLabel(EMAIL)).toHaveValue(TIA.email);
});

test('a company outside the directory keeps the email the person wrote', async ({ page }) => {
  await page.goto(LETTER);
  await waitForHydration(page);
  await page.getByLabel(EMAIL).fill('dpo@acme.ec');
  await page.getByLabel(COMPANY).fill('Acme');
  await expect(page.getByLabel(EMAIL)).toHaveValue('dpo@acme.ec');
});

test('a company that takes requests by form links to it', async ({ page }) => {
  await page.goto(`${LETTER}?empresa=claro`);
  await waitForHydration(page);
  await expect(page.getByRole('link', { name: 'Abrir el formulario de Claro' })).toHaveAttribute(
    'href',
    /claro\.com\.ec/,
  );
});
