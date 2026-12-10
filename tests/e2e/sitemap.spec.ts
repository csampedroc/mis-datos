import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { builtPages, DIST } from './helpers';

const NOINDEX = '<meta name="robots" content="noindex">';

const indexable = builtPages()
  .filter(({ file }) => !readFileSync(new URL(file, DIST), 'utf8').includes(NOINDEX))
  .map(({ path }) => path);

test('the sitemap lists every page search engines may index', () => {
  const sitemap = readFileSync(new URL('sitemap.xml', DIST), 'utf8');
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    ([, loc]) => new URL(loc!).pathname,
  );
  expect(listed.sort()).toEqual(indexable.sort());
});
