import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import {
  appendSubidToLeadUrl,
  fetchComperiaLeadCategories,
  verifyComperiaLeadClickUrl,
} from "../_shared/comperialeadOffers.ts";

const methods = "GET, POST, OPTIONS";

function json(req: Request, body: unknown, status = 200) {
  return jsonCors(req, body, status, methods);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }
  const originFail = requireAllowedOrigin(req, methods);
  if (originFail) return originFail;

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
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
    if (!user) return json(req, { error: "Unauthorized" }, 401);

    const { data: profile } = await serviceClient
      .from("user_profiles")
      .select("referral_code, is_blocked")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.is_blocked) return json(req, { error: "Konto zablokowane" }, 403);

    const { data: settings } = await serviceClient
      .from("site_settings")
      .select("setting_key, setting_value")
      .like("setting_key", "cl_%");

    const getSetting = (key: string, def = "") =>
      settings?.find((s) => s.setting_key === key)?.setting_value || def;

    if (getSetting("cl_enabled", "false") !== "true") {
      return json(req, { error: "Integracja ComperiaLead jest wyłączona" }, 403);
    }

    const url = new URL(req.url);
    const action = url.searchParams.get("action") || "products";
    const subid = profile?.referral_code || user.id;
    const referralParam = getSetting("cl_referral_param", "subid");

    if (action === "products") {
      const { categories, error } = await fetchComperiaLeadCategories(getSetting, subid);
      return json(req, { enabled: true, categories, subid, error });
    }

    if (action === "click" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const leadUrlRaw = String(body?.lead_url ?? "").trim();
      const productId = String(body?.product_id ?? "").trim();
      const productName = String(body?.product_name ?? "ComperiaLead").trim();
      if (!productId) {
        return json(req, { error: "Brak identyfikatora produktu" }, 400);
      }

      const verified = await verifyComperiaLeadClickUrl(getSetting, productId, leadUrlRaw);
      if (!verified.ok || !verified.leadUrl) {
        return json(req, { error: verified.error ?? "Nieprawidłowy link oferty" }, 400);
      }

      const trackingUrl = appendSubidToLeadUrl(verified.leadUrl, referralParam, subid);

      const { data: rules } = await serviceClient
        .from("partner_product_rules")
        .select("points_awarded, action_type")
        .eq("partner_slug", "comperialead")
        .eq("is_active", true)
        .limit(1);
      const points = Number(rules?.[0]?.points_awarded ?? 150) || 150;
      const actionType = String(body?.action_type ?? rules?.[0]?.action_type ?? "lead");

      await serviceClient.from("partner_transactions").insert({
        user_id: user.id,
        partner_slug: "comperialead",
        action_type: actionType,
        action_description: `ComperiaLead: ${productName}`,
        points_earned: points,
        status: "pending",
        external_id: productId,
      });

      return json(req, { tracking_url: trackingUrl, subid });
    }

    return json(req, { error: "Unknown action" }, 400);
  } catch (err) {
    console.error("proxy-comperialead:", err);
    return json(req, { error: "Internal error" }, 500);
  }
});