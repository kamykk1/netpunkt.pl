import { createClient } from '@supabase/supabase-js';
import { createSupabaseStub } from '@/lib/supabaseStub';

const configuredUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
// VPS: klucz wstrzyknięty przy buildzie (update-vps). Publish: netpunkt-client-config.json lub endpoint API.
const buildTimeAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

let anonKey = '';
let resolvedApiUrl = '';
let client = null;
let initPromise = null;

/** Ustawiane po initSupabase() — nie opieraj się na tym przed mountem App. */
export let isSupabaseConfigured = false;

// W trybie deweloperskim baza słucha tylko na tej maszynie. Przeglądarka ma wołać
// ten same adres, z którego dostała stronę, a Vite przekazuje te ścieżki do API.
function resolveSupabaseUrl(baseUrl) {
  const url = (baseUrl || configuredUrl).trim();
  if (!import.meta.env.DEV || typeof window === 'undefined' || !url) {
    return url;
  }
  try {
    const api = new URL(url);
    const localApi = api.hostname === '127.0.0.1' || api.hostname === 'localhost';
    if (localApi && api.origin !== window.location.origin) {
      return window.location.origin;
    }
  } catch {
    return url;
  }
  return url;
}

async function fetchSameOriginClientConfig() {
  if (typeof window === 'undefined') return null;
  const url = `${window.location.origin}/netpunkt-client-config.json`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct && !ct.includes('application/json') && !ct.includes('text/json')) {
      return null;
    }
    const raw = await res.text();
    if (/^\s*<!doctype|^\s*<html[\s>]/i.test(raw.trim())) return null;
    let data = {};
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
    const anonKey = String(data.anonKey ?? '').trim();
    const apiUrl = String(data.supabaseUrl ?? configuredUrl).trim();
    if (apiUrl) return { url: apiUrl, anonKey };
  } catch {
    /* fallback na API VPS */
  }
  return null;
}

async function fetchRuntimeAnonKey(apiBase) {
  const base = apiBase.replace(/\/$/, '');
  const paths = [
    `${base}/functions/v1/public-client-config`,
    `${base}/public-client-config`,
  ];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);

  for (const url of paths) {
    let res;
    try {
      res = await fetch(url, {
        method: 'GET',
        credentials: 'omit',
        mode: 'cors',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
    } catch {
      continue;
    }
    if (!res.ok) continue;
    const data = await res.json().catch(() => ({}));
    const key = String(data.anonKey ?? '').trim();
    if (key) {
      clearTimeout(timer);
      return key;
    }
  }
  clearTimeout(timer);
  return '';
}

async function resolveCredentials() {
  if (buildTimeAnonKey && configuredUrl) {
    return { url: configuredUrl, anonKey: buildTimeAnonKey };
  }
  const sameOrigin = await fetchSameOriginClientConfig();
  const apiBase = (sameOrigin?.url || configuredUrl).trim();
  if (!apiBase) {
    return { url: '', anonKey: '' };
  }
  if (sameOrigin?.anonKey) {
    return { url: apiBase, anonKey: sameOrigin.anonKey };
  }
  if (buildTimeAnonKey) {
    return { url: apiBase, anonKey: buildTimeAnonKey };
  }
  const key = await fetchRuntimeAnonKey(apiBase);
  return { url: apiBase, anonKey: key };
}

/**
 * Inicjalizacja klienta (runtime anon key zamiast VITE_* w produkcyjnym bundlu).
 */
export async function initSupabase() {
  if (client) return client;
  if (!initPromise) {
    initPromise = (async () => {
      const creds = await resolveCredentials();
      anonKey = creds.anonKey;
      resolvedApiUrl = (creds.url || configuredUrl).trim();
      if (creds.url && creds.anonKey) {
        isSupabaseConfigured = true;
        client = createClient(resolveSupabaseUrl(creds.url), creds.anonKey);
      } else {
        isSupabaseConfigured = false;
        client = createSupabaseStub();
      }
      return client;
    })();
  }
  return initPromise;
}

/** Klucz anon po init — do nagłówków funkcji edge (nie import.meta.env). */
export function getAnonKey() {
  return anonKey;
}

export function getSupabaseUrl() {
  return resolvedApiUrl || configuredUrl;
}

/** Baza URL API (VPS) — zawsze używaj zamiast import.meta.env przy wywołaniach /functions/v1/. */
export function getFunctionsBaseUrl() {
  return (getSupabaseUrl() || configuredUrl || '').replace(/\/$/, '');
}

export const supabase = new Proxy(
  {},
  {
    get(_target, prop) {
      if (!client) {
        const stub = createSupabaseStub();
        const value = stub[prop];
        return typeof value === 'function' ? value.bind(stub) : value;
      }
      const value = client[prop];
      return typeof value === 'function' ? value.bind(client) : value;
    },
  },
);