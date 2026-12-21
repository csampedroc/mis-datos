import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { RIGHT_IDS } from '../lib/rights';

const STATIC_PATHS = [
  '/',
  '/asistente',
  '/cuentame',
  '/derechos',
  '/plazos',
  '/respuesta',
  '/reclamar',
  '/cedula',
  '/privacidad',
  '/aviso-legal',
  '/acerca',
  '/empresas',
];

type Entry = { path: string; lastmod?: string };

const toUrl = ({ path, lastmod }: Entry, site: URL | undefined) =>
  `  <url><loc>${new URL(path, site).href}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;

export const GET: APIRoute = async ({ site }) => {
  const companies = await getCollection('companies');
  const entries: Entry[] = [
    ...STATIC_PATHS,
    ...RIGHT_IDS.flatMap((id) => [`/derechos/${id}`, `/solicitud/${id}`]),
  ].map((path) => ({ path }));
  entries.push(
    ...companies.map(({ data }) => ({ path: `/empresas/${data.slug}`, lastmod: data.verified_at })),
  );
  const urls = entries.map((entry) => toUrl(entry, site)).join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
};
