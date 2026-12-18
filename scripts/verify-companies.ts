import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { Company } from '../src/lib/companies.ts';
import { verifyCompanies } from '../src/lib/company-check.ts';

const USAGE = 'Usage: node scripts/verify-companies.ts <companies-dir>';
const TIMEOUT_MS = 15_000;
const DELAY_MS = 3_000;
const YAML = /\.yaml$/;

const [dir] = process.argv.slice(2);
const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_TOKEN } = process.env;
if (!dir || !GITHUB_API_URL || !GITHUB_REPOSITORY || !GITHUB_TOKEN) {
  console.error(`${USAGE}\nNeeds GITHUB_API_URL, GITHUB_REPOSITORY and GITHUB_TOKEN.`);
  process.exit(1);
}

const files = (await readdir(dir)).filter((file) => YAML.test(file)).sort();
const companies: Company[] = await Promise.all(
  files.map(async (file) => parse(await readFile(join(dir, file), 'utf8'))),
);
const results = await verifyCompanies(companies, {
  timeoutMs: TIMEOUT_MS,
  delayMs: DELAY_MS,
  github: { api: GITHUB_API_URL, repo: GITHUB_REPOSITORY, token: GITHUB_TOKEN },
});
for (const { slug, problems } of results) console.log(`${slug}\t${problems.join(' | ') || 'ok'}`);
