import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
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
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { ad_id, ad_view_id } = await req.json().catch(() => ({}));

    // Validate the ad view exists and belongs to this user and is completed
    if (!ad_view_id) {
      return new Response(JSON.stringify({ error: "Missing ad_view_id" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: adView, error: viewError } = await serviceClient
      .from("ad_views")
      .select("id, user_id, ad_id, completed, points_earned, created_date")
      .eq("id", ad_view_id)
      .maybeSingle();

    if (viewError || !adView) {
      return new Response(JSON.stringify({ error: "Ad view not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (adView.user_id !== user.id) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!adView.completed) {
      return new Response(JSON.stringify({ error: "Ad view not completed" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if points were already awarded for this ad view (idempotency)
    const { data: existing } = await serviceClient
      .from("points_history")
      .select("id")
      .eq("user_id", user.id)
      .eq("reference_id", ad_view_id)
      .maybeSingle();

    if (existing) {
      return new Response(JSON.stringify({ error: "Points already awarded for this ad view" }), {
        status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check for duplicate ad views (same ad, same user, within 24h)
    const { count: recentViews } = await serviceClient
      .from("ad_views")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("ad_id", ad_id)
      .eq("completed", true)
      .gt("created_date", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

    if (recentViews && recentViews > 1) {
      // Record fraud event
      await serviceClient.from("antifraud_events").insert({
        user_id: user.id,
        event_type: "duplicate_ad_view",
        severity: "high",
        details: `Duplicate ad view for ad ${ad_id} within 24h (${recentViews} views)`,
      });
      return new Response(JSON.stringify({ error: "This ad was already viewed recently" }), {
        status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check user is not blocked
    const { data: profile } = await serviceClient
      .from("user_profiles")
      .select("is_blocked, fraud_score, active_boost_multiplier, boost_until")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.is_blocked) {
      return new Response(JSON.stringify({ error: "Account is blocked" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get the ad to determine reward
    const { data: ad } = await serviceClient
      .from("advertisements")
      .select("points_reward, event_multiplier")
      .eq("id", ad_id)
      .maybeSingle();

    if (!ad) {
      return new Response(JSON.stringify({ error: "Advertisement not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Calculate points with multipliers
    const boostMult = profile?.active_boost_multiplier && new Date(profile.boost_until) > new Date()
      ? Number(profile.active_boost_multiplier) : 1;
    const adMult = Number(ad.event_multiplier) || 1;
    const basePoints = Number(ad.points_reward) || 0;
    const finalPoints = Math.floor(basePoints * boostMult * adMult);

    if (finalPoints <= 0) {
      return new Response(JSON.stringify({ error: "No points to award" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Award points via the SECURITY DEFINER function
    const { data: newBalance, error: awardError } = await serviceClient.rpc("award_points", {
      p_amount: finalPoints,
      p_type: "ad_view",
      p_description: `Ad view reward: ${ad_id}`,
      p_reference_id: ad_view_id,
    });

    if (awardError) throw awardError;

    // Run fraud check
    await serviceClient.rpc("check_and_record_fraud", {
      p_event_type: "ad_view",
      p_details: `Ad view: ${ad_id}`,
    });

    return new Response(JSON.stringify({ success: true, new_balance: newBalance, points_awarded: finalPoints }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("proxy-award-points error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
