import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

const LEGAL_KEYS = [
  'legal_privacy_html',
  'legal_terms_html',
  'legal_privacy_lead',
  'legal_terms_lead',
  'legal_game_rules_json',
  'legal_documents_updated',
];

/** Publiczne treści prawne z site_settings (RPC get_public_site_settings). */
export function usePublicLegalSettings() {
  return useQuery({
    queryKey: ['publicLegalSettings'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_site_settings', {
        p_keys: LEGAL_KEYS,
      });
      if (error) throw error;
      const map = {};
      for (const row of data ?? []) {
        map[row.setting_key] = row.setting_value ?? '';
      }
      return map;
    },
    staleTime: 60_000,
  });
}

export function parseGameRulesOverrides(jsonText) {
  if (!jsonText || !String(jsonText).trim()) return {};
  try {
    const parsed = JSON.parse(String(jsonText));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}