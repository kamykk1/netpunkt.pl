import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { apiKeyFingerprint, clientIp } from "../_shared/rateLimit.ts";
import { distributedRateLimit } from "../_shared/distributedRateLimit.ts";
import { requireAnonApiKey } from "../_shared/requireAnonApiKey.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { fetchComperiaLeadCategories } from "../_shared/comperialeadOffers.ts";
import { fetchFinancialCatalogFallback } from "../_shared/financialCatalogFallback.ts";
import {
  DEFAULT_SP_PUBLISHER_DOMAIN,
  fetchAllSpProductCategories,
} from "../_shared/systemPartnerskiOffers.ts";

const TD_CLICK_BASE = "https://clk.tradedoubler.com/click";

let offersCacheAt = 0;
let offersCacheBody: string | null = null;
const OFFERS_CACHE_MS = 45_000;

const TD_CATEGORY_MAP: Record<string, { settingKey: string; label: string; icon: string }> = {
  loan: { settingKey: "td_program_loan", label: "Kredyty gotówkowe", icon: "Landmark" },
  account: { settingKey: "td_program_account", label: "Konta osobiste", icon: "PiggyBank" },
  insurance: { settingKey: "td_program_insurance", label: "Ubezpieczenia", icon: "Shield" },
  mortgage: { settingKey: "td_program_mortgage", label: "Kredyty hipoteczne", icon: "Home" },
  investment: { settingKey: "td_program_investment", label: "Lokaty i inwestycje", icon: "TrendingUp" },
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req) });
  }
  if (req.method !== "GET") {
    return jsonCors(req, { error: "Method not allowed" }, 405);
  }

  const originFail = requireAllowedOrigin(req, "GET, OPTIONS");
  if (originFail) {
    return new Response(originFail.body, {
      status: originFail.status,
      headers: { ...buildCorsHeaders(req), "Content-Type": "application/json" },
    });
  }

  const authFail = requireAnonApiKey(req);
  if (authFail) {
    return new Response(authFail.body, {
      status: authFail.status,
      headers: { ...buildCorsHeaders(req), "Content-Type": "application/json" },
    });
  }

  const rlIp = await distributedRateLimit(`public-financial:ip:${clientIp(req)}`, 6, 60_000);
  if (!rlIp.allowed) {
    return jsonCors(req, { error: "Too many requests", retry_after: rlIp.retryAfterSec }, 429);
  }
  const rlKey = await distributedRateLimit(
    `public-financial:key:${apiKeyFingerprint(req)}`,
    15,
    60_000,
  );
  if (!rlKey.allowed) {
    return jsonCors(req, { error: "Too many requests", retry_after: rlKey.retryAfterSec }, 429);
  }

  const now = Date.now();
  if (offersCacheBody && now - offersCacheAt < OFFERS_CACHE_MS) {
    return new Response(offersCacheBody, {
      status: 200,
      headers: {
        ...buildCorsHeaders(req),
        "Content-Type": "application/json",
        "Cache-Control": "private, max-age=30",
      },
    });
  }

  try {
    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const keys = [
      "sp_publisher_domain", "sp_enabled", "sp_api_token",
      "sp_api_key_kredyt_gotowkowy", "sp_api_key_kredyt_konsolidacyjny",
      "sp_api_key_konto_osobiste", "sp_api_key_konto_firmowe",
      "sp_api_key_konto_oszczednosciowe", "sp_api_key_lokata", "sp_api_key_kredyt_hipoteczny",
      "td_enabled", "td_site_id",
      "td_program_loan", "td_program_account", "td_program_insurance",
      "td_program_mortgage", "td_program_investment",
      "cl_enabled", "cl_referral_param", "cl_data_source", "cl_api_base_url", "cl_publisher_domain",
      "cl_api_token",
      "cl_api_key_kredyt_gotowkowy", "cl_api_key_kredyt_konsolidacyjny",
      "cl_api_key_konto_osobiste", "cl_api_key_konto_firmowe",
      "cl_api_key_konto_oszczednosciowe", "cl_api_key_lokata", "cl_api_key_kredyt_hipoteczny",
      "cl_xml_feed_url",
    ];

    const { data: settings } = await serviceClient
      .from("site_settings")
      .select("setting_key, setting_value")
      .in("setting_key", keys);

    const getSetting = (key: string, def = "") =>
      settings?.find(s => s.setting_key === key)?.setting_value || def;

    const publisherDomain = getSetting("sp_publisher_domain", DEFAULT_SP_PUBLISHER_DOMAIN);
    const spEnabled = getSetting("sp_enabled", "true") !== "false";
    const tdEnabled = getSetting("td_enabled", "true") !== "false";
    const tdSiteId = getSetting("td_site_id");
    const spMasterToken = getSetting("sp_api_token");

    const categories: any[] = [];
    let spMeta: Record<string, unknown> = {};

    if (spEnabled) {
      const { categoryResults, meta } = await fetchAllSpProductCategories({
        getSetting,
        publisherDomain,
        masterToken: spMasterToken,
        useCache: true,
        extendedMap: false,
      });
      for (const { cat, products } of categoryResults) {
        categories.push({
          key: cat.key,
          label: cat.label,
          icon: cat.icon,
          products,
        });
      }
      spMeta = {
        ...meta,
        sp_keys_configured: meta.sp_keys_dedicated,
        sp_products: categoryResults.reduce((n, c) => n + c.products.length, 0),
      };
    }

    const { categories: clCats } = await fetchComperiaLeadCategories(getSetting);
    if (clCats.length) categories.push(...clCats);

    if (tdEnabled && tdSiteId) {
      for (const [catKey, meta] of Object.entries(TD_CATEGORY_MAP)) {
        const programId = getSetting(meta.settingKey);
        if (!programId) continue;
        categories.push({
          key: catKey,
          label: meta.label,
          icon: meta.icon,
          partner: "tradedoubler",
          products: [{
            product_id: `td_${catKey}`,
            product_name: meta.label,
            tracking_url: `${TD_CLICK_BASE}?p=${encodeURIComponent(programId)}&a=${encodeURIComponent(tdSiteId)}`,
            partner: "tradedoubler",
          }],
        });
      }
    }

    let usedCatalogFallback = false;
    if (categories.length === 0) {
      const catalog = await fetchFinancialCatalogFallback(serviceClient);
      if (catalog.length) {
        categories.push(...catalog);
        usedCatalogFallback = true;
      }
    }

    const payload = JSON.stringify({
      categories,
      meta: {
        sp_enabled: spEnabled,
        publisher_domain: publisherDomain,
        used_catalog_fallback: usedCatalogFallback,
        ...spMeta,
      },
    });
    offersCacheAt = now;
    offersCacheBody = payload;
    return new Response(payload, {
      status: 200,
      headers: {
        ...buildCorsHeaders(req),
        "Content-Type": "application/json",
        "Cache-Control": "private, max-age=30",
      },
    });
  } catch (err) {
    console.error("public-financial-offers error:", err);
    return jsonCors(req, { error: "Internal error", categories: [] }, 500);
  }
});