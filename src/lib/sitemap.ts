/**
 * sitemap.xml / robots.txt generation.
 *
 * The site URL comes from the SITE_URL environment variable when set
 * (e.g. SITE_URL=https://vellum.example.com), otherwise from the incoming
 * request's host, so the sitemap is always correct for the domain serving it.
 */

export interface SitemapEntry {
  path: string;
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority: number;
}

/** Public, indexable routes of the app. Private workspace routes are excluded. */
export const PUBLIC_ROUTES: SitemapEntry[] = [
  { path: '/', changefreq: 'weekly', priority: 1.0 },
  { path: '/templates', changefreq: 'weekly', priority: 0.8 },
  { path: '/download', changefreq: 'monthly', priority: 0.7 },
];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export function buildSitemapXml(baseUrl: string, lastModified: Date = new Date()): string {
  const base = normalizeBaseUrl(baseUrl);
  const lastmod = lastModified.toISOString().slice(0, 10);
  const urls = PUBLIC_ROUTES.map(
    (r) => `  <url>
    <loc>${escapeXml(`${base}${r.path}`)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${r.changefreq}</changefreq>
    <priority>${r.priority.toFixed(1)}</priority>
  </url>`
  ).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

export function buildRobotsTxt(baseUrl: string): string {
  const base = normalizeBaseUrl(baseUrl);
  return `User-agent: *
Allow: /
Disallow: /api/
Disallow: /editor/
Disallow: /dashboard
Disallow: /profile
Disallow: /admin
Disallow: /share/

Sitemap: ${base}/sitemap.xml
`;
}
