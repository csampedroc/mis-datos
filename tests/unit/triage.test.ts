import { describe, expect, it } from 'vitest';
import { LABELS } from '../../src/lib/redact';
import { requestTriage, type Fetcher } from '../../src/lib/triage';

const API_URL = 'https://api.example';
const API_URL_WITH_SLASH = `${API_URL}/`;
const TIMEOUT_MS = 10;
const OK = 200;
const TOO_MANY_REQUESTS = 429;
const BAD_GATEWAY = 502;
const RIGHT = {
  kind: 'right',
  right_id: 'oposicion',
  explanation: 'Puedes oponerte.',
  explanation_source: 'deterministic',
  grounds: [
    {
      chunk_id: 'lopdp-art-016',
      article: 'Art. 16',
      title: 'Derecho de oposición',
      url: 'https://example.org',
      excerpt: 'El titular…',
      source: 'deterministic',
    },
  ],
  related: [],
  suggested_request: 'Dejen de llamarme.',
  options: [],
  out_of_scope_hint: null,
  corpus_version: 'abc',
};
const UNCLEAR = { ...RIGHT, kind: 'unclear', right_id: null, grounds: [] };

const replying =
  (status: number, body: string): Fetcher =>
  async () =>
    new Response(body, { status });

const never: Fetcher = (_url, init) =>
  new Promise((_resolve, reject) =>
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)),
  );

describe('requestTriage', () => {
  it.each([
    ['an answer', replying(OK, JSON.stringify(RIGHT)), RIGHT],
    [
      'an answer from an API that does not say who explains it',
      replying(OK, JSON.stringify({ ...RIGHT, explanation_source: undefined })),
      { ...RIGHT, explanation_source: 'model' },
    ],
    [
      'a budget fallback',
      replying(TOO_MANY_REQUESTS, '{"kind":"fallback","reason":"budget"}'),
      { kind: 'fallback', reason: 'budget' },
    ],
    [
      'a reply that is not JSON',
      replying(BAD_GATEWAY, '<html>'),
      { kind: 'fallback', reason: 'error' },
    ],
    [
      'a limited client',
      replying(TOO_MANY_REQUESTS, '{"kind":"fallback","reason":"limit"}'),
      { kind: 'fallback', reason: 'limit' },
    ],
    [
      'a busy API',
      replying(TOO_MANY_REQUESTS, '{"kind":"fallback","reason":"busy"}'),
      { kind: 'fallback', reason: 'busy' },
    ],
    [
      'a right without grounds',
      replying(OK, JSON.stringify({ ...RIGHT, grounds: [] })),
      { kind: 'fallback', reason: 'error' },
    ],
    [
      'a broken related citation',
      replying(OK, JSON.stringify({ ...RIGHT, related: [null] })),
      { kind: 'fallback', reason: 'error' },
    ],
    [
      'a ground of unknown origin',
      replying(
        OK,
        JSON.stringify({ ...RIGHT, grounds: [{ ...RIGHT.grounds[0], source: 'guess' }] }),
      ),
      { kind: 'fallback', reason: 'error' },
    ],
    [
      'a citation that is not https',
      replying(
        OK,
        JSON.stringify({
          ...RIGHT,
          grounds: [{ ...RIGHT.grounds[0], url: 'javascript:alert(1)' }],
        }),
      ),
      { kind: 'fallback', reason: 'error' },
    ],
    ['an unknown kind', replying(OK, '{"kind":"maybe"}'), { kind: 'fallback', reason: 'error' }],
    [
      'a right without its id',
      replying(OK, JSON.stringify({ ...RIGHT, right_id: 'x' })),
      { kind: 'fallback', reason: 'error' },
    ],
    [
      'a network error',
      () => Promise.reject(new TypeError('offline')),
      { kind: 'fallback', reason: 'error' },
    ],
    ['no reply in time', never, { kind: 'fallback', reason: 'timeout' }],
    [
      'an unclear case with rights to pick, keeping only known ones',
      replying(OK, JSON.stringify({ ...UNCLEAR, options: ['oposicion', 'horario', 'acceso'] })),
      { ...UNCLEAR, options: ['oposicion', 'acceso'] },
    ],
    [
      'an unclear case from an API that sends no rights to pick',
      replying(OK, JSON.stringify({ ...UNCLEAR, options: undefined })),
      { ...UNCLEAR, options: [] },
    ],
  ])('turns %s into a result the page can show', async (_case, fetcher, expected) => {
    expect(
      await requestTriage('texto', { apiUrl: API_URL, fetcher, timeoutMs: TIMEOUT_MS }),
    ).toEqual(expected);
  });

  it('sends only the redacted description to the triage endpoint', async () => {
    const sent: { url: string; body: unknown }[] = [];
    const fetcher: Fetcher = async (url, init) => {
      sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify(RIGHT));
    };

    await requestTriage('Mi cédula es 1710034065', { apiUrl: API_URL_WITH_SLASH, fetcher });

    expect(sent).toEqual([
      {
        url: `${API_URL}/v1/triage`,
        body: { description: `Mi cédula es ${LABELS.cedula}`, client_redacted: true },
      },
    ]);
  });
});
