import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DEFAULT_API_URL } from '../src/lib/api-url.ts';

const DIST = 'dist';
const INLINE_SCRIPT =
  /<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g;
const INLINE_STYLE = /<style[^>]*>([\s\S]*?)<\/style>/g;
const STYLE_ATTRIBUTE = /<[^>]+\sstyle=/;
const sha256 = (body) => `'sha256-${createHash('sha256').update(body).digest('base64')}'`;

async function filesEnding(dir, extension) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((e) =>
      e.isDirectory()
        ? filesEnding(join(dir, e.name), extension)
        : e.name.endsWith(extension)
          ? [join(dir, e.name)]
          : [],
    ),
  );
  return nested.flat();
}

/** Strict CSP that only allows the inline scripts and styles found in the build. */
function buildPolicy(scripts, styles, analyticsSrc, apiUrl) {
  const analytics = analyticsSrc ? new URL(analyticsSrc).origin : '';
  const api = new URL(apiUrl).origin;
  return [
    "default-src 'self'",
    ['script-src', "'self'", ...scripts, analytics].filter(Boolean).join(' '),
    ['style-src', "'self'", ...styles].join(' '),
    "img-src 'self' blob: data:",
    "font-src 'self'",
    ['connect-src', "'self'", api, analytics].filter(Boolean).join(' '),
    "frame-src 'self' blob:",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
}

const scripts = new Set();
const styles = new Set();
for (const file of await filesEnding(DIST, '.html')) {
  const html = await readFile(file, 'utf8');
  if (STYLE_ATTRIBUTE.test(html))
    throw new Error(`${file} has a style attribute, which the CSP blocks`);
  for (const [, body] of html.matchAll(INLINE_SCRIPT)) scripts.add(sha256(body));
  for (const [, body] of html.matchAll(INLINE_STYLE)) styles.add(sha256(body));
}
for (const file of await filesEnding(DIST, '.svg')) {
  const svg = await readFile(file, 'utf8');
  for (const [, body] of svg.matchAll(INLINE_STYLE)) styles.add(sha256(body));
}
const headersFile = join(DIST, '_headers');
const headers = await readFile(headersFile, 'utf8');
const policy = buildPolicy(
  scripts,
  styles,
  process.env.PUBLIC_UMAMI_SRC,
  process.env.PUBLIC_API_URL || DEFAULT_API_URL,
);
await writeFile(headersFile, headers.replace('/*\n', `/*\n  Content-Security-Policy: ${policy}\n`));
console.log(`CSP written with ${scripts.size} script and ${styles.size} style hash(es).`);
