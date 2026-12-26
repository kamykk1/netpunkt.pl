import { supabase } from '@/lib/supabase';
import { playerLabel } from '@/lib/playerDisplay';

/**
 * Wyszukuje użytkownika do zaproszenia: e-mail (gdy jest @) lub login.
 * @returns {Promise<object|null>}
 */
export async function findUserForFriendRequest(query) {
  const q = String(query ?? '').trim();
  if (!q) return null;

  const rpc = q.includes('@') ? 'find_user_by_email' : 'find_user_by_login';
  const { data, error } = await supabase.rpc(rpc, {
    [rpc === 'find_user_by_email' ? 'p_email' : 'p_login']: q,
  });
  if (error) throw error;
  return data;
}

/** Etykieta wyniku wyszukiwania znajomych. */
export function friendSearchResultLabel(user) {
  if (!user) return '';
  if (user.login) return user.login;
  return playerLabel(user, user.email || 'Użytkownik');
}