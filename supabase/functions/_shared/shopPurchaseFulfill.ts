import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export type ShopProductRow = {
  id: string;
  name: string;
  product_type: string;
  vip_days?: number | null;
  boost_multiplier?: number | null;
  boost_hours?: number | null;
  item_key?: string | null;
  item_value?: string | null;
};

export type UserProfileShop = {
  vip_until?: string | null;
  boost_until?: string | null;
  active_boost_multiplier?: number | null;
  owned_avatars?: string | null;
  owned_emojis?: string | null;
  owned_frames?: string | null;
};

/** Stosuje nagrody produktu (VIP, boost, kosmetyki) po opłaceniu zamówienia. */
export async function applyShopProductBenefits(
  serviceClient: SupabaseClient,
  userId: string,
  product: ShopProductRow,
  profile: UserProfileShop,
): Promise<void> {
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
    try {
      ownedList = JSON.parse((profile as Record<string, string>)[fieldName] || "[]");
    } catch {
      ownedList = [];
    }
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

  if (Object.keys(profileUpdates).length === 0) return;

  const { error } = await serviceClient
    .from("user_profiles")
    .update({ ...profileUpdates, updated_date: new Date().toISOString() })
    .eq("id", userId);

  if (error) console.error("applyShopProductBenefits:", error.message);
}

export function orderStatusForProductType(productType: string): string {
  return productType === "vip" || productType === "boost" ? "completed" : "pending";
}