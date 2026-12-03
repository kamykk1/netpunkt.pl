import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { authorizePrivilegedSync } from "../_shared/syncAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const SP_API_BASE = "https://api.systempartnerski.pl";

const PRODUCT_CATEGORIES = [
  { key: "kredyt_gotowkowy", settingKey: "sp_api_key_kredyt_gotowkowy" },
  { key: "kredyt_konsolidacyjny", settingKey: "sp_api_key_kredyt_konsolidacyjny" },
  { key: "konto_osobiste", settingKey: "sp_api_key_konto_osobiste" },
  { key: "konto_firmowe", settingKey: "sp_api_key_konto_firmowe" },
  { key: "konto_oszczednosciowe", settingKey: "sp_api_key_konto_oszczednosciowe" },
  { key: "lokata", settingKey: "sp_api_key_lokata" },
  { key: "kredyt_hipoteczny", settingKey: "sp_api_key_kredyt_hipoteczny" },
];

// Fetch products for a single category
async function fetchCategory(apiKey: string, publisherDomain: string) {
  const res = await fetch(`${SP_API_BASE}/publishers/financial-products-api/getdata`, {
    method: "GET",
    headers: {
      "Accept": "application/json",
      "X-Auth-Token": apiKey,
      "Plugin-Domain": publisherDomain,
    },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : (data.products ? data.products : []);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authz = await authorizePrivilegedSync(req);
    if (!authz.authorized) {
      return new Response(JSON.stringify({ error: authz.error }), {
        status: authz.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Fetch all sp_* settings
    const { data: settings } = await supabase
      .from("site_settings")
      .select("setting_key, setting_value")
      .like("setting_key", "sp_%");

    const getSetting = (key: string, def = "") =>
      settings?.find(s => s.setting_key === key)?.setting_value || def;

    const publisherDomain = getSetting("sp_publisher_domain", "https://loginwydawcy.produktyfinansowe.pl");
    const autoSync = getSetting("sp_auto_sync_enabled", "true") !== "false";

    if (!autoSync) {
      return new Response(JSON.stringify({ ok: true, message: "Auto-sync disabled" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch all 7 categories in parallel
    const results = await Promise.allSettled(
      PRODUCT_CATEGORIES.map(async (cat) => {
        const apiKey = getSetting(cat.settingKey);
        if (!apiKey) return { key: cat.key, count: 0 };
        const products = await fetchCategory(apiKey, publisherDomain);
        return { key: cat.key, count: products.length };
      })
    );

    const summary = results.map((r, i) => ({
      category: PRODUCT_CATEGORIES[i].key,
      status: r.status === "fulfilled" ? "ok" : "error",
      count: r.status === "fulfilled" ? r.value.count : 0,
    }));

    const totalProducts = summary.reduce((s, c) => s + c.count, 0);
    const okCount = summary.filter(s => s.status === "ok").length;

    // Update last sync timestamp
    await supabase
      .from("site_settings")
      .update({ setting_value: new Date().toISOString(), updated_date: new Date().toISOString() })
      .eq("setting_key", "sp_last_sync_at");

    return new Response(JSON.stringify({
      ok: true,
      synced_at: new Date().toISOString(),
      categories: summary,
      total_products: totalProducts,
      categories_ok: okCount,
      categories_total: PRODUCT_CATEGORIES.length,
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("sync-sp-products error:", err);
    return new Response(JSON.stringify({ error: "Sync failed" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
