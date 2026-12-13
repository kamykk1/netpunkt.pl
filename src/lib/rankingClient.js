import { supabase } from '@/lib/supabase';

/** Publiczny ranking ELO (RPC — omija RLS tylko na bezpiecznych kolumnach). */
export async function fetchSeasonRanking(limit = 100) {
  const { data, error } = await supabase.rpc('list_season_ranking', {
    p_limit: limit,
  });
  if (error) throw error;
  return data ?? [];
}

/** Nazwa wyświetlana gracza w rankingach. */
export function playerDisplayName(user) {
  if (!user) return 'Gracz';
  return (
    user.display_name
    || user.login
    || user.full_name
    || (user.email ? String(user.email).split('@')[0] : null)
    || 'Gracz'
  );
}