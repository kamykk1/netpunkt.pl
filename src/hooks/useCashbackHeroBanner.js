import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { CASHBACK_PAGE_CONFIG_KEY, parseCashbackPageConfig } from '@/lib/cashbackPageConfig';
import { pendingCashbackPoints } from '@/lib/cashbackHelpers';

/** Dane wspólne dla zielonego banera Cashback (lista + strona oferty). */
export function useCashbackHeroBanner() {
  const { data: user } = useQuery({ queryKey: ['currentUser'], queryFn: () => base44.auth.me() });

  const { data: stores = [] } = useQuery({
    queryKey: ['cashbackStoresHero'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_stores')
        .select('id')
        .eq('is_active', true);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['cashbackTx', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_tx')
        .select('cashback_amount, status')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user?.id,
  });

  const { data: profile } = useQuery({
    queryKey: ['cashbackProfile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('referral_code, cashback_pending')
        .eq('id', user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const { data: settingsRows = [] } = useQuery({
    queryKey: ['cashbackPublicSettings'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_site_settings', {
        p_keys: ['cashback_point_rate', CASHBACK_PAGE_CONFIG_KEY],
      });
      if (error) throw error;
      return data ?? [];
    },
  });

  const pageConfig = useMemo(() => {
    const raw = settingsRows.find((s) => s.setting_key === CASHBACK_PAGE_CONFIG_KEY)?.setting_value;
    return parseCashbackPageConfig(raw);
  }, [settingsRows]);

  const copy = pageConfig.content;
  const pointRate = Number(settingsRows.find((s) => s.setting_key === 'cashback_point_rate')?.setting_value ?? '100') || 100;

  const pendingPlnFromTx = transactions
    .filter((t) => t.status === 'pending')
    .reduce((sum, t) => sum + Number(t.cashback_amount || 0), 0);
  const pendingPln = profile && user ? Number(profile.cashback_pending) || 0 : pendingPlnFromTx;
  const pendingPoints = Math.floor(pendingPln * pointRate);

  const referralLink = profile?.referral_code
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/#/Referrals?ref=${profile.referral_code}`
    : '';

  return {
    copy,
    pendingPoints,
    referralLink,
    showReferral: !!profile?.referral_code,
    storeCount: stores.length,
  };
}