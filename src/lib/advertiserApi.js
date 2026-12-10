import { supabase } from '@/lib/supabase';

/** Rejestracja konta reklamodawcy — wyłącznie przez RPC (nie updateMe). */
export async function registerAdvertiser(plan, payload) {
  const { data, error } = await supabase.rpc('register_advertiser', {
    p_plan: plan,
    p_data: payload ?? {},
  });
  if (error) throw error;
  return data;
}

export async function setAdvertiserPlan(plan) {
  const { data, error } = await supabase.rpc('set_advertiser_plan', { p_plan: plan });
  if (error) throw error;
  return data;
}

export async function cancelAdvertiserSubscription() {
  const { data, error } = await supabase.rpc('cancel_advertiser_subscription');
  if (error) throw error;
  return data;
}