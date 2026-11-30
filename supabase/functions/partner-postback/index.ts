import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const MAX_POINTS_PER_POSTBACK = 20000;

// Each partner network sends a slightly different postback payload.
// This normalizer maps the incoming params to a common shape.
function normalizePayload(url: URL, body: any) {
  const p = url.searchParams;
  const b = body ?? {};

  // partner slug may be explicit, or inferred from the path/referer
  const partnerSlug =
    (p.get("partner") ?? b.partner ?? url.pathname.split("/").pop() ?? "systempartnerski").toLowerCase();

  // token / api_secret — different networks use different param names
  const token =
    p.get("token") ?? p.get("api_secret") ?? p.get("checksum") ??
    p.get("secure") ?? b.token ?? b.api_secret ?? "";

  // subid = our user's referral_code or user id
  // Tradedoubler uses "epi" as the subid parameter
  const subid =
    p.get("subid") ?? p.get("subId") ?? p.get("epi") ?? p.get("clickref") ?? p.get("click_ref") ?? p.get("click_id") ?? p.get("aff_sub") ??
    p.get("param1") ?? b.subid ?? b.subId ?? b.clickref ?? b.click_ref ?? "";

  // action type
  const actionType =
    p.get("action") ?? p.get("event") ?? p.get("event_type") ?? p.get("transaction") ??
    b.action ?? b.event ?? "";

  // value in PLN
  const valuePln = parseFloat(
    String(p.get("value") ?? p.get("order_value") ?? p.get("orderValue") ?? p.get("sale_amount") ?? p.get("publisherCommission") ?? b.value ?? "0")
  ) || 0;

  // order id (for dedup) — Tradedoubler uses transactionId, not epi (epi = subid)
  const orderId =
    p.get("order_id") ?? p.get("order_ref") ?? p.get("orderRef") ?? p.get("transaction_id") ?? p.get("transactionId") ??
    b.order_id ?? b.order_ref ?? b.orderRef ?? b.transaction_id ?? b.transactionId ?? "";

  // status — normalize various partner status vocabularies to confirmed|pending|rejected
  // Default to "pending" (NOT "confirmed") so points are never awarded without an explicit status.
  const rawStatus =
    String(p.get("status") ?? p.get("state") ?? b.status ?? b.state ?? "pending").toLowerCase();
  let status = "pending";
  if (["confirmed", "approved", "accepted", "validated", "1", "true"].includes(rawStatus)) {
    status = "confirmed";
  } else if (["rejected", "declined", "cancelled", "canceled", "0", "false"].includes(rawStatus)) {
    status = "rejected";
  } else if (["pending", "waiting", "processing"].includes(rawStatus)) {
    status = "pending";
  }

  // Network-specific click id (for TradeDoubler / AWIN / MyLead)
  const clickId = p.get("click_id") ?? p.get("epi") ?? p.get("aff_sub2") ?? b.click_id ?? "";

  return { partnerSlug, token, subid, actionType, valuePln, orderId, status, clickId };
}

