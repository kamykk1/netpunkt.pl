import { supabase } from '@/lib/supabase';

/**
 * Wstawia (jeśli należy) systemową reklamę tekstową na czacie gry — tylko przez edge.
 * @param {{ roomId: string, trigger: 'start' | 'interval' }} params
 */
export async function requestGameChatPromo({ roomId, trigger }) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Unauthorized');

  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/game-chat-promo`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ room_id: roomId, trigger }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 204) {
    const err = new Error(body?.error || 'Promo niedostępne');
    throw err;
  }
  return body;
}