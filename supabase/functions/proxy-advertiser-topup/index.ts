import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

const methods = "POST, OPTIONS";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }
  if (req.method !== "POST") {
    return jsonCors(req, { error: "Method not allowed" }, 405, methods);
  }

  const originFail = requireAllowedOrigin(req, methods);
  if (originFail) return originFail;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonCors(req, { error: "Unauthorized" }, 401, methods);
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
      return jsonCors(req, { error: "Unauthorized" }, 401, methods);
    }

    const MAX_TOPUP_ZL = 10000;
    const { amount } = await req.json().catch(() => ({}));
    const amountZl = Number(amount);
    if (!Number.isFinite(amountZl) || amountZl < 10 || amountZl > MAX_TOPUP_ZL) {
      return jsonCors(req, { error: `Kwota musi wynosić od 10 zł do ${MAX_TOPUP_ZL} zł` }, 400, methods);
    }

    const { data: profile } = await serviceClient
      .from("user_profiles")
      .select("advertiser_balance, is_advertiser, advertiser_company_name, advertiser_nip, advertiser_address, is_blocked")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile) {
      return jsonCors(req, { error: "Profil nie znaleziony" }, 404, methods);
    }
    if (profile.is_blocked) {
      return jsonCors(req, { error: "Konto zablokowane" }, 403, methods);
    }
    if (!profile.is_advertiser) {
      return jsonCors(req, { error: "Konto reklamodawcy jest wymagane" }, 403, methods);
    }

  // Saldo zwiększa wyłącznie potwierdzenie płatności (admin / bramka) — nie ten endpoint.
    const amountGrosze = Math.round(amountZl * 100);
    const now = new Date().toISOString();
    const currentBalance = Number(profile.advertiser_balance) || 0;

    const { error: invoiceError } = await serviceClient
      .from("invoices")
      .insert({
        user_id: user.id,
        user_email: user.email,
        invoice_type: profile.advertiser_nip ? "b2b" : "b2c",
        company_name: profile.advertiser_company_name,
        company_nip: profile.advertiser_nip,
        company_address: profile.advertiser_address,
        items: JSON.stringify([{ name: "Doładowanie konta reklamodawcy", qty: 1, price: amountGrosze }]),
        subtotal: amountGrosze,
        vat_amount: Math.round(amountGrosze * 0.23),
        total: Math.round(amountGrosze * 1.23),
        status: "pending",
        payment_method: "online",
        issue_date: now.split("T")[0],
        created_by: user.id,
      });

    if (invoiceError) {
      throw new Error("Błąd tworzenia faktury.");
    }

    return jsonCors(req, {
      success: true,
      pending_payment: true,
      new_balance: currentBalance,
      message: "Faktura została wystawiona. Saldo zostanie zasilone po zaksięgowaniu płatności.",
    }, 200, methods);
  } catch (err) {
    console.error("proxy-advertiser-topup error:", err);
    return jsonCors(req, { error: "Błąd serwera" }, 500, methods);
  }
});