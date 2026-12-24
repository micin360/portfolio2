/**
 * Mapa webu (/portfolio2/sitemap.xml): všechny veřejné stránky v obou jazycích.
 * Zkušebny, CV a návrhy vzhledu (noindex) do ní nepatří. Nová stránka = řádek v PAGES.
 */
import type { APIRoute } from 'astro';
import { LANGS } from '../i18n/bi';
import { localizePath } from '../i18n/utils';
import { getProjectPairs, projectSlug } from '../lib/projects';

const PAGES = ['/', '/projects/', '/lab/', '/ezdraft/'];

export const GET: APIRoute = async ({ site }) => {
  const paths = [...PAGES, ...(await getProjectPairs()).map((p) => `/projects/${projectSlug(p.cs)}/`)];
  const urls = paths.flatMap((path) => {
    const href = (l: (typeof LANGS)[number]) => new URL(localizePath(l, path), site).href;
    const alternates = LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${href(l)}"/>`).join('');
    return LANGS.map((l) => `<url><loc>${href(l)}</loc>${alternates}</url>`);
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
