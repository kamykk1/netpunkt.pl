import { supabase } from '@/lib/supabase';

export async function gameAction(roomId, action, payload = {}) {
  const { data, error } = await supabase.functions.invoke('game-action', {
    body: { ...payload, roomId, action },
  });
  if (error) {
    const body = await error.context?.json?.().catch(() => null);
    throw new Error(body?.error || 'Nie udało się wykonać ruchu. Spróbuj ponownie.');
  }
  return data;
}
