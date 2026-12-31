import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import {
  fetchAndParseMarketplaceProduct,
  normalizePortal,
  type ImportedProductDraft,
  type MarketplacePortal,
} from "./marketplaceProductImport.ts";
import { mirrorShopProductImages, isHostedShopImageUrl } from "./shopProductImageMirror.ts";
import { translateToPolishIfNeeded } from "./translateToPolish.ts";
import { resolveLlmConfig, type LlmConfig } from "./llm.ts";
import { extractPolishImageCaptions, fetchImageBytes } from "./marketplaceImageVision.ts";
import { computeMarketplacePointsPrice, loadMarketplacePricingSettings } from "./marketplaceShopPricing.ts";
import { checkPriceJumpAlert, recordShopPriceHistory } from "./shopPriceHistory.ts";

export type GalleryImageMeta = {
  url: string;
  caption_pl: string;
  texts_pl: string[];
};

export type ShopMediaSyncOptions = {
  mirrorImages: boolean;
  autoTranslate: boolean;
  imageAiCaptions: boolean;
  maxVisionImages: number;
};

const DEFAULT_SYNC_OPTIONS: ShopMediaSyncOptions = {
  mirrorImages: true,
  autoTranslate: true,
  imageAiCaptions: true,
  maxVisionImages: 4,
};

export async function loadShopMediaSyncOptions(service: SupabaseClient): Promise<ShopMediaSyncOptions> {
  const { data } = await service
    .from("site_settings")
    .select("setting_key, setting_value")
    .in("setting_key", ["shop_marketplace_auto_translate", "shop_marketplace_image_ai_captions"]);

  const map = Object.fromEntries((data || []).map((r) => [r.setting_key, r.setting_value]));
  return {
    ...DEFAULT_SYNC_OPTIONS,
    autoTranslate: map.shop_marketplace_auto_translate !== "false",
    imageAiCaptions: map.shop_marketplace_image_ai_captions !== "false",
  };
}

function needsImageMirror(urls: string[]): boolean {
  return urls.some((u) => u?.startsWith("http") && !isHostedShopImageUrl(u));
}

async function buildGalleryImageMeta(
  llm: LlmConfig | null,
  gallery: string[],
  enabled: boolean,
  maxImages: number,
): Promise<GalleryImageMeta[]> {
  const meta: GalleryImageMeta[] = gallery.map((url) => ({
    url,
    caption_pl: "",
    texts_pl: [],
  }));

  if (!enabled || !llm || llm.provider !== "gemini") return meta;

  const limit = Math.min(maxImages, gallery.length);
  for (let i = 0; i < limit; i++) {
    const url = gallery[i];
    if (!url?.startsWith("http")) continue;
    const img = await fetchImageBytes(url);
    if (!img) continue;
    try {
      const cap = await extractPolishImageCaptions(llm, img.bytes, img.mime);
      meta[i] = { url, caption_pl: cap.caption_pl, texts_pl: cap.texts_pl };
    } catch {
      /* pomijamy pojedyncze zdjęcie */
    }
  }
  return meta;
}

export async function enrichMarketplaceProductMedia(
  service: SupabaseClient,
  draft: ImportedProductDraft,
  portal: MarketplacePortal,
  opts: Partial<ShopMediaSyncOptions> = {},
): Promise<{
  name: string;
  description: string;
  image_url: string | null;
  gallery_images: string[];
  gallery_image_meta: GalleryImageMeta[];
  warnings: string[];
}> {
  const options = { ...DEFAULT_SYNC_OPTIONS, ...opts };
  const warnings = [...draft.warnings];
  let name = draft.name;
  let description = draft.description;
  let gallery_images = [...draft.gallery_images];
  let image_url = draft.image_url;

  if (options.autoTranslate) {
    const namePl = await translateToPolishIfNeeded(name, true);
    const descPl = await translateToPolishIfNeeded(description, true);
    if (namePl && namePl !== name) {
      warnings.push("Tytuł przetłumaczono na polski.");
      name = namePl;
    }
    if (descPl && descPl !== description) {
      description = descPl;
    }
  }

  if (options.mirrorImages && gallery_images.length > 0) {
    const importKey = crypto.randomUUID().slice(0, 12);
    gallery_images = await mirrorShopProductImages(service, gallery_images, importKey);
    image_url = gallery_images[0] ?? image_url;
    if (gallery_images.some((u, i) => u !== draft.gallery_images[i])) {
      warnings.push("Zdjęcia zapisano w storage netpunkt (shop-products).");
    }
  }

  let llm: LlmConfig | null = null;
  if (options.imageAiCaptions) {
    try {
      llm = await resolveLlmConfig(service);
    } catch {
      warnings.push("Brak klucza AI — pominięto polskie podpisy napisów na zdjęciach.");
    }
  }

  const gallery_image_meta = await buildGalleryImageMeta(
    llm,
    gallery_images,
    options.imageAiCaptions,
    options.maxVisionImages,
  );

  if (gallery_image_meta.some((m) => m.caption_pl || m.texts_pl.length)) {
    warnings.push("Dodano polskie tłumaczenia napisów widocznych na zdjęciach.");
  }

  return { name, description, image_url, gallery_images, gallery_image_meta, warnings };
}

