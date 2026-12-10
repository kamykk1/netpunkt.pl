import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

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

    const { product_id } = await req.json().catch(() => ({}));
    if (!product_id) {
      return corsJson(req, { error: "Missing product_id" }, 400);
    }

    // Fetch product (server-side, cannot be tampered with)
    const { data: product, error: productError } = await serviceClient
      .from("shop_products")
      .select("id, name, points_price, product_type, stock, vip_days, boost_multiplier, boost_hours, item_key, item_value, status")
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
      .select("points_balance, is_blocked, fraud_score, owned_avatars, owned_emojis, owned_frames, vip_until, boost_until, active_boost_multiplier")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile) {
      return corsJson(req, { error: "Profile not found" }, 404);
    }
    if (profile.is_blocked) {
      return corsJson(req, { error: "Account is blocked" }, 403);
    }

    const price = Number(product.points_price);
    const balance = Number(profile.points_balance);

    if (balance < price) {
      return corsJson(req, { error: "Insufficient points" }, 400);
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

    // Deduct points atomically via spend_points
    // spend_points używa auth.uid() — wywołanie musi iść z tokenem użytkownika, nie service_role.
    const { data: newBalance, error: spendError } = await userClient.rpc("spend_points", {
      p_amount: price,
      p_type: "shop_purchase",
      p_description: `Purchase: ${product.name}`,
      p_reference_id: product.id,
    });

    if (spendError) {
      if (stockReserved) {
        await serviceClient.rpc("restore_shop_stock", { p_product_id: product.id });
      }
      throw spendError;
    }

    // Create order record
    const orderStatus = product.product_type === "vip" || product.product_type === "boost" ? "completed" : "pending";
    const { error: orderError } = await serviceClient
      .from("shop_orders")
      .insert({
        user_id: user.id,
        product_id: product.id,
        product_name: product.name,
        points_paid: price,
        status: orderStatus,
        created_by: user.id,
      });

    if (orderError) {
      if (stockReserved) {
        await serviceClient.rpc("restore_shop_stock", { p_product_id: product.id });
      }
      // Refund: re-award the points
      await serviceClient.rpc("award_points_for_user", {
        p_user_id: user.id,
        p_amount: price,
        p_type: "refund",
        p_description: `Refund: order creation failed for ${product.name}`,
        p_reference_id: product.id,
      });
      throw new Error("Failed to create order. Points refunded.");
    }

    // Apply VIP/boost/cosmetic effects server-side
    const profileUpdates: Record<string, unknown> = {};
    if (product.product_type === "vip" && product.vip_days) {
      const currentVip = profile.vip_until ? new Date(profile.vip_until) : new Date();
      const base = currentVip > new Date() ? currentVip : new Date();
      base.setDate(base.getDate() + product.vip_days);
      profileUpdates.vip_until = base.toISOString();
    }
    if (product.product_type === "boost" && product.boost_multiplier) {
      const currentBoost = profile.boost_until ? new Date(profile.boost_until) : new Date();
      const base = currentBoost > new Date() ? currentBoost : new Date();
      base.setHours(base.getHours() + (product.boost_hours || 24));
      profileUpdates.active_boost_multiplier = product.boost_multiplier;
      profileUpdates.boost_until = base.toISOString();
    }
    if (["avatar", "chat_emoji", "profile_frame"].includes(product.product_type)) {
      const fieldMap: Record<string, string> = {
        avatar: "owned_avatars",
        chat_emoji: "owned_emojis",
        profile_frame: "owned_frames",
      };
      const fieldName = fieldMap[product.product_type];
      let ownedList: string[] = [];
      try { ownedList = JSON.parse(profile[fieldName] || "[]"); } catch { ownedList = []; }
      const itemKey = product.item_key || product.name;
      if (!ownedList.includes(itemKey)) {
        ownedList.push(itemKey);
        profileUpdates[fieldName] = JSON.stringify(ownedList);
      }
      if (product.product_type === "profile_frame") {
        profileUpdates.active_frame = itemKey;
      }
      if (product.product_type === "avatar" && product.item_value) {
        profileUpdates.avatar_emoji = product.item_value;
      }
    }

    if (Object.keys(profileUpdates).length > 0) {
      const { error: updateError } = await serviceClient
        .from("user_profiles")
        .update({ ...profileUpdates, updated_date: new Date().toISOString() })
        .eq("id", user.id);

      if (updateError) {
        console.error("Profile update error after purchase:", updateError.message);
      }
    }

    return corsJson(req, {
      success: true,
      new_balance: newBalance,
      product_name: product.name,
      product_type: product.product_type,
    }, 200);
  } catch (err) {
    console.error("proxy-shop-purchase error:", err);
    return corsJson(req, { error: "Internal error" }, 500);
  }
});
