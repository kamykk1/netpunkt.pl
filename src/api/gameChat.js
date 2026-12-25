import { supabase } from '@/lib/supabase';

/**
 * Wysyła wiadomość czatu z moderacją po stronie serwera (send-game-chat).
 * @returns {{ chat: object, was_moderated: boolean }}
 */
export async function sendGameChatMessage({ roomId, message, userName, moderate = true }) {
  const { data, error } = await supabase.functions.invoke('send-game-chat', {
    body: {
      room_id: roomId,
      message,
      user_name: userName,
      moderate,
    },
  });

  if (error) {
    const body = await error.context?.json?.().catch(() => null);
    const err = new Error(body?.error || 'Nie udało się wysłać wiadomości.');
    err.blocked = Boolean(body?.blocked);
    err.was_moderated = Boolean(body?.was_moderated);
    throw err;
  }

  if (data?.blocked) {
    const err = new Error(data.error || 'Wiadomość została zablokowana.');
    err.blocked = true;
    throw err;
  }

  return data;
}