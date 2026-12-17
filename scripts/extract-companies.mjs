import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { USER_AGENT, findEmails, htmlToText, robotsAllows } from '../src/lib/company-sources.ts';
import { todayIso } from '../src/lib/dates.ts';

const USAGE = 'Usage: node scripts/extract-companies.mjs <candidates.json> <output-dir>';
const TIMEOUT_MS = 15_000;
const DELAY_MS = 3_000;
const HTTP_OK = 200;
const PDF = /application\/pdf|\.pdf($|\?)/i;
const TODO_DATA = 'TODO-DATA';

const [candidatesPath, outDir] = process.argv.slice(2);
if (!candidatesPath || !outDir) {
  console.error(USAGE);
  process.exit(1);
}

const robotsByOrigin = new Map();

async function get(url) {
  return fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function robotsFor(origin) {
  if (!robotsByOrigin.has(origin)) {
    const response = await get(`${origin}/robots.txt`).catch(() => null);
    robotsByOrigin.set(origin, response?.status === HTTP_OK ? await response.text() : '');
  }
  return robotsByOrigin.get(origin);
}

async function inspect(url) {
  const { origin, pathname, search } = new URL(url);
  if (!robotsAllows(await robotsFor(origin), pathname + search)) return { outcome: 'robots' };
  const response = await get(url);
  if (response.status !== HTTP_OK) return { outcome: `http ${response.status}` };
  if (PDF.test(response.headers.get('content-type') ?? '') || PDF.test(response.url))
    return { outcome: 'pdf', finalUrl: response.url };
  return {
    outcome: 'ok',
    finalUrl: response.url,
    emails: findEmails(htmlToText(await response.text())),
  };
}

const yamlString = (value) => JSON.stringify(value);

function draft(candidate, result) {
  const sourceUrl = result.finalUrl ?? candidate.url;
  const channels = (result.emails ?? []).map(
    ({ email, quote }) =>
      `  - type: email\n    value: ${yamlString(email)}\n    notes: ${yamlString(`Quote: ${quote}`)}`,
  );
  return [
    `slug: ${candidate.slug}`,
    `name: ${yamlString(candidate.name)}`,
    `legal_name: ${TODO_DATA}`,
    `sector: ${candidate.sector}`,
    `rights_channels:${channels.length ? `\n${channels.join('\n')}` : ` [] # ${TODO_DATA}: ${result.outcome}`}`,
    `privacy_notice_url: ${yamlString(sourceUrl)}`,
    `source_urls: [${yamlString(sourceUrl)}]`,
    `verified_at: ${yamlString(todayIso())}`,
    'verified_by: automated',
    'status: needs_review',
    '',
  ].join('\n');
}

const candidates = JSON.parse(await readFile(candidatesPath, 'utf8'));
await mkdir(outDir, { recursive: true });
for (const [index, candidate] of candidates.entries()) {
  if (index > 0) await sleep(DELAY_MS);
  const result = await inspect(candidate.url).catch((error) => ({
    outcome: `error ${error.cause?.code ?? error.name}`,
  }));
  await writeFile(join(outDir, `${candidate.slug}.yaml`), draft(candidate, result));
  console.log(
    `${candidate.slug}\t${result.outcome}\t${(result.emails ?? []).map((e) => e.email).join(', ')}`,
  );
}
