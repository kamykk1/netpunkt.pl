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