/**
 * Bezpieczne linki zewnętrzne — tylko http(s), bez javascript:/data: itd.
 */
const BLOCKED_SCHEME = /^(javascript|data|vbscript|file|blob):/i;

export function sanitizeExternalUrl(raw, baseUrl) {
  if (raw == null || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || BLOCKED_SCHEME.test(trimmed)) return null;

  try {
    const base = baseUrl
      ?? (typeof window !== 'undefined' ? window.location.origin : 'https://netpunkt.pl');
    const url = new URL(trimmed, base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.href;
  } catch {
    return null;
  }
}

export function openExternalUrl(raw) {
  const safe = sanitizeExternalUrl(raw);
  if (safe && typeof window !== 'undefined') {
    window.open(safe, '_blank', 'noopener,noreferrer');
  }
  return safe;
}

/** Adres obrazka — tylko http(s), bez data:/javascript:. */
export const sanitizeMediaUrl = sanitizeExternalUrl;