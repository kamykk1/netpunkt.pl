import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

const methods = "POST, OPTIONS";
const json = (req: Request, body: unknown, status = 200) => jsonCors(req, body, status, methods);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }
  if (req.method !== "POST") {
    return json(req, { error: "Method not allowed" }, 405);
  }

  const originFail = requireAllowedOrigin(req, methods);
  if (originFail) return originFail;

  try {
    const anon = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } },
    );
    const { data: { user } } = await anon.auth.getUser();
    if (!user) return json(req, { error: "Unauthorized" }, 401);

    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { ad_view_id } = await req.json().catch(() => ({}));
    if (!ad_view_id || typeof ad_view_id !== "string") {
      return json(req, { error: "ad_view_id is required" }, 400);
    }

    const { data: adView } = await service
      .from("ad_views")
      .select("id, user_id, ad_id, points_earned, completed")
      .eq("id", ad_view_id)
      .maybeSingle();

    if (!adView || adView.user_id !== user.id) {
      return json(req, { error: "Ad view not found" }, 404);
    }
    if (!adView.completed) {
      return json(req, { error: "Ad view is not completed" }, 400);
    }

    const { data: existingBonus } = await service
      .from("referral_bonuses")
      .select("id")
      .eq("ad_view_id", ad_view_id)
      .maybeSingle();
    if (existingBonus) {
      return json(req, { data: 0, duplicate: true });
    }

    const { data: profile } = await service
      .from("user_profiles")
      .select("referred_by, is_blocked")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile || profile.is_blocked) {
      return json(req, { error: "Forbidden" }, 403);
    }
    if (!profile.referred_by) {
      return json(req, { data: 0 });
    }

    const { data: setting } = await service
      .from("site_settings")
      .select("setting_value")
      .eq("setting_key", "referral_bonus_percent")
      .maybeSingle();

    const percent = Math.min(100, Math.max(0, Number(setting?.setting_value ?? 10) || 0));

    let basePoints = Number(adView.points_earned) || 0;
    if (basePoints <= 0 && adView.ad_id) {
      const { data: ad } = await service
        .from("advertisements")
        .select("points_reward")
        .eq("id", adView.ad_id)
        .maybeSingle();
      basePoints = Number(ad?.points_reward) || 0;
    }

    const bonus = Math.floor((basePoints * percent) / 100);
    if (bonus <= 0) return json(req, { data: 0 });

    const { data, error } = await service.rpc("award_referral_bonus", {
      p_referred_user_id: user.id,
      p_amount: bonus,
      p_ad_view_id: ad_view_id,
    });
    if (error) throw error;

    return json(req, { data });
  } catch (err) {
    console.error("proxy-award-referral-bonus error:", err);
    return json(req, { error: "Błąd serwera" }, 500);
  }
});