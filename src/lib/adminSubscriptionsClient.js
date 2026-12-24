import { supabase } from '@/lib/supabase';

export async function adminSetAdvertiserSubscription({
  userId,
  plan,
  expiresAt,
  isAdvertiser = true,
}) {
  const { data, error } = await supabase.rpc('admin_set_advertiser_subscription', {
    p_user_id: userId,
    p_plan: plan,
    p_expires: expiresAt || null,
    p_is_advertiser: isAdvertiser,
  });
  if (error) throw error;
  return data;
}

export async function fetchAdminDashboardStats3d() {
  const { data, error } = await supabase.rpc('admin_dashboard_stats_3d');
  if (error) throw error;
  return data ?? { visits_3d: 0, registrations_3d: 0 };
}