import { getAnonKey, getFunctionsBaseUrl, initSupabase } from '@/lib/supabase';
import { probeFunctionsJsonBase, resolveApiBaseUrl } from '@/lib/publishApiConfig';

const HTML_MARKERS = /^\s*<!doctype|^\s*<html[\s>]/i;

/**
 * Czeka na init Supabase i zwraca bazowy URL API (bez końcowego slasha).
 * @throws {Error} gdy brak konfiguracji
 */
export async function ensureFunctionsApiBase() {
  await initSupabase();
  let base = getFunctionsBaseUrl();
  if (!base) {
    base = await resolveApiBaseUrl(import.meta.env.VITE_SUPABASE_URL || '');
  }
  if (!base) {
    throw new Error(
      'Brak adresu API — na podglądzie ustaw NETPUNKT_SUPABASE_URL; na VPS sprawdź netpunkt-client-config.json i nginx /functions/v1/.',
    );
  }
  base = base.replace(/\/$/, '');

  if (typeof window !== 'undefined') {
    try {
      const samePageOrigin = new URL(base).origin === window.location.origin;
      const ok = await probeFunctionsJsonBase(base);
      if (!ok) {
        const fallback = await resolveApiBaseUrl(import.meta.env.VITE_SUPABASE_URL || '');
        if (fallback && fallback.replace(/\/$/, '') !== base) {
          base = fallback.replace(/\/$/, '');
        } else if (samePageOrigin && import.meta.env.PROD) {
          throw new Error(
            'API /functions/v1/ nie odpowiada JSON-em (nginx prawdopodobnie serwuje SPA). '
              + 'Na VPS: sudo bash deploy/fix-vps-nginx-api-proxy.sh && sudo bash deploy/fix-vps-edge-functions.sh',
          );
        }
      }
    } catch {
      /* zostaw base */
    }
  }
  return base;
}

/** Pełny URL do /functions/v1/ — zawsze przez bazę API (VPS), nigdy przez SPA podglądu. */
export async function buildFunctionsUrl(relativePath) {
  const base = await ensureFunctionsApiBase();
  const path = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    try {
      const api = new URL(base);
      const local =
        api.hostname === '127.0.0.1' ||
        api.hostname === 'localhost' ||
        api.hostname === window.location.hostname;
      if (local && api.origin === window.location.origin) {
        return path;
      }
    } catch {
      /* bezwzględny URL poniżej */
    }
  }
  return `${base}${path}`;
}

/**
 * Parsuje odpowiedź edge — odrzuca HTML (typowe przy SPA zamiast JSON).
 */
export async function readFunctionsJson(res) {
  const raw = await res.text();
  const trimmed = raw.trim();
  if (!trimmed) {
    return { data: {}, parseError: res.ok ? null : 'Pusta odpowiedź serwera' };
  }
  if (HTML_MARKERS.test(trimmed)) {
    const base = typeof getFunctionsBaseUrl === 'function' ? getFunctionsBaseUrl() : '';
    const hint = base
      ? `Wywołanie trafiło w front SPA zamiast w API (${base}). Na VPS uruchom: sudo bash deploy/fix-vps-nginx-api-proxy.sh (location /functions/v1/ → 127.0.0.1:8000), potem fix-vps-edge-functions.sh.`
      : 'Serwer zwrócił stronę HTML zamiast JSON — nginx musi mieć location /functions/v1/ → bramka API (deploy/fix-vps-nginx-api-proxy.sh).';
    return { data: {}, parseError: hint };
  }
  try {
    return { data: JSON.parse(raw), parseError: null };
  } catch {
    return {
      data: {},
      parseError: `Nieprawidłowy JSON (HTTP ${res.status}): ${trimmed.slice(0, 120)}`,
    };
  }
}

export function supabaseAuthHeaders(accessToken) {
  const headers = {
    'Content-Type': 'application/json',
    apikey: getAnonKey(),
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}

/**
 * Wywołanie funkcji edge z opcjonalnym fallbackiem GET przy HTTP 405.
 */
/** POST/GET do edge z parsowaniem JSON i nagłówkami Supabase. */
export async function callEdgeFunction(
  relativePath,
  { method = 'POST', token = null, body = null, allowGetOn405 = false } = {},
) {
  const { res, data } = await fetchFunctionsJson(relativePath, { method, token, body, allowGetOn405 });
  if (!res.ok) {
    throw new Error(data?.error || data?.hint || `Błąd API: ${res.status}`);
  }
  return data;
}

/** Publiczny URL funkcji (np. postback) po init Supabase. */
export async function getEdgeFunctionUrl(relativePath) {
  return buildFunctionsUrl(relativePath);
}

export async function fetchFunctionsJson(relativePath, { method = 'GET', token = null, body = null, allowGetOn405 = false } = {}) {
  const url = await buildFunctionsUrl(relativePath);
  const headers = supabaseAuthHeaders(token);
  const init = { method, headers };
  if (body != null && method !== 'GET') init.body = typeof body === 'string' ? body : JSON.stringify(body);

  let res = await fetch(url, init);
  if (allowGetOn405 && res.status === 405 && method !== 'GET') {
    const getInit = { method: 'GET', headers: supabaseAuthHeaders(token) };
    res = await fetch(url, getInit);
  }

  const { data, parseError } = await readFunctionsJson(res);
  if (parseError) {
    const err = new Error(parseError);
    err.httpStatus = res.status;
    throw err;
  }
  return { res, data };
}