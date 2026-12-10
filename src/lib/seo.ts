/** Clean URL as Cloudflare serves static assets: no ".html" and no "/index". */
export function canonicalPath(pathname: string): string {
  const clean = pathname.replace(/\.html$/, '').replace(/(^|\/)index$/, '/');
  return clean === '' ? '/' : clean;
}
