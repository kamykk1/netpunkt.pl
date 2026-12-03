import { createClient } from '@supabase/supabase-js';

const configuredUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

/** Opublikowany build bez Publish Settings nadal pokazuje landing — nie wywala się na createClient. */
export const isSupabaseConfigured = Boolean(configuredUrl && supabaseAnonKey);

const FALLBACK_URL = 'http://127.0.0.1:1';
const FALLBACK_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJpYXQiOjE2NDAwMDAwMDAsImV4cCI6MTk1NTU2MDAwMH0.demo';

// W trybie deweloperskim baza słucha tylko na tej maszynie. Przeglądarka ma wołać
// ten sam adres, z którego dostała stronę, a Vite przekazuje te ścieżki do API.
function resolveSupabaseUrl() {
  if (!import.meta.env.DEV || typeof window === 'undefined' || !configuredUrl) {
    return configuredUrl;
  }
  try {
    const api = new URL(configuredUrl);
    const localApi = api.hostname === '127.0.0.1' || api.hostname === 'localhost';
    if (localApi && api.origin !== window.location.origin) {
      return window.location.origin;
    }
  } catch {
    return configuredUrl;
  }
  return configuredUrl;
}

export const supabase = createClient(
  isSupabaseConfigured ? resolveSupabaseUrl() : FALLBACK_URL,
  isSupabaseConfigured ? supabaseAnonKey : FALLBACK_ANON_KEY,
);
