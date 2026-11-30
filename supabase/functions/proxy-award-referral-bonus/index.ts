import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const anon = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } },
    );
    const { data: { user } } = await anon.auth.getUser();
    if (!user) return json({ error: "Unauthorized" }, 401);

    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // The caller is always the referred user. The bonus recipient and the
    // amount are both derived server-side; nothing from the request body is
    // trusted except the ad view identifier, which is then validated.
    const { ad_view_id } = await req.json().catch(() => ({}));
    if (!ad_view_id || typeof ad_view_id !== "string") {
      return json({ error: "ad_view_id is required" }, 400);
    }

    const { data: adView } = await service
      .from("ad_views")
      .select("id, user_id, ad_id, points_earned, completed")
      .eq("id", ad_view_id)
      .maybeSingle();

    if (!adView || adView.user_id !== user.id) {
      return json({ error: "Ad view not found" }, 404);
    }
    if (!adView.completed) {
      return json({ error: "Ad view is not completed" }, 400);
    }

    // Idempotency: one referral bonus per ad view, ever.
    const { data: existingBonus } = await service
      .from("referral_bonuses")
      .select("id")
      .eq("ad_view_id", ad_view_id)
      .maybeSingle();
    if (existingBonus) {
      return json({ data: 0, duplicate: true });
    }

    const { data: profile } = await service
      .from("user_profiles")
      .select("referred_by, is_blocked")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile || profile.is_blocked) {
      return json({ error: "Forbidden" }, 403);
    }
    if (!profile.referred_by) {
      return json({ data: 0 });
    }

    // Percentage comes from admin-managed settings, never from the client.
    const { data: setting } = await service
      .from("site_settings")
      .select("setting_value")
      .eq("setting_key", "referral_bonus_percent")
      .maybeSingle();

    const percent = Math.min(100, Math.max(0, Number(setting?.setting_value ?? 10) || 0));

    // Base the bonus on the points the ad view actually earned, falling back to
    // the advertisement's configured reward.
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
    if (bonus <= 0) return json({ data: 0 });

    const { data, error } = await service.rpc("award_referral_bonus", {
      p_referred_user_id: user.id,
      p_amount: bonus,
      p_ad_view_id: ad_view_id,
    });
    if (error) throw error;

    return json({ data });
  } catch (err) {
    console.error("proxy-award-referral-bonus error:", err);
    return json({ error: "Błąd serwera" }, 500);
  }
});
