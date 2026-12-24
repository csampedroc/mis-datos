import { expect, test, type Route } from '@playwright/test';
import {
  ADD_DETAIL,
  GROUNDS_TITLE,
  GUIDED_QUESTIONS,
  NEXT_EXAMPLE,
  RELATED_SUMMARY,
  TREE_TITLES,
} from '../../src/components/Cuentame';
import { LABELS } from '../../src/lib/redact';
import {
  CASE_LABEL,
  answerTriage,
  downloadText,
  fillLetter,
  TRIAGE_URL,
  waitForHydration,
  watchCsp,
  WRITE_IT,
} from './helpers';

const SUGGESTED = 'Les pido que dejen de usar mis datos para publicidad.';
const ANSWER = {
  kind: 'right',
  right_id: 'oposicion',
  explanation: 'Puedes oponerte a que usen tus datos para publicidad.',
  grounds: [
    {
      chunk_id: 'lopdp-art-016',
      article: 'Art. 16',
      title: 'Derecho de oposición',
      url: 'https://example.org/lopdp',
      excerpt: 'El titular tiene derecho a oponerse.',
      source: 'deterministic',
    },
  ],
  related: [
    {
      chunk_id: 'lopdp-art-018',
      article: 'Art. 18',
      title: 'Excepciones',
      url: 'https://example.org/lopdp',
      excerpt: 'No proceden los derechos en los siguientes casos.',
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
  await expect(page.locator('mark')).toHaveText(LABELS.cedula);
  await page.getByRole('button', { name: 'Consultar' }).click();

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
  await expect(page).toHaveURL('/solicitud/oposicion/empresa');
  await page.getByRole('link', { name: WRITE_IT }).click();
  await waitForHydration(page);
  await expect(page.getByTestId('letter-preview')).toContainText(SUGGESTED);
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);

  await fillLetter(page, {
    name: 'Ana Pérez',
    cedula: '1710034065',
    company: 'Acme S.A.',
    text: 'Quito',
  });
  const { body } = await downloadText(page, () =>
    page.getByRole('button', { name: 'Descargar la carta' }).click(),
  );
  expect(body.startsWith('%PDF-')).toBe(true);
  noCspViolations();
});

const FALLBACKS: [string, (route: Route) => Promise<void>, string][] = [
  ['the API is down', (route) => route.abort(), TREE_TITLES.unavailable],
  [
    'the API is busy',
    (route) => answerTriage(route, { kind: 'fallback', reason: 'busy' }),
    TREE_TITLES.unavailable,
  ],
  [
    'the person reached the consultation limit',
    (route) => answerTriage(route, { kind: 'fallback', reason: 'limit' }),
    TREE_TITLES.limit,
  ],
  [
    'the API rejects the text',
    (route) => answerTriage(route, { kind: 'fallback', reason: 'validation' }),
    TREE_TITLES.unclear,
  ],
];

for (const [situation, respond, title] of FALLBACKS) {
  test(`when ${situation} the tree takes over with its reason and the text stays`, async ({
    page,
  }) => {
    await page.route(TRIAGE_URL, respond);
    await page.goto('/cuentame');
    await waitForHydration(page);

    await page.getByLabel(CASE_LABEL).fill(CASE);
    await page.getByRole('button', { name: 'Consultar' }).click();

    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByLabel(CASE_LABEL)).toHaveValue(CASE);
    await expect(page.getByRole('link', { name: 'Que borren mis datos' })).toBeVisible();
    await expect(page.getByRole('link', { name: GUIDED_QUESTIONS })).toBeHidden();
  });
}

test('the next example is offered only while the text is empty', async ({ page }) => {
  await page.goto('/cuentame');
  await waitForHydration(page);
  await expect(page.getByRole('button', { name: NEXT_EXAMPLE })).toBeVisible();
  await page.getByLabel(CASE_LABEL).fill(CASE);
  await expect(page.getByRole('button', { name: NEXT_EXAMPLE })).toBeHidden();
});

test('an unclear case gets one follow-up question, then the tree', async ({ page }) => {
  const unclear = {
    ...ANSWER,
    kind: 'unclear',
    right_id: null,
    grounds: [],
    related: [],
    clarifying_question: null,
  };
  await page.route(TRIAGE_URL, (route) => answerTriage(route, unclear));
  await page.goto('/cuentame');
  await waitForHydration(page);
  const send = page.getByRole('button', { name: 'Consultar' });

  await page.getByLabel(CASE_LABEL).fill(CASE);
  await send.click();
  await expect(page.getByRole('heading', { name: 'Necesitamos un detalle más' })).toBeVisible();
  await expect(page.getByText(/Cuéntanos un poco más/)).toBeVisible();
  await expect(page.getByText(ADD_DETAIL)).toBeVisible();
  await expect(page.getByLabel(CASE_LABEL)).toHaveValue(CASE);

  await send.click();
  await expect(page.getByRole('heading', { name: TREE_TITLES.unclear })).toBeVisible();
});

test('/cuentame offers the guided questions to whoever prefers not to write', async ({ page }) => {
  await page.goto('/cuentame');
  await expect(page.getByRole('link', { name: GUIDED_QUESTIONS })).toHaveAttribute(
    'href',
    '/asistente',
  );
});

test('the answer shows its legal grounds first and folds the related law', async ({ page }) => {
  await page.route(TRIAGE_URL, (route) => answerTriage(route, ANSWER));
  await page.goto('/cuentame');
  await waitForHydration(page);
  await page.getByLabel(CASE_LABEL).fill(CASE);
  await page.getByRole('button', { name: 'Consultar' }).click();

  const grounds = page.getByRole('region', { name: GROUNDS_TITLE });
  await expect(grounds.getByText('Art. 16')).toBeVisible();
  await expect(page.getByText(RELATED_SUMMARY)).toBeVisible();
  await expect(page.getByText('Art. 18')).toBeHidden();
  await page.getByText(RELATED_SUMMARY).click();
  await expect(page.getByText('Art. 18')).toBeVisible();
});

test('after an answer, another case starts from an empty text', async ({ page }) => {
  await page.route(TRIAGE_URL, (route) => answerTriage(route, ANSWER));
  await page.goto('/cuentame');
  await waitForHydration(page);
  await page.getByLabel(CASE_LABEL).fill(CASE);
  await page.getByRole('button', { name: 'Consultar' }).click();

  await page.getByRole('button', { name: 'Contar otro caso' }).click();
  await expect(page.getByLabel(CASE_LABEL)).toHaveValue('');
  await expect(page.getByLabel(CASE_LABEL)).toBeFocused();
});
