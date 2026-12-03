import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

const methods = "GET, POST, OPTIONS";
const corsJson = (req: Request, body: unknown, status = 200) => jsonCors(req, body, status, methods);

const TD_CLICK_BASE = "https://clk.tradedoubler.com/click";

const CATEGORY_PROGRAM_MAP: Record<string, { settingKey: string; label: string; icon: string }> = {
  loan: { settingKey: "td_program_loan", label: "Kredyty gotówkowe", icon: "Landmark" },
  account: { settingKey: "td_program_account", label: "Konta osobiste", icon: "PiggyBank" },
  credit_card: { settingKey: "td_program_credit_card", label: "Karty kredytowe", icon: "CreditCard" },
  insurance: { settingKey: "td_program_insurance", label: "Ubezpieczenia", icon: "Shield" },
  mortgage: { settingKey: "td_program_mortgage", label: "Kredyty hipoteczne", icon: "Home" },
  investment: { settingKey: "td_program_investment", label: "Lokaty i inwestycje", icon: "TrendingUp" },
  signup: { settingKey: "td_program_signup", label: "Rejestracje", icon: "UserPlus" },
  sale: { settingKey: "td_program_sale", label: "Sprzedaż", icon: "ShoppingBag" },
  lead: { settingKey: "td_program_lead", label: "Leady", icon: "FileText" },
};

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
      .select("referral_code, is_blocked")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.is_blocked) {
      return new Response(JSON.stringify({ error: "Konto zablokowane" }), {
        status: 403, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    const settingKeys = [
      "td_enabled", "td_site_id", "td_api_token",
      ...Object.values(CATEGORY_PROGRAM_MAP).map(c => c.settingKey),
    ];

    const { data: settings } = await serviceClient
      .from("site_settings")
      .select("setting_key, setting_value")
      .in("setting_key", settingKeys);

    const getSetting = (key: string, def = "") =>
      settings?.find(s => s.setting_key === key)?.setting_value || def;

    const tdEnabled = getSetting("td_enabled", "true") !== "false";
    const siteId = getSetting("td_site_id");

    if (!tdEnabled) {
      return new Response(JSON.stringify({ enabled: false, categories: [] }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    if (!siteId) {
      return new Response(JSON.stringify({ enabled: true, categories: [], error: "Brak Site ID Tradedoubler" }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    const subid = profile?.referral_code || user.id;
    const url = new URL(req.url);
    const action = url.searchParams.get("action") || "products";

    if (action === "products") {
      const categories: any[] = [];

      for (const [catKey, meta] of Object.entries(CATEGORY_PROGRAM_MAP)) {
        const programId = getSetting(meta.settingKey);
        if (!programId) continue;

        const trackingUrl = `${TD_CLICK_BASE}?p=${encodeURIComponent(programId)}&a=${encodeURIComponent(siteId)}&epi=${encodeURIComponent(subid)}`;

        categories.push({
          key: catKey,
          label: meta.label,
          icon: meta.icon,
          program_id: programId,
          tracking_url: trackingUrl,
          products: [{
            product_id: `td_${catKey}`,
            product_name: meta.label,
            tracking_url: trackingUrl,
            partner: "tradedoubler",
          }],
        });
      }

      return new Response(JSON.stringify({
        enabled: true,
        categories,
        subid,
      }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    if (action === "click") {
      let body: any = {};
      try { body = await req.json(); } catch {}

      const { program_id, action_type, tracking_url, product_name } = body;

      if (!tracking_url) {
        return new Response(JSON.stringify({ error: "Missing tracking_url" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      try {
        const parsed = new URL(tracking_url);
        if (parsed.hostname !== "clk.tradedoubler.com") {
          return new Response(JSON.stringify({ error: "Invalid tracking URL" }), {
            status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
          });
        }
      } catch {
        return new Response(JSON.stringify({ error: "Invalid URL" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      await serviceClient.from("partner_transactions").insert({
        user_id: user.id,
        partner_slug: "tradedoubler",
        action_type: action_type || "unknown",
        action_description: product_name || "Tradedoubler",
        status: "pending",
        created_by: user.id,
        external_order_id: program_id ? String(program_id) : null,
      });

      return new Response(JSON.stringify({ ok: true }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("proxy-td-products error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }
});
