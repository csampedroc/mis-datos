import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = 'dist';
const PORT = Number(process.env.PORT ?? 4321);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain',
  '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json',
};

const headersFile = await readFile(join(ROOT, '_headers'), 'utf8');
const globalHeaders = Object.fromEntries(
  headersFile
    .split(/^\/\*\n/m)[1]
    .split('\n\n')[0]
    .split('\n')
    .map((line) =>
      line
        .trim()
        .split(/:\s(.*)/s)
        .slice(0, 2),
    ),
);

/** Clean URLs like Cloudflare static assets: /respuesta serves respuesta.html. */
async function resolve(pathname) {
  const clean = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '');
  for (const candidate of [clean, `${clean}.html`, join(clean, 'index.html')]) {
    const file = join(ROOT, candidate);
    if ((await stat(file).catch(() => null))?.isFile()) return file;
  }
  return null;
}

createServer(async (req, res) => {
  const file = await resolve(new URL(req.url, 'http://x').pathname);
  const status = file ? 200 : 404;
  const path = file ?? join(ROOT, '404.html');
  res.writeHead(status, {
    ...globalHeaders,
    'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream',
  });
  res.end(await readFile(path));
}).listen(PORT, () => console.log(`Serving ${ROOT} on http://localhost:${PORT}`));