export async function syncShopProductMediaById(
  service: SupabaseClient,
  productId: string,
  opts: Partial<ShopMediaSyncOptions> = {},
): Promise<Record<string, unknown>> {
  const { data: row, error } = await service
    .from("shop_products")
    .select("*")
    .eq("id", productId)
    .maybeSingle();

  if (error || !row) throw new Error("Nie znaleziono produktu.");

  const portal = normalizePortal(row.product_type) as MarketplacePortal | null;
  if (!portal) throw new Error("Synchronizacja mediów dotyczy tylko produktów portali.");

  const ref = (row.source_url || row.aliexpress_url || row.external_item_id || "").trim();
  if (!ref) throw new Error("Brak source_url — ustaw link źródłowy w adminie.");

  const mergedOpts = { ...(await loadShopMediaSyncOptions(service)), ...opts };
  const draft = await fetchAndParseMarketplaceProduct(portal, ref);
  const enriched = await enrichMarketplaceProductMedia(service, draft, portal, {
    ...mergedOpts,
    mirrorImages: mergedOpts.mirrorImages || needsImageMirror(
      Array.isArray(row.gallery_images) ? row.gallery_images as string[] : [],
    ),
  });

  const now = new Date().toISOString();
  const import_metadata = {
    ...(typeof row.import_metadata === "object" && row.import_metadata ? row.import_metadata : {}),
    name_source: draft.name,
    description_source: draft.description?.slice(0, 500) || null,
    last_media_sync_at: now,
  };

  const sourcePrice = draft.source_price_text ?? row.source_price_text;
  const patch: Record<string, unknown> = {
    name: enriched.name,
    description: enriched.description,
    image_url: enriched.image_url,
    gallery_images: enriched.gallery_images,
    gallery_image_meta: enriched.gallery_image_meta,
    images_synced_at: now,
    source_price_text: sourcePrice,
    import_metadata,
    updated_at: now,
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

  const { data: updated, error: upErr } = await service
    .from("shop_products")
    .update(patch)
    .eq("id", productId)
    .select()
    .single();

  if (upErr) throw new Error(upErr.message);

  if (updated && patch.points_price != null) {
    await recordShopPriceHistory(
      service,
      productId,
      sourcePrice ? String(sourcePrice) : null,
      Number(patch.points_price),
      plnEst,
    );
  }

  return { product: updated, warnings: enriched.warnings };
}

/** Cron cen: tylko cena źródłowa + netPunkty, bez tłumaczeń ani galerii. */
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
    updated_at: now,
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

  const { data: updated, error: upErr } = await service
    .from("shop_products")
    .update(patch)
    .eq("id", productId)
    .select()
    .single();

  if (upErr) throw new Error(upErr.message);

  if (updated && patch.points_price != null) {
    try {
      await recordShopPriceHistory(
        service,
        productId,
        sourcePrice ? String(sourcePrice) : null,
        Number(patch.points_price),
        plnEst,
      );
    } catch {
      /* brak tabeli historii po migracji — nie przerywaj crona */
    }
  }

  return { product: updated, warnings: draft.warnings };
}