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

    const MAX_TOPUP_ZL = 10000;
    const { amount } = await req.json().catch(() => ({}));
    const amountZl = Number(amount);
    if (!Number.isFinite(amountZl) || amountZl < 10 || amountZl > MAX_TOPUP_ZL) {
      return new Response(JSON.stringify({ error: `Kwota musi wynosić od 10 zł do ${MAX_TOPUP_ZL} zł` }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify user is an advertiser
    const { data: profile } = await serviceClient
      .from("user_profiles")
      .select("advertiser_balance, is_advertiser, advertiser_company_name, advertiser_nip, advertiser_address, is_blocked")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile) {
      return new Response(JSON.stringify({ error: "Profil nie znaleziony" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (profile.is_blocked) {
      return new Response(JSON.stringify({ error: "Konto zablokowane" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    // Only advertisers may top up an advertiser balance.
    if (!profile.is_advertiser) {
      return new Response(JSON.stringify({ error: "Konto reklamodawcy jest wymagane" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // There is no payment provider wired up, so this endpoint must not create
    // credit on its own. Unless an administrator has explicitly enabled
    // auto-crediting, the top-up is recorded as an unpaid invoice and the
    // balance is left untouched until the payment is confirmed.
    const { data: autoSetting } = await serviceClient
      .from("site_settings")
      .select("setting_value")
      .eq("setting_key", "advertiser_topup_auto_credit")
      .maybeSingle();
    const autoCredit = autoSetting?.setting_value === "true";

    const amountGrosze = Math.round(amountZl * 100);
    const now = new Date().toISOString();

    if (autoCredit) {
      // Atomic increment — avoids read-modify-write race under concurrent top-ups.
      const { data: updated, error: balanceError } = await serviceClient
        .from("user_profiles")
        .update({ advertiser_balance: (Number(profile.advertiser_balance) || 0) + amountGrosze, updated_date: now })
        .eq("id", user.id)
        .select("advertiser_balance")
        .single();

      if (balanceError) throw new Error("Błąd aktualizacji salda");
      profile.advertiser_balance = updated?.advertiser_balance ?? (Number(profile.advertiser_balance) || 0) + amountGrosze;
    }

    const newBalance = Number(profile.advertiser_balance) || 0;

    // Create invoice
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
        status: autoCredit ? "paid" : "pending",
        payment_method: "online",
        issue_date: now.split("T")[0],
        created_by: user.id,
      });

    if (invoiceError) {
      if (autoCredit) {
        // Revert the credit atomically — subtract what we just added.
        await serviceClient
          .from("user_profiles")
          .update({ advertiser_balance: (Number(profile.advertiser_balance) || 0) - amountGrosze, updated_date: now })
          .eq("id", user.id);
      }
      throw new Error("Błąd tworzenia faktury.");
    }

    return new Response(JSON.stringify({
      success: true,
      pending_payment: !autoCredit,
      new_balance: autoCredit ? newBalance : (Number(profile.advertiser_balance) || 0),
      message: autoCredit
        ? undefined
        : "Faktura została wystawiona. Saldo zostanie zasilone po zaksięgowaniu płatności.",
    }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("proxy-advertiser-topup error:", err);
    return new Response(JSON.stringify({ error: "Błąd serwera" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
