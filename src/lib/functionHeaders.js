import { getAnonKey } from '@/lib/supabase';

/** Nagłówki do wywołań funkcji Supabase (wymagany apikey w hardened endpoints). */
export function supabaseFunctionHeaders(accessToken = null) {
  const apikey = getAnonKey() ?? '';
  const headers = {
    'Content-Type': 'application/json',
    apikey,
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}