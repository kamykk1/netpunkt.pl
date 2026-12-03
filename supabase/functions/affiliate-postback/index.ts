import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { assertAffiliatePostbackAuthorized } from "../_shared/postbackSecret.ts";
import { buildCorsHeaders } from "../_shared/cors.ts";

const AFFILIATE_METHODS = "GET, POST, OPTIONS";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REF_CODE_RE = /^[A-Z0-9_-]{3,64}$/;

async function resolveUserBySubId(
  supabase: ReturnType<typeof createClient>,
  rawSubid: string,
  select = "id",
) {
  const subid = String(rawSubid ?? "").trim();
  if (!subid) return null;
  if (UUID_RE.test(subid)) {
    const { data } = await supabase.from("user_profiles").select(select).eq("id", subid).maybeSingle();
    return data;
  }
  if (!REF_CODE_RE.test(subid)) return null;
  const { data } = await supabase.from("user_profiles").select(select).eq("referral_code", subid).maybeSingle();
  return data;
}

async function readParams(req: Request, url: URL): Promise<Record<string, string>> {
  const params: Record<string, string> = {};
  if (req.method === "GET") {
    url.searchParams.forEach((v, k) => { params[k] = v; });
    return params;
  }
  if (req.method === "POST") {
    const ct = req.headers.get("content-type") || "";
    if (ct.includes("json")) {
      const body = await req.json().catch(() => ({}));
      if (body && typeof body === "object") {
        for (const [k, v] of Object.entries(body)) {
          params[k] = String(v ?? "");
        }
      }
    } else {
      const text = await req.text();
      new URLSearchParams(text).forEach((v, k) => { params[k] = v; });
    }
  }
  return params;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, AFFILIATE_METHODS) });
  }
  if (req.method !== "GET" && req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
    });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const url = new URL(req.url);
    const network = (url.searchParams.get("network") || "admitad").toLowerCase();

    if (network !== "admitad" && network !== "mylead") {
      return new Response(JSON.stringify({ error: "Unknown network" }), {
        status: 400, headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
      });
    }

    const params = await readParams(req, url);
    const authFail = await assertAffiliatePostbackAuthorized(req, supabase, network, params, url);
    if (authFail) {
      return new Response(authFail.body, {
        status: authFail.status,
        headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
      });
    }

    // ── Admitad Postback ──
    if (network === "admitad") {
      const action = params.action || "pending";
      const orderId = params.order_id || params.oid;
      const subid = params.subid || params.subId;
      const price = parseFloat(params.price || "0");
      const currency = params.currency || "PLN";

      if (!orderId || !subid) {
        return new Response(JSON.stringify({ ok: true, message: "Missing required params" }), {
          status: 200, headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
        });
      }

      const profile = await resolveUserBySubId(supabase, subid, "id, points_balance");

      if (!profile) {
        console.error("Postback: user not found for subid:", subid);
        return new Response(JSON.stringify({ ok: true, message: "User not found" }), {
          status: 200, headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
        });
      }

      const { data: existingTx } = await supabase
        .from("partner_transactions")
        .select("id")
        .eq("external_order_id", orderId)
        .eq("partner_slug", "admitad")
        .maybeSingle();

      if (existingTx) {
        return new Response(JSON.stringify({ ok: true, message: "Already processed" }), {
          status: 200, headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
        });
      }

      const statusConfirmed = action === "confirmed" || action === "approved" ? "confirmed" : "pending";

      const { error: txError } = await supabase.from("partner_transactions").insert({
        user_id: profile.id,
        partner_slug: "admitad",
        action_type: "sale",
        action_description: `Zamówienie AliExpress (${orderId})`,
        status: statusConfirmed,
        external_order_id: orderId,
        amount_pln: price,
        created_by: profile.id,
      });

      if (txError) console.error("Postback tx error:", txError);

      if (statusConfirmed === "confirmed") {
        const { data: pendingOrder } = await supabase
          .from("affiliate_orders")
          .select("id")
          .eq("user_id", profile.id)
          .eq("status", "ordered")
          .order("created_date", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (pendingOrder?.id) {
          await supabase
            .from("affiliate_orders")
            .update({
              status: "confirmed",
              external_transaction_id: orderId,
              updated_date: new Date().toISOString(),
            })
            .eq("id", pendingOrder.id);
        }
      }

      return new Response(JSON.stringify({ ok: true, currency }), {
        status: 200, headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
      });
    }

    // ── MyLead Postback ──
    const transactionId = params.transaction_id || params.tx_id;
    const subid = params.ml_sub1 || params.subid;
    const payout = parseFloat(params.payout || "0");
    const status = params.status || "pending";

    if (!transactionId || !subid) {
      return new Response(JSON.stringify({ ok: true, message: "Missing required params" }), {
        status: 200, headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
      });
    }

    const profile = await resolveUserBySubId(supabase, subid, "id");

    if (!profile) {
      return new Response(JSON.stringify({ ok: true, message: "User not found" }), {
        status: 200, headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
      });
    }

    const { data: existingTx } = await supabase
      .from("partner_transactions")
      .select("id")
      .eq("external_order_id", transactionId)
      .eq("partner_slug", "mylead")
      .maybeSingle();

    if (existingTx) {
      return new Response(JSON.stringify({ ok: true, message: "Already processed" }), {
        status: 200, headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
      });
    }

    const statusConfirmed = status === "approved" || status === "confirmed";

    const { error: txError } = await supabase.from("partner_transactions").insert({
      user_id: profile.id,
      partner_slug: "mylead",
      action_type: "sale",
      action_description: `Zamówienie AliExpress (${transactionId})`,
      status: statusConfirmed ? "confirmed" : "pending",
      external_order_id: transactionId,
      amount_pln: payout,
      created_by: profile.id,
    });

    if (txError) console.error("MyLead postback tx error:", txError);

    if (statusConfirmed) {
      const { data: pendingOrder } = await supabase
        .from("affiliate_orders")
        .select("id")
        .eq("user_id", profile.id)
        .eq("status", "ordered")
        .order("created_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (pendingOrder?.id) {
        await supabase
          .from("affiliate_orders")
          .update({
            status: "confirmed",
            external_transaction_id: transactionId,
            updated_date: new Date().toISOString(),
          })
          .eq("id", pendingOrder.id);
      }
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200, headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("affiliate-postback error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500, headers: { ...buildCorsHeaders(req, AFFILIATE_METHODS), "Content-Type": "application/json" },
    });
  }
});