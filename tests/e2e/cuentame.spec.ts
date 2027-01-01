import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import {
  AI_MARKS,
  answerTo,
  CHOICE_QUESTION,
  COMMON_CASES,
  FALLBACK_TEXTS,
  FALLBACK_TITLES,
  FEEDBACK,
  FEEDBACK_REASONS,
  type FallbackNext,
  GENERIC_QUESTION,
  GROUNDS_TITLE,
  HOW_IT_WORKS_HREF,
  NEXT_EXAMPLE,
  OUT_OF_SCOPE_TEXT,
  RELATED_SUMMARY,
  RESTART,
  SEARCHING,
  TRY_AGAIN,
  WRITE_LETTER,
} from '../../src/lib/chat';
import { LABELS } from '../../src/lib/redact';
import {
  CASE_LABEL,
  answerTriage,
  downloadText,
  fillLetter,
  pickCommonCase,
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
  options: [],
  out_of_scope_hint: null,
  corpus_version: 'test',
};
const CASE = 'Un banco me llama a diario con publicidad. Mi cédula es 1710034065.';

const REDACTED_CASE = `Un banco me llama a diario con publicidad. Mi cédula es ${LABELS.cedula}.`;
const HELPED = '¿Te sirvió?';
const VOTE_THANKS = 'Gracias por contarnos.';
const REASON_QUESTION = /¿Qué podemos mejorar\?/;
const PREVIEW_NOTE = 'Esto es lo que se enviará.';
const PLAIN_CASE = 'Un banco me llama a diario con publicidad.';
const ATTEMPTS = ['Primer intento.', 'Segundo intento.', 'Tercer intento.'];
const [FIRST_LINE, SECOND_LINE] = ['Me llaman a diario.', 'Es publicidad.'] as const;
const START_QUESTION = '¿Qué te está pasando?';
const OUTSIDE = { x: 4, y: 4 };
const ANSWER_HEADING = /Te corresponde/;
const DEADLINE = /^Plazo de respuesta de la empresa:/;

async function openChat(page: Page) {
  await page.goto('/cuentame');
  await waitForHydration(page);
}

async function expectFreshChat(page: Page) {
  await expect(
    page.getByRole('log').getByRole('listitem').filter({ hasText: START_QUESTION }),
  ).toHaveCount(1);
  await expect(page.getByRole('heading', { name: ANSWER_HEADING })).toHaveCount(0);
}

async function isUncovered(target: Locator) {
  return target.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
}

async function sendCase(page: Page, text = CASE) {
  await page.getByLabel(CASE_LABEL).fill(text);
  await page.getByRole('button', { name: 'Consultar' }).click();
}

test('a negative vote may add a reason from the list, a positive one asks for none', async ({
  page,
}) => {
  const events: unknown[] = [];
  await page.exposeFunction('recordEvent', (event: string, data: unknown) => {
    if (event.startsWith('ai_feedback')) events.push([event, data]);
  });
  await page.addInitScript(() => {
    const { recordEvent } = window as unknown as { recordEvent: (...event: unknown[]) => void };
    window.umami = { track: (event, data) => recordEvent(event, data) };
  });
  await page.route(TRIAGE_URL, (route) => answerTriage(route, ANSWER));
  const log = page.getByRole('log');
  const reasons = log.getByRole('group', { name: REASON_QUESTION });

  await openChat(page);
  await sendCase(page);
  await log.getByRole('button', { name: FEEDBACK.no, exact: true }).click();
  await expect(reasons.getByRole('button')).toHaveText(Object.values(FEEDBACK_REASONS));
  await reasons.getByRole('button', { name: FEEDBACK_REASONS.next_step }).click();
  await expect(reasons).toHaveCount(0);

  await page.getByRole('button', { name: RESTART }).click();
  await sendCase(page);
  await log.getByRole('button', { name: FEEDBACK.yes, exact: true }).click();
  await expect(log.getByText(VOTE_THANKS)).toBeVisible();
  await expect(reasons).toHaveCount(0);

  expect(events).toEqual([
    ['ai_feedback', { answer: 'no' }],
    ['ai_feedback_reason', { reason: 'next_step' }],
    ['ai_feedback', { answer: 'yes' }],
  ]);
});

