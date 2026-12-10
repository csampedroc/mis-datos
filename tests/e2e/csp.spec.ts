import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { DIST } from './helpers';

const INLINE_STYLE = /<style[^>]*>([\s\S]*?)<\/style>/g;

const styledSvgs = readdirSync(DIST, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.svg'))
  .filter((file) => readFileSync(new URL(file, DIST), 'utf8').includes('<style'));

for (const svg of styledSvgs) {
  test(`the CSP allows the inline style of ${svg}`, () => {
    const headers = readFileSync(new URL('_headers', DIST), 'utf8');
    const body = readFileSync(new URL(svg, DIST), 'utf8');
    for (const [, style] of body.matchAll(INLINE_STYLE)) {
      const hash = createHash('sha256').update(style!).digest('base64');
      expect(headers).toContain(`'sha256-${hash}'`);
    }
  });
}
