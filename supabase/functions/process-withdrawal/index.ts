import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

const methods = "POST, OPTIONS";
const corsJson = (req: Request, body: unknown, status = 200) => jsonCors(req, body, status, methods);

const FRAUD_HOLD_THRESHOLD = 50;
const FRAUD_BLOCK_THRESHOLD = 80;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }

  const originFail = requireAllowedOrigin(req, methods);
  if (originFail) return originFail;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return corsJson(req, { error: "Unauthorized" }, 401);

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
    if (authError || !user) return corsJson(req,{ error: "Unauthorized" }, 401);

    const body = await req.json();
    const { amount, payment_method, payment_details } = body;

    if (!amount || typeof amount !== "number" || amount <= 0 || !Number.isInteger(amount)) {
      return corsJson(req,{ error: "Nieprawidłowa ilość punktów" }, 400);
    }

    if (!payment_method) {
      return corsJson(req,{ error: "Wybierz metodę płatności" }, 400);
    }

    // Lock and read current balance + fraud info from DB
    const { data: profile, error: profileError } = await adminClient
      .from("user_profiles")
      .select("points_balance, total_withdrawn, display_name, fraud_score, is_blocked")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      return corsJson(req,{ error: "Nie znaleziono profilu użytkownika" }, 404);
    }

    // Antifraud: blocked accounts cannot withdraw
    if (profile.is_blocked) {
      return corsJson(req,{ error: "Konto jest zablokowane. Skontaktuj się z supportem." }, 403);
    }

    const currentBalance = Number(profile.points_balance) || 0;
    const fraudScore = Number(profile.fraud_score) || 0;

    if (currentBalance < amount) {
      return corsJson(req,{ error: "Niewystarczająca ilość punktów." }, 400);
    }

    // Antifraud: high fraud score blocks withdrawal entirely
    if (fraudScore >= FRAUD_BLOCK_THRESHOLD) {
      await adminClient.from("antifraud_events").insert({
        user_id: user.id,
        event_type: "blocked_withdrawal_attempt",
        severity: "critical",
        details: `Withdrawal attempt blocked due to fraud score ${fraudScore}`,
      });
      return corsJson(req,{ error: "Wypłata zablokowana ze względów bezpieczeństwa. Skontaktuj się z supportem." }, 403);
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
      return corsJson(req,{ error: "Błąd tworzenia wniosku o wypłatę" }, 500);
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
      return corsJson(req,{ error: "Niewystarczająca ilość punktów" }, 400);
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

      return corsJson(req,{
        success: true,
        payment_request_id: paymentRequest.id,
        new_balance: newBalance,
        status: "on_hold",
        message: "Wniosek o wypłatę został złożony i jest wstrzymany do weryfikacji.",
      }, 200);
    }

    return corsJson(req, { success: true, payment_request_id: paymentRequest.id, new_balance: newBalance }, 200);

  } catch (err) {
    console.error("process-withdrawal error:", err);
    return corsJson(req,{ error: "Błąd serwera" }, 500);
  }
});
