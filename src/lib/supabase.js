import { createClient } from '@supabase/supabase-js';

const configuredUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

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

export const supabase = createClient(resolveSupabaseUrl(), supabaseAnonKey);
