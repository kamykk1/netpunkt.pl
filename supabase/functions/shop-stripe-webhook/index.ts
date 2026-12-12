import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { verifyStripeWebhookSignature } from "../_shared/stripeCheckout.ts";
import {
  applyShopProductBenefits,
  orderStatusForProductType,
  type ShopProductRow,
} from "../_shared/shopPurchaseFulfill.ts";

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET")?.trim();
  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY")?.trim();
  if (!webhookSecret || !stripeKey) {
    console.error("shop-stripe-webhook: missing STRIPE_WEBHOOK_SECRET or STRIPE_SECRET_KEY");
    return new Response("Webhook not configured", { status: 503 });
  }

  const rawBody = await req.text();
  const sig = req.headers.get("Stripe-Signature");
  const valid = await verifyStripeWebhookSignature(rawBody, sig, webhookSecret);
  if (!valid) {
    return new Response("Invalid signature", { status: 400 });
  }

  let event: { type?: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  const serviceClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data?.object ?? {};
      const orderId = String(session.metadata?.order_id ?? session.client_reference_id ?? "");
      const paymentStatus = String(session.payment_status ?? "");
      const sessionId = String(session.id ?? "");

      if (!orderId || paymentStatus !== "paid") {
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      }

      const { data: order } = await serviceClient
        .from("shop_orders")
        .select("*")
        .eq("id", orderId)
        .maybeSingle();

      if (!order || order.status === "completed") {
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      }

      const { data: product } = await serviceClient
        .from("shop_products")
        .select("id, name, product_type, vip_days, boost_multiplier, boost_hours, item_key, item_value")
        .eq("id", order.product_id)
        .maybeSingle();

      const { data: profile } = await serviceClient
        .from("user_profiles")
        .select("vip_until, boost_until, active_boost_multiplier, owned_avatars, owned_emojis, owned_frames")
        .eq("id", order.user_id)
        .maybeSingle();

      const nextStatus = product
        ? orderStatusForProductType(product.product_type)
        : "completed";

      await serviceClient
        .from("shop_orders")
        .update({
          status: nextStatus,
          stripe_session_id: sessionId || order.stripe_session_id,
          stripe_payment_id: String(session.payment_intent ?? ""),
          updated_date: new Date().toISOString(),
        })
        .eq("id", orderId);

      if (product && profile) {
        await applyShopProductBenefits(
          serviceClient,
          order.user_id,
          product as ShopProductRow,
          profile,
        );
      }
    }

    if (event.type === "checkout.session.expired") {
      const session = event.data?.object ?? {};
      const orderId = String(session.metadata?.order_id ?? session.client_reference_id ?? "");
      if (!orderId) {
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      }

      const { data: order } = await serviceClient
        .from("shop_orders")
        .select("id, user_id, product_id, product_name, points_paid, status")
        .eq("id", orderId)
        .maybeSingle();

      if (!order || order.status !== "awaiting_payment") {
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      }

      const pts = Number(order.points_paid) || 0;
      if (pts > 0) {
        await serviceClient.rpc("award_points_for_user", {
          p_user_id: order.user_id,
          p_amount: pts,
          p_type: "refund",
          p_description: `Zwrot: anulowana płatność Stripe — ${order.product_name}`,
          p_reference_id: order.product_id,
        });
      }

      await serviceClient.rpc("restore_shop_stock", { p_product_id: order.product_id }).catch(() => null);

      await serviceClient
        .from("shop_orders")
        .update({
          status: "cancelled",
          notes: "Sesja Stripe wygasła — punkty zwrócone.",
          updated_date: new Date().toISOString(),
        })
        .eq("id", orderId);
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("shop-stripe-webhook:", e);
    return new Response("Webhook handler error", { status: 500 });
  }
});