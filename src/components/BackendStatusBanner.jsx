import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { isSupabaseConfigured, getSupabaseUrl } from '@/lib/supabase';

const url = getSupabaseUrl() || import.meta.env.VITE_SUPABASE_URL;

/**
 * Backend = self-hosted stack (bash deploy/install-database.sh), domyślnie http://127.0.0.1:8000.
 * Na publikacji ustaw VITE_* na publiczny URL tego API na VPS (nie Supabase Cloud).
 */
export default function BackendStatusBanner() {
  const { pathname } = useLocation();
  if (import.meta.env.DEV) return null;
  if (isSupabaseConfigured) return null;
  // Landing działa offline — baner tylko przy logowaniu / panelu.
  if (pathname === '/' || pathname === '/LandingPage') return null;

  const isLocalhostApi = typeof url === 'string' && /127\.0\.0\.1|localhost/i.test(url);
  const isCloudSupabase = typeof url === 'string' && /supabase\.(co|in|com)/i.test(url);

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-sm text-amber-900 text-center flex items-center justify-center gap-2">
      <AlertTriangle className="w-4 h-4 shrink-0" />
      <span>
        {!url ? (
          <>
            Brak API bazy. Lokalnie: <strong>bash deploy/install-database.sh</strong> (Docker na localhost).
            Na publikacji ustaw wyłącznie <strong>VITE_SUPABASE_URL</strong> (publiczny adres API z VPS).
            Klucz anon pobierze przeglądarka z endpointu <code>public-client-config</code> — bez wpisywania go w bundlu.
          </>
        ) : isCloudSupabase ? (
          <>
            Używasz Supabase Cloud — projekt zakłada <strong>własną bazę w Dockerze</strong>.
            Wgraj stack na VPS i ustaw VITE_SUPABASE_URL na publiczny adres API (np. https://api.twoja-domena.pl).
          </>
        ) : isLocalhostApi ? (
          <>
            <strong>VITE_SUPABASE_URL</strong> wskazuje na localhost — z internetu to nie zadziała.
            Ustaw publiczny adres VPS (https://twoja-domena.pl) oraz <strong>VITE_SUPABASE_ANON_KEY</strong> w Publish, jeśli
            <code>public-client-config</code> jeszcze nie działa.
          </>
        ) : (
          <>
            Brak połączenia z API. W Cursor Publish ustaw <strong>VITE_SUPABASE_URL</strong> i opcjonalnie{' '}
            <strong>VITE_SUPABASE_ANON_KEY</strong> z VPS (<code>bash deploy/print-vite-env.sh</code>).
          </>
        )}
      </span>
    </div>
  );
}