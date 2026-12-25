import { supabase } from '@/lib/supabase';
import { sanitizeExternalUrl } from '@/lib/safeUrl';
import { buildOfferwallEntryUrlClient } from '@/lib/offerwall/buildEntryUrl';

export async function resolveOfferwallEntryUrl(network, user) {
  if (!network?.id || !user?.id) return null;
  try {
    const { data, error } = await supabase.rpc('build_offerwall_entry_url', {
      p_network_id: network.id,
    });
    if (!error && data) {
      const safe = sanitizeExternalUrl(data);
      if (safe) return safe;
    }
  } catch {
    /* fallback klienta */
  }
  return buildOfferwallEntryUrlClient(network, user);
}