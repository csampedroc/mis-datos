import { expect, test } from '@playwright/test';
import { RECIPIENT_TEXT } from '../../src/lib/letter';
import { waitForHydration } from './helpers';

const LETTER = '/solicitud/acceso';
const COMPANY = 'Nombre de la empresa';
const EMAIL = RECIPIENT_TEXT.listedLabel;
const TIA = { name: 'tia', email: 'privacidad@tia.com.ec' };

test('a letter opened from a company page starts with its name and channel', async ({ page }) => {
  await page.goto(`${LETTER}?empresa=produbanco`);
  await waitForHydration(page);
  await expect(page.getByText('Para: Produbanco')).toBeVisible();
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
  await page.getByLabel(RECIPIENT_TEXT.unlistedLabel).fill('dpo@acme.ec');
  await page.getByLabel(COMPANY).fill('Acme');
  await expect(page.getByLabel(RECIPIENT_TEXT.unlistedLabel)).toHaveValue('dpo@acme.ec');
});

test('a company that takes requests by form links to it', async ({ page }) => {
  await page.goto(`${LETTER}?empresa=claro`);
  await waitForHydration(page);
  await expect(page.getByRole('link', { name: 'Abrir el formulario de Claro' })).toHaveAttribute(
    'href',
    /claro\.com\.ec/,
  );
});

const RECIPIENT_CASES = [
  {
    company: 'produbanco',
    field: { name: RECIPIENT_TEXT.listedLabel, hint: RECIPIENT_TEXT.listedHint },
  },
  { company: 'claro', field: null },
  {
    company: 'acme',
    field: { name: RECIPIENT_TEXT.unlistedLabel, hint: RECIPIENT_TEXT.unlistedHint },
  },
];

for (const { company, field } of RECIPIENT_CASES) {
  test(`the recipient field follows what we know of ${company}`, async ({ page }) => {
    await page.goto(LETTER);
    await waitForHydration(page);
    await page.getByLabel(COMPANY).fill(company);
    const recipient = page.getByRole('textbox', { name: /^Correo de/ });
    if (!field) return expect(recipient).toHaveCount(0);
    await expect(recipient).toHaveAccessibleName(field.name);
    await expect(recipient).toHaveAccessibleDescription(field.hint);
  });
}

test('an edited directory email stops saying it came from the directory', async ({ page }) => {
  await page.goto(`${LETTER}?empresa=produbanco`);
  await waitForHydration(page);
  const recipient = page.getByLabel(RECIPIENT_TEXT.listedLabel);
  await recipient.fill('otro@produbanco.com');
  await expect(recipient).toHaveAccessibleDescription(RECIPIENT_TEXT.unlistedHint);
});
