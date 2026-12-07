import { getAnonKey, getFunctionsBaseUrl, initSupabase } from '@/lib/supabase';

const HTML_MARKERS = /^\s*<!doctype|^\s*<html[\s>]/i;

/**
 * Czeka na init Supabase i zwraca bazowy URL API (bez końcowego slasha).
 * @throws {Error} gdy brak konfiguracji
 */
export async function ensureFunctionsApiBase() {
  await initSupabase();
  const base = getFunctionsBaseUrl();
  if (!base) {
    throw new Error(
      'Brak adresu API — na podglądzie ustaw NETPUNKT_SUPABASE_URL / VITE_SUPABASE_URL; na VPS sprawdź netpunkt-client-config.json.',
    );
  }
  return base.replace(/\/$/, '');
}

/** Pełny lub względny URL do /functions/v1/ — na VPS często ten sam host (nginx proxy). */
export async function buildFunctionsUrl(relativePath) {
  const base = await ensureFunctionsApiBase();
  const path = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  if (typeof window !== 'undefined' && base === window.location.origin) {
    return path;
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
    return {
      data: {},
      parseError:
        'Serwer zwrócił stronę HTML zamiast JSON — sprawdź nginx (location /functions/v1/) lub adres API (VITE_SUPABASE_URL).',
    };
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