import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export async function recordShopPriceHistory(
  service: SupabaseClient,
  productId: string,
  sourcePriceText: string | null,
  pointsPrice: number,
  plnEstimate: number | null,
): Promise<void> {
  await service.from("shop_product_price_history").insert({
    product_id: productId,
    source_price_text: sourcePriceText,
    points_price: pointsPrice,
    pln_estimate: plnEstimate,
  });
}

export async function checkPriceJumpAlert(
  service: SupabaseClient,
  productId: string,
  productName: string,
  oldSource: string | null,
  newSource: string | null,
  alertPercent: number,
): Promise<string | null> {
  if (!oldSource || !newSource || alertPercent <= 0) return null;
  const parse = (s: string) => {
    const m = s.match(/([\d][\d\s.,]*)/);
    if (!m) return null;
    return parseFloat(m[1].replace(/\s/g, "").replace(",", "."));
  };
  const a = parse(oldSource);
  const b = parse(newSource);
  if (!a || !b || a <= 0) return null;
  const change = Math.abs((b - a) / a) * 100;
  if (change < alertPercent) return null;

  const admins = await service.from("user_profiles").select("id").eq("is_moderator", true).limit(20);
  const msg = `Cena źródłowa „${productName}” zmieniła się o ${change.toFixed(0)}% (${oldSource} → ${newSource}).`;
  for (const row of admins.data || []) {
    await service.from("notifications").insert({
      user_id: row.id,
      type: "system",
      title: "Skok ceny produktu",
      message: msg,
      reference_id: productId,
      reference_type: "shop_product",
      link: "/AdminPanel",
      priority: "high",
      is_read: false,
    });
  }
  return msg;
}