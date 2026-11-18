import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { TOOLS } from '../src/data/tools.ts';

const root = resolve(import.meta.dirname, '..');

const loadEnv = () => {
  const envPath = resolve(root, '.env');
  if (!existsSync(envPath)) return {};
  const lines = readFileSync(envPath, 'utf-8').split('\n');
  return Object.fromEntries(
    lines
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
      }),
  );
};

const SITE_URL = (process.env.VITE_SITE_URL || loadEnv().VITE_SITE_URL || 'https://kaizan.io.vn').replace(/\/$/, '');

const staticRoutes = [
  { loc: '/', priority: 1.0, freq: 'weekly' },
  { loc: '/tools', priority: 0.9, freq: 'weekly' },
  { loc: '/about', priority: 0.6, freq: 'monthly' },
];

const toolRoutes = TOOLS.map((t) => ({
  loc: `/tools/${t.slug || t.id}`,
  priority: 0.7,
  freq: 'monthly',
}));

const urlEntries = [...staticRoutes, ...toolRoutes];
const urls = urlEntries
  .map(
    (u) => `  <url>
    <loc>${SITE_URL}${u.loc}</loc>
    <changefreq>${u.freq}</changefreq>
    <priority>${u.priority.toFixed(1)}</priority>
  </url>`,
  )
  .join('\n');

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

writeFileSync(resolve(root, 'public/sitemap.xml'), sitemap + '\n');
console.log('sitemap.xml generated:', urlEntries.length, 'URLs @', SITE_URL);