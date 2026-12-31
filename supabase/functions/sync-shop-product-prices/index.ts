import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { refreshNbpFxInSettings } from "../_shared/nbpFxRates.ts";
import { syncShopProductPriceById } from "../_shared/shopProductPriceSync.ts";
import { dispatchShopAlertEmails } from "../_shared/shopAlertEmails.ts";
import { normalizePortal, type MarketplacePortal } from "../_shared/marketplaceProductImport.ts";

const methods = "POST, OPTIONS";
const MAX_PER_RUN = 12;

Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") {
      return new Response(null, { headers: buildCorsHeaders(req, methods) });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      return new Response(JSON.stringify({ error: "Brak SUPABASE_URL / SERVICE_ROLE w edge" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const service = createClient(supabaseUrl, serviceKey);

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
      try {
        await refreshNbpFxInSettings(service);
      } catch {
        /* NBP opcjonalne */
      }
    }

    const { data: products, error: listErr } = await service
      .from("shop_products")
      .select("id, product_type, status, auto_points_price, source_url, aliexpress_url")
      .eq("status", "active")
      .in("product_type", ["aliexpress", "temu", "allegro", "custom"])
      .eq("auto_points_price", true)
      .order("updated_date", { ascending: true, nullsFirst: true })
      .limit(MAX_PER_RUN);

    if (listErr) {
      return new Response(JSON.stringify({ error: listErr.message, hint: "Migracje sklepu zastosowane?" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const results: { id: string; ok: boolean; error?: string }[] = [];
    for (const p of products || []) {
      const portal = normalizePortal(p.product_type) as MarketplacePortal | null;
      if (!portal) continue;
      const ref = (p.source_url || p.aliexpress_url || "").trim();
      if (!ref) continue;
      try {
        await syncShopProductPriceById(service, p.id);
        results.push({ id: p.id, ok: true });
      } catch (e) {
        results.push({
          id: p.id,
          ok: false,
          error: e instanceof Error ? e.message : "fail",
        });
      }
      await new Promise((r) => setTimeout(r, 350));
    }

    let alertEmails = { sent: 0, failed: 0, skipped: 0 };
    try {
      alertEmails = await dispatchShopAlertEmails(service, 30);
    } catch (e) {
      console.warn("dispatchShopAlertEmails", e);
    }

    return new Response(JSON.stringify({
      ok: true,
      synced: results.length,
      max_per_run: MAX_PER_RUN,
      alert_emails: alertEmails,
      results,
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("sync-shop-product-prices", e);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});