/** Clean URL as Cloudflare serves static assets: no ".html" and no "/index". */
export function canonicalPath(pathname: string): string {
  const clean = pathname.replace(/\.html$/, '').replace(/(^|\/)index$/, '/');
  return clean === '' ? '/' : clean;
}

export const SEARCH_TITLE_MAX = 60;
export const SEARCH_DESCRIPTION_MIN = 110;
export const SEARCH_DESCRIPTION_MAX = 160;
