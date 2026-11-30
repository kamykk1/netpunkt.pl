import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const FRAUD_HOLD_THRESHOLD = 50;
const FRAUD_BLOCK_THRESHOLD = 80;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });

    const body = await req.json();
    const { amount, payment_method, payment_details } = body;

    if (!amount || typeof amount !== "number" || amount <= 0 || !Number.isInteger(amount)) {
      return new Response(JSON.stringify({ error: "Nieprawidłowa ilość punktów" }), { status: 400, headers: corsHeaders });
    }

    if (!payment_method) {
      return new Response(JSON.stringify({ error: "Wybierz metodę płatności" }), { status: 400, headers: corsHeaders });
    }

    // Lock and read current balance + fraud info from DB
    const { data: profile, error: profileError } = await adminClient
      .from("user_profiles")
      .select("points_balance, total_withdrawn, display_name, fraud_score, is_blocked")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      return new Response(JSON.stringify({ error: "Nie znaleziono profilu użytkownika" }), { status: 404, headers: corsHeaders });
    }

    // Antifraud: blocked accounts cannot withdraw
    if (profile.is_blocked) {
      return new Response(JSON.stringify({ error: "Konto jest zablokowane. Skontaktuj się z supportem." }), { status: 403, headers: corsHeaders });
    }

    const currentBalance = Number(profile.points_balance) || 0;
    const fraudScore = Number(profile.fraud_score) || 0;

    if (currentBalance < amount) {
      return new Response(JSON.stringify({ error: "Niewystarczająca ilość punktów." }), { status: 400, headers: corsHeaders });
    }

    // Antifraud: high fraud score blocks withdrawal entirely
    if (fraudScore >= FRAUD_BLOCK_THRESHOLD) {
      await adminClient.from("antifraud_events").insert({
        user_id: user.id,
        event_type: "blocked_withdrawal_attempt",
        severity: "critical",
        details: `Withdrawal attempt blocked due to fraud score ${fraudScore}`,
      });
      return new Response(JSON.stringify({ error: "Wypłata zablokowana ze względów bezpieczeństwa. Skontaktuj się z supportem." }), { status: 403, headers: corsHeaders });
    }

    const now = new Date().toISOString();

    // Create payment request
    const { data: paymentRequest, error: paymentError } = await adminClient
      .from("payment_requests")
      .insert({
        user_id: user.id,
        amount,
        payment_method,
        payment_details: payment_details || {},
        status: fraudScore >= FRAUD_HOLD_THRESHOLD ? "on_hold" : "pending",
        currency: "PLN",
        created_by: user.id,
        created_date: now,
        updated_date: now,
      })
      .select()
      .single();

    if (paymentError) {
      return new Response(JSON.stringify({ error: "Błąd tworzenia wniosku o wypłatę" }), { status: 500, headers: corsHeaders });
    }

    // Deduct the balance in a single conditional statement, so two concurrent
    // requests cannot both spend the same points. It also records the history
    // entry. A null result means the balance was no longer sufficient.
    const { data: newBalanceRaw, error: balanceError } = await adminClient.rpc(
      "withdraw_points_for_user",
      { p_user_id: user.id, p_amount: amount, p_reference_id: paymentRequest.id },
    );

    if (balanceError || newBalanceRaw === null || newBalanceRaw === undefined) {
      if (balanceError) console.error("withdrawal deduction failed", balanceError.message);
      await adminClient.from("payment_requests").delete().eq("id", paymentRequest.id);
      return new Response(JSON.stringify({ error: "Niewystarczająca ilość punktów" }), { status: 400, headers: corsHeaders });
    }

    const newBalance = Number(newBalanceRaw);

    // If fraud score is elevated, create a withdrawal hold for manual review
    if (fraudScore >= FRAUD_HOLD_THRESHOLD) {
      await adminClient.from("withdrawal_holds").insert({
        user_id: user.id,
        payment_request_id: paymentRequest.id,
        hold_reason: `Fraud score ${fraudScore} exceeds threshold ${FRAUD_HOLD_THRESHOLD}`,
        fraud_score: fraudScore,
        status: "pending",
      });
      await adminClient.from("antifraud_events").insert({
        user_id: user.id,
        event_type: "withdrawal_hold",
        severity: "high",
        details: `Withdrawal of ${amount} pts held for review. Fraud score: ${fraudScore}`,
      });

      return new Response(JSON.stringify({
        success: true,
        payment_request_id: paymentRequest.id,
        new_balance: newBalance,
        status: "on_hold",
        message: "Wniosek o wypłatę został złożony i jest wstrzymany do weryfikacji.",
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, payment_request_id: paymentRequest.id, new_balance: newBalance }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    console.error("process-withdrawal error:", err);
    return new Response(JSON.stringify({ error: "Błąd serwera" }), { status: 500, headers: corsHeaders });
  }
});
