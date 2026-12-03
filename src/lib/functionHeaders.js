/** Nagłówki do wywołań funkcji Supabase (wymagany apikey w hardened endpoints). */
export function supabaseFunctionHeaders(accessToken = null) {
  const apikey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';
  const headers = {
    'Content-Type': 'application/json',
    apikey,
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}