import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

const methods = "GET, POST, OPTIONS";

const SP_API_BASE = "https://api.systempartnerski.pl";
const SP_ALLOWED_HOSTS = ["api.systempartnerski.pl", "kamykk1.produktyfinansowe.pl"];
const DEFAULT_PUBLISHER_DOMAIN = "https://kamykk1.produktyfinansowe.pl";

// Strip HTML tags and decode entities from API text fields (representative_example, description, etc.)
function cleanHtml(text: any): string | null {
  if (text == null) return null;
  let s = String(text);
  // Remove HTML comments
  s = s.replace(/<!--[\s\S]*?-->/g, "");
  // Remove malformed/empty list tags like <li><ul></li></ul>, <ul></ul>, <li></li>
  s = s.replace(/<ul>\s*<\/ul>/gi, "");
  s = s.replace(/<li>\s*<\/li>/gi, "");
  s = s.replace(/<li>(\s*)<ul>/gi, '<li>').replace(/<\/ul>(\s*)<\/li>/gi, '</li>');
  // Convert <sup>...</sup> to ^(text) for footnote-style annotations
  s = s.replace(/<sup[^>]*>(.*?)<\/sup>/gi, (_, t) => `^(${t})`);
  // Convert <li> items to bullet lines
  s = s.replace(/<li[^>]*>/gi, '\n• ');
  // Remove all remaining HTML tags
  s = s.replace(/<[^>]+>/g, "");
  // Decode common HTML entities
  s = s.replace(/&nbsp;/g, " ")
       .replace(/&amp;/g, "&")
       .replace(/&lt;/g, "<")
       .replace(/&gt;/g, ">")
       .replace(/&quot;/g, '"')
       .replace(/&#39;/g, "'")
       .replace(/&nbsp;/g, " ");
  // Collapse multiple spaces and trim each line
  s = s.split('\n').map(line => line.replace(/\s{2,}/g, ' ').trim()).join('\n');
  // Collapse 3+ newlines into 2
  s = s.replace(/\n{3,}/g, '\n\n').trim();
  return s || null;
}

// Build a proper lead URL with subid tracking parameter
function buildLeadUrl(p: any, publisherDomain: string, subid: string): string | null {
  // The API returns lead_url as a relative path like /redirect/product/123
  // We prepend the publisher domain and append subid for commission tracking
  if (!p.lead_url) return null;

  let leadPath = String(p.lead_url);
  let domain = publisherDomain || DEFAULT_PUBLISHER_DOMAIN;

  // Ensure domain has protocol
  if (!domain.startsWith('http://') && !domain.startsWith('https://')) {
    domain = `https://${domain}`;
  }
  domain = domain.replace(/\/$/, '');

  // If lead_url is already a full URL, use it directly
  if (leadPath.startsWith('http://') || leadPath.startsWith('https://')) {
    const sep = leadPath.includes('?') ? '&' : '?';
    return `${leadPath}${sep}subid=${encodeURIComponent(subid)}`;
  }

  // Ensure path starts with /
  if (!leadPath.startsWith('/')) leadPath = '/' + leadPath;

  const sep = leadPath.includes('?') ? '&' : '?';
  return `${domain}${leadPath}${sep}subid=${encodeURIComponent(subid)}`;
}

// Each category has its own API key and endpoint
const PRODUCT_CATEGORIES = [
  { key: "kredyt_gotowkowy", label: "Kredyty gotówkowe", action: "loan", icon: "Landmark", settingKey: "sp_api_key_kredyt_gotowkowy" },
  { key: "kredyt_konsolidacyjny", label: "Kredyty konsolidacyjne", action: "loan", icon: "Landmark", settingKey: "sp_api_key_kredyt_konsolidacyjny" },
  { key: "konto_osobiste", label: "Konta osobiste", action: "account", icon: "PiggyBank", settingKey: "sp_api_key_konto_osobiste" },
  { key: "konto_firmowe", label: "Konta firmowe", action: "account", icon: "PiggyBank", settingKey: "sp_api_key_konto_firmowe" },
  { key: "konto_oszczednosciowe", label: "Konta oszczędnościowe", action: "investment", icon: "TrendingUp", settingKey: "sp_api_key_konto_oszczednosciowe" },
  { key: "lokata", label: "Lokaty", action: "investment", icon: "TrendingUp", settingKey: "sp_api_key_lokata" },
  { key: "kredyt_hipoteczny", label: "Kredyty hipoteczne", action: "mortgage", icon: "Home", settingKey: "sp_api_key_kredyt_hipoteczny" },
];

// Fetch products for a single category using its dedicated API key
async function fetchCategoryProducts(apiKey: string, publisherDomain: string, categoryKey: string, subid: string) {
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
    console.error(`SP API ${categoryKey}: HTTP ${res.status}`);
    return [];
  }

  const data = await res.json();
  const products = Array.isArray(data) ? data : (data.products ? data.products : []);

  return products.map((p: any) => {
    const leadUrl = buildLeadUrl(p, publisherDomain, subid);
    return {
      product_id: p.product_id,
      product_name: p.product_name,
      bank_name: p.bank_name,
      logo_url: p.logo_url_format || p.logo_url,
      lead_url: leadUrl,
      product_type: categoryKey,
      aprc: p.aprc,
      total_amount: p.total_amount,
      first_installment: p.first_installment,
      amount_min: p.amount_min,
      amount_max: p.amount_max,
      period_min: p.period_min,
      period_max: p.period_max,
      interest_rate: p.interest_rate,
      nominal_interest_rate: p.nominal_interest_rate,
      bonus: p.bonus,
      bonus_opis: cleanHtml(p.bonus_opis),
      management_fee_min: p.management_fee_min,
      management_fee_max: p.management_fee_max,
      representative_example: cleanHtml(p.representative_example),
      description: cleanHtml(p.description),
      features: cleanHtml(p.features),
      period: p.period,
      amount: p.amount,
      interest: p.interest,
      final_amount: p.final_amount,
      label: p.label,
      short_label: p.short_label,
      commission: p.commission,
      commission_percent: p.commission_percent,
      opening_fee: p.opening_fee,
      opening_fee_percent: p.opening_fee_percent,
      early_repayment_fee: p.early_repayment_fee,
      insurance_required: p.insurance_required,
      insurance_cost: p.insurance_cost,
      cross_sell_required: p.cross_sell_required,
      cross_sell_description: cleanHtml(p.cross_sell_description),
      required_documents: p.required_documents,
      required_income: p.required_income,
      min_age: p.min_age,
      max_age: p.max_age,
      free_period: p.free_period,
      free_period_description: cleanHtml(p.free_period_description),
      card_fee: p.card_fee,
      card_fee_description: cleanHtml(p.card_fee_description),
      withdrawal_fee: p.withdrawal_fee,
      transfer_fee: p.transfer_fee,
      mobile_banking: p.mobile_banking,
      blip: p.blip,
      additional_features: cleanHtml(p.additional_features),
      rating: p.rating,
      rating_count: p.rating_count,
      position: p.position,
      is_promoted: p.is_promoted,
      is_best_offer: p.is_best_offer,
    };
  });
}

