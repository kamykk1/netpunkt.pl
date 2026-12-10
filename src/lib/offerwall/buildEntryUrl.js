import { sanitizeExternalUrl } from '@/lib/safeUrl';
import { getProviderMeta } from '@/lib/offerwall/providers';

const PLACEHOLDERS = ['{publisher_id}', '{user_id}', '{referral_code}', '{email}'];

function applyTemplate(template, ctx) {
  let out = template;
  for (const key of PLACEHOLDERS) {
    const name = key.slice(1, -1);
    out = out.split(key).join(ctx[name] ?? '');
  }
  return out;
}

/** Buduje URL wejścia po stronie klienta (fallback gdy RPC niedostępne). */
export function buildOfferwallEntryUrlClient(network, user) {
  if (!network || !user?.id) return null;
  if (network.display_mode === 'catalog_only' || network.provider === 'catalog_only') {
    return null;
  }

  const meta = getProviderMeta(network.provider);
  const template = (network.widget_url || meta?.defaultWidgetUrl || '').trim();
  if (!template) return null;

  const raw = applyTemplate(template, {
    publisher_id: network.publisher_id || '',
    user_id: user.id,
    referral_code: user.referral_code || user.id,
    email: user.email || '',
  });

  return sanitizeExternalUrl(raw);
}

/** Dodaje subid do pojedynczej oferty z katalogu. */
export function buildCatalogOfferUrl(offerUrl, user, network) {
  const safe = sanitizeExternalUrl(offerUrl);
  if (!safe || !user?.id) return safe;
  try {
    const url = new URL(safe);
    const cfg = network?.integration_config || {};
    const extra = Array.isArray(cfg.subid_query_params)
      ? cfg.subid_query_params
      : ['subid', 'aff_sub', 'uid', 'ext_user_id'];
    const sub = user.referral_code && cfg.prefer_referral_subid ? user.referral_code : user.id;
    for (const p of extra) {
      if (!url.searchParams.has(p)) url.searchParams.set(p, sub);
    }
    return url.href;
  } catch {
    return safe;
  }
}