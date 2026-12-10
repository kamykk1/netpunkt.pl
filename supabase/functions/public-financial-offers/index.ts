import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { apiKeyFingerprint, clientIp } from "../_shared/rateLimit.ts";
import { distributedRateLimit } from "../_shared/distributedRateLimit.ts";
import { requireAnonApiKey } from "../_shared/requireAnonApiKey.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { fetchComperiaLeadCategories } from "../_shared/comperialeadOffers.ts";
import { fetchFinancialCatalogFallback } from "../_shared/financialCatalogFallback.ts";
import { sanitizeExternalUrl } from "../_shared/safeUrl.ts";

// Public (no-login) products feed for the Financial Center page.
// Wymaga apikey projektu; klucze partnerów nie trafiają do odpowiedzi.

const SP_API_BASE = "https://api.systempartnerski.pl";
const DEFAULT_PUBLISHER_DOMAIN = "https://kamykk1.produktyfinansowe.pl";
const TD_CLICK_BASE = "https://clk.tradedoubler.com/click";

let offersCacheAt = 0;
let offersCacheBody: string | null = null;
const OFFERS_CACHE_MS = 45_000;

function cleanHtml(text: any): string | null {
  if (text == null) return null;
  let s = String(text);
  s = s.replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<ul>\s*<\/ul>/gi, "");
  s = s.replace(/<li>\s*<\/li>/gi, "");
  s = s.replace(/<li>(\s*)<ul>/gi, "<li>").replace(/<\/ul>(\s*)<\/li>/gi, "</li>");
  s = s.replace(/<sup[^>]*>(.*?)<\/sup>/gi, (_, t) => `^(${t})`);
  s = s.replace(/<li[^>]*>/gi, "\n• ");
  s = s.replace(/<[^>]+>/g, "");
  s = s.replace(/&nbsp;/g, " ")
       .replace(/&amp;/g, "&")
       .replace(/&lt;/g, "<")
       .replace(/&gt;/g, ">")
       .replace(/&quot;/g, '"')
       .replace(/&#39;/g, "'");
  s = s.split("\n").map(line => line.replace(/\s{2,}/g, " ").trim()).join("\n");
  s = s.replace(/\n{3,}/g, "\n\n").trim();
  return s || null;
}

function buildLeadUrl(p: any, publisherDomain: string): string | null {
  if (!p.lead_url) return null;
  let leadPath = String(p.lead_url);
  let domain = publisherDomain || DEFAULT_PUBLISHER_DOMAIN;
  if (!domain.startsWith("http://") && !domain.startsWith("https://")) {
    domain = `https://${domain}`;
  }
  domain = domain.replace(/\/$/, "");
  if (leadPath.startsWith("http://") || leadPath.startsWith("https://")) {
    return sanitizeExternalUrl(leadPath);
  }
  if (!leadPath.startsWith("/")) leadPath = "/" + leadPath;
  return sanitizeExternalUrl(`${domain}${leadPath}`);
}

const PRODUCT_CATEGORIES = [
  { key: "kredyt_gotowkowy", label: "Kredyty gotówkowe", icon: "Landmark", settingKey: "sp_api_key_kredyt_gotowkowy" },
  { key: "kredyt_konsolidacyjny", label: "Kredyty konsolidacyjne", icon: "Landmark", settingKey: "sp_api_key_kredyt_konsolidacyjny" },
  { key: "konto_osobiste", label: "Konta osobiste", icon: "PiggyBank", settingKey: "sp_api_key_konto_osobiste" },
  { key: "konto_firmowe", label: "Konta firmowe", icon: "PiggyBank", settingKey: "sp_api_key_konto_firmowe" },
  { key: "konto_oszczednosciowe", label: "Konta oszczędnościowe", icon: "TrendingUp", settingKey: "sp_api_key_konto_oszczednosciowe" },
  { key: "lokata", label: "Lokaty", icon: "TrendingUp", settingKey: "sp_api_key_lokata" },
  { key: "kredyt_hipoteczny", label: "Kredyty hipoteczne", icon: "Home", settingKey: "sp_api_key_kredyt_hipoteczny" },
];

const TD_CATEGORY_MAP: Record<string, { settingKey: string; label: string; icon: string }> = {
  loan: { settingKey: "td_program_loan", label: "Kredyty gotówkowe", icon: "Landmark" },
  account: { settingKey: "td_program_account", label: "Konta osobiste", icon: "PiggyBank" },
  insurance: { settingKey: "td_program_insurance", label: "Ubezpieczenia", icon: "Shield" },
  mortgage: { settingKey: "td_program_mortgage", label: "Kredyty hipoteczne", icon: "Home" },
  investment: { settingKey: "td_program_investment", label: "Lokaty i inwestycje", icon: "TrendingUp" },
};

