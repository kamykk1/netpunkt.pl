import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

const PUBLIC_ADSENSE_KEYS = [
  'adsense_enabled',
  'adsense_client',
  'adsense_slot_landing',
  'adsense_show_landing',
  'adsense_ads_txt_extra',
];

/** Publiczna konfiguracja AdSense (strona główna / treści bez logowania). */
export function usePublicAdSenseSettings() {
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['publicAdSenseSettings'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_site_settings', {
        p_keys: PUBLIC_ADSENSE_KEYS,
      });
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60_000,
  });

  return useMemo(() => {
    const map = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
    const enabled = map.adsense_enabled === 'true';
    return {
      isLoading,
      enabled,
      clientId: map.adsense_client || '',
      slotLanding: map.adsense_slot_landing || '',
      showLanding: map.adsense_show_landing !== 'false',
      adsTxtExtra: map.adsense_ads_txt_extra || '',
      canShowLanding: enabled && map.adsense_client && map.adsense_slot_landing && map.adsense_show_landing !== 'false',
    };
  }, [rows, isLoading]);
}