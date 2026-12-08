/**
 * Adres API (VPS) dla frontu Publish i SPA — funkcje edge nigdy na hoście podglądu.
 * Domyślna produkcja tylko gdy strona jest serwowana z netpunkt.pl (nie z podglądu Publish).
 */

export const DEFAULT_VPS_API_BASE = 'https://netpunkt.pl';

function isDefaultProductionSiteHost(hostname = '') {
  const h = String(hostname || '').toLowerCase();
  return h === 'netpunkt.pl' || h === 'www.netpunkt.pl';
}

/** Jawny fallback na produkcję — nigdy na hostach podglądu (privacy). */
export function productionApiFallback(hostname = '') {
  if (typeof window !== 'undefined' && isLikelyPublishSpaHost(window.location.hostname)) {
    return '';
  }
  if (hostname && isLikelyPublishSpaHost(hostname)) {
    return '';
  }
  if (hostname && !isDefaultProductionSiteHost(hostname)) {
    return '';
  }
  return DEFAULT_VPS_API_BASE;
}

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
  const pageHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const onPreviewHost = isLikelyPublishSpaHost(pageHost);

  let base = (fromOrigin?.url || fromVite || '').trim();
  if (!base && import.meta.env.PROD && !onPreviewHost) {
    base = productionApiFallback(pageHost);
  }
  if (!base || typeof window === 'undefined') return base.replace(/\/$/, '');

  try {
    const apiHost = new URL(base).hostname;
    const sameOrigin = new URL(base).origin === window.location.origin;
    if (sameOrigin || (onPreviewHost && apiHost === pageHost)) {
      const ok = await probeFunctionsJsonBase(base);
      if (!ok) {
        const fallbackCandidates = [];
        if (fromVite && new URL(fromVite).origin !== window.location.origin) {
          fallbackCandidates.push(fromVite);
        }
        const prodFallback = productionApiFallback(pageHost);
        if (prodFallback) fallbackCandidates.push(prodFallback);
        for (const candidate of fallbackCandidates) {
          const fallback = String(candidate || '').replace(/\/$/, '');
          if (fallback && fallback !== base && (await probeFunctionsJsonBase(fallback))) {
            return fallback;
          }
        }
        if (onPreviewHost) return '';
      }
    }
  } catch {
    /* zostaw base */
  }
  return base.replace(/\/$/, '');
}