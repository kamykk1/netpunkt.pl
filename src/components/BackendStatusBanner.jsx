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
            Na publikacji ustaw <strong>NETPUNKT_ANON_KEY</strong> w Secrets oraz <strong>PUBLISH_APP_ORIGINS</strong> na VPS (endpoint <code>public-client-config</code>).
          </>
        ) : isCloudSupabase ? (
          <>
            Używasz Supabase Cloud — projekt zakłada <strong>własną bazę w Dockerze</strong>.
            Wgraj stack na VPS i ustaw VITE_SUPABASE_URL na publiczny adres API (np. https://api.twoja-domena.pl).
          </>
        ) : isLocalhostApi ? (
          <>
            <strong>VITE_SUPABASE_URL</strong> wskazuje na localhost — z internetu to nie zadziała.
            Ustaw publiczny adres API w Publish, np. <strong>https://netpunkt.pl</strong>.
            Ustaw <strong>NETPUNKT_ANON_KEY</strong> w Publish albo endpoint <code>public-client-config</code> na VPS.
          </>
        ) : (
          <>
            Brak połączenia z API. W Publish ustaw <strong>NETPUNKT_SUPABASE_URL</strong> oraz <strong>NETPUNKT_ANON_KEY</strong>
            (klucz anon z VPS).
          </>
        )}
      </span>
    </div>
  );
}