// Sort: promoted first, then by APRC (lower = better), then interest_rate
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
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }

  const originFail = requireAllowedOrigin(req, methods);
  if (originFail) return originFail;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    const { data: profile } = await serviceClient
      .from("user_profiles")
      .select("referral_code, is_blocked, is_moderator")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.is_blocked) {
      return new Response(JSON.stringify({ error: "Konto zablokowane" }), {
        status: 403, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    // Fetch ALL sp_* settings at once
    const { data: settings } = await serviceClient
      .from("site_settings")
      .select("setting_key, setting_value")
      .like("setting_key", "sp_%");

    const getSetting = (key: string, def = "") =>
      settings?.find(s => s.setting_key === key)?.setting_value || def;

    const publisherDomain = getSetting("sp_publisher_domain", DEFAULT_PUBLISHER_DOMAIN);
    const spEnabled = getSetting("sp_enabled", "true") !== "false";
    const subid = profile?.referral_code || user.id;

    if (!spEnabled) {
      return new Response(JSON.stringify({ error: "Integracja SystemPartnerski.pl jest wyłączona" }), {
        status: 403, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    const url = new URL(req.url);
    const action = url.searchParams.get("action") || "products";

    // ── PRODUCTS: fetch from all 7 category APIs in parallel ────────────
    if (action === "products") {
      const categoryKey = url.searchParams.get("category"); // optional single category filter

      const categoriesToFetch = categoryKey
        ? PRODUCT_CATEGORIES.filter(c => c.key === categoryKey)
        : PRODUCT_CATEGORIES;

      // Fetch all categories in parallel
      const fetchResults = await Promise.allSettled(
        categoriesToFetch.map(async (cat) => {
          const apiKey = getSetting(cat.settingKey);
          if (!apiKey) return { category: cat, products: [], error: "Brak klucza API" };

          const products = await fetchCategoryProducts(apiKey, publisherDomain, cat.key, subid);
          return { category: cat, products: sortProducts(products) };
        })
      );

      const categories: any[] = [];
      for (let i = 0; i < fetchResults.length; i++) {
        const result = fetchResults[i];
        const cat = categoriesToFetch[i];
        const pointsSetting = getSetting(`sp_points_${cat.key}`, "100");
        const pts = parseInt(pointsSetting, 10) || 100;

        if (result.status === "fulfilled") {
          if (result.value.products.length > 0) {
            categories.push({
              key: cat.key,
              label: cat.label,
              action: cat.action,
              icon: cat.icon,
              points: pts,
              products: result.value.products,
            });
          }
        } else {
          console.error(`SP fetch ${cat.key} failed:`, result.reason);
        }
      }

      return new Response(JSON.stringify({
        enabled: true, categories, subid,
      }), { status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" } });
    }

    // ── STATS: fetch publisher statistics (tylko moderator) ─────────────
    if (action === "stats") {
      if (!profile?.is_moderator) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403,
          headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }
      const statsKey = getSetting("sp_api_key_stats");
      if (!statsKey) {
        return new Response(JSON.stringify({ error: "Brak klucza API statystyk" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      try {
        const res = await fetch(`${SP_API_BASE}/publishers/stats/getdata`, {
          method: "GET",
          headers: {
            "Accept": "application/json",
            "X-Auth-Token": statsKey,
            "Plugin-Domain": publisherDomain,
          },
        });

        if (!res.ok) {
          return new Response(JSON.stringify({ error: "Stats API error", status: res.status }), {
            status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
          });
        }

        const stats = await res.json();
        return new Response(JSON.stringify({ ok: true, stats }), {
          status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      } catch (err) {
        console.error("SP stats error:", err);
        return new Response(JSON.stringify({ error: "Stats API niedostępne" }), {
          status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }
    }

    // ── CLICK: record pending transaction ────────────────────────────────
    if (action === "click") {
      let body: any = {};
      try { body = await req.json(); } catch {}

      const { product_id, product_name, bank_name, action_type, lead_url, amount_pln, product_type } = body;

      if (!lead_url) {
        return new Response(JSON.stringify({ error: "Missing lead_url" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      try {
        const parsed = new URL(lead_url);
        const host = parsed.hostname.toLowerCase();
        if (!SP_ALLOWED_HOSTS.includes(host) && !host.endsWith(".produktyfinansowe.pl")) {
          return new Response(JSON.stringify({ error: "Invalid lead URL" }), {
            status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
          });
        }
      } catch {
        return new Response(JSON.stringify({ error: "Invalid URL" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const categoryToProductType: Record<string, string> = {
        kredyt_gotowkowy: "loan",
        kredyt_konsolidacyjny: "loan",
        konto_osobiste: "account",
        konto_firmowe: "account",
        konto_oszczednosciowe: "investment",
        lokata: "lokata",
        kredyt_hipoteczny: "mortgage",
      };

      await serviceClient.from("partner_transactions").insert({
        user_id: user.id,
        partner_slug: "systempartnerski",
        action_type: action_type || "unknown",
        action_description: `${bank_name || ""} ${product_name || ""}`.trim(),
        status: "pending",
        created_by: user.id,
        external_order_id: product_id ? String(product_id) : null,
        product_type: categoryToProductType[product_type || action_type] || action_type || null,
        amount_pln: amount_pln || null,
      });

      return new Response(JSON.stringify({ ok: true }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("proxy-sp-products error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }
});
