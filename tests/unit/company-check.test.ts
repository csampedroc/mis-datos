import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Company } from '../../src/lib/companies';
import {
  issueTitle,
  MISSING_EMAIL,
  NO_RESPONSE,
  ROBOTS_BLOCKED,
  statusProblem,
  verifyCompanies,
} from '../../src/lib/company-check';

const NAME = 'Acme';
const EMAIL = 'datos@acme.ec';
const REPO = 'owner/repo';
const TIMEOUT_MS = 200;
const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NOT_FOUND = 404;
const EXISTING_ISSUE = 7;
const CF_KEY = 0x2a;
const cfEncoded = (email: string) =>
  [CF_KEY, ...[...email].map((char) => char.charCodeAt(0) ^ CF_KEY)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

type Call = { method: string; path: string; body: { title?: string; body?: string } };

const pages = new Map<string, (res: ServerResponse) => void>(
  Object.entries({
    '/robots.txt': (res) => res.end('User-agent: *\nDisallow: /private'),
    '/with-email': (res) => res.end(`<p>Escríbenos a ${EMAIL}</p>`),
    '/without-email': (res) => res.end('<p>Contáctanos por el formulario.</p>'),
    '/rendered': (res) => res.end(`<script>self.data={"label":"${EMAIL}"}</script>`),
    '/cloudflare': (res) =>
      res.end(`<a class="__cf_email__" data-cfemail="${cfEncoded(EMAIL)}">[email protected]</a>`),
    '/gone': (res) => ((res.statusCode = HTTP_NOT_FOUND), res.end()),
    '/slow': () => undefined,
    '/stalls': (res) => res.write('<p>'),
    '/private': (res) => res.end(`<p>${EMAIL}</p>`),
    '/notice.pdf': (res) => (res.setHeader('content-type', 'application/pdf'), res.end('%PDF-')),
  }),
);

let server: Server;
let base: string;
let calls: Call[];
let openIssues: { number: number; title: string }[];

async function readBody(req: IncomingMessage) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const path = req.url!.split('?')[0]!;
    if (path.startsWith(`/repos/${REPO}/issues`)) {
      calls.push({ method: req.method!, path, body: await readBody(req) });
      res.statusCode = req.method === 'POST' ? HTTP_CREATED : HTTP_OK;
      res.end(JSON.stringify(req.method === 'GET' ? openIssues : {}));
    } else {
      const page = pages.get(path);
      if (typeof page === 'function') page(res);
    }
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(() => {
  calls = [];
  openIssues = [];
});

const company = (paths: string[]): Company => ({
  slug: 'acme',
  name: NAME,
  sector: 'otros',
  rights_channels: [{ type: 'email', value: EMAIL }],
  privacy_notice_url: `${base}${paths[0]}`,
  source_urls: paths.map((path) => `${base}${path}`),
  verified_at: '2026-12-17',
  verified_by: 'manual',
  status: 'verified',
  known_requirements: [],
});

const verify = (target: Company) =>
  verifyCompanies([target], {
    timeoutMs: TIMEOUT_MS,
    delayMs: 0,
    github: { api: base, repo: REPO, token: 'test-token' },
  });

describe('verifyCompanies', () => {
  it.each([
    { paths: ['/with-email'], problem: null },
    { paths: ['/notice.pdf'], problem: null },
    { paths: ['/rendered'], problem: null },
    { paths: ['/cloudflare'], problem: null },
    { paths: ['/without-email'], problem: MISSING_EMAIL(EMAIL) },
    { paths: ['/gone'], problem: statusProblem(HTTP_NOT_FOUND) },
    { paths: ['/slow'], problem: NO_RESPONSE },
    { paths: ['/stalls'], problem: NO_RESPONSE },
    { paths: ['/private', '/notice.pdf'], problem: ROBOTS_BLOCKED },
  ])('$paths opens an issue only when a source fails', async ({ paths, problem }) => {
    await verify(company(paths));
    const created = calls.filter((call) => call.method === 'POST');
    if (!problem) return expect(created).toEqual([]);
    expect(created).toHaveLength(1);
    expect(created[0]!.body.title).toBe(issueTitle(NAME));
    expect(created[0]!.body.body).toContain(problem);
  });

  it('updates the open issue of the company instead of opening another', async () => {
    openIssues = [{ number: EXISTING_ISSUE, title: issueTitle(NAME) }];
    await verify(company(['/gone']));
    expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
      `GET /repos/${REPO}/issues`,
      `PATCH /repos/${REPO}/issues/${EXISTING_ISSUE}`,
    ]);
  });
});
