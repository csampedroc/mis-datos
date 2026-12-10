import { expect, test } from '@playwright/test';
import { LABELS } from '../../src/lib/redact';
import {
  CASE_LABEL,
  answerTriage,
  downloadText,
  fillLetter,
  TRIAGE_URL,
  waitForHydration,
  watchCsp,
} from './helpers';

const SUGGESTED = 'Les pido que dejen de usar mis datos para publicidad.';
const ANSWER = {
  kind: 'right',
  right_id: 'oposicion',
  explanation: 'Puedes oponerte a que usen tus datos para publicidad.',
  citations: [
    {
      chunk_id: 'lopdp-art-016',
      article: 'Art. 16',
      title: 'Derecho de oposición',
      url: 'https://example.org/lopdp',
      excerpt: 'El titular tiene derecho a oponerse.',
    },
  ],
  suggested_request: SUGGESTED,
  clarifying_question: null,
  out_of_scope_hint: null,
  corpus_version: 'test',
};
const CASE = 'Un banco me llama a diario con publicidad. Mi cédula es 1710034065.';

test('a described case leads to its right and a prefilled request', async ({ page }) => {
  const noCspViolations = watchCsp(page);
  const sent: unknown[] = [];
  await page.route(TRIAGE_URL, (route) => {
    if (route.request().method() === 'POST') sent.push(route.request().postDataJSON());
    return answerTriage(route, ANSWER);
  });
  await page.goto('/cuentame');
  await waitForHydration(page);

  await page.getByLabel(CASE_LABEL).fill(CASE);
  await page.getByRole('button', { name: 'Revisar antes de enviar' }).click();
  await expect(page.locator('mark')).toHaveText(LABELS.cedula);
  await page.getByRole('button', { name: 'Enviar' }).click();

  await expect(
    page.getByRole('heading', { name: 'Te corresponde: Derecho de oposición' }),
  ).toBeVisible();
  await expect(page.getByText(/No es asesoría legal/)).toBeVisible();
  await page.getByText('Art. 16').click();
  await expect(page.getByText('El titular tiene derecho a oponerse.')).toBeVisible();
  expect(sent).toEqual([
    {
      description: `Un banco me llama a diario con publicidad. Mi cédula es ${LABELS.cedula}.`,
      client_redacted: true,
    },
  ]);

  await page.getByRole('link', { name: 'Generar mi solicitud' }).click();
  await expect(page).toHaveURL(/\/solicitud\/oposicion$/);
  await waitForHydration(page);
  await expect(page.getByTestId('letter-sheet')).toContainText(SUGGESTED);
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);

  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme S.A.',
    text: 'Quito',
  });
  const { body } = await downloadText(page, () =>
    page.getByRole('button', { name: 'Descargar PDF' }).click(),
  );
  expect(body.startsWith('%PDF-')).toBe(true);
  noCspViolations();
});

test('with the API down the question tree takes over and the text stays', async ({ page }) => {
  await page.route(TRIAGE_URL, (route) => route.abort());
  await page.goto('/cuentame');
  await waitForHydration(page);

  await page.getByLabel(CASE_LABEL).fill(CASE);
  await page.getByRole('button', { name: 'Revisar antes de enviar' }).click();
  await page.getByRole('button', { name: 'Enviar' }).click();

  await expect(page.getByRole('heading', { name: 'No pude entender bien tu caso' })).toBeVisible();
  await expect(page.getByLabel(CASE_LABEL)).toHaveValue(CASE);
  await expect(page.getByRole('link', { name: 'Que borren mis datos' })).toBeVisible();
});

test('an unclear case gets one follow-up question, then the tree', async ({ page }) => {
  const unclear = {
    ...ANSWER,
    kind: 'unclear',
    right_id: null,
    citations: [],
    clarifying_question: null,
  };
  await page.route(TRIAGE_URL, (route) => answerTriage(route, unclear));
  await page.goto('/cuentame');
  await waitForHydration(page);
  const send = async () => {
    await page.getByRole('button', { name: 'Revisar antes de enviar' }).click();
    await page.getByRole('button', { name: 'Enviar' }).click();
  };

  await page.getByLabel(CASE_LABEL).fill(CASE);
  await send();
  await expect(page.getByRole('heading', { name: 'Necesitamos un detalle más' })).toBeVisible();
  await expect(page.getByText(/Cuéntanos un poco más/)).toBeVisible();
  await expect(page.getByLabel(CASE_LABEL)).toHaveValue(CASE);

  await send();
  await expect(page.getByRole('heading', { name: 'No pude entender bien tu caso' })).toBeVisible();
});

test('a draft page shows one notice with both warnings', async ({ page }) => {
  await page.goto('/cuentame');
  const notes = page.getByRole('note');
  await expect(notes).toHaveCount(1);
  await expect(notes).toContainText('Un abogado aún no revisa este contenido.');
  await expect(notes).toContainText('no es asesoría legal');
});
