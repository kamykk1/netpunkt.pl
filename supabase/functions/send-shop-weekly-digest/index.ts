import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

/** Cotygodniowy digest: nowe/aktywne produkty portali → powiadomienie in-app. */
Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
  }

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const secret = req.headers.get("x-shop-digest-secret") || "";
  const { data: secRow } = await service.from("site_settings").select("setting_value")
    .eq("setting_key", "shop_weekly_digest_secret").maybeSingle();
  const expected = (secRow?.setting_value || "").trim();
  if (!expected || secret !== expected) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: newProducts } = await service
    .from("shop_products")
    .select("name")
    .eq("status", "active")
    .gte("updated_date", since)
    .in("product_type", ["aliexpress", "temu", "allegro", "custom"])
    .limit(5);

  if (!newProducts?.length) {
    return new Response(JSON.stringify({ ok: true, skipped: true }));
  }

  const title = "Nowości w sklepie punktowym";
  const names = newProducts.map((p) => p.name).slice(0, 3).join(", ");
  const message = `W tym tygodniu pojawiły się m.in.: ${names}. Zajrzyj do sklepu.`;

  const { data: users } = await service
    .from("user_profiles")
    .select("id")
    .eq("is_blocked", false)
    .limit(500);

  for (const u of users || []) {
    await service.from("notifications").insert({
      user_id: u.id,
      type: "promo",
      title,
      message,
      link: "/Shop",
      priority: "low",
      is_read: false,
    });
  }

  return new Response(JSON.stringify({ ok: true, notified: users?.length || 0 }));
});