async function fetchCategoryProducts(apiKey: string, publisherDomain: string, categoryKey: string) {
  const url = `${SP_API_BASE}/publishers/financial-products-api/getdata`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      "Accept": "application/json",
      "X-Auth-Token": apiKey,
      "Plugin-Domain": publisherDomain,
    },
  });
  if (!res.ok) {
    console.error(`SP guest API ${categoryKey}: HTTP ${res.status}`);
    return [];
  }
  const data = await res.json();
  const products = Array.isArray(data) ? data : (data.products ? data.products : []);
  return products.map((p: any) => ({
    product_id: p.product_id,
    product_name: p.product_name,
    bank_name: p.bank_name,
    logo_url: p.logo_url_format || p.logo_url,
    lead_url: buildLeadUrl(p, publisherDomain),
    product_type: categoryKey,
    aprc: p.aprc,
    amount_min: p.amount_min,
    amount_max: p.amount_max,
    period_min: p.period_min,
    period_max: p.period_max,
    interest_rate: p.interest_rate,
    bonus: p.bonus,
    bonus_opis: cleanHtml(p.bonus_opis),
    management_fee_min: p.management_fee_min,
    management_fee_max: p.management_fee_max,
    representative_example: cleanHtml(p.representative_example),
    description: cleanHtml(p.description),
    label: p.label,
    is_promoted: p.is_promoted,
  }));
}

function sortProducts(products: any[]) {
  if (products.length <= 1) return products;
  return [...products].sort((a, b) => {
    if (a.is_promoted && !b.is_promoted) return -1;
    if (!a.is_promoted && b.is_promoted) return 1;
    const aAprc = parseFloat(String(a.aprc ?? "999"));
    const bAprc = parseFloat(String(b.aprc ?? "999"));
    if (aAprc !== bAprc) return aAprc - bAprc;
    const aRate = parseFloat(String(a.interest_rate ?? "999"));
    const bRate = parseFloat(String(b.interest_rate ?? "999"));
    return aRate - bRate;
  });
}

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

    const publisherDomain = getSetting("sp_publisher_domain", DEFAULT_PUBLISHER_DOMAIN);
    const spEnabled = getSetting("sp_enabled", "true") !== "false";
    const tdEnabled = getSetting("td_enabled", "true") !== "false";
    const tdSiteId = getSetting("td_site_id");

    const categories: any[] = [];

    const spMasterToken = getSetting("sp_api_token").trim();

    if (spEnabled) {
      const fetchResults = await Promise.allSettled(
        PRODUCT_CATEGORIES.map(async (cat) => {
          const apiKey = getSetting(cat.settingKey).trim() || spMasterToken;
          if (!apiKey) return [];
          return fetchCategoryProducts(apiKey, publisherDomain, cat.key);
        })
      );
      for (let i = 0; i < fetchResults.length; i++) {
        const result = fetchResults[i];
        const cat = PRODUCT_CATEGORIES[i];
        if (result.status === "fulfilled" && result.value.length > 0) {
          categories.push({
            key: cat.key,
            label: cat.label,
            icon: cat.icon,
            products: sortProducts(result.value),
          });
        }
      }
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

    const spKeysConfigured = PRODUCT_CATEGORIES.filter((c) => !!getSetting(c.settingKey)).length;
    let usedCatalogFallback = false;
    if (categories.length === 0) {
      const catalog = await fetchFinancialCatalogFallback(serviceClient);
      if (catalog.length) {
        categories.push(...catalog);
        usedCatalogFallback = true;
      }
    }

    if (usedCatalogFallback) {
      console.info("public-financial-offers: użyto katalogu DB, kategorii:", categories.length);
    } else if (categories.length === 0) {
      console.warn(
        "public-financial-offers: pusta odpowiedź (SP klucze skonfigurowane:",
        spKeysConfigured,
        "/",
        PRODUCT_CATEGORIES.length,
        ")",
      );
    }

    const spProductCount = categories
      .filter((c) => c.partner !== "tradedoubler" && !String(c.key || "").startsWith("cl_"))
      .reduce((n, c) => n + (c.products?.length || 0), 0);

    const payload = JSON.stringify({
      categories,
      meta: {
        sp_enabled: spEnabled,
        sp_keys_configured: spKeysConfigured,
        sp_master_token_set: spMasterToken.length > 0,
        sp_products: spProductCount,
        publisher_domain: publisherDomain,
        used_catalog_fallback: usedCatalogFallback,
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
