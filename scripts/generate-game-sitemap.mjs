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

const text = fs.readFileSync(rulesPath, 'utf8');
const keys = [...text.matchAll(/^  ([a-z][a-z0-9_]*): \{/gm)].map((m) => m[1]);

let xml = fs.readFileSync(sitemapPath, 'utf8');
const marker = '  <!-- game-landings -->';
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