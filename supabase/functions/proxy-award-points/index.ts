import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

const AWARD_METHODS = "POST, OPTIONS";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, AWARD_METHODS) });
  }
  if (req.method !== "POST") {
    return jsonCors(req, { error: "Method not allowed" }, 405, AWARD_METHODS);
  }

  const originFail = requireAllowedOrigin(req, AWARD_METHODS);
  if (originFail) return originFail;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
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
        status: 401, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }

    const { ad_view_id } = await req.json().catch(() => ({}));

    if (!ad_view_id) {
      return new Response(JSON.stringify({ error: "Missing ad_view_id" }), {
        status: 400, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }

    const { data: adView, error: viewError } = await serviceClient
      .from("ad_views")
      .select("id, user_id, ad_id, completed, points_earned, view_started_at, required_duration_sec, created_date")
      .eq("id", ad_view_id)
      .maybeSingle();

    if (viewError || !adView) {
      return new Response(JSON.stringify({ error: "Ad view not found" }), {
        status: 404, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }
    if (adView.user_id !== user.id) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }
    if (adView.completed) {
      return new Response(JSON.stringify({ error: "Points already awarded for this ad view" }), {
        status: 409, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }
    if (!adView.view_started_at) {
      return new Response(JSON.stringify({ error: "Ad view was not started server-side" }), {
        status: 400, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }

    const requiredSec = Math.max(Number(adView.required_duration_sec) || 30, 5);
    const startedMs = new Date(adView.view_started_at).getTime();
    const elapsedSec = Math.floor((Date.now() - startedMs) / 1000);
    if (elapsedSec < requiredSec) {
      const waitMore = requiredSec - elapsedSec;
      return new Response(JSON.stringify({
        error: `Watch duration not met. Wait ${waitMore}s more.`,
        wait_seconds: waitMore,
      }), {
        status: 400, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }

    const ad_id = adView.ad_id;
    if (!ad_id) {
      return new Response(JSON.stringify({ error: "Invalid ad view" }), {
        status: 400, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }

    const { data: existing } = await serviceClient
      .from("points_history")
      .select("id")
      .eq("user_id", user.id)
      .eq("reference_id", ad_view_id)
      .maybeSingle();

    if (existing) {
      return new Response(JSON.stringify({ error: "Points already awarded for this ad view" }), {
        status: 409, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }

    const { count: recentViews } = await serviceClient
      .from("ad_views")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("ad_id", ad_id)
      .eq("completed", true)
      .gt("created_date", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

    if (recentViews && recentViews > 0) {
      await serviceClient.from("antifraud_events").insert({
        user_id: user.id,
        event_type: "duplicate_ad_view",
        severity: "high",
        details: `Duplicate ad view for ad ${ad_id} within 24h`,
      });
      return new Response(JSON.stringify({ error: "This ad was already viewed recently" }), {
        status: 409, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }

    const { data: profile } = await serviceClient
      .from("user_profiles")
      .select("is_blocked, fraud_score, active_boost_multiplier, boost_until, ads_viewed")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.is_blocked) {
      return new Response(JSON.stringify({ error: "Account is blocked" }), {
        status: 403, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }

    const { data: ad } = await serviceClient
      .from("advertisements")
      .select("points_reward, event_multiplier, current_views")
      .eq("id", ad_id)
      .maybeSingle();

    if (!ad) {
      return new Response(JSON.stringify({ error: "Advertisement not found" }), {
        status: 404, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }

    const { data: eventSetting } = await serviceClient
      .from("site_settings")
      .select("setting_value")
      .eq("setting_key", "event_multiplier")
      .maybeSingle();

    const eventMult = Number(eventSetting?.setting_value) || 1;
    const boostMult = profile?.active_boost_multiplier && profile.boost_until && new Date(profile.boost_until) > new Date()
      ? Number(profile.active_boost_multiplier) : 1;
    const adMult = Number(ad.event_multiplier) || 1;
    const basePoints = Number(ad.points_reward) || 0;
    const finalPoints = Math.floor(basePoints * eventMult * boostMult * adMult);

    if (finalPoints <= 0) {
      return new Response(JSON.stringify({ error: "No points to award" }), {
        status: 400, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
      });
    }

    const { error: markError } = await serviceClient
      .from("ad_views")
      .update({
        completed: true,
        points_earned: finalPoints,
        view_duration: elapsedSec,
        updated_date: new Date().toISOString(),
      })
      .eq("id", ad_view_id);

    if (markError) throw markError;

    const { data: newBalance, error: awardError } = await serviceClient.rpc("award_points_for_user", {
      p_user_id: user.id,
      p_amount: finalPoints,
      p_type: "ad_view",
      p_description: `Nagroda za obejrzenie reklamy: ${ad_id}`,
      p_reference_id: ad_view_id,
    });

    if (awardError) throw awardError;

    await serviceClient
      .from("advertisements")
      .update({
        current_views: (Number(ad.current_views) || 0) + 1,
        updated_date: new Date().toISOString(),
      })
      .eq("id", ad_id);

    await serviceClient
      .from("user_profiles")
      .update({
        ads_viewed: (Number(profile?.ads_viewed) || 0) + 1,
        updated_date: new Date().toISOString(),
      })
      .eq("id", user.id);

    await serviceClient.rpc("check_and_record_fraud", {
      p_event_type: "ad_view",
      p_details: `Ad view: ${ad_id}`,
    });

    return new Response(JSON.stringify({
      success: true,
      new_balance: newBalance,
      points_awarded: finalPoints,
    }), {
      status: 200, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("proxy-award-points error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500, headers: { ...buildCorsHeaders(req, AWARD_METHODS), "Content-Type": "application/json" },
    });
  }
});