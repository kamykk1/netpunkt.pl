import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { runShopWeeklyDigest } from "../_shared/runShopWeeklyDigest.ts";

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

  try {
    const result = await runShopWeeklyDigest(service);
    return new Response(JSON.stringify(result), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("shop weekly digest", msg);
    return new Response(JSON.stringify({ error: msg }), { status: 500 });
  }
});