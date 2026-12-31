/** Typy produktów sklepu zewnętrznego (portale). */
export const MARKETPLACE_SHOP_PRODUCT_TYPES = new Set([
  "aliexpress",
  "temu",
  "allegro",
  "custom",
]);

export function isMarketplaceShopProductType(productType: string | null | undefined): boolean {
  return MARKETPLACE_SHOP_PRODUCT_TYPES.has(String(productType || "").toLowerCase());
}