import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { createStripeCheckoutSession, resolveShopReturnBase } from "../_shared/stripeCheckout.ts";
import {
  applyShopProductBenefits,
  orderStatusForProductType,
} from "../_shared/shopPurchaseFulfill.ts";
import { isMarketplaceShopProductType } from "../_shared/marketplaceProductTypes.ts";
import { computeMarketplacePointsPrice, loadMarketplacePricingSettings } from "../_shared/marketplaceShopPricing.ts";
import { distributedRateLimit } from "../_shared/distributedRateLimit.ts";
import { validateMarketplaceDelivery } from "../_shared/deliveryValidate.ts";
import { sendShopOrderStatusEmail } from "../_shared/sendShopOrderStatusEmail.ts";

const methods = "POST, OPTIONS";
const corsJson = (req: Request, body: unknown, status = 200) => jsonCors(req, body, status, methods);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }
  if (req.method !== "POST") {
    return corsJson(req, { error: "Method not allowed" }, 405);
  }

  const originFail = requireAllowedOrigin(req, methods);
  if (originFail) return originFail;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return corsJson(req, { error: "Unauthorized" }, 401);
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
      return corsJson(req, { error: "Unauthorized" }, 401);
    }

    const purchaseRl = await distributedRateLimit(`shop-purchase:${user.id}`, 30, 60 * 60_000);
    if (!purchaseRl.allowed) {
      return corsJson(req, { error: "Zbyt wiele prób zakupu. Spróbuj za godzinę." }, 429);
    }

    const body = await req.json().catch(() => ({}));
    const product_id = body.product_id as string | undefined;
    const payment_mode = String(body.payment_mode || "points").toLowerCase() as "points" | "cash" | "hybrid";
    const points_to_use = body.points_to_use != null ? Number(body.points_to_use) : null;
    const delivery_details = body.delivery_details as Record<string, unknown> | undefined;

    if (!product_id) {
      return corsJson(req, { error: "Missing product_id" }, 400);
    }

    // Fetch product (server-side, cannot be tampered with)
    const { data: product, error: productError } = await serviceClient
      .from("shop_products")
      .select("id, name, points_price, cash_price, product_type, stock, vip_days, boost_multiplier, boost_hours, item_key, item_value, status, image_url, source_url, aliexpress_url, allow_points_payment, source_price_text, auto_points_price")
      .eq("id", product_id)
      .maybeSingle();

    if (productError || !product) {
      return corsJson(req, { error: "Product not found" }, 404);
    }
    if (product.status !== "active") {
      return corsJson(req, { error: "Product is not available" }, 400);
    }
    let stockReserved = false;
    if (product.stock !== -1) {
      if (product.stock <= 0) {
        return corsJson(req, { error: "Product out of stock" }, 400);
      }
      const { data: stockAfter, error: stockErr } = await serviceClient.rpc("try_decrement_shop_stock", {
        p_product_id: product.id,
      });
      if (stockErr || stockAfter === null) {
        return corsJson(req, { error: "Product out of stock" }, 400);
      }
      stockReserved = stockAfter !== -1;
    }

    // Fetch user profile (server-side)
    const { data: profile, error: profileError } = await serviceClient
      .from("user_profiles")
      .select("points_balance, is_blocked, fraud_score, owned_avatars, owned_emojis, owned_frames, vip_until, boost_until, active_boost_multiplier, display_name, login, membership_level, referral_code, email_notifications")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile) {
      return corsJson(req, { error: "Profile not found" }, 404);
    }
    if (profile.is_blocked) {
      return corsJson(req, { error: "Account is blocked" }, 403);
    }

    const { data: rateRows } = await serviceClient
      .from("site_settings")
      .select("setting_key, setting_value")
      .in("setting_key", ["point_rate", "shop_marketplace_points_enabled"]);
    const rateMap = Object.fromEntries((rateRows || []).map((r) => [r.setting_key, r.setting_value]));
    const pointRate = Math.max(0.0001, parseFloat(String(rateMap.point_rate ?? "0.1")) || 0.1);
    const marketplacePointsEnabled = String(rateMap.shop_marketplace_points_enabled ?? "true") !== "false";
    const isMarketplace = isMarketplaceShopProductType(product.product_type);
    const pointGrosze = Math.round(pointRate * 100);

    let pointsPrice = Math.max(0, Number(product.points_price) || 0);
    if (isMarketplaceShopProductType(product.product_type) && product.auto_points_price !== false && product.source_price_text) {
      const pricing = await loadMarketplacePricingSettings(serviceClient);
      const computed = computeMarketplacePointsPrice(String(product.source_price_text), pricing);
      if (computed) pointsPrice = computed.points;
    }
    const productCashGrosze = Math.max(0, Number(product.cash_price) || 0);
    const totalGrosze = productCashGrosze > 0
      ? productCashGrosze
      : Math.round(pointsPrice * pointRate * 100);
    const balance = Number(profile.points_balance);

    const releaseStock = async () => {
      if (stockReserved) {
        await serviceClient.rpc("restore_shop_stock", { p_product_id: product.id });
      }
    };

    let pointsSpend = 0;
    let cashDueGrosze = 0;

    if (payment_mode === "cash") {
      if (totalGrosze <= 0) {
        await releaseStock();
        return corsJson(req, { error: "Ten produkt nie ma ceny gotówkowej." }, 400);
      }
      pointsSpend = 0;
      cashDueGrosze = totalGrosze;
    } else if (payment_mode === "hybrid") {
      if (totalGrosze <= 0 || pointsPrice <= 0) {
        await releaseStock();
        return corsJson(req, { error: "Hybryda niedostępna dla tego produktu." }, 400);
      }
      const maxPts = Math.min(balance, pointsPrice);
      const requested = points_to_use != null ? Math.floor(points_to_use) : maxPts;
      pointsSpend = Math.min(maxPts, Math.max(0, requested));
      const covered = Math.min(totalGrosze, pointsSpend * pointGrosze);
      cashDueGrosze = Math.max(0, totalGrosze - covered);
      if (pointsSpend <= 0 && cashDueGrosze <= 0) {
        await releaseStock();
        return corsJson(req, { error: "Wybierz punkty lub gotówkę." }, 400);
      }
    } else {
      pointsSpend = pointsPrice;
      cashDueGrosze = 0;
      if (pointsSpend <= 0) {
        await releaseStock();
        return corsJson(req, { error: "Produkt bez ceny punktowej." }, 400);
      }
      if (balance < pointsSpend) {
        await releaseStock();
        return corsJson(req, { error: "Insufficient points" }, 400);
      }
    }

    if (isMarketplace) {
      const allowProduct = product.allow_points_payment !== false;
      if (!marketplacePointsEnabled || !allowProduct) {
        await releaseStock();
        return corsJson(req, { error: "Płatność netPunktami jest wyłączona dla produktów z portali." }, 400);
      }
      if (payment_mode !== "points" || cashDueGrosze > 0) {
        await releaseStock();
        return corsJson(req, { error: "Ten produkt można kupić wyłącznie za pełną kwotę netPunktów." }, 400);
      }
      const required = ["full_name", "street_address", "postal_code", "city", "phone_number", "email"] as const;
      for (const key of required) {
        const v = delivery_details?.[key];
        if (typeof v !== "string" || !v.trim()) {
          await releaseStock();
          return corsJson(req, { error: `Uzupełnij pole dostawy: ${key}` }, 400);
        }
      }
      const deliveryErr = validateMarketplaceDelivery(delivery_details || {});
      if (deliveryErr) {
        await releaseStock();
        return corsJson(req, { error: deliveryErr }, 400);
      }
    }

    // Check for duplicate purchase of avatar/emoji/frame
    if (["avatar", "chat_emoji", "profile_frame"].includes(product.product_type)) {
      const fieldMap: Record<string, string> = {
        avatar: "owned_avatars",
        chat_emoji: "owned_emojis",
        profile_frame: "owned_frames",
      };
      const fieldName = fieldMap[product.product_type];
      let ownedList: string[] = [];
      try { ownedList = JSON.parse(profile[fieldName] || "[]"); } catch { ownedList = []; }
      if (ownedList.includes(product.item_key || product.name)) {
        return corsJson(req, { error: "You already own this item" }, 409);
      }
    }

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY")?.trim() ?? "";

    let newBalance = balance;
    if (cashDueGrosze > 0) {
      if (!stripeKey) {
        const { error: pendingOrderErr } = await serviceClient.from("shop_orders").insert({
          user_id: user.id,
          product_id: product.id,
          product_name: product.name,
          points_paid: 0,
          cash_paid: cashDueGrosze / 100,
          payment_mode,
          status: "awaiting_payment",
          notes: "Brak STRIPE_SECRET_KEY na serwerze.",
          created_by: user.id,
        });
        if (pendingOrderErr) {
          await releaseStock();
          throw pendingOrderErr;
        }
        await releaseStock();
        return corsJson(req, {
          success: false,
          payment_pending: true,
          cash_due_pln: (cashDueGrosze / 100).toFixed(2),
          message: "Płatność kartą nie jest skonfigurowana (STRIPE_SECRET_KEY na VPS).",
        }, 402);
      }

      if (pointsSpend > 0) {
        if (balance < pointsSpend) {
          await releaseStock();
          return corsJson(req, { error: "Insufficient points" }, 400);
        }
        const { data: balAfter, error: spendError } = await userClient.rpc("spend_points", {
          p_amount: pointsSpend,
          p_type: "shop_purchase",
          p_description: `Część punktowa: ${product.name}`,
          p_reference_id: product.id,
        });
        if (spendError) {
          await releaseStock();
          throw spendError;
        }
        newBalance = balAfter;
      }

      const { data: pendingOrder, error: orderInsertErr } = await serviceClient
        .from("shop_orders")
        .insert({
          user_id: user.id,
          product_id: product.id,
          product_name: product.name,
          points_paid: pointsSpend,
          cash_paid: cashDueGrosze / 100,
          payment_mode,
          status: "awaiting_payment",
          notes: pointsSpend > 0
            ? `Hybryda: ${pointsSpend} pkt + ${(cashDueGrosze / 100).toFixed(2)} zł Stripe`
            : "Płatność Stripe",
          created_by: user.id,
        })
        .select("id")
        .single();

      if (orderInsertErr || !pendingOrder?.id) {
        if (pointsSpend > 0) {
          await serviceClient.rpc("award_points_for_user", {
            p_user_id: user.id,
            p_amount: pointsSpend,
            p_type: "refund",
            p_description: `Zwrot: błąd Stripe — ${product.name}`,
            p_reference_id: product.id,
          });
        }
        await releaseStock();
        throw orderInsertErr ?? new Error("Nie udało się utworzyć zamówienia.");
      }

      try {
        const baseUrl = resolveShopReturnBase(req);
        const { url, sessionId } = await createStripeCheckoutSession({
          secretKey: stripeKey,
          productName: product.name,
          amountGrosze: cashDueGrosze,
          orderId: pendingOrder.id,
          userId: user.id,
          successBaseUrl: baseUrl,
          cancelBaseUrl: baseUrl,
        });
        await serviceClient
          .from("shop_orders")
          .update({ stripe_session_id: sessionId, updated_date: new Date().toISOString() })
          .eq("id", pendingOrder.id);

        return corsJson(req, {
          success: true,
          checkout_url: url,
          order_id: pendingOrder.id,
          points_spent: pointsSpend,
          cash_due_pln: (cashDueGrosze / 100).toFixed(2),
          new_balance: newBalance,
          product_name: product.name,
        });
      } catch (stripeErr) {
        if (pointsSpend > 0) {
          await serviceClient.rpc("award_points_for_user", {
            p_user_id: user.id,
            p_amount: pointsSpend,
            p_type: "refund",
            p_description: `Zwrot: Stripe — ${product.name}`,
            p_reference_id: product.id,
          });
        }
        await serviceClient.from("shop_orders").update({
          status: "cancelled",
          notes: String(stripeErr),
          updated_date: new Date().toISOString(),
        }).eq("id", pendingOrder.id);
        await releaseStock();
        throw stripeErr;
      }
    }

    // Pełna zapłata punktami
    if (pointsSpend > 0) {
      if (balance < pointsSpend) {
        await releaseStock();
        return corsJson(req, { error: "Insufficient points" }, 400);
      }
      const { data: balAfter, error: spendError } = await userClient.rpc("spend_points", {
        p_amount: pointsSpend,
        p_type: "shop_purchase",
        p_description: `Purchase: ${product.name}`,
        p_reference_id: product.id,
      });
      if (spendError) {
        await releaseStock();
        throw spendError;
      }
      newBalance = balAfter;
    }

    const orderStatus = isMarketplace ? "pending" : orderStatusForProductType(product.product_type);
    const { data: authUser } = await serviceClient.auth.admin.getUserById(user.id);
    const userEmail = authUser?.user?.email || delivery_details?.email || null;
    const { data: profileRow } = await serviceClient
      .from("user_profiles")
      .select("display_name, login, first_name, last_name")
      .eq("id", user.id)
      .maybeSingle();
    const userName = profileRow?.display_name || profileRow?.login
      || [profileRow?.first_name, profileRow?.last_name].filter(Boolean).join(" ")
      || null;
    const sourceUrl = product.source_url || product.aliexpress_url || null;
    const orderPayload: Record<string, unknown> = {
      user_id: user.id,
      product_id: product.id,
      product_name: product.name,
      product_type: product.product_type,
      product_image: product.image_url,
      points_paid: pointsSpend,
      points_cost: pointsSpend,
      cash_paid: 0,
      payment_mode: "points",
      status: orderStatus,
      user_email: userEmail,
      user_name: userName,
      source_url: sourceUrl,
      created_by: user.id,
    };
    if (isMarketplace && delivery_details) {
      orderPayload.delivery_details = delivery_details;
      orderPayload.notes = typeof delivery_details.notes === "string" ? delivery_details.notes : "";
    }
    const { data: createdOrder, error: orderError } = await serviceClient
      .from("shop_orders")
      .insert(orderPayload)
      .select("id")
      .single();

    if (orderError) {
      await releaseStock();
      if (pointsSpend > 0) {
        await serviceClient.rpc("award_points_for_user", {
          p_user_id: user.id,
          p_amount: pointsSpend,
          p_type: "refund",
          p_description: `Refund: order creation failed for ${product.name}`,
          p_reference_id: product.id,
        });
      }
      throw new Error("Failed to create order. Points refunded.");
    }

    if (!isMarketplace) {
      await applyShopProductBenefits(serviceClient, user.id, product, profile);
    } else if (createdOrder?.id) {
      const placedMsg =
        `Przyjęliśmy zamówienie „${product.name}”. Powiadomimy Cię o postępach realizacji i o linku śledzenia, gdy będzie dostępny.`;
      await serviceClient.from("notifications").insert({
        user_id: user.id,
        type: "order_update",
        title: "Zamówienie złożone",
        message: placedMsg,
        reference_id: createdOrder.id,
        reference_type: "shop_order",
        link: "/Profile#shop-orders",
        priority: "medium",
        is_read: false,
      });
      if (user.email) {
        await sendShopOrderStatusEmail(serviceClient, user.email, profile, {
          productName: product.name,
          status: "pending",
          statusMessage: placedMsg,
          orderId: createdOrder.id,
        });
      }
    }

    return corsJson(req, {
      success: true,
      new_balance: newBalance,
      product_name: product.name,
      product_type: product.product_type,
      order_pending: isMarketplace,
    }, 200);
  } catch (err) {
    console.error("proxy-shop-purchase error:", err);
    return corsJson(req, { error: "Internal error" }, 500);
  }
});
