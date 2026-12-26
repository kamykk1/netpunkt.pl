import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

/** Publiczne liczniki platformy (anon + zalogowani). */
export function usePublicPlatformStats() {
  const { data, isLoading } = useQuery({
    queryKey: ['publicPlatformStats'],
    queryFn: async () => {
      const { data: raw, error } = await supabase.rpc('get_public_platform_stats');
      if (error) throw error;
      const row = raw && typeof raw === 'object' ? raw : {};
      return {
        usersOnline: Number(row.users_online) || 0,
        registeredUsers: Number(row.registered_users) || 0,
        pointsEarnedTotal: Number(row.points_earned_total) || 0,
        gamesFinished: Number(row.games_finished) || 0,
      };
    },
    staleTime: 30_000,
    refetchInterval: 30_000,
  });

  return {
    isLoading,
    usersOnline: data?.usersOnline ?? 0,
    registeredUsers: data?.registeredUsers ?? 0,
    pointsEarnedTotal: data?.pointsEarnedTotal ?? 0,
    gamesFinished: data?.gamesFinished ?? 0,
  };
}