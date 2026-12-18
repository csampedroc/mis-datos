import { setTimeout as sleep } from 'node:timers/promises';
import type { Company } from './companies.ts';
import { htmlToText, isPdfResponse, robotsAllows, USER_AGENT } from './company-sources.ts';

const HTTP_OK = 200;
const GITHUB_API_VERSION = '2022-11-28';
const ISSUES_PER_PAGE = 100;
const CLOUDFLARE_EMAIL = /data-cfemail="([0-9a-f]+)"|email-protection#([0-9a-f]+)/gi;
const HEX_PAIR = /../g;
const HEX = 16;

export const NO_RESPONSE = 'no respondió a tiempo o falló la conexión';
export const ROBOTS_BLOCKED = 'su robots.txt no permite revisarla';
export const statusProblem = (status: number) => `respondió HTTP ${status}`;
export const MISSING_EMAIL = (email: string) =>
  `${email} ya no aparece en ninguna fuente HTML (las fuentes PDF no se revisan)`;
export const issueTitle = (name: string) => `Revisar contacto de ${name}`;

export interface VerifyOptions {
  timeoutMs: number;
  delayMs: number;
  github: { api: string; repo: string; token: string };
}

interface Issue {
  number: number;
  title: string;
  pull_request?: unknown;
}

/** Fetches with a per-origin pause so no site gets requests in a burst. */
function politeFetcher({ timeoutMs, delayMs }: VerifyOptions) {
  const lastByOrigin = new Map<string, number>();
  return async (url: string) => {
    const { origin } = new URL(url);
    const wait = (lastByOrigin.get(origin) ?? -Infinity) + delayMs - Date.now();
    if (wait > 0) await sleep(wait);
    lastByOrigin.set(origin, Date.now());
    return fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
  };
}

/** Emails hidden by Cloudflare's email protection, decoded from their XOR hex form. */
function cloudflareEmails(html: string): string[] {
  return [...html.matchAll(CLOUDFLARE_EMAIL)].map((match) => {
    const [key = 0, ...bytes] = (match[1] ?? match[2])!
      .match(HEX_PAIR)!
      .map((h) => parseInt(h, HEX));
    return String.fromCharCode(...bytes.map((byte) => byte ^ key));
  });
}

/** Everything an email may hide in: markup, script payloads, visible text and protected emails. */
function searchable(html: string): string {
  return [html, htmlToText(html), ...cloudflareEmails(html)].join('\n').toLowerCase();
}

/** Lines describing what no longer matches the company's published sources. */
async function findProblems(company: Company, get: ReturnType<typeof politeFetcher>) {
  const problems: string[] = [];
  const texts: string[] = [];
  const robots = new Map<string, Promise<string>>();
  for (const url of new Set([company.privacy_notice_url, ...company.source_urls])) {
    const { origin, pathname, search } = new URL(url);
    if (!robots.has(origin))
      robots.set(
        origin,
        get(`${origin}/robots.txt`)
          .then((r) => (r.status === HTTP_OK ? r.text() : ''))
          .catch(() => ''),
      );
    if (!robotsAllows(await robots.get(origin)!, pathname + search)) {
      problems.push(`${url}: ${ROBOTS_BLOCKED}`);
      continue;
    }
    const response = await get(url).catch(() => null);
    const html =
      response?.status === HTTP_OK && !isPdfResponse(response)
        ? await response.text().catch(() => null)
        : undefined;
    if (!response || html === null) problems.push(`${url}: ${NO_RESPONSE}`);
    else if (response.status !== HTTP_OK)
      problems.push(`${url}: ${statusProblem(response.status)}`);
    else if (html !== undefined) texts.push(searchable(html));
  }
  if (texts.length)
    for (const { type, value } of company.rights_channels)
      if (type === 'email' && !texts.some((text) => text.includes(value.toLowerCase())))
        problems.push(MISSING_EMAIL(value));
  return problems;
}

function issueBody(company: Company, problems: string[]) {
  return [
    `El verificador semanal encontró diferencias en las fuentes de ${company.name}:`,
    '',
    ...problems.map((problem) => `- ${problem}`),
    '',
    `Revisa src/content/companies/${company.slug}.yaml. El verificador no cambia los datos.`,
  ].join('\n');
}

function githubClient({ api, repo, token }: VerifyOptions['github']) {
  const call = async (method: string, path: string, body?: object) => {
    const response = await fetch(`${api}/repos/${repo}/issues${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': GITHUB_API_VERSION,
        'User-Agent': USER_AGENT,
      },
      body: body ? JSON.stringify(body) : null,
    });
    if (!response.ok) throw new Error(`GitHub ${method} issues${path}: HTTP ${response.status}`);
    return response.json();
  };
  let open: Promise<Issue[]> | undefined;
  return async (title: string, body: string) => {
    open ??= call('GET', `?state=open&per_page=${ISSUES_PER_PAGE}`);
    const existing = (await open).find((i) => !i.pull_request && i.title === title);
    if (existing) await call('PATCH', `/${existing.number}`, { body });
    else await call('POST', '', { title, body });
  };
}

/** Checks each company's sources and opens or updates one issue per company with problems. */
export async function verifyCompanies(companies: Company[], options: VerifyOptions) {
  const get = politeFetcher(options);
  const report = githubClient(options.github);
  const results: { slug: string; problems: string[] }[] = [];
  for (const company of companies) {
    const problems = await findProblems(company, get);
    if (problems.length) await report(issueTitle(company.name), issueBody(company, problems));
    results.push({ slug: company.slug, problems });
  }
  return results;
}
