import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/supabase';

const url = import.meta.env.VITE_SUPABASE_URL;

/**
 * Backend = self-hosted stack (bash deploy/install-database.sh), domyślnie http://127.0.0.1:8000.
 * Na publikacji ustaw VITE_* na publiczny URL tego API na VPS (nie Supabase Cloud).
 */
export default function BackendStatusBanner() {
  if (import.meta.env.DEV) return null;
  if (isSupabaseConfigured) return null;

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
        ) : (
          <>
            Adres API jest ustawiony, ale klient nie połączył się z backendem. Sprawdź <strong>ALLOWED_ORIGINS</strong> na VPS
            i dostępność <code>public-client-config</code>.
          </>
        )}
      </span>
    </div>
  );
}