import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

import { isPostbackSecretStrong, timingSafeEqual } from "../_shared/postbackSecret.ts";
import { enforcePostbackRateLimit } from "../_shared/postbackRateLimit.ts";
import { postbackJson } from "../_shared/postbackResponse.ts";

// Each CPA network sends a slightly different postback. This normalizer maps
// the incoming params to a common shape.
function normalizePayload(req: Request, url: URL, body: any) {
  const p = url.searchParams;
  const b = body ?? {};

  // network slug from path or param
  const networkSlug =
    (p.get("network") ?? b.network ?? url.pathname.split("/").filter(Boolean).pop() ?? "").toLowerCase();

  const fromHeader = req.headers.get("X-Postback-Secret") ?? req.headers.get("X-Webhook-Secret") ?? "";
  let secret = fromHeader.trim();
  if (!secret && req.method === "POST") {
    secret = String(b.secret ?? b.api_secret ?? b.security_token ?? "").trim();
  }
  const allowQuery =
    (Deno.env.get("ALLOW_POSTBACK_SECRET_IN_QUERY") ?? "false").trim().toLowerCase() === "true";
  if (!secret && allowQuery && req.method === "GET") {
    secret =
      p.get("secret") ?? p.get("api_secret") ?? p.get("security_token") ?? p.get("hash") ??
      p.get("ip_secret") ?? p.get("aff_secret") ?? "";
  }

  // user identifier — our user's id or referral_code
  const userId =
    p.get("user_id") ?? p.get("subid") ?? p.get("subId") ?? p.get("uid") ??
    p.get("p1") ?? p.get("aff_sub") ?? b.user_id ?? b.subid ?? "";

  // offer details
  const offerId = p.get("offer_id") ?? p.get("offerId") ?? p.get("campaign_id") ?? b.offer_id ?? "";
  const offerName = p.get("offer_name") ?? p.get("offerName") ?? p.get("title") ?? b.offer_name ?? "";
  const transactionId = p.get("transaction_id") ?? p.get("txn_id") ?? p.get("tx_id") ?? b.transaction_id ?? "";
  const payoutUsd = parseFloat(String(p.get("payout") ?? p.get("payout_usd") ?? p.get("amount") ?? b.payout ?? "0")) || 0;
  const pointsStr = p.get("points") ?? p.get("points_amount") ?? b.points ?? "";
  const status = String(p.get("status") ?? b.status ?? "completed").toLowerCase();

  return { networkSlug, secret, userId, offerId, offerName, transactionId, payoutUsd, pointsStr, status };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }
  if (req.method !== "GET" && req.method !== "POST") {
    return postbackJson({ error: "Method not allowed" }, 405);
  }

  const rateFail = await enforcePostbackRateLimit(req, "offerwall");
  if (rateFail) return rateFail;

  const url = new URL(req.url);
  let body: any = null;
  if (req.method === "POST") {
    try { body = await req.json(); } catch { body = {}; }
  }

  const { networkSlug, secret, userId, offerId, offerName, transactionId, payoutUsd, pointsStr, status } =
    normalizePayload(req, url, body);

  if (!userId || !transactionId) {
    return postbackJson({ error: "Missing user_id or transaction_id" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Validate network + secret
  const { data: network } = await supabase
    .from("offerwall_networks")
    .select("id, slug, postback_secret, is_active, points_multiplier")
    .eq("slug", networkSlug)
    .maybeSingle();

  if (!network?.is_active) {
    return postbackJson({ error: `Network '${networkSlug}' disabled or unknown` }, 403);
  }

  const networkSecret = String(network.postback_secret ?? "").trim();
  if (!isPostbackSecretStrong(networkSecret)) {
    console.error(`offerwall-postback: brak silnego postback_secret dla '${networkSlug}'`);
    return postbackJson({ error: "Unauthorized" }, 401);
  }
  if (!timingSafeEqual(networkSecret, String(secret))) {
    return postbackJson({ error: "Unauthorized" }, 401);
  }

  // Find user by id or referral_code
  let userProfile: any = null;
  const { data: byId } = await supabase
    .from("user_profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (byId) userProfile = byId;

  if (!userProfile) {
    const { data: byCode } = await supabase
      .from("user_profiles")
      .select("id")
      .eq("referral_code", userId)
      .maybeSingle();
    if (byCode) userProfile = byCode;
  }

  if (!userProfile) {
    return postbackJson({ error: "User not found" }, 404);
  }

  // Dedup by external_transaction_id
  const { data: existing } = await supabase
    .from("offerwall_completions")
    .select("id, status, points_reward")
    .eq("external_transaction_id", transactionId)
    .maybeSingle();

  if (existing) {
    return postbackJson({ ok: true, duplicate: true });
  }

  const { data: ptsPerUsdRow } = await supabase
    .from("site_settings")
    .select("setting_value")
    .eq("setting_key", "offerwall_points_per_usd")
    .maybeSingle();
  const ptsPerUsd = Math.max(1, parseFloat(String(ptsPerUsdRow?.setting_value ?? "200")) || 200);

  // Calculate points: use explicit points from postback, or estimate from payout
  let points = 0;
  if (pointsStr && Number(pointsStr) > 0) {
    points = Math.round(Number(pointsStr) * (Number(network.points_multiplier) || 1));
  } else if (payoutUsd > 0) {
    points = Math.round(payoutUsd * ptsPerUsd * (Number(network.points_multiplier) || 1));
  }

  if (points <= 0) {
    return postbackJson({ error: "No points to award" }, 400);
  }

  // Find matching offer if exists
  let offerId_db: string | null = null;
  if (offerId) {
    const { data: offer } = await supabase
      .from("offerwall_offers")
      .select("id, points_reward")
      .eq("network_id", network.id)
      .eq("external_offer_id", offerId)
      .maybeSingle();
    if (offer) {
      offerId_db = offer.id;
      // Use the configured points_reward if available and higher
      if (offer.points_reward && offer.points_reward > points) {
        points = offer.points_reward;
      }
    }
  }

  // Insert completion
  const { data: completion, error: insertError } = await supabase
    .from("offerwall_completions")
    .insert({
      user_id: userProfile.id,
      offer_id: offerId_db,
      network_id: network.id,
      network_slug: networkSlug,
      external_offer_id: offerId || null,
      external_transaction_id: transactionId,
      title: offerName || null,
      points_reward: points,
      payout_usd: payoutUsd || null,
      status: 'completed',
      postback_verified: true,
      ip_address: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
      user_agent: req.headers.get("user-agent") || null,
      completed_at: new Date().toISOString(),
      created_date: new Date().toISOString(),
      updated_date: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (insertError) {
    console.error("offerwall completion insert failed:", insertError.message);
    return postbackJson({ error: "Insert failed" }, 500);
  }

  // Award points
  const { error: awardError } = await supabase.rpc("award_offerwall_points", {
    p_completion_id: completion.id,
  });
  if (awardError) console.error("award_offerwall_points failed:", awardError.message);

  // Send notification
  await supabase.from("notifications").insert({
    user_id: userProfile.id,
    type: "achievement",
    title: `+${points} punktów za ofertę!`,
    message: offerName ? `Oferta "${offerName}" ukończona pomyślnie.` : "Oferta offerwall ukończona pomyślnie.",
    is_read: false,
    created_date: new Date().toISOString(),
    updated_date: new Date().toISOString(),
  }).then(() => {}).catch(() => {});

  return postbackJson({ ok: true, points_awarded: points, completion_id: completion.id });
});
