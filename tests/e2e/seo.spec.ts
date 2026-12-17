import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  SEARCH_DESCRIPTION_MAX,
  SEARCH_DESCRIPTION_MIN,
  SEARCH_TITLE_MAX,
} from '../../src/lib/seo';
import { builtPages, DIST } from './helpers';

const GUIDE = /^\/(derechos|empresas)\/.+/;
const TITLE = /<title>([^<]*)<\/title>/;
const DESCRIPTION = /<meta name="description" content="([^"]*)"/;

const decode = (html: string) =>
  html.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&amp;/g, '&');

for (const { file, path } of builtPages().filter(({ path }) => GUIDE.test(path))) {
  test(`${path} fits its title and description in a search result`, () => {
    const html = readFileSync(new URL(file, DIST), 'utf8');
    const title = decode(html.match(TITLE)![1]!);
    const description = decode(html.match(DESCRIPTION)![1]!);
    expect(title.length).toBeLessThanOrEqual(SEARCH_TITLE_MAX);
    expect(description.length).toBeGreaterThanOrEqual(SEARCH_DESCRIPTION_MIN);
    expect(description.length).toBeLessThanOrEqual(SEARCH_DESCRIPTION_MAX);
  });
}
