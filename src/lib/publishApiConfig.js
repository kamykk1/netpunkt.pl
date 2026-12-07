/**
 * Adres API (VPS) dla frontu Publish i SPA — funkcje edge nigdy na hoście podglądu.
 */

export const DEFAULT_VPS_API_BASE = 'https://netpunkt.pl';

const HTML_MARKERS = /^\s*<!doctype|^\s*<html[\s>]/i;

const PREVIEW_HOST_RE = /\.(apps\.grok\.bot|cursor\.app|cursor\.sh|vercel\.app)$/i;

export function isLikelyPublishSpaHost(hostname = '') {
  const h = String(hostname || '').toLowerCase();
  if (!h) return false;
  if (PREVIEW_HOST_RE.test(h)) return true;
  if (h.includes('podglad')) return true;
  return false;
}

async function readJsonUrl(url) {
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'omit',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const raw = await res.text();
  if (HTML_MARKERS.test(raw.trim())) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Konfig z tego samego originu co SPA (Publish / VPS). */
export async function loadSameOriginClientConfig() {
  if (typeof window === 'undefined') return null;
  const origin = window.location.origin;
  const candidates = [
    `${origin}/netpunkt-client-config.json`,
    `${origin}/edge-api-on-vps.json`,
  ];
  for (const url of candidates) {
    const data = await readJsonUrl(url);
    if (!data) continue;
    const supabaseUrl = String(data.supabaseUrl ?? data.apiBaseUrl ?? '').trim();
    const anonKey = String(data.anonKey ?? '').trim();
    if (supabaseUrl) return { url: supabaseUrl, anonKey };
  }
  return null;
}

export async function probeFunctionsJsonBase(baseUrl) {
  const base = String(baseUrl || '').replace(/\/$/, '');
  if (!base) return false;
  // public-client-config bywa plikiem statycznym na bramce — nie dowodzi, że edge działa.
  const probePath = `${base}/functions/v1/public-financial-offers`;
  try {
    const res = await fetch(probePath, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    const raw = (await res.text()).trim();
    if (HTML_MARKERS.test(raw)) return false;
    try {
      JSON.parse(raw);
      return true;
    } catch {
      // 401/403 z JSON-em edge = trasa API działa (brak apikey w probe).
      return res.status === 401 || res.status === 403 || res.status === 405;
    }
  } catch {
    return false;
  }
}

/**
 * Wybiera bazę API: plik konfiguracyjny → Vite env → domyślny VPS (poza dev).
 */
export async function resolveApiBaseUrl(viteUrl = '') {
  const fromOrigin = await loadSameOriginClientConfig();
  const fromVite = String(viteUrl || '').trim();
  let base = (fromOrigin?.url || fromVite || '').trim();
  if (!base && import.meta.env.PROD) {
    base = DEFAULT_VPS_API_BASE;
  }
  if (!base || typeof window === 'undefined') return base;

  try {
    const pageHost = window.location.hostname;
    const apiHost = new URL(base).hostname;
    const sameOrigin = new URL(base).origin === window.location.origin;
    if (sameOrigin || (isLikelyPublishSpaHost(pageHost) && apiHost === pageHost)) {
      const ok = await probeFunctionsJsonBase(base);
      if (!ok) {
        const fallback = (fromVite && new URL(fromVite).origin !== window.location.origin
          ? fromVite
          : DEFAULT_VPS_API_BASE).replace(/\/$/, '');
        if (fallback && fallback !== base) {
          const fallbackOk = await probeFunctionsJsonBase(fallback);
          if (fallbackOk) return fallback;
        }
      }
    }
  } catch {
    /* zostaw base */
  }
  return base.replace(/\/$/, '');
}