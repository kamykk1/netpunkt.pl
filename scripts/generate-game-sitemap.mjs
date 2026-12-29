#!/usr/bin/env node
/**
 * Uzupełnia public/sitemap.xml o URL-e /Gra/<slug> z GAME_RULES.
 * Uruchom: node scripts/generate-game-sitemap.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const rulesPath = path.join(root, 'src/lib/gameRulesContent.js');
const sitemapPath = path.join(root, 'public/sitemap.xml');

/** Publiczne trasy SPA bez wpisu w GAME_RULES (SEO). */
const EXTRA_STATIC_PATHS = [
  { path: '/Games', changefreq: 'weekly', priority: '0.85' },
];

/** Data ostatniej regeneracji bloków SEO (UTC, YYYY-MM-DD). */
function sitemapLastMod() {
  return new Date().toISOString().slice(0, 10);
}

const text = fs.readFileSync(rulesPath, 'utf8');
const keys = [...text.matchAll(/^  ([a-z][a-z0-9_]*): \{/gm)].map((m) => m[1]);

let xml = fs.readFileSync(sitemapPath, 'utf8');
const staticMarker = '  <!-- static-extra -->';
const marker = '  <!-- game-landings -->';

const lastmod = sitemapLastMod();
const extraUrls = EXTRA_STATIC_PATHS.map(
  ({ path: p, changefreq, priority }) => `  <url>
    <loc>https://netpunkt.pl${p}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`,
).join('\n');
const staticBlock = `${staticMarker}\n${extraUrls}`;
if (!xml.includes(staticMarker)) {
  xml = xml.replace(marker, `${staticBlock}\n${marker}`);
} else {
  xml = xml.replace(new RegExp(`${staticMarker}[\\s\\S]*?(?=\\n  <!-- game-landings -->)`), staticBlock);
}
if (!xml.includes(marker)) {
  xml = xml.replace(
    '</urlset>',
    `${marker}\n</urlset>`,
  );
}

const gameUrls = keys
  .map(
    (key) => `  <url>
    <loc>https://netpunkt.pl/Gra/${key}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.65</priority>
  </url>`,
  )
  .join('\n');

const block = `${marker}\n${gameUrls}`;
if (xml.includes(marker)) {
  xml = xml.replace(new RegExp(`${marker}[\\s\\S]*?(?=</urlset>)`), `${block}\n`);
} else {
  xml = xml.replace('</urlset>', `${block}\n</urlset>`);
}

fs.writeFileSync(sitemapPath, xml);
console.log(`sitemap: ${keys.length} stron /Gra/*`);