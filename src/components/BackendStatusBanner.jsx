import React from 'react';
import { AlertTriangle } from 'lucide-react';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Na hoście opublikowanym (netpunkt-podglad) backend musi być publicznie
 * osiągalny — ustaw w Publish Settings zmienne VITE_SUPABASE_URL i VITE_SUPABASE_ANON_KEY.
 */
export default function BackendStatusBanner() {
  if (import.meta.env.DEV) return null;
  if (url && key) return null;

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-sm text-amber-900 text-center flex items-center justify-center gap-2">
      <AlertTriangle className="w-4 h-4 shrink-0" />
      <span>
        Aplikacja nie ma skonfigurowanego API Supabase. W ustawieniach publikacji dodaj
        <strong> VITE_SUPABASE_URL </strong>
        (publiczny adres API) oraz <strong>VITE_SUPABASE_ANON_KEY</strong>, potem opublikuj ponownie.
      </span>
    </div>
  );
}