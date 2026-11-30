import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Per-network param normalizers for the new cashback engine postback.
function normalize(network: string, url: URL, body: Record<string, unknown>) {
  const p = url.searchParams;
  const g = (...names: string[]): string => {
    for (const n of names) {
      const v = p.get(n) ?? (body as Record<string, unknown>)[n];
      if (v !== undefined && v !== null && String(v).length > 0) return String(v);
    }
    return "";
  };

  if (network === "awin") {
    // Awin: /cashback-postback?network=awin&clickref=<click_id>&amount=..&commission=..&transactionId=..&status=..&secret=..
    return {
      networkTxId: g("transactionId", "transaction_id", "bask_id"),
      clickId: g("clickref", "click_ref"),
      orderAmount: parseFloat(g("amount", "orderAmount", "sale_amount")) || 0,
      commissionAmount: parseFloat(g("commission", "commissionAmount", "payout")) || 0,
      status: (g("status", "state") || "pending").toLowerCase(),
    };
  }
  if (network === "admitad") {
    // Admitad: ?subid=<click_id>&transaction_id=..&order_amount=..&commission=..&status=..
    return {
      networkTxId: g("transaction_id", "txn_id", "orderid"),
      clickId: g("subid", "sub_id", "uid"),
      orderAmount: parseFloat(g("order_amount", "cart", "amount")) || 0,
      commissionAmount: parseFloat(g("commission", "payout", "payment")) || 0,
      status: (g("status", "state") || "pending").toLowerCase(),
    };
  }
  if (network === "tradedoubler") {
    // TradeDoubler: ?eprt=<click_id>&transactionId=..&orderValue=..&commission=..
    return {
      networkTxId: g("transactionId", "transaction_id", "tduid"),
      clickId: g("eprt", "epi", "clickref", "subid"),
      orderAmount: parseFloat(g("orderValue", "order_value", "amount")) || 0,
      commissionAmount: parseFloat(g("commission", "publisherCommission", "payout")) || 0,
      status: (g("status", "state") || "pending").toLowerCase(),
    };
  }
  // Generic fallback
  return {
    networkTxId: g("transaction_id", "transactionId", "txn_id", "order_id"),
    clickId: g("click_id", "clickId", "subid", "clickref", "epi"),
    orderAmount: parseFloat(g("order_amount", "orderValue", "amount")) || 0,
    commissionAmount: parseFloat(g("commission", "payout")) || 0,
    status: (g("status", "state") || "pending").toLowerCase(),
  };
}

function mapStatus(raw: string): "pending" | "approved" | "declined" {
  if (["approved", "confirmed", "accepted", "validated", "approved,a", "a", "1", "true", "completed"].includes(raw)) {
    return "approved";
  }
  if (["declined", "rejected", "cancelled", "canceled", "d", "0", "false"].includes(raw)) {
    return "declined";
  }
  return "pending";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  try {
    const url = new URL(req.url);
    let body: Record<string, unknown> = {};
    if (req.method === "POST") {
      const text = await req.text();
      if (text) {
        try {
          body = JSON.parse(text);
        } catch {
          body = Object.fromEntries(new URLSearchParams(text));
        }
      }
    }

    const network = (url.searchParams.get("network") ?? body.network ?? "generic").toString().toLowerCase();
    const secret = url.searchParams.get("secret") ?? String(body.secret ?? "");

    // service role: only path that may write cashback_tx / adjust balances
    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // Secret source priority: dedicated env var, then site_settings (hidden from
    // members by RLS). Fail-closed when nothing is configured.
    let expected = Deno.env.get("CASHBACK_POSTBACK_SECRET") ?? "";
    if (!expected) {
      const { data: setting } = await admin
        .from("site_settings")
        .select("setting_value")
        .eq("setting_key", "cashback_postback_secret")
        .maybeSingle();
      expected = setting?.setting_value ?? "";
    }

    if (!expected || secret !== expected) {
      return json({ error: "Unauthorized" }, 401);
    }

    const payload = normalize(network, url, body);
    if (!payload.networkTxId || !payload.clickId) {
      return json({ error: "Missing transaction_id or click_id" }, 400);
    }
    if (payload.orderAmount < 0 || payload.commissionAmount < 0) {
      return json({ error: "Invalid amounts" }, 400);
    }

    const cashbackAmount = payload.commissionAmount > 0 ? payload.commissionAmount : 0;
    const status = mapStatus(payload.status);

    const { data: txId, error } = await admin.rpc("cashback_record_tx", {
      p_network: network,
      p_network_tx_id: payload.networkTxId,
      p_click_id: payload.clickId,
      p_order_amount: payload.orderAmount,
      p_commission_amount: payload.commissionAmount,
      p_cashback_amount: cashbackAmount,
      p_status: status,
      p_raw_payload: { query: Object.fromEntries(url.searchParams), body },
    });

    if (error) {
      console.error("cashback_record_tx failed:", error);
      return json({ error: "Record failed" }, 500);
    }

    return json({ ok: true, transaction_id: txId, status });
  } catch (err) {
    console.error("cashback-postback error:", err);
    return json({ error: "Server error" }, 500);
  }
});
