/** Clean URL as served by Cloudflare Pages: no ".html" and no "/index". */
export function canonicalPath(pathname: string): string {
  const clean = pathname.replace(/\.html$/, '').replace(/(^|\/)index$/, '/');
  return clean === '' ? '/' : clean;
}
