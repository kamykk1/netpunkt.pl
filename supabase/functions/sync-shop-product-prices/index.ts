import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { refreshNbpFxInSettings } from "../_shared/nbpFxRates.ts";
import { syncShopProductMediaById } from "../_shared/shopProductMediaSync.ts";
import { normalizePortal, type MarketplacePortal } from "../_shared/marketplaceProductImport.ts";

const methods = "POST, OPTIONS";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: buildCorsHeaders(req, methods) });
  }

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const secret = req.headers.get("x-shop-prices-secret") || "";
  const { data: secRow } = await service.from("site_settings").select("setting_value")
    .eq("setting_key", "shop_prices_cron_secret").maybeSingle();
  const expected = (secRow?.setting_value || Deno.env.get("SHOP_PRICES_CRON_SECRET") || "").trim();
  if (!expected || secret !== expected) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { data: useNbp } = await service.from("site_settings").select("setting_value")
    .eq("setting_key", "shop_use_nbp_fx").maybeSingle();
  if (useNbp?.setting_value !== "false") {
    await refreshNbpFxInSettings(service);
  }

  const { data: products } = await service
    .from("shop_products")
    .select("id, product_type, status, auto_points_price, source_url, aliexpress_url")
    .eq("status", "active")
    .in("product_type", ["aliexpress", "temu", "allegro", "custom"])
    .eq("auto_points_price", true)
    .limit(40);

  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const p of products || []) {
    const portal = normalizePortal(p.product_type) as MarketplacePortal | null;
    if (!portal) continue;
    const ref = (p.source_url || p.aliexpress_url || "").trim();
    if (!ref) continue;
    try {
      await syncShopProductMediaById(service, p.id, { mirrorImages: false, maxVisionImages: 0, imageAiCaptions: false });
      results.push({ id: p.id, ok: true });
    } catch (e) {
      results.push({ id: p.id, ok: false, error: e instanceof Error ? e.message : "fail" });
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  return new Response(JSON.stringify({ ok: true, synced: results.length, results }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});