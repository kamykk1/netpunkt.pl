/**
 * Cron cen sklepu — bez importu shopProductMediaSync (vision/tłumaczenia/galeria).
 */
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import {
  fetchAndParseMarketplaceProduct,
  normalizePortal,
  type MarketplacePortal,
} from "./marketplaceProductImport.ts";
import { computeMarketplacePointsPrice, loadMarketplacePricingSettings } from "./marketplaceShopPricing.ts";
import { checkPriceJumpAlert, recordShopPriceHistory } from "./shopPriceHistory.ts";
import { notifyWishlistPriceDrop } from "./shopAlertEmails.ts";

export async function syncShopProductPriceById(
  service: SupabaseClient,
  productId: string,
): Promise<Record<string, unknown>> {
  const { data: row, error } = await service
    .from("shop_products")
    .select("id, name, product_type, source_url, aliexpress_url, external_item_id, source_price_text, auto_points_price, points_price, import_metadata")
    .eq("id", productId)
    .maybeSingle();

  if (error || !row) throw new Error("Nie znaleziono produktu.");

  const portal = normalizePortal(row.product_type) as MarketplacePortal | null;
  if (!portal) throw new Error("Synchronizacja cen dotyczy tylko produktów portali.");

  const ref = (row.source_url || row.aliexpress_url || row.external_item_id || "").trim();
  if (!ref) throw new Error("Brak source_url — ustaw link źródłowy w adminie.");

  const draft = await fetchAndParseMarketplaceProduct(portal, ref);
  const sourcePrice = draft.source_price_text ?? row.source_price_text;
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    source_price_text: sourcePrice,
    updated_date: now,
    import_metadata: {
      ...(typeof row.import_metadata === "object" && row.import_metadata ? row.import_metadata : {}),
      last_price_sync_at: now,
      source_price_fetched: draft.source_price_text ?? null,
    },
  };

  let plnEst: number | null = null;
  if (row.auto_points_price !== false && sourcePrice) {
    const pricing = await loadMarketplacePricingSettings(service);
    const computed = computeMarketplacePointsPrice(String(sourcePrice), pricing);
    if (computed) {
      patch.points_price = computed.points;
      plnEst = computed.plnWithFee;
    }
  }

  const { data: settingsJump } = await service.from("site_settings").select("setting_value")
    .eq("setting_key", "shop_price_jump_alert_percent").maybeSingle();
  const jumpPct = parseFloat(settingsJump?.setting_value ?? "20") || 20;
  await checkPriceJumpAlert(
    service,
    productId,
    String(row.name || ""),
    row.source_price_text ? String(row.source_price_text) : null,
    sourcePrice ? String(sourcePrice) : null,
    jumpPct,
  );

  const prevPoints = Number(row.points_price) || 0;

  const { data: updated, error: upErr } = await service
    .from("shop_products")
    .update(patch)
    .eq("id", productId)
    .select()
    .single();

  if (upErr) throw new Error(upErr.message);

  if (patch.points_price != null && updated) {
    const newPts = Number(patch.points_price);
    try {
      await notifyWishlistPriceDrop(
        service,
        productId,
        String(row.name || ""),
        prevPoints,
        newPts,
      );
    } catch (e) {
      console.warn("wishlist price drop notify", e);
    }
  }

  if (updated && patch.points_price != null) {
    const { error: histErr } = await service.from("shop_product_price_history").insert({
      product_id: productId,
      source_price_text: sourcePrice ? String(sourcePrice) : null,
      points_price: Number(patch.points_price),
      pln_estimate: plnEst,
    });
    if (histErr) {
      console.warn("shop_product_price_history", histErr.message);
    }
  }

  return { product: updated, warnings: draft.warnings };
}