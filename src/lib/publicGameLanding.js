import { GAME_RULES } from '@/lib/gameRulesContent.js';
import { MULTIPLAYER_GAME_CATALOG } from '@/lib/gameCatalog.js';

/** Wszystkie gry z opisem zasad — publiczny landing `/Gra/:slug`. */
export const PUBLIC_GAME_SLUGS = Object.freeze(Object.keys(GAME_RULES));

export function normalizeGameSlug(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const slug = raw.trim().toLowerCase();
  return PUBLIC_GAME_SLUGS.includes(slug) ? slug : null;
}

/** @returns {null | { key: string, rules: object, catalog?: object }} */
export function resolvePublicGame(rawSlug) {
  const key = normalizeGameSlug(rawSlug);
  if (!key) return null;
  return {
    key,
    rules: GAME_RULES[key],
    catalog: MULTIPLAYER_GAME_CATALOG[key] ?? null,
  };
}

export function publicGamePath(key) {
  return `/Gra/${key}`;
}