// Constant-time string comparison so the shared secret cannot be recovered by
// measuring response times.
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  const url = new URL(req.url);
  let body: any = null;
  if (req.method === "POST") {
    try { body = await req.json(); } catch { body = {}; }
  }

  const { partnerSlug, token, subid, actionType, valuePln, orderId, status, clickId } =
    normalizePayload(url, body);

  if (!subid || !actionType) {
    return new Response(JSON.stringify({ error: "Missing subid or action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // ── Validate partner + token ────────────────────────────────────────
  const { data: program } = await supabase
    .from("partner_programs")
    .select("id, api_key, api_secret, is_enabled, default_points_per_action, points_multiplier")
    .eq("slug", partnerSlug)
    .maybeSingle();

  if (!program?.is_enabled) {
    return new Response(JSON.stringify({ error: `Partner '${partnerSlug}' disabled or unknown` }), {
      status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Fail closed: a program without a configured shared secret cannot be
  // authenticated, so its postbacks are rejected rather than trusted.
  if (!program.api_secret || String(program.api_secret).trim() === "") {
    console.error(`partner-postback: no api_secret configured for '${partnerSlug}'`);
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (!timingSafeEqual(String(program.api_secret), String(token ?? ""))) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // ── Prevent duplicate postbacks ──────────────────────────────────────
  if (orderId) {
    const { data: existing } = await supabase
      .from("partner_transactions")
      .select("id, user_id, status, points_earned, action_type")
      .eq("external_order_id", orderId)
      .maybeSingle();

    if (existing) {
      // Allow status updates (e.g. pending → confirmed) but not duplicate inserts.
      // When the status transitions TO confirmed, award the points at that point.
      if (existing.status !== status) {
        await supabase
          .from("partner_transactions")
          .update({ status, updated_date: new Date().toISOString() })
          .eq("id", existing.id);

        if (status === "confirmed" && existing.status !== "confirmed") {
          let basePts2 = 0;
          let label2 = existing.action_type;
          if (partnerSlug === "systempartnerski") {
            const { data: spSet2 } = await supabase
              .from("site_settings")
              .select("setting_key, setting_value")
              .like("setting_key", "sp_points_%");
            const sp2 = spSet2?.find(s => s.setting_key === `sp_points_${existing.action_type}`);
            if (sp2) basePts2 = Number(sp2.setting_value) || 0;
          }
          if (basePts2 === 0) {
            const { data: rule2 } = await supabase
              .from("partner_product_rules")
              .select("points_awarded, action_label")
              .eq("partner_slug", partnerSlug)
              .eq("action_type", existing.action_type)
              .eq("is_active", true)
              .maybeSingle();
            basePts2 = Number(rule2?.points_awarded ?? program.default_points_per_action ?? 100) || 0;
            if (rule2?.action_label) label2 = rule2.action_label;
          }
          const mult2 = Number(program.points_multiplier ?? 1) || 1;
          const pts2 = Math.max(0, Math.min(MAX_POINTS_PER_POSTBACK, Math.round(basePts2 * mult2)));

          const { error: awardErr2 } = await supabase.rpc("award_points_for_user", {
            p_user_id: existing.user_id,
            p_amount: pts2,
            p_type: "cashback",
            p_description: `Partner ${partnerSlug}: ${label2}`,
            p_reference_id: orderId,
          });
          if (awardErr2) console.error("award on status update failed:", awardErr2.message);

          await supabase.from("notifications").insert({
            user_id: existing.user_id, type: "achievement",
            title: `+${pts2} punktów za ${label2}!`,
            message: `Gratulacje! Twoja transakcja przez ${partnerSlug} została potwierdzona.`,
            is_read: false,
            created_date: new Date().toISOString(), updated_date: new Date().toISOString(),
          }).then(() => {}).catch(() => {});
        }
      }
      return new Response(JSON.stringify({ ok: true, duplicate: true, status }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  // ── Find user by referral_code (subid) ───────────────────────────────
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("id, points_balance, total_points_earned")
    .eq("referral_code", subid)
    .maybeSingle();

  let userId = profile?.id;
  if (!userId) {
    const { data: byId } = await supabase
      .from("user_profiles")
      .select("id")
      .eq("id", subid)
      .maybeSingle();
    if (byId) userId = byId.id;
  }

  if (!userId) {
    return new Response(JSON.stringify({ error: "User not found", subid }), {
      status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // ── Determine points for this action type ────────────────────────────
  // For SystemPartnerski.pl, check site_settings sp_points_<category> first
  let basePoints = 0;
  let actionLabel = actionType;

  if (partnerSlug === "systempartnerski") {
    const { data: spSettings } = await supabase
      .from("site_settings")
      .select("setting_key, setting_value")
      .like("setting_key", "sp_points_%");

    const spPoints = spSettings?.find(s => s.setting_key === `sp_points_${actionType}`);
    if (spPoints) {
      basePoints = Number(spPoints.setting_value) || 0;
    }
  }

  // Fallback to partner_product_rules if no SP setting matched
  if (basePoints === 0) {
    const { data: rule } = await supabase
      .from("partner_product_rules")
      .select("points_awarded, action_label")
      .eq("partner_slug", partnerSlug)
      .eq("action_type", actionType)
      .eq("is_active", true)
      .maybeSingle();
    basePoints = Number(rule?.points_awarded ?? program.default_points_per_action ?? 100) || 0;
    if (rule?.action_label) actionLabel = rule.action_label;
  }

  const multiplier = Number(program.points_multiplier ?? 1) || 1;
  const pointsEarned = Math.max(
    0,
    Math.min(MAX_POINTS_PER_POSTBACK, Math.round(basePoints * multiplier)),
  );

  // ── Record transaction ───────────────────────────────────────────────
  const { error: insertError } = await supabase.from("partner_transactions").insert({
    user_id: userId,
    partner_slug: partnerSlug,
    partner_program_id: program.id,
    action_type: actionType,
    action_description: `${actionLabel}${valuePln > 0 ? ` (${valuePln} PLN)` : ""}`,
    commission_value: Math.round(valuePln * 100),
    points_earned: pointsEarned,
    status,
    external_order_id: orderId || null,
    click_id: clickId || null,
    value_pln: valuePln || null,
    amount: valuePln || null,
    created_date: new Date().toISOString(),
    updated_date: new Date().toISOString(),
  });

  if (insertError) {
    console.error("partner_transactions insert failed:", insertError.message);
  }

  // ── Award points immediately if status=confirmed ─────────────────────
  if (status === "confirmed") {
    const { error: awardError } = await supabase.rpc("award_points_for_user", {
      p_user_id: userId,
      p_amount: pointsEarned,
      p_type: "cashback",
      p_description: `Partner ${partnerSlug}: ${actionLabel}`,
      p_reference_id: orderId || undefined,
    });
    if (awardError) console.error("award_points_for_user failed:", awardError.message);

    await supabase.from("notifications").insert({
      user_id: userId, type: "achievement",
      title: `+${pointsEarned} punktów za ${actionLabel}!`,
      message: `Gratulacje! Twoja transakcja przez ${partnerSlug} została potwierdzona.`,
      is_read: false,
      created_date: new Date().toISOString(), updated_date: new Date().toISOString(),
    }).then(() => {}).catch(() => {});

    // The auto_enroll_confirmed_user trigger handles contest enrollment
    // automatically when the transaction status flips to 'confirmed'.
  }

  return new Response(
    JSON.stringify({ ok: true, points_awarded: status === "confirmed" ? pointsEarned : 0, status }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
