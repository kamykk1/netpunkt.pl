import { supabase, getAnonKey } from '@/lib/supabase';
import { supabaseFunctionHeaders } from '@/lib/functionHeaders';

function baseUrl() {
  return `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/pregame-affiliate`;
}

export async function fetchPregameAffiliateOffer(gameContext) {
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) throw new Error('Zaloguj się, aby grać.');
  const q = gameContext ? `?action=offer&context=${encodeURIComponent(gameContext)}` : '?action=offer';
  const res = await fetch(`${baseUrl()}${q}`, {
    headers: supabaseFunctionHeaders(token),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Nie udało się załadować reklamy.');
  return json;
}

export async function completePregameAffiliate(sessionId, { clicked = false } = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  const res = await fetch(baseUrl(), {
    method: 'POST',
    headers: supabaseFunctionHeaders(token),
    body: JSON.stringify({ action: 'complete', session_id: sessionId, clicked }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Błąd zapisu sesji reklamy.');
  return json;
}

export async function trackPregameClick(sessionId) {
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  await fetch(baseUrl(), {
    method: 'POST',
    headers: supabaseFunctionHeaders(token),
    body: JSON.stringify({ action: 'click', session_id: sessionId }),
  });
}