test('a described case leads to its right and a prefilled request', async ({ page }) => {
  const noCspViolations = watchCsp(page);
  const sent: unknown[] = [];
  await page.route(TRIAGE_URL, (route) => {
    if (route.request().method() === 'POST') sent.push(route.request().postDataJSON());
    return answerTriage(route, ANSWER);
  });
  await openChat(page);

  await page.getByLabel(CASE_LABEL).fill(CASE);
  await expect(page.locator('.review mark')).toHaveText(LABELS.cedula);
  await page.getByRole('button', { name: 'Consultar' }).click();

  const log = page.getByRole('log');
  await expect(log.getByText(REDACTED_CASE)).toBeVisible();
  await expect(
    log.getByRole('heading', { name: 'Te corresponde: Derecho de oposición' }),
  ).toBeVisible();
  await expect(log.getByText(HELPED)).toBeVisible();
  for (const name of Object.values(FEEDBACK)) {
    await expect(log.getByRole('button', { name })).toBeVisible();
  }
  await expect(log.getByRole('img', { name: AI_MARKS.model.icon })).toBeVisible();
  await expect(page.getByLabel(CASE_LABEL)).toHaveCount(0);
  await page.getByText('Art. 16').click();
  await expect(page.getByText('El titular tiene derecho a oponerse.')).toBeVisible();
  expect(sent).toEqual([{ description: REDACTED_CASE, client_redacted: true }]);

  await page.getByRole('link', { name: WRITE_LETTER }).click();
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

test('the guided options reach a right without asking the AI', async ({ page }) => {
  const sent: unknown[] = [];
  await page.route(TRIAGE_URL, (route) => {
    sent.push(route.request().method());
    return answerTriage(route, ANSWER);
  });
  await openChat(page);
  await expect(page.getByText(START_QUESTION)).toBeVisible();

  await pickCommonCase(page, 'Me llaman o escriben y quiero que paren');
  await expect(page.getByRole('dialog')).toBeHidden();

  await expect(
    page.getByRole('heading', { name: 'Te corresponde: Derecho de oposición' }),
  ).toBeVisible();
  for (const { icon } of Object.values(AI_MARKS)) {
    await expect(page.getByRole('img', { name: icon })).toHaveCount(0);
  }
  await expect(page.getByLabel(CASE_LABEL)).toHaveCount(0);
  await page.getByRole('link', { name: WRITE_LETTER }).click();
  await expect(page).toHaveURL('/solicitud/oposicion/empresa');
  expect(sent).toEqual([]);
});

const FALLBACKS: [string, (route: Route) => Promise<void>, string, FallbackNext][] = [
  ['the API is down', (route) => route.abort(), FALLBACK_TITLES.retry, 'retry'],
  [
    'the API is busy',
    (route) => answerTriage(route, { kind: 'fallback', reason: 'busy' }),
    FALLBACK_TITLES.retry,
    'retry',
  ],
  [
    'the daily allowance is spent',
    (route) => answerTriage(route, { kind: 'fallback', reason: 'budget' }),
    FALLBACK_TITLES.unavailable,
    'later',
  ],
  [
    'the person reached the consultation limit',
    (route) => answerTriage(route, { kind: 'fallback', reason: 'limit' }),
    FALLBACK_TITLES.limit,
    'later',
  ],
  [
    'the API rejects the text',
    (route) => answerTriage(route, { kind: 'fallback', reason: 'validation' }),
    FALLBACK_TITLES.unclear,
    'rephrase',
  ],
];

for (const [situation, respond, title, next] of FALLBACKS) {
  test(`when ${situation} the chat says why and offers the common cases`, async ({ page }) => {
    await page.route(TRIAGE_URL, respond);
    await openChat(page);
    await sendCase(page);

    const log = page.getByRole('log');
    await expect(log.getByRole('heading', { name: title })).toBeVisible();
    await expect(log.getByText(FALLBACK_TEXTS[next])).toBeVisible();
    await expect(log.getByText(REDACTED_CASE)).toBeVisible();
    await expect(log.getByRole('button', { name: COMMON_CASES })).toBeVisible();
    await expect(log.getByRole('button', { name: TRY_AGAIN })).toHaveCount(
      next === 'retry' ? 1 : 0,
    );
  });
}

test('trying again after a passing failure resends the same case', async ({ page }) => {
  const sent: { description: string }[] = [];
  await page.route(TRIAGE_URL, (route) => {
    if (route.request().method() !== 'POST') return answerTriage(route, ANSWER);
    sent.push(route.request().postDataJSON());
    return sent.length === 1 ? route.abort() : answerTriage(route, ANSWER);
  });
  await openChat(page);
  await sendCase(page);
  const log = page.getByRole('log');
  await expect(log.getByRole('button', { name: COMMON_CASES })).toBeVisible();
  await log.getByRole('button', { name: TRY_AGAIN }).click();

  await expect(page.getByRole('heading', { name: ANSWER_HEADING })).toBeVisible();
  await expect(log.getByRole('heading', { name: FALLBACK_TITLES.retry })).toHaveCount(0);
  await expect(log.getByText(REDACTED_CASE)).toHaveCount(1);
  expect(sent.map(({ description }) => description)).toEqual([REDACTED_CASE, REDACTED_CASE]);
});

test('the common cases close without a choice when clicking outside them', async ({ page }) => {
  await openChat(page);
  await page.getByRole('button', { name: COMMON_CASES }).click();
  const cases = page.getByRole('dialog');
  await expect(cases).toBeVisible();
  await page.mouse.click(OUTSIDE.x, OUTSIDE.y);
  await expect(cases).toBeHidden();
  await expectFreshChat(page);
});

test('the preview appears only when something was replaced', async ({ page }) => {
  await openChat(page);
  const note = page.getByText(PREVIEW_NOTE);
  await page.getByLabel(CASE_LABEL).fill(PLAIN_CASE);
  await expect(note).toBeHidden();
  await page.getByLabel(CASE_LABEL).fill(CASE);
  await expect(note).toBeVisible();
});

test('the next example is offered only while the text is empty', async ({ page }) => {
  await openChat(page);
  await expect(page.getByRole('button', { name: NEXT_EXAMPLE })).toBeVisible();
  await page.getByLabel(CASE_LABEL).fill(CASE);
  await expect(page.getByRole('button', { name: NEXT_EXAMPLE })).toBeHidden();
});

test('an unclear case gets one AI question, sends both texts with it, then the options', async ({
  page,
}) => {
  const unclear = {
    ...ANSWER,
    kind: 'unclear',
    right_id: null,
    grounds: [],
    related: [],
  };
  const sent: { description: string }[] = [];
  await page.route(TRIAGE_URL, (route) => {
    if (route.request().method() === 'POST') sent.push(route.request().postDataJSON());
    return answerTriage(route, unclear);
  });
  await openChat(page);
  const log = page.getByRole('log');

  await sendCase(page);
  await expect(log.getByText(GENERIC_QUESTION)).toBeVisible();
  await expect(log.getByRole('img', { name: AI_MARKS.model.icon })).toBeVisible();
  await expect(page.getByLabel(CASE_LABEL)).toHaveValue('');
  await expect(page.getByLabel(CASE_LABEL)).toHaveAttribute('placeholder', '');
  await expect(page.getByRole('button', { name: NEXT_EXAMPLE })).toBeHidden();

  await sendCase(page, 'Es el Banco Uno.');
  await expect(log.getByRole('heading', { name: FALLBACK_TITLES.undecided })).toBeVisible();
  await expect(log.getByText(FALLBACK_TEXTS.more)).toBeVisible();
  await expect(page.getByLabel(CASE_LABEL)).toBeEditable();
  expect(sent.at(-1)!.description).toBe(
    `${REDACTED_CASE}\n${answerTo(GENERIC_QUESTION, 'Es el Banco Uno.')}`,
  );
});

const PICKED = [
  {
    option: 'Me llaman o escriben y quiero que paren',
    right: 'oposicion',
    title: 'Derecho de oposición',
    summary: /^Pide que una empresa deje de usar tus datos/,
    article: 'Art. 16 LOPDP',
    deadlines: 1,
  },
  {
    option: /^Quiero que dejen de usar/,
    right: 'suspension',
    title: 'Derecho a la suspensión del tratamiento',
    summary: /^Pide a una empresa que suspenda/,
    article: 'Art. 19 LOPDP',
    deadlines: 0,
  },
];

for (const { option, right, title, summary, article, deadlines } of PICKED) {
  test(`an unclear case offers rights to pick, and ${right} is explained before its letter`, async ({
    page,
  }) => {
    const unclear = {
      ...ANSWER,
      kind: 'unclear',
      right_id: null,
      grounds: [],
      related: [],
      options: ['suspension', 'oposicion'],
    };
    await page.route(TRIAGE_URL, (route) => answerTriage(route, unclear));
    await openChat(page);
    const log = page.getByRole('log');

    await sendCase(page);
    await expect(log.getByText(CHOICE_QUESTION)).toBeVisible();
    await log.getByRole('button', { name: option }).click();

    await expect(log.getByRole('heading', { name: `Te corresponde: ${title}` })).toBeVisible();
    await expect(log.getByText(summary)).toBeVisible();
    const grounds = log.getByRole('region', { name: GROUNDS_TITLE });
    await expect(grounds).toContainText(article);
    await expect(grounds.getByRole('link')).toHaveAttribute('href', /^https:/);
    await expect(log.getByText(DEADLINE)).toHaveCount(deadlines);
    await log.getByRole('link', { name: WRITE_LETTER }).click();
    await expect(page).toHaveURL(`/solicitud/${right}/empresa`);
  });
}

test('an answer explained by the guide says the AI only suggested the right', async ({ page }) => {
  await page.route(TRIAGE_URL, (route) =>
    answerTriage(route, { ...ANSWER, explanation_source: 'deterministic' }),
  );
  await openChat(page);
  await sendCase(page);
  const log = page.getByRole('log');

  await expect(log.getByRole('img', { name: AI_MARKS.deterministic.icon })).toBeVisible();
  await expect(log.getByText(AI_MARKS.deterministic.line)).toBeVisible();
  await expect(log.getByText(AI_MARKS.model.line)).toHaveCount(0);
});

test('the old guided questions page opens the chat', async ({ page }) => {
  await page.goto('/asistente');
  await expect(page).toHaveURL('/cuentame');
});

test('the legend explains how the AI part works', async ({ page }) => {
  await openChat(page);
  await page.getByRole('link', { name: 'Cómo funciona' }).click();
  await expect(page).toHaveURL(HOW_IT_WORKS_HREF);
  await expect(page.getByRole('heading', { name: 'Si nos cuentas tu caso' })).toBeInViewport();
});

test('the answer shows its legal grounds first and folds the related law', async ({ page }) => {
  await page.route(TRIAGE_URL, (route) => answerTriage(route, ANSWER));
  await openChat(page);
  await sendCase(page);

  const grounds = page.getByRole('region', { name: GROUNDS_TITLE });
  await expect(grounds.getByText('Art. 16')).toBeVisible();
  await expect(page.getByText(RELATED_SUMMARY)).toBeVisible();
  await expect(page.getByText('Art. 18')).toBeHidden();
  await page.getByText(RELATED_SUMMARY).click();
  await expect(page.getByText('Art. 18')).toBeVisible();
});

test('starting again leaves only the first question and an empty text', async ({ page }) => {
  await page.route(TRIAGE_URL, (route) => answerTriage(route, ANSWER));
  await openChat(page);
  await sendCase(page);
  await expect(page.getByRole('heading', { name: ANSWER_HEADING })).toBeVisible();

  await page.getByRole('button', { name: RESTART }).click();
  await expectFreshChat(page);
  await expect(page.getByLabel(CASE_LABEL)).toHaveValue('');
  await expect(page.getByLabel(CASE_LABEL)).toBeFocused();
});

test('an answer that arrives after starting again is dropped', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(TRIAGE_URL, async (route) => {
    await held;
    return answerTriage(route, ANSWER);
  });
  await openChat(page);
  await sendCase(page);

  await page.getByRole('button', { name: RESTART }).click();
  const answered = page.waitForResponse(TRIAGE_URL);
  release();
  await answered;
  await expectFreshChat(page);
});

test('an out-of-scope answer shows our text, never the model hint', async ({ page }) => {
  const hint = 'Busca un curso de programación en Java.';
  const outOfScope = {
    ...ANSWER,
    kind: 'out_of_scope',
    right_id: null,
    grounds: [],
    related: [],
    out_of_scope_hint: hint,
    explanation_source: 'deterministic',
  };
  await page.route(TRIAGE_URL, (route) => answerTriage(route, outOfScope));
  await openChat(page);
  await sendCase(page, 'Haz un hola mundo en Java.');
  const log = page.getByRole('log');
  await expect(log.getByText(OUT_OF_SCOPE_TEXT)).toBeVisible();
  await expect(log.getByText(hint)).toHaveCount(0);
  await expect(log.getByText(AI_MARKS.model.line)).toBeVisible();
  await expect(log.getByText(ANSWER.explanation)).toHaveCount(0);
  await expect(log.getByText(HELPED)).toHaveCount(0);
});

test('the first question and its common cases show on load, not under the case box', async ({
  page,
}) => {
  await openChat(page);
  const cases = page.getByRole('button', { name: COMMON_CASES });
  await expect(cases).toBeInViewport();
  expect(await isUncovered(cases)).toBe(true);
});

test('the case box stays on screen while the conversation grows', async ({ page }) => {
  await page.route(TRIAGE_URL, (route) =>
    answerTriage(route, { kind: 'fallback', reason: 'busy' }),
  );
  await openChat(page);
  for (const text of ATTEMPTS) {
    await sendCase(page, text);
    await expect(page.getByRole('log').getByText(text)).toBeVisible();
  }
  await expect(page.getByLabel(CASE_LABEL)).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Consultar' })).toBeInViewport();
});

test('the searching notice comes into view while the AI answers', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let calls = 0;
  await page.route(TRIAGE_URL, async (route) => {
    calls += 1;
    if (calls > ATTEMPTS.length) await held;
    return answerTriage(route, { kind: 'fallback', reason: 'busy' });
  });
  await openChat(page);
  for (const text of ATTEMPTS) {
    await sendCase(page, text);
    await expect(page.getByRole('log').getByText(text)).toBeVisible();
  }
  await sendCase(page, PLAIN_CASE);
  const searching = page.getByRole('status').filter({ hasText: SEARCHING });
  await expect(searching).toBeInViewport();
  expect(await isUncovered(searching)).toBe(true);
  release();
});

test('Enter sends the case and Shift+Enter starts a new line', async ({ page }) => {
  await page.route(TRIAGE_URL, (route) => answerTriage(route, ANSWER));
  await openChat(page);
  const box = page.getByLabel(CASE_LABEL);
  await box.fill(FIRST_LINE);
  await box.press('Shift+Enter');
  await box.pressSequentially(SECOND_LINE);
  await expect(box).toHaveValue(`${FIRST_LINE}\n${SECOND_LINE}`);
  await box.press('Enter');
  await expect(page.getByRole('heading', { name: ANSWER_HEADING })).toBeVisible();
});
