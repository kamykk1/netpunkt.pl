/** Parsuje listę ID sklepów cashback z konfiguracji admina (CSV). */
export function parseCashbackStoreIds(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return [...new Set(raw.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean))];
}

export function isCashbackFeaturedTopEnabled(content) {
  const v = content?.featured_top_enabled;
  if (v === undefined || v === null || v === '') return true;
  return String(v).toLowerCase() === 'true' || v === '1';
}