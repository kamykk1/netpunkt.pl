import { supabase } from '@/lib/supabase';

/** Lista profili dla panelu admina (wymaga is_moderator). */
export async function fetchAdminUserProfiles(limit = 500) {
  const { data, error } = await supabase.rpc('admin_list_user_profiles', {
    p_limit: limit,
  });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...row,
    role: row.is_moderator ? 'admin' : 'user',
    full_name: row.display_name || row.login || row.email || '',
  }));
}