import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { authorizePrivilegedSync } from "../_shared/syncAuth.ts";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import {
  DEFAULT_SP_PUBLISHER_DOMAIN,
  fetchAllSpProductCategories,
} from "../_shared/systemPartnerskiOffers.ts";

const methods = "GET, POST, OPTIONS";
const corsJson = (req: Request, body: unknown, status = 200) => jsonCors(req, body, status, methods);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }

  try {
    const authz = await authorizePrivilegedSync(req);
    if (!authz.authorized) {
      const originFail = requireAllowedOrigin(req, methods);
      if (originFail) return originFail;
      return corsJson(req, { error: authz.error }, authz.status);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: settings } = await supabase
      .from("site_settings")
      .select("setting_key, setting_value")
      .like("setting_key", "sp_%");

    const getSetting = (key: string, def = "") =>
      settings?.find(s => s.setting_key === key)?.setting_value || def;

    const publisherDomain = getSetting("sp_publisher_domain", DEFAULT_SP_PUBLISHER_DOMAIN);
    const autoSync = getSetting("sp_auto_sync_enabled", "true") !== "false";
    const spMasterToken = getSetting("sp_api_token");

    if (!autoSync) {
      return corsJson(req, { ok: true, message: "Auto-sync disabled" }, 200);
    }

    const { categoryResults, meta } = await fetchAllSpProductCategories({
      getSetting,
      publisherDomain,
      masterToken: spMasterToken,
      useCache: false,
      extendedMap: false,
    });

    const summary = meta.sp_category_status.map((s) => ({
      category: s.key,
      label: s.label,
      status: s.error && !s.skipped_no_key ? (s.error === "Pusta odpowiedź API" ? "empty" : "error") : "ok",
      count: s.products,
      error: s.error,
      http_status: s.http_status,
    }));

    const totalProducts = categoryResults.reduce((n, c) => n + c.products.length, 0);
    const okCount = summary.filter((s) => s.count > 0).length;

    await supabase
      .from("site_settings")
      .update({ setting_value: new Date().toISOString(), updated_date: new Date().toISOString() })
      .eq("setting_key", "sp_last_sync_at");

    return corsJson(req, {
      ok: true,
      synced_at: new Date().toISOString(),
      categories: summary,
      total_products: totalProducts,
      categories_ok: okCount,
      categories_total: meta.sp_categories_requested,
      diagnostics: meta,
    }, 200);
  } catch (err) {
    console.error("sync-sp-products error:", err);
    return corsJson(req, { error: "Sync failed" }, 500);
  }
});