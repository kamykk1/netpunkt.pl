import { supabase } from '@/lib/supabase';
import { playerLabel } from '@/lib/playerDisplay';

/** Publiczny ranking ELO (RPC — omija RLS tylko na bezpiecznych kolumnach). */
export async function fetchSeasonRanking(limit = 100) {
  const { data, error } = await supabase.rpc('list_season_ranking', {
    p_limit: limit,
  });
  if (error) throw error;
  return data ?? [];
}

/** Nazwa wyświetlana gracza w rankingach (login). */
export function playerDisplayName(user) {
  return playerLabel(user, 'Gracz');
}