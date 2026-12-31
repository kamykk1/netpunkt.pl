import { buildFunctionsUrl, readFunctionsJson, supabaseAuthHeaders } from '@/lib/functionsHttp';
import { supabase } from '@/lib/supabase';

/** Typy produktów importowanych z zewnętrznych portali. */
export const MARKETPLACE_PRODUCT_TYPES = ['aliexpress', 'temu', 'allegro', 'custom'];

export const MARKETPLACE_PORTAL_LABELS = {
  aliexpress: 'AliExpress',
  temu: 'Temu',
  allegro: 'Allegro',
  custom: 'Indywidualny',
};

export function isMarketplaceProductType(productType) {
  return MARKETPLACE_PRODUCT_TYPES.includes(productType);
}

export function getProductSourceUrl(product) {
  if (!product) return null;
  return (product.source_url || product.aliexpress_url || '').trim() || null;
}

/** @param {unknown} raw jsonb lub string */
export function parseGalleryImages(raw) {
  if (Array.isArray(raw)) return raw.filter((u) => typeof u === 'string' && u.startsWith('http'));
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((u) => typeof u === 'string');
    } catch {
      return [];
    }
  }
  return [];
}

/** @param {unknown} raw jsonb metadanych galerii */
export function parseGalleryImageMeta(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && typeof m === 'object' && typeof m.url === 'string')
    .map((m) => ({
      url: m.url,
      caption_pl: typeof m.caption_pl === 'string' ? m.caption_pl : '',
      texts_pl: Array.isArray(m.texts_pl) ? m.texts_pl.filter((t) => typeof t === 'string') : [],
    }));
}

async function postSyncShopProductMedia(body) {
  const { data: session } = await supabase.auth.getSession();
  if (!session?.session?.access_token) throw new Error('Zaloguj się');

  const url = await buildFunctionsUrl('/functions/v1/sync-shop-product-media');
  const res = await fetch(url, {
    method: 'POST',
    headers: supabaseAuthHeaders(session.session.access_token),
    body: JSON.stringify(body),
  });
  const { data: json, parseError } = await readFunctionsJson(res);
  if (parseError) throw new Error(parseError);
  if (!res.ok) throw new Error(json?.error || `Błąd synchronizacji (${res.status})`);
  return json;
}

/** Admin: pełna synchronizacja zdjęć i tłumaczeń ze źródła. */
export async function syncShopProductMediaAdmin(productId) {
  if (!productId) throw new Error('Brak ID produktu');
  return postSyncShopProductMedia({ product_id: productId });
}

/** Zalogowany użytkownik: odśwież zdjęcia gdy są zewnętrzne lub przeterminowane (max raz na tydzień). */
/** Powiadomienie gdy produkt stanie się niedostępny (trigger w bazie). */
/** @param {'unavailable'|'available'} watchMode */
export async function subscribeShopProductAvailabilityWatch(productId, watchMode = 'unavailable') {
  if (!productId) throw new Error('Brak produktu');
  const { error } = await supabase.rpc('subscribe_shop_product_availability_watch', {
    p_product_id: productId,
    p_watch_mode: watchMode,
  });
  if (error) throw new Error(error.message);
}

export async function toggleShopWishlist(productId) {
  if (!productId) throw new Error('Brak produktu');
  const { data, error } = await supabase.rpc('toggle_shop_wishlist', { p_product_id: productId });
  if (error) throw new Error(error.message);
  return data;
}

export async function ensureShopProductMedia(productId) {
  if (!productId) return { skipped: true };
  try {
    return await postSyncShopProductMedia({ product_id: productId, ensure: true });
  } catch (e) {
    console.warn('ensureShopProductMedia:', e?.message || e);
    return { error: true };
  }
}

/**
 * Pobiera tytuł, opis i zdjęcia ze strony portalu (tylko admin / moderator).
 */
export async function importShopProductFromPortal({ portal, itemIdOrUrl, mirrorImages = true }) {
  const { data: session } = await supabase.auth.getSession();
  if (!session?.session?.access_token) throw new Error('Zaloguj się jako moderator');

  const url = await buildFunctionsUrl('/functions/v1/import-shop-product');
  const res = await fetch(url, {
    method: 'POST',
    headers: supabaseAuthHeaders(session.session.access_token),
    body: JSON.stringify({
      portal,
      item_id_or_url: itemIdOrUrl,
      mirror_images: mirrorImages,
    }),
  });
  const { data: json, parseError } = await readFunctionsJson(res);
  if (parseError) throw new Error(parseError);
  if (!res.ok) throw new Error(json?.error || `Błąd importu (${res.status})`);
  return json;
}

/** Klik w „Zobacz w portalu” — tylko statystyki admina. */
export async function logShopProductSourceClick(productId) {
  if (!productId) return;
  const { error } = await supabase.rpc('log_shop_product_click', {
    p_product_id: productId,
    p_click_kind: 'source_link',
  });
  if (error) console.warn('log_shop_product_click:', error.message);
}

/** Klik w przycisk „Kup” — zakup w statystykach admina. */
export async function logShopProductPurchaseClick(productId) {
  if (!productId) return;
  const { error } = await supabase.rpc('log_shop_product_click', {
    p_product_id: productId,
    p_click_kind: 'purchase_click',
  });
  if (error) console.warn('log_shop_product_purchase_click:', error.message);
}

export function productTypeToPortal(productType) {
  if (productType === 'aliexpress' || productType === 'temu' || productType === 'allegro' || productType === 'custom') {
    return productType;
  }
  return 'custom';
}