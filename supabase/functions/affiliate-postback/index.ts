import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const url = new URL(req.url);
    const network = url.searchParams.get("network") || "admitad";

    // ── Admitad Postback ──
    // Admitad sends GET/POST with parameters: action, order_id, price, currency, subid, etc.
    if (network === "admitad") {
      let params: Record<string, string> = {};

      if (req.method === "GET") {
        url.searchParams.forEach((v, k) => { params[k] = v; });
      } else if (req.method === "POST") {
        const ct = req.headers.get("content-type") || "";
        if (ct.includes("json")) {
          const body = await req.json();
          params = typeof body === "object" ? body : {};
        } else {
          const text = await req.text();
          new URLSearchParams(text).forEach((v, k) => { params[k] = v; });
        }
      }

      const action = params.action || "pending";
      const orderId = params.order_id || params.oid;
      const subid = params.subid || params.subId;
      const price = parseFloat(params.price || "0");
      const currency = params.currency || "PLN";
      const campaignId = params.campaign_id || params.advcampaign_id;

      if (!orderId || !subid) {
        return new Response(JSON.stringify({ ok: true, message: "Missing required params" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Find the user by subid (referral_code or user id)
      const { data: profile } = await supabase
        .from("user_profiles")
        .select("id, points_balance")
        .or(`referral_code.eq.${subid},id.eq.${subid}`)
        .maybeSingle();

      if (!profile) {
        console.error("Postback: user not found for subid:", subid);
        return new Response(JSON.stringify({ ok: true, message: "User not found" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check if transaction already processed (idempotency)
      const { data: existingTx } = await supabase
        .from("partner_transactions")
        .select("id")
        .eq("external_order_id", orderId)
        .eq("partner_slug", "admitad")
        .maybeSingle();

      if (existingTx) {
        return new Response(JSON.stringify({ ok: true, message: "Already processed" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Record the transaction
      const { error: txError } = await supabase.from("partner_transactions").insert({
        user_id: profile.id,
        partner_slug: "admitad",
        action_type: "sale",
        action_description: `Zamówienie AliExpress (${orderId})`,
        status: action === "confirmed" || action === "approved" ? "confirmed" : "pending",
        external_order_id: orderId,
        amount_pln: price,
        created_by: profile.id,
      });

      if (txError) console.error("Postback tx error:", txError);

      // If confirmed, update the corresponding affiliate order
      if (action === "confirmed" || action === "approved") {
        await supabase
          .from("affiliate_orders")
          .update({
            status: "confirmed",
            external_transaction_id: orderId,
            updated_date: new Date().toISOString(),
          })
          .eq("user_id", profile.id)
          .eq("status", "ordered")
          .order("created_date", { ascending: false })
          .limit(1);
      }

      return new Response(JSON.stringify({ ok: true }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── MyLead Postback ──
    // MyLead sends postback with: transaction_id, program_id, payout, currency, ml_sub1-5
    if (network === "mylead") {
      let params: Record<string, string> = {};

      if (req.method === "GET") {
        url.searchParams.forEach((v, k) => { params[k] = v; });
      } else {
        const text = await req.text();
        new URLSearchParams(text).forEach((v, k) => { params[k] = v; });
      }

      const transactionId = params.transaction_id || params.tx_id;
      const subid = params.ml_sub1 || params.subid;
      const payout = parseFloat(params.payout || "0");
      const programId = params.program_id || params.campaign_id;
      const status = params.status || "pending";

      if (!transactionId || !subid) {
        return new Response(JSON.stringify({ ok: true, message: "Missing required params" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: profile } = await supabase
        .from("user_profiles")
        .select("id")
        .or(`referral_code.eq.${subid},id.eq.${subid}`)
        .maybeSingle();

      if (!profile) {
        return new Response(JSON.stringify({ ok: true, message: "User not found" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Idempotency check
      const { data: existingTx } = await supabase
        .from("partner_transactions")
        .select("id")
        .eq("external_order_id", transactionId)
        .eq("partner_slug", "mylead")
        .maybeSingle();

      if (existingTx) {
        return new Response(JSON.stringify({ ok: true, message: "Already processed" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error: txError } = await supabase.from("partner_transactions").insert({
        user_id: profile.id,
        partner_slug: "mylead",
        action_type: "sale",
        action_description: `Zamówienie AliExpress (${transactionId})`,
        status: status === "approved" || status === "confirmed" ? "confirmed" : "pending",
        external_order_id: transactionId,
        amount_pln: payout,
        created_by: profile.id,
      });

      if (txError) console.error("MyLead postback tx error:", txError);

      if (status === "approved" || status === "confirmed") {
        await supabase
          .from("affiliate_orders")
          .update({
            status: "confirmed",
            external_transaction_id: transactionId,
            updated_date: new Date().toISOString(),
          })
          .eq("user_id", profile.id)
          .eq("status", "ordered")
          .order("created_date", { ascending: false })
          .limit(1);
      }

      return new Response(JSON.stringify({ ok: true }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown network" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("affiliate-postback error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
