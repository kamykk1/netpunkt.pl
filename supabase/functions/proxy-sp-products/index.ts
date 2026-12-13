import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import {
  DEFAULT_SP_PUBLISHER_DOMAIN,
  SP_API_BASE,
  fetchAllSpProductCategories,
} from "../_shared/systemPartnerskiOffers.ts";

const methods = "GET, POST, OPTIONS";

const SP_ALLOWED_HOSTS = ["api.systempartnerski.pl", "kamykk1.produktyfinansowe.pl"];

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

    const publisherDomain = getSetting("sp_publisher_domain", DEFAULT_SP_PUBLISHER_DOMAIN);
    const spMasterToken = getSetting("sp_api_token");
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
      const categoryKey = url.searchParams.get("category") || undefined;

      const { categoryResults, meta } = await fetchAllSpProductCategories({
        getSetting,
        publisherDomain,
        masterToken: spMasterToken,
        subid,
        categoryKeyFilter: categoryKey,
        useCache: true,
        extendedMap: true,
      });

      const categories = categoryResults.map(({ cat, products }) => {
        const pointsSetting = getSetting(`sp_points_${cat.key}`, "100");
        const pts = parseInt(pointsSetting, 10) || 100;
        return {
          key: cat.key,
          label: cat.label,
          action: cat.action,
          icon: cat.icon,
          points: pts,
          products,
        };
      });

      return new Response(JSON.stringify({
        enabled: true,
        categories,
        subid,
        diagnostics: {
          ...meta,
          sp_keys_configured: meta.sp_keys_dedicated,
        